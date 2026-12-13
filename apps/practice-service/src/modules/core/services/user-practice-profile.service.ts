import { PracticeMetricsService } from './practice-metrics.service';
import { practiceDay, practiceDayStart } from '../utils/practice-period';
import { DashboardDiagnosisService } from './dashboard-diagnosis.service';
import { ClientSession } from 'mongoose';
/**
 * @file user-practice-profile.service.ts
 * =============================================================================
 * SERVICE - USER PRACTICE PROFILE (RESTRUCTURED)
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing user practice profile and skill tracking.
 *   - Skills summary: stored in user_practice_profiles document
 *   - Daily stats: stored in user_skill_daily collection (via UserSkillDailyService)
 *   - Weaknesses: stored in user_weaknesses collection (via UserWeaknessService)
 *
 * VIETNAMESE:
 *   Service quản lý hồ sơ practice và theo dõi kĩ năng của user.
 *   - Skills summary: trong user_practice_profiles document
 *   - Daily stats: trong user_skill_daily collection (UserSkillDailyService)
 *   - Weaknesses: trong user_weaknesses collection (UserWeaknessService)
 *
 * =============================================================================
 */

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import mongoose from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { subDays, startOfWeek, endOfWeek } from 'date-fns';
import {
  UserPracticeProfile,
  UserPracticeProfileModel,
  GrammarSkillSummary,
  ReadingSkillSummary,
  ListeningSkillSummary,
  SpeakingSkillSummary,
  WritingSkillSummary,
  VocabularySkillSummary,
} from '../schemas/user-practice-profile.schema';
import { PracticeAttempt, PracticeAttemptModel } from '../schemas/practice-attempt.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ReadingAttempt, ReadingAttemptModel } from '../schemas/reading-attempt.schema';
import { UserSkillDailyService } from './user-skill-daily.service';
import { UserWeaknessService } from './user-weakness.service';
import { DiscoveryClientService } from '@libs/config/src';
import { RedisService } from '@libs/common/src';
import { getDateRangeFromPeriod, TimePeriod } from '../schemas/analytics-common.schema';

export function countReadingExercises(skills: Array<{ skill: string; exercises_count?: number; exercises_completed?: number }>): number {
  return skills.filter(s => s.skill === 'reading').reduce((sum, s) => sum + (s.exercises_count ?? s.exercises_completed ?? 0), 0);
}

export interface ProfileUpdateResult {
  updated: boolean;
  skill_updated: boolean;
  weakness_updated: boolean;
  daily_updated: boolean;
}

export interface RecommendationItem {
  _id: string;
  domain: string;
  question_text: string;
  topic_tags: string[];
  cefr_level?: string;
  priority: number;
  source?: 'topic' | 'weakness';
  weakness_topic?: string;
}

export interface WritingScores {
  grammar_score: number;
  vocabulary_score: number;
  coherence_score: number;
  naturalness_score?: number;
  register_score?: number;
  task_achievement_score?: number;
  lexical_resource_score?: number;
  grammatical_accuracy_score?: number;
  overall_score: number;
}

export interface SpeakingScores {
  pronunciation_score: number;
  fluency_score: number;
  grammar_score: number;
  vocabulary_score?: number;
  coherence_score?: number;
  content_score?: number;
  overall_score: number;
  duration_seconds?: number;
}

export const TOPIC_FALLBACK_BY_DOMAIN: Record<string, string> = {
  grammar: 'Ngữ pháp thực hành',
  reading: 'Đọc hiểu đoạn văn',
  listening: 'Nghe hiểu hội thoại',
  writing: 'Luyện viết câu',
  speaking: 'Luyện phát âm',
  vocabulary: 'Ôn luyện từ vựng',
};

export const PRACTICE_TYPE_MAP: Record<string, string> = {
  // Chung & Trắc nghiệm
  MULTIPLE_CHOICE: 'Trắc nghiệm chọn đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  FILL_BLANK: 'Điền vào chỗ trống',
  FILL_IN_BLANK: 'Điền vào chỗ trống',
  FILL_IN_BLANKS: 'Điền vào chỗ trống',
  MATCHING: 'Nối cặp tương ứng',
  ORDERING: 'Sắp xếp thứ tự',
  SHORT_ANSWER: 'Trả lời ngắn',
  SENTENCE_BUILDING: 'Xây dựng câu hoàn chỉnh',

  // Reading
  MAIN_IDEA: 'Đọc hiểu ý chính',
  PURPOSE: 'Mục đích đoạn văn',
  DETAIL_INFORMATION: 'Thông tin chi tiết',
  SPECIFIC_INFORMATION: 'Thông tin cụ thể',
  SPECIFIC_DETAIL: 'Chi tiết cụ thể',
  SUMMARY: 'Tóm tắt bài đọc',
  TITLE_SELECTION: 'Chọn tiêu đề bài đọc',
  INFERENCE: 'Suy luận ngữ cảnh',
  IMPLIED_INFORMATION: 'Thông tin hàm ẩn',
  REFERENCE: 'Đại từ quy chiếu',
  VOCABULARY_IN_CONTEXT: 'Từ vựng trong ngữ cảnh',
  PARAPHRASE: 'Diễn đạt lại (Paraphrase)',
  AUTHOR_ATTITUDE: 'Thái độ của tác giả',
  CAUSE_AND_EFFECT: 'Nguyên nhân & Kết quả',
  SENTENCE_INSERTION: 'Chèn câu vào đoạn văn',
  SENTENCE_COMPLETION: 'Hoàn thành câu',
  SENTENCE_ORDERING: 'Sắp xếp câu',
  PARAGRAPH_ORDERING: 'Sắp xếp đoạn văn',
  TEXT_COMPLETION: 'Điền từ hoàn thành đoạn (Part 6)',
  SINGLE_PASSAGE: 'Đoạn văn đơn (Part 7)',
  DOUBLE_PASSAGE: 'Đoạn văn kép (Part 7)',
  TRIPLE_PASSAGE: 'Đoạn văn ba (Part 7)',
  INCOMPLETE_SENTENCES: 'Điền câu chưa hoàn chỉnh (Part 5)',
  READING_COMPREHENSION: 'Đọc hiểu văn bản',
  REAL_WORLD_TASK: 'Nhiệm vụ tình huống thực tế',
  INFO_MATCHING: 'Ghép nối thông tin logic',
  PARAGRAPH_MATCHING: 'Ghép nối thông tin logic',
  MATCHING_INFORMATION: 'Nối thông tin',
  MATCHING_HEADINGS: 'Nối tiêu đề',
  MATCHING_PEOPLE: 'Nối nhân vật',
  TRUE_FALSE_NOT_GIVEN: 'Đúng / Sai / Không đề cập',
  PARTS_OF_SPEECH: 'Từ loại (Parts of Speech)',
  VERB_TENSE: 'Thì của động từ (Verb Tense)',
  TASK_CONSTRAINTS: 'Yêu cầu nhiệm vụ',

  // Listening
  DICTATION: 'Chép chính tả',
  DICTATION_BLANK: 'Điền từ bài nghe',
  DICTATION_BLANKS: 'Điền từ bài nghe',
  DICTATION_SENTENCE: 'Chép chính tả cả câu',
  PART_1: 'Mô tả tranh (Part 1)',
  PART_2: 'Hỏi & Đáp (Part 2)',
  PART_3: 'Hội thoại ngắn (Part 3)',
  PART_4: 'Bài nói ngắn (Part 4)',
  LISTENING_PART_1: 'Mô tả tranh (Part 1)',
  LISTENING_PART_2: 'Hỏi & Đáp (Part 2)',
  LISTENING_PART_3: 'Hội thoại ngắn (Part 3)',
  LISTENING_PART_4: 'Bài nói ngắn (Part 4)',
  LISTENING_COMPREHENSION: 'Nghe hiểu hội thoại',

  // Speaking
  READ_ALOUD: 'Đọc to đoạn văn',
  REPEAT_AFTER_AUDIO: 'Nghe & Lặp lại',
  SHADOW_SPEAKING: 'Nói đuổi (Shadowing)',
  DESCRIBE_PICTURE: 'Mô tả tranh',
  SHORT_DIALOGUE: 'Luyện hội thoại',
  ANSWER_QUESTION: 'Trả lời câu hỏi',
  PERSONAL_RESPONSE: 'Phản hồi cá nhân',
  ROLE_PLAY: 'Đóng vai tình huống',
  SITUATION_RESPONSE: 'Xử lý tình huống',
  STORY_RETELLING: 'Kể lại câu chuyện',
  OPINION_RESPONSE: 'Trình bày quan điểm',
  DISCUSSION: 'Thảo luận chủ đề',

  // Writing
  WORD_REORDERING: 'Sắp xếp từ thành câu',
  SENTENCE_REWRITING: 'Viết lại câu',
  SENTENCE_TRANSFORMATION: 'Biến đổi cấu trúc câu',
  PARAGRAPH_COMPLETION: 'Hoàn thành đoạn văn',
  PARAGRAPH_WRITING: 'Viết đoạn văn',
  WRITE_MESSAGE: 'Viết tin nhắn ngắn',
  WRITE_EMAIL: 'Viết email công việc',
  WRITE_REVIEW: 'Viết nhận xét / đánh giá',
  SUMMARIZE_TEXT: 'Tóm tắt văn bản',
  EXPRESS_OPINION: 'Viết bài luận quan điểm',
  GUIDED_WRITING: 'Viết có hướng dẫn',

  // Grammar topics
  TENSES: 'Các thì trong tiếng Anh',
  VERB_TENSES: 'Các thì của động từ',
  PRESENT_SIMPLE: 'Hiện tại đơn',
  PAST_SIMPLE: 'Quá khứ đơn',
  PRESENT_PERFECT: 'Hiện tại hoàn thành',
  ARTICLES: 'Mạo từ (a, an, the)',
  PREPOSITIONS: 'Giới từ (in, on, at,...)',
  RELATIVE_CLAUSES: 'Mệnh đề quan hệ',
  CONDITIONALS: 'Câu điều kiện',
  PASSIVE_VOICE: 'Câu bị động',
  SUBJECT_VERB_AGREEMENT: 'Hòa hợp chủ vị',
  MODAL_VERBS: 'Động từ khiếm khuyết',
  GERUND_AND_INFINITIVE: 'Danh động từ & Động từ nguyên mẫu',
  CONJUNCTIONS: 'Liên từ liên kết',
  COMPARISONS: 'Cấu trúc so sánh',
  PRONOUNS: 'Đại từ',
  ADJECTIVES_AND_ADVERBS: 'Tính từ & Trạng từ',
  WORD_ORDER: 'Trật tự từ trong câu',
};

export function sanitizeAndTranslateTopic(
  topicName?: string,
  rawType?: string,
  domain: string = 'grammar',
): string {
  const clean = topicName ? topicName.trim() : '';
  const isRawId =
    !clean ||
    /^[0-9a-fA-F]{24}$/.test(clean) ||
    clean.startsWith('gk_') ||
    clean.startsWith('ctx_') ||
    clean.startsWith('part_') ||
    clean.startsWith('item_');

  if (isRawId) {
    const normType = (rawType || '').toUpperCase().replace(/[\s-]+/g, '_');
    if (normType && PRACTICE_TYPE_MAP[normType]) {
      return PRACTICE_TYPE_MAP[normType];
    }
    return TOPIC_FALLBACK_BY_DOMAIN[domain.toLowerCase()] || 'Luyện tập trọng tâm';
  }

  const normTopic = clean.toUpperCase().replace(/[\s-]+/g, '_');
  if (PRACTICE_TYPE_MAP[normTopic]) {
    return PRACTICE_TYPE_MAP[normTopic];
  }

  return clean;
}

@Injectable()
export class UserPracticeProfileService {
  private readonly logger = new Logger(UserPracticeProfileService.name);
  private lastDashboardTimingLogAt = 0;

  constructor(
    @InjectModel(UserPracticeProfile.name)
    private readonly profileModel: UserPracticeProfileModel,
    @InjectModel(PracticeAttempt.name)
    private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(PracticeItem.name)
    private readonly questionModel: PracticeItemModel,
    @InjectModel(ReadingAttempt.name)
    private readonly readingAttemptModel: ReadingAttemptModel,
    private readonly dailyService: UserSkillDailyService,
    private readonly weaknessService: UserWeaknessService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly redisService: RedisService,
    private readonly dashboardDiagnosis: DashboardDiagnosisService,
    private readonly metrics: PracticeMetricsService,
  ) { }

  // ==========================================================================
  // MAIN ENTRY POINTS
  // ==========================================================================

  /**
   * Cập nhật profile từ practice attempt (Grammar/Vocabulary)
   */
  async updateProfileFromAttempt(
    userId: string,
    attempt: PracticeAttempt,
    isCorrect: boolean,
  ): Promise<ProfileUpdateResult> {
    const today = new Date().toISOString().split('T')[0];
    const domain = this.normalizeDomain(attempt.domain);

    const result: ProfileUpdateResult = {
      updated: false,
      skill_updated: false,
      weakness_updated: false,
      daily_updated: false,
    };

    // 1. Update skill stats in profile
    await this.incrementSkillStats(userId, domain, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
      cefrLevel: (attempt.classification_snapshot as any)?.cefr_level,
      exerciseType: (attempt.classification_snapshot as any)?.exercise_type,
      grammarKnowledgeId: (attempt.classification_snapshot as any)?.grammar_knowledge_id,
    });
    result.skill_updated = true;

    // 2. Update weakness tracking
    const snapshot = (attempt.classification_snapshot || {}) as Record<string, any>;
    if (!isCorrect) {
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.weaknessService.track({
          userId,
          weaknessType: 'grammar',
          domain,
          targetId: snapshot.grammar_knowledge_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
        result.weakness_updated = true;
      } else if (snapshot.context_id) {
        await this.weaknessService.track({
          userId,
          weaknessType: 'context',
          domain,
          targetId: snapshot.context_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
        result.weakness_updated = true;
      }
    } else {
      // Update trend if previously tracked
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.weaknessService.updateTrend(userId, 'grammar', snapshot.grammar_knowledge_id, true, domain);
      } else if (snapshot.context_id) {
        await this.weaknessService.updateTrend(userId, 'context', snapshot.context_id, true, domain);
      }
    }

    // 3. Update daily stats
    await this.dailyService.upsert({
      userId,
      skill: domain as any,
      date: today,
      attempts: 1,
      correct: isCorrect ? 1 : 0,
      timeSpentSeconds: attempt.time_spent_seconds || 0,
    });
    result.daily_updated = true;

    // 4. Check weekly comparison
    await this.checkAndUpdateWeeklyComparison(userId);

    result.updated = true;
    return result;
  }

  /**
   * Cập nhật profile từ mistake review (SRS)
   */
  async updateProfileFromMistake(
    userId: string,
    data: {
      classification_snapshot?: {
        domain?: string;
        cefr_level?: string;
        exercise_type?: string;
        grammar_knowledge_id?: string;
        context_id?: string;
        question_type?: string;
      };
      is_correct?: boolean;
      time_spent_seconds?: number;
    },
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const snapshot = data.classification_snapshot || {};
    const domain = this.normalizeDomain(snapshot.domain || 'grammar');

    // 1. Update skill stats
    await this.incrementSkillStats(userId, domain, {
      attempts: 1,
      correct: data.is_correct ? 1 : 0,
      cefrLevel: snapshot.cefr_level,
      exerciseType: snapshot.exercise_type,
      grammarKnowledgeId: snapshot.grammar_knowledge_id,
    });

    // Record correct reviews too, otherwise recovery and accuracy never improve.
    const weaknessType = domain === 'grammar' && snapshot.grammar_knowledge_id ? 'grammar' : 'context';
    const targetId = weaknessType === 'grammar' ? snapshot.grammar_knowledge_id : snapshot.context_id;
    if (targetId) {
      if (data.is_correct) await this.weaknessService.updateTrend(userId, weaknessType, targetId, true, domain);
      else await this.weaknessService.track({ userId, weaknessType, targetId, domain,
        isCorrect: false, cefrLevel: snapshot.cefr_level });
    }

    // 3. Update daily stats
    await this.dailyService.upsert({
      userId,
      skill: domain as any,
      date: today,
      attempts: 1,
      correct: data.is_correct ? 1 : 0,
      timeSpentSeconds: data.time_spent_seconds || 0,
    });

    // 4. Check weekly comparison
    await this.checkAndUpdateWeeklyComparison(userId);
  }

  /**
   * Cập nhật writing stats từ AI evaluation (UPDATED)
   */
  async updateWritingStats(userId: string, scores: WritingScores): Promise<void> {
    // 1. Update daily stats & AI averages in daily (handled atomically by updateAIAverages)
    await this.dailyService.updateAIAverages(userId, 'writing', {
      overallScore: scores.overall_score,
      coherenceScore: scores.coherence_score ?? scores.overall_score,
      taskAchievementScore: scores.task_achievement_score ?? scores.overall_score,
      lexicalResourceScore: scores.lexical_resource_score ?? scores.overall_score,
      grammaticalAccuracyScore: scores.grammatical_accuracy_score ?? scores.overall_score,
      naturalnessScore: scores.naturalness_score,
      registerScore: scores.register_score,
    });

    // 2. Update skill summary in profile
    await this.updateWritingSkillSummary(userId, scores);

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: { last_practice_at: new Date() },
      },
      { upsert: true },
    );
  }

  /**
   * Cập nhật speaking stats từ AI evaluation (UPDATED)
   */
  async updateSpeakingStats(userId: string, scores: SpeakingScores): Promise<void> {
    // 1. Update daily stats & AI averages in daily (handled atomically by updateAIAverages)
    await this.dailyService.updateAIAverages(userId, 'speaking', {
      overallScore: scores.overall_score,
      timeSpentSeconds: scores.duration_seconds || 0,
      pronunciationScore: scores.pronunciation_score,
      fluencyScore: scores.fluency_score,
      grammarScore: scores.grammar_score,
      vocabularyScore: scores.vocabulary_score,
      coherenceScore: scores.coherence_score,
      contentScore: scores.content_score,
    });

    // 2. Update skill summary in profile
    await this.updateSpeakingSkillSummary(userId, scores);

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: { last_practice_at: new Date() },
      },
      { upsert: true },
    );
  }

  /**
   * Cập nhật Vocabulary stats từ phiên học Adaptive (Vocabulary Engine)
   */
  async updateVocabularyStats(
    userId: string,
    data: {
      sessionType: 'LEARN_NEW' | 'REVIEW';
      durationSeconds: number;
      learningTimeSeconds?: number;
      reviewTimeSeconds?: number;
      wordsCount: number;
      correctCount: number;
      quizAttempts?: number;
      quizCorrect?: number;
      selfRatings?: number;
      date?: string;
    },
    session?: ClientSession,
  ): Promise<void> {
    const today = data.date || new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const isLearnNew = data.sessionType === 'LEARN_NEW';
    const learnTime = data.learningTimeSeconds !== undefined ? data.learningTimeSeconds : (isLearnNew ? data.durationSeconds : 0);
    const revTime = data.reviewTimeSeconds !== undefined ? data.reviewTimeSeconds : (!isLearnNew ? data.durationSeconds : 0);

    // 1. Cập nhật Daily Stats (Tách riêng học mới vs ôn tập)
    await this.dailyService.upsert({
      userId,
      skill: 'vocabulary',
      date: today,
      attempts: data.quizAttempts ?? data.wordsCount,
      correct: data.quizCorrect ?? data.correctCount,
      timeSpentSeconds: data.durationSeconds,
      learningTimeSeconds: learnTime,
      reviewTimeSeconds: revTime,
      learningSessionsCount: isLearnNew ? 1 : 0,
      reviewSessionsCount: !isLearnNew ? 1 : 0,
      wordsLearned: isLearnNew ? data.wordsCount : 0,
      wordsReviewed: !isLearnNew ? data.wordsCount : 0,
    }, session);

    // 2. Cập nhật Skill Summary trong UserPracticeProfile
    const profile = await this.profileModel.findOne({ user_id: userId }).session(session || null);
    const currentVocab: any = profile?.skills?.vocabulary || {
      total_reviewed: 0,
      total_mastered: 0,
      accuracy_rate: 0,
      total_learning_time_seconds: 0,
      total_review_time_seconds: 0,
      total_time_spent_seconds: 0,
      total_learning_sessions: 0,
      total_review_sessions: 0,
      avg_learning_time_per_session: 0,
      avg_review_time_per_session: 0,
      by_level: {},
      weekly_accuracy: [],
    };

    const newTotalReviewed = (currentVocab.total_reviewed || 0) + data.wordsCount;
    const testedBefore = currentVocab.total_quiz_attempts || 0;
    const newTested = testedBefore + (data.quizAttempts ?? data.wordsCount);
    const newCorrect = (currentVocab.total_quiz_correct || 0) + (data.quizCorrect ?? data.correctCount);
    const newAccuracy = newTested ? Math.round(newCorrect / newTested * 100) : 0;

    const newLearnTime = (currentVocab.total_learning_time_seconds || 0) + learnTime;
    const newRevTime = (currentVocab.total_review_time_seconds || 0) + revTime;
    const newLearnSessions = (currentVocab.total_learning_sessions || 0) + (isLearnNew ? 1 : 0);
    const newRevSessions = (currentVocab.total_review_sessions || 0) + (!isLearnNew ? 1 : 0);

    const avgLearn = newLearnSessions > 0 ? Math.round(newLearnTime / newLearnSessions) : 0;
    const avgRev = newRevSessions > 0 ? Math.round(newRevTime / newRevSessions) : 0;

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          'skills.vocabulary.total_reviewed': newTotalReviewed,
          'skills.vocabulary.total_quiz_attempts': newTested,
          'skills.vocabulary.total_quiz_correct': newCorrect,
          'skills.vocabulary.total_self_ratings': (currentVocab.total_self_ratings || 0) + (data.selfRatings || 0),
          'skills.vocabulary.accuracy_rate': newAccuracy,
          'skills.vocabulary.total_learning_time_seconds': newLearnTime,
          'skills.vocabulary.total_review_time_seconds': newRevTime,
          'skills.vocabulary.total_time_spent_seconds': newLearnTime + newRevTime,
          'skills.vocabulary.total_learning_sessions': newLearnSessions,
          'skills.vocabulary.total_review_sessions': newRevSessions,
          'skills.vocabulary.avg_learning_time_per_session': avgLearn,
          'skills.vocabulary.avg_review_time_per_session': avgRev,
          'skills.vocabulary.last_practiced_at': new Date(),
          last_practice_at: new Date(),
        },
      },
      { upsert: true, session },
    );
  }

  /**
   * Cập nhật Pronunciation / IPA stats từ kết quả nộp bài luyện tập IPA
   */
  async updatePronunciationStats(
    userId: string,
    data: {
      attempts: number;
      correct: number;
      timeSpentSeconds?: number;
      phonemesPracticed?: number;
      phonemesMastered?: number;
    },
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const timeSpent = data.timeSpentSeconds || 5;

    // 1. Cập nhật thống kê hàng ngày user_skill_daily
    await this.dailyService.upsert({
      userId,
      skill: 'pronunciation',
      date: today,
      attempts: data.attempts,
      correct: data.correct,
      timeSpentSeconds: timeSpent,
    });

    // 2. Cập nhật skill summary trong user_practice_profiles
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    const existingPron = (profile?.skills as any)?.pronunciation || {};
    const currentAttempts = existingPron.total_attempts || 0;
    const currentCorrect = existingPron.total_correct || 0;
    const totalAttempts = currentAttempts + data.attempts;
    const totalCorrect = currentCorrect + data.correct;
    const accuracyRate = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
    const totalTime = (existingPron.total_time_spent_seconds || 0) + timeSpent;

    const updateFields: Record<string, any> = {
      'skills.pronunciation.total_attempts': totalAttempts,
      'skills.pronunciation.total_correct': totalCorrect,
      'skills.pronunciation.accuracy_rate': accuracyRate,
      'skills.pronunciation.total_time_spent_seconds': totalTime,
      'skills.pronunciation.last_practiced_at': new Date(),
      last_practice_at: new Date(),
    };

    if (data.phonemesPracticed !== undefined) {
      updateFields['skills.pronunciation.phonemes_practiced_count'] = data.phonemesPracticed;
    }
    if (data.phonemesMastered !== undefined) {
      updateFields['skills.pronunciation.phonemes_mastered_count'] = data.phonemesMastered;
    }

    await this.profileModel.updateOne(
      { user_id: userId },
      { $set: updateFields },
      { upsert: true },
    );

    // 3. Cập nhật so sánh tuần (Weekly Comparison)
    await this.checkAndUpdateWeeklyComparison(userId);
  }

  /**
   * Cập nhật reading stats
   */
  async updateReadingStats(userId: string, data: {
    questionsAttempted: number;
    questionsCorrect: number;
    scorePercent: number;
    cefrLevel?: string;
    passageType?: string;
    skillScores?: Record<string, { correct: number; total: number }>;
  }, session?: ClientSession): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    // 1. Update daily stats
    await this.dailyService.upsert({
      userId,
      skill: 'reading',
      date: today,
      passagesCompleted: 1,
      questionsAttempted: data.questionsAttempted,
      questionsCorrect: data.questionsCorrect,
      avgScorePercent: data.scorePercent,
    }, session);

    // 2. Update skill summary in profile
    await this.updateReadingSkillSummary(userId, data, session);

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: { last_practice_at: new Date() },
      },
      { upsert: true, session },
    );
  }

  /**
   * Cập nhật listening stats
   */
  async updateListeningStats(userId: string, data: {
    questionsAttempted: number;
    questionsCorrect: number;
    scorePercent: number;
    timeSpentSeconds: number;
    cefrLevel?: string;
    part?: string;
  }): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    // 1. Update daily stats
    await this.dailyService.upsert({
      userId,
      skill: 'listening',
      date: today,
      passagesCompleted: 1,
      questionsAttempted: data.questionsAttempted,
      questionsCorrect: data.questionsCorrect,
      avgScorePercent: data.scorePercent,
      timeSpentSeconds: data.timeSpentSeconds,
    });

    // 2. Update skill summary in profile
    await this.updateListeningSkillSummary(userId, data);

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: { last_practice_at: new Date() },
      },
      { upsert: true },
    );
  }

  // ==========================================================================
  // SKILL SUMMARY UPDATES (PRIVATE)
  // ==========================================================================

  private async updateWritingSkillSummary(userId: string, scores: WritingScores): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    const existing = (profile?.skills?.writing || {}) as WritingSkillSummary;
    const total = (existing.total_submissions || 0) + 1;
    const previousGraded = existing.graded_submissions ?? existing.total_submissions ?? 0;

    // Weighted average for all metrics
    const weightedAvg = (existing: number, existingTotal: number, newValue: number) => {
      if (existingTotal === 0) return newValue;
      return Math.round(((existing * previousGraded + newValue) / (previousGraded + 1)) * 10) / 10;
    };

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          'skills.writing': {
            total_submissions: total,
            graded_submissions: previousGraded + 1,
            avg_overall_score: weightedAvg(existing.avg_overall_score || 0, existing.total_submissions || 0, scores.overall_score),
            avg_task_achievement_score: weightedAvg(
              existing.avg_task_achievement_score || 0,
              existing.total_submissions || 0,
              scores.task_achievement_score ?? scores.overall_score,
            ),
            avg_coherence_score: weightedAvg(
              existing.avg_coherence_score || 0,
              existing.total_submissions || 0,
              scores.coherence_score ?? scores.overall_score,
            ),
            avg_lexical_resource_score: weightedAvg(
              existing.avg_lexical_resource_score || 0,
              existing.total_submissions || 0,
              scores.lexical_resource_score ?? scores.overall_score,
            ),
            avg_grammatical_accuracy_score: weightedAvg(
              existing.avg_grammatical_accuracy_score || 0,
              existing.total_submissions || 0,
              scores.grammatical_accuracy_score ?? scores.overall_score,
            ),
            avg_naturalness_score: weightedAvg(
              existing.avg_naturalness_score || 0,
              existing.total_submissions || 0,
              scores.naturalness_score ?? scores.overall_score,
            ),
            avg_register_score: weightedAvg(
              existing.avg_register_score || 0,
              existing.total_submissions || 0,
              scores.register_score ?? scores.overall_score,
            ),
            recent_overall_scores: [...(Array.isArray(existing.recent_overall_scores) ? existing.recent_overall_scores : []), scores.overall_score].slice(-10),
            last_practiced_at: new Date(),
          },
        },
      },
      { upsert: true },
    );
  }

  private async updateSpeakingSkillSummary(userId: string, scores: SpeakingScores): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    const existing = (profile?.skills?.speaking || {}) as SpeakingSkillSummary;
    const total = (existing.total_submissions || 0) + 1;

    const weightedAvg = (existing: number, existingTotal: number, newValue: number) => {
      if (existingTotal === 0) return newValue;
      return Math.round(((existing * existingTotal + newValue) / total) * 10) / 10;
    };

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          'skills.speaking': {
            total_submissions: total,
            avg_overall_score: weightedAvg(existing.avg_overall_score || 0, existing.total_submissions || 0, scores.overall_score),
            avg_pronunciation_score: weightedAvg(
              existing.avg_pronunciation_score || 0,
              existing.total_submissions || 0,
              scores.pronunciation_score,
            ),
            avg_fluency_score: weightedAvg(
              existing.avg_fluency_score || 0,
              existing.total_submissions || 0,
              scores.fluency_score,
            ),
            avg_grammar_score: weightedAvg(
              existing.avg_grammar_score || 0,
              existing.total_submissions || 0,
              scores.grammar_score,
            ),
            avg_vocabulary_score: weightedAvg(
              existing.avg_vocabulary_score || 0,
              existing.total_submissions || 0,
              scores.vocabulary_score ?? scores.overall_score,
            ),
            avg_coherence_score: weightedAvg(
              existing.avg_coherence_score || 0,
              existing.total_submissions || 0,
              scores.coherence_score ?? scores.overall_score,
            ),
            avg_content_score: weightedAvg(
              existing.avg_content_score || 0,
              existing.total_submissions || 0,
              scores.content_score ?? scores.overall_score,
            ),
            recent_overall_scores: [...(Array.isArray(existing.recent_overall_scores) ? existing.recent_overall_scores : []), scores.overall_score].slice(-10),
            last_practiced_at: new Date(),
          },
        },
      },
      { upsert: true },
    );
  }

  private async updateReadingSkillSummary(userId: string, data: {
    questionsAttempted: number;
    questionsCorrect: number;
    scorePercent: number;
    cefrLevel?: string;
    passageType?: string;
    skillScores?: Record<string, { correct: number; total: number }>;
  }, session?: ClientSession): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).session(session || null).lean();
    const existing = (profile?.skills?.reading || {}) as ReadingSkillSummary;
    const totalQuestionsAttempted = (existing.total_attempts || 0) + (data.questionsAttempted || 1);
    const totalCorrect = (existing.total_correct || 0) + data.questionsCorrect;
    const passagesCompleted = ((existing as any).passages_completed || 0) + 1;

    const updateFields: Record<string, any> = {
      'skills.reading.total_attempts': totalQuestionsAttempted,
      'skills.reading.total_correct': totalCorrect,
      'skills.reading.passages_completed': passagesCompleted,
      'skills.reading.accuracy_rate': totalQuestionsAttempted > 0 ? Math.round((totalCorrect / totalQuestionsAttempted) * 100) : 0,
      'skills.reading.avg_score_percent': Math.round(
        ((existing.avg_score_percent || 0) * ((existing as any).passages_completed || 1) + data.scorePercent) / passagesCompleted * 10
      ) / 10,
      'skills.reading.last_practiced_at': new Date(),
    };

    if (data.cefrLevel) {
      const existingLevel = (existing.by_level || {})[data.cefrLevel] || { total: 0, correct: 0, accuracy: 0 };
      const qAtt = Math.max(data.questionsAttempted || 0, data.questionsCorrect || 0, 1);
      const newLevelTotal = (existingLevel.total || 0) + qAtt;
      const newLevelCorrect = (existingLevel.correct || 0) + (data.questionsCorrect || 0);
      const safeTotal = Math.max(newLevelTotal, newLevelCorrect);
      updateFields[`skills.reading.by_level.${data.cefrLevel}`] = {
        total: safeTotal,
        correct: newLevelCorrect,
        accuracy: safeTotal > 0 ? Math.min(100, Math.round((newLevelCorrect / safeTotal) * 100)) : 0,
      };
    }

    if (data.passageType) {
      const existingType = (existing.by_passage_type || {})[data.passageType] || { total: 0, correct: 0, accuracy: 0 };
      const qAtt = Math.max(data.questionsAttempted || 0, data.questionsCorrect || 0, 1);
      const newTypeTotal = (existingType.total || 0) + qAtt;
      const newTypeCorrect = (existingType.correct || 0) + (data.questionsCorrect || 0);
      const safeTotal = Math.max(newTypeTotal, newTypeCorrect);
      updateFields[`skills.reading.by_passage_type.${data.passageType}`] = {
        total: safeTotal,
        correct: newTypeCorrect,
        accuracy: safeTotal > 0 ? Math.min(100, Math.round((newTypeCorrect / safeTotal) * 100)) : 0,
      };
    }

    if (data.skillScores) {
      const existingSkill = existing.by_skill || {};
      for (const [sk, sc] of Object.entries(data.skillScores)) {
        if (sc && typeof sc === 'object') {
          const key = sk.toLowerCase();
          const cur = (existingSkill as any)[key] || { total: 0, correct: 0, accuracy: 0 };
          const newTot = (cur.total || 0) + (sc.total || 0);
          const newCor = (cur.correct || 0) + (sc.correct || 0);
          updateFields[`skills.reading.by_skill.${key}`] = {
            total: newTot,
            correct: newCor,
            accuracy: newTot > 0 ? Math.round((newCor / newTot) * 100) : 0,
          };
        }
      }
    }

    await this.profileModel.updateOne({ user_id: userId }, { $set: updateFields }, { upsert: true, session });
  }

  private async updateListeningSkillSummary(userId: string, data: {
    questionsAttempted: number;
    questionsCorrect: number;
    scorePercent: number;
    timeSpentSeconds: number;
    cefrLevel?: string;
    part?: string;
  }): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    const existing = (profile?.skills?.listening || {}) as ListeningSkillSummary;
    const totalQuestionsAttempted = (existing.total_attempts || 0) + (data.questionsAttempted || 1);
    const totalCorrect = (existing.total_correct || 0) + data.questionsCorrect;
    const totalTime = (existing.total_time_spent_seconds || 0) + data.timeSpentSeconds;
    const exercisesCompleted = ((existing as any).exercises_completed || 0) + 1;

    const updateFields: Record<string, any> = {
      'skills.listening.total_attempts': totalQuestionsAttempted,
      'skills.listening.total_correct': totalCorrect,
      'skills.listening.exercises_completed': exercisesCompleted,
      'skills.listening.accuracy_rate': totalQuestionsAttempted > 0 ? Math.round((totalCorrect / totalQuestionsAttempted) * 100) : 0,
      'skills.listening.avg_score_percent': Math.round(
        ((existing.avg_score_percent || 0) * ((existing as any).exercises_completed || 1) + data.scorePercent) / exercisesCompleted * 10
      ) / 10,
      'skills.listening.total_time_spent_seconds': totalTime,
      'skills.listening.avg_time_per_exercise_seconds': Math.round(totalTime / exercisesCompleted),
      'skills.listening.last_practiced_at': new Date(),
    };

    if (data.cefrLevel) {
      const existingLevel = (existing.by_level || {})[data.cefrLevel] || { total: 0, correct: 0, accuracy: 0 };
      const newLevelTotal = existingLevel.total + (data.questionsAttempted || 1);
      const newLevelCorrect = existingLevel.correct + data.questionsCorrect;
      updateFields[`skills.listening.by_level.${data.cefrLevel}`] = {
        total: newLevelTotal,
        correct: newLevelCorrect,
        accuracy: newLevelTotal > 0 ? Math.round((newLevelCorrect / newLevelTotal) * 100) : 0,
      };
    }

    if (data.part) {
      let normalizedPart = data.part;
      if (normalizedPart === 'PICTURE_DESCRIPTION' || normalizedPart === 'PART_1') normalizedPart = 'PART1';
      else if (normalizedPart === 'QUESTION_RESPONSE' || normalizedPart === 'PART_2') normalizedPart = 'PART2';
      else if (normalizedPart === 'SHORT_CONVERSATION' || normalizedPart === 'CONVERSATIONS' || normalizedPart === 'PART_3') normalizedPart = 'PART3';
      else if (normalizedPart === 'SHORT_TALK' || normalizedPart === 'TALKS' || normalizedPart === 'PART_4') normalizedPart = 'PART4';

      const existingPart = (existing.by_part || {})[normalizedPart] || { total: 0, correct: 0, accuracy: 0 };
      const newPartTotal = existingPart.total + (data.questionsAttempted || 1);
      const newPartCorrect = existingPart.correct + data.questionsCorrect;
      updateFields[`skills.listening.by_part.${normalizedPart}`] = {
        total: newPartTotal,
        correct: newPartCorrect,
        accuracy: newPartTotal > 0 ? Math.round((newPartCorrect / newPartTotal) * 100) : 0,
      };
    }

    await this.profileModel.updateOne({ user_id: userId }, { $set: updateFields }, { upsert: true });
  }

  // ==========================================================================
  // RECOMMENDATIONS
  // ==========================================================================

  /**
   * Gợi ý bài tập theo topic_tags
   */
  async recommendByTopic(userId: string, topicTags: string[], limit = 10): Promise<RecommendationItem[]> {
    if (!topicTags || topicTags.length === 0) return [];

    const questions = await this.questionModel
      .find({
        status: 'PUBLISHED',
        $or: [
          { topic_tags: { $in: topicTags } },
          { 'question_data.topic_tags': { $in: topicTags } },
        ],
      })
      .limit(50)
      .lean();

    if (questions.length === 0) return [];

    const sevenDaysAgo = subDays(new Date(), 7);
    const recentAttempts = await this.attemptModel
      .find({ user_id: userId, created_at: { $gte: sevenDaysAgo } })
      .select('question_id is_correct')
      .lean();

    const recentCorrectIds = new Set(
      recentAttempts.filter((a) => a.is_correct).map((a) => a.question_id.toString()),
    );
    const allAttemptedIds = new Set(recentAttempts.map((a) => a.question_id.toString()));

    return questions
      .filter((q) => !recentCorrectIds.has((q as any)._id.toString()))
      .map((q) => ({
        _id: (q as any)._id?.toString() || '',
        domain: (q as any).domain || '',
        question_text: (q as any).question_text_en || (q as any).question_text_vi || '',
        topic_tags: (q as any).topic_tags || [],
        cefr_level: (q as any).cefr_level,
        priority: allAttemptedIds.has((q as any)._id?.toString()) ? 60 : 80,
        source: 'topic' as const,
      }))
      .slice(0, limit);
  }

  /**
   * Gợi ý bài tập theo weaknesses
   */
  async recommendByWeakness(userId: string, limit = 10): Promise<RecommendationItem[]> {
    const topWeaknesses = await this.weaknessService.getTopWeaknesses(userId, 5);
    const recommendations: RecommendationItem[] = [];

    for (const weakness of topWeaknesses) {
      let questions;

      if (weakness.weakness_type === 'grammar') {
        questions = await this.questionModel
          .find({
            status: 'PUBLISHED',
            grammar_knowledge_id: weakness.target_id,
          })
          .limit(5)
          .lean();
      } else {
        questions = await this.questionModel
          .find({
            status: 'PUBLISHED',
            context_id: weakness.target_id,
          })
          .limit(5)
          .lean();
      }

      for (const q of questions) {
        recommendations.push({
          _id: (q as any)._id?.toString() || '',
          domain: (q as any).domain || '',
          question_text: (q as any).question_text_en || (q as any).question_text_vi || '',
          topic_tags: (q as any).topic_tags || [],
          cefr_level: (q as any).cefr_level,
          priority: weakness.priority || 50,
          source: 'weakness' as const,
          weakness_topic: weakness.topic_name,
        });
      }
    }

    const uniqueMap = new Map<string, RecommendationItem>();
    for (const rec of recommendations) {
      if (!uniqueMap.has(rec._id)) {
        uniqueMap.set(rec._id, rec);
      }
    }

    return Array.from(uniqueMap.values()).slice(0, limit);
  }

  /**
   * Gợi ý bài luyện tập thích ứng đa kỹ năng dựa trên canonical metrics + điểm yếu thực tế
   */
  async getAdaptiveRecommendations(userId: string, limit = 8) {
    const safeLimit = Math.max(1, Math.min(20, Number(limit) || 8));
    const [snapshot, questionRecommendations] = await Promise.all([
      this.metrics.read(userId, '30d'),
      this.recommendByWeakness(userId, safeLimit).catch(() => []),
    ]);

    const candidates = [
      ...(Array.isArray(snapshot?.weaknesses) ? snapshot.weaknesses : []),
      ...(Array.isArray(snapshot?.topic_weaknesses) ? snapshot.topic_weaknesses : []),
    ];

    const seen = new Set<string>();
    const actionItems: Array<{
      id: string;
      skill: string;
      topic_name: string;
      accuracy: number;
      total_attempts: number;
      is_rubric: boolean;
      priority: number;
      reason: string;
      action_url: string;
    }> = [];

    for (const w of candidates) {
      const skill = String(w.weakness_type === 'grammar' ? 'grammar' : w.skill || w.domain || 'general').toLowerCase();
      const rawTargetId = String(w.target_id || w.dimension_id || '').trim();
      const dedupeKey = `${skill}:${rawTargetId.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const topic = sanitizeAndTranslateTopic(w.topic_name || w.dimension_name, rawTargetId, skill);
      const isRubric = Boolean(w.is_rubric || skill === 'writing' || skill === 'speaking');
      const acc = Math.round(Number(w.accuracy_rate ?? w.accuracy ?? 0));
      const total = Number(w.total_attempts ?? w.questions ?? 0);

      let actionUrl = '/practice';
      if (skill === 'pronunciation') {
        const cleanSym = rawTargetId.replace(/^\/+|\/+$/g, '').trim();
        actionUrl = cleanSym && cleanSym !== 'general' && cleanSym.length <= 12
          ? `/ipa?phoneme=${encodeURIComponent(cleanSym)}&action=practice`
          : '/ipa';
      } else if (skill === 'grammar') {
        actionUrl = w.weakness_type === 'context' && rawTargetId
          ? `/grammar?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
          : rawTargetId && rawTargetId !== 'general'
            ? `/grammar?grammar_knowledge_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
            : '/grammar';
      } else if (skill === 'listening') {
        const upper = rawTargetId.toUpperCase().replace(/[\s-]+/g, '_');
        if (w.weakness_type === 'context' && rawTargetId) {
          actionUrl = `/listening?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`;
        } else if (upper.includes('DICTATION') || w.is_dictation) {
          actionUrl = '/listening?tab=DICTATION';
        } else {
          const partMatch = /^(?:LISTENING_)?PART_?([1-4])$/.exec(upper);
          actionUrl = partMatch ? `/listening?tab=PART_${partMatch[1]}` : '/listening';
        }
      } else if (skill === 'reading') {
        actionUrl = w.weakness_type === 'context' && rawTargetId
          ? `/reading?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
          : rawTargetId && rawTargetId !== 'general'
            ? `/reading?exercise_type=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
            : '/reading';
      } else if (skill === 'writing' || skill === 'speaking') {
        actionUrl = w.weakness_type === 'context' && rawTargetId
          ? `/${skill}?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
          : `/${skill}`;
      } else if (skill === 'vocabulary') {
        actionUrl = '/vocabulary/learn/wrong-words';
      }

      const priority = Math.round(Math.max(10, (100 - acc) * Math.min(total / (isRubric ? 2 : 5), 1)));
      const reason = isRubric
        ? `Điểm tiêu chí hiện tại ${acc}/100 (${total} lượt chấm) — cần luyện cải thiện.`
        : `Tỷ lệ đúng ${acc}% (${total} lượt làm) — nên ôn lại để đạt chuẩn ≥80%.`;

      actionItems.push({
        id: `${w.weakness_type || 'skill'}:${dedupeKey}`,
        skill,
        topic_name: topic,
        accuracy: acc,
        total_attempts: total,
        is_rubric: isRubric,
        priority,
        reason,
        action_url: actionUrl,
      });
    }

    actionItems.sort((a, b) => b.priority - a.priority);

    return {
      user_id: userId,
      generated_at: new Date().toISOString(),
      recommended_actions: actionItems.slice(0, safeLimit),
      recommended_questions: questionRecommendations,
    };
  }

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  /**
   * Lấy dashboard data cho user kèm phân tích tăng trưởng toàn diện (growth_analytics & advanced insights)
   */
  private async buildDashboard(userId: string, period = '7d', forceAnalyze = false) {
    const snapshot = await this.metrics.read(userId, period);
    const dashboard = this.metrics.dashboard(snapshot);
    const candidates = [...snapshot.weaknesses, ...snapshot.topic_weaknesses];
    const { enrichedWeaknesses, aiDailySummary } = await this.generateDiagnosticInsights(userId, candidates,
      dashboard.growth_analytics.advanced_insights.confidence_accuracy.blind_spots_count, period,
      { ...snapshot.range, observations: dashboard.growth_analytics.activity_overview.this_week_questions }, forceAnalyze);
    const insights = new Map(enrichedWeaknesses.filter(w => w.diagnosis_source === 'AI')
      .map(w => [`${w.skill}:${w.target_id}`,w] as [string,any]));
    const weaknesses = dashboard.analytics.weaknesses.map(w => {
      const shared = insights.get(`${w.skill}:${w.dimension_id}`);
      return shared ? {...w, ai_insights:{root_cause:shared.root_cause,exam_trap:shared.exam_trap,
        context_hint:shared.context_hint,suggested_fix:shared.next_morning_step}} : w;
    });
    return { ...dashboard, analytics:{...dashboard.analytics,weaknesses}, top_weaknesses: enrichedWeaknesses, ai_daily_summary: aiDailySummary };
  }
  async getDashboard(userId: string, period = '7d') {
    return this.buildDashboard(userId, period, false);
  }
  async triggerDashboardDiagnosis(userId: string, period = '7d') {
    return this.buildDashboard(userId, period, true);
  }
  getAnalysisStatus(userId: string, period = '7d') {
    return this.dashboardDiagnosis.status(userId,period);
  }
  async getCanonicalDailyStats(userId: string, days = 30, skill?: string) {
    if (!Number.isInteger(days) || days < 1 || days > 3660) throw new BadRequestException('Số ngày thống kê không hợp lệ');
    const period = days <= 7 ? '7d' : days <= 30 ? '30d' : days <= 90 ? '90d' : 'all';
    const snapshot = await this.metrics.read(userId,period);
    if (skill && !snapshot.skills[skill]) throw new BadRequestException('Kỹ năng thống kê không hợp lệ');
    const endDay = practiceDayStart(practiceDay(snapshot.as_of));
    const start = new Date(endDay.getTime()-(days-1)*86400000).toISOString();
    return snapshot.days.filter(d => practiceDayStart(d.date).toISOString() >= start).flatMap(d =>
      Object.entries<any>(d.by_skill).filter(([s]) => !skill || s === skill).map(([s,row]) => ({
        user_id:userId,date:d.date,skill:s,attempts:row.questions,correct:row.correct,
        questions_attempted:row.questions,questions_correct:row.correct,submissions:row.submissions,graded_submissions:row.graded,
        avg_overall_score:row.graded ? row.score_sum/row.graded : null,time_spent_seconds:Math.round(row.seconds),
        passages_completed:row.activities,dictation_words:row.words,dictation_correct:row.words_correct,
        source:snapshot.data_quality.source,as_of:snapshot.as_of,
      }))).sort((a,b) => b.date.localeCompare(a.date));
  }
  async getCanonicalWeaknesses(userId: string, limit = 10, period = '7d') {
    const snapshot = await this.metrics.read(userId,period);
    return [...snapshot.weaknesses.filter(w => w.skill === 'grammar'),...snapshot.topic_weaknesses]
      .sort((a,b) => b.weakness_score-a.weakness_score).slice(0,Number.isFinite(limit) ? Math.min(50,Math.max(1,limit)) : 10);
  }

  async getDayDetail(userId: string, date: string): Promise<any> {
    const start = practiceDayStart(date);
    const end = new Date(Math.min(start.getTime() + 86400000 - 1, Date.now()));
    const snapshot = await this.metrics.read(userId, '7d', end);
    return this.metrics.dayView(snapshot, date);
  }

  private normalizeDomain(domain: string): string {
    if (!domain) return 'grammar';
    const lower = domain.toLowerCase();
    if (lower === 'pronunciation' || lower === 'ipa') return 'pronunciation';
    return lower;
  }

  async updateGrammarAttempt(userId: string, attempt: PracticeAttempt, session: ClientSession): Promise<void> {
    const snapshot = attempt.classification_snapshot as any;
    await this.incrementSkillStats(userId, 'grammar', { attempts: 1, correct: attempt.is_correct ? 1 : 0, cefrLevel: snapshot?.cefr_level, exerciseType: snapshot?.exercise_type, grammarKnowledgeId: snapshot?.grammar_knowledge_id }, session);
    await this.dailyService.upsert({ userId, skill: 'grammar', attempts: 1, correct: attempt.is_correct ? 1 : 0, questionsAttempted: 1, questionsCorrect: attempt.is_correct ? 1 : 0, avgScorePercent: attempt.is_correct ? 100 : 0, timeSpentSeconds: attempt.time_spent_seconds || 0 }, session);
  }

  private async incrementSkillStats(
    userId: string,
    domain: string,
    data: {
      attempts: number;
      correct: number;
      cefrLevel?: string;
      exerciseType?: string;
      grammarKnowledgeId?: string;
    },
    session?: ClientSession,
  ): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).session(session || null).lean();
    const existingSkill = (profile?.skills as any)?.[domain];

    const currentAttempts = existingSkill?.total_attempts || 0;
    const currentCorrect = existingSkill?.total_correct || 0;
    const totalAttempts = currentAttempts + data.attempts;
    const totalCorrect = currentCorrect + data.correct;

    const accuracyRate = totalAttempts > 0
      ? Math.round((totalCorrect / totalAttempts) * 100)
      : 0;

    const updateFields: Record<string, any> = {
      [`skills.${domain}.total_attempts`]: totalAttempts,
      [`skills.${domain}.total_correct`]: totalCorrect,
      [`skills.${domain}.accuracy_rate`]: accuracyRate,
      [`skills.${domain}.last_practiced_at`]: new Date(),
    };

    if (data.cefrLevel) {
      const existingLevel = ((existingSkill?.by_level || {})[data.cefrLevel] as any) || { total: 0, correct: 0 };
      updateFields[`skills.${domain}.by_level.${data.cefrLevel}`] = {
        total: existingLevel.total + data.attempts,
        correct: existingLevel.correct + data.correct,
      };
    }

    if (data.exerciseType) {
      const typeKey = domain === 'listening' ? 'by_part' : (domain === 'reading' ? 'by_passage_type' : 'by_type');
      const existingType = ((existingSkill?.[typeKey] || {})[data.exerciseType] as any) || { total: 0, correct: 0 };
      updateFields[`skills.${domain}.${typeKey}.${data.exerciseType}`] = {
        total: existingType.total + data.attempts,
        correct: existingType.correct + data.correct,
      };
    }

    if (domain === 'grammar' && data.grammarKnowledgeId) {
      const existingTopic = ((existingSkill?.by_topic || {})[data.grammarKnowledgeId] as any) || { total: 0, correct: 0 };
      updateFields[`skills.grammar.by_topic.${data.grammarKnowledgeId}`] = {
        total: existingTopic.total + data.attempts,
        correct: existingTopic.correct + data.correct,
        topic_name: existingTopic.topic_name || '',
      };
    }

    await this.profileModel.updateOne(
      { user_id: userId },
      { $set: updateFields },
      { upsert: true, session },
    );
  }

  /**
   * Check và update weekly comparison
   */
  private async checkAndUpdateWeeklyComparison(userId: string): Promise<void> {
    const today = new Date();
    const thisWeekStart = startOfWeek(today, { weekStartsOn: 1 });
    const thisWeekEnd = endOfWeek(today, { weekStartsOn: 1 });
    const lastWeekStart = subDays(thisWeekStart, 7);
    const lastWeekEnd = subDays(thisWeekEnd, 7);

    const thisWeekStats = await this.dailyService.aggregateStats(
      userId,
      'grammar',
      thisWeekStart.toISOString().split('T')[0],
      thisWeekEnd.toISOString().split('T')[0],
    );

    const lastWeekStats = await this.dailyService.aggregateStats(
      userId,
      'grammar',
      lastWeekStart.toISOString().split('T')[0],
      lastWeekEnd.toISOString().split('T')[0],
    );

    const thisWeekPron = await this.dailyService.aggregateStats(
      userId,
      'pronunciation',
      thisWeekStart.toISOString().split('T')[0],
      thisWeekEnd.toISOString().split('T')[0],
    );

    const lastWeekPron = await this.dailyService.aggregateStats(
      userId,
      'pronunciation',
      lastWeekStart.toISOString().split('T')[0],
      lastWeekEnd.toISOString().split('T')[0],
    );

    const calculateImprovement = (thisWeek: any, lastWeek: any) => {
      if (!lastWeek || lastWeek.totalAttempts === 0) return 0;
      const thisAccuracy = thisWeek?.totalAttempts > 0
        ? Math.round((thisWeek.totalCorrect / thisWeek.totalAttempts) * 100)
        : 0;
      const lastAccuracy = lastWeek.totalAttempts > 0
        ? Math.round((lastWeek.totalCorrect / lastWeek.totalAttempts) * 100)
        : 0;
      return thisAccuracy - lastAccuracy;
    };

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          weekly_comparison: {
            this_week: {
              grammar: {
                attempts: thisWeekStats?.totalAttempts || 0,
                correct: thisWeekStats?.totalCorrect || 0,
                accuracy: thisWeekStats?.totalAttempts > 0
                  ? Math.round((thisWeekStats.totalCorrect / thisWeekStats.totalAttempts) * 100)
                  : 0,
              },
              reading: { attempts: 0, correct: 0, accuracy: 0 },
              listening: { attempts: 0, correct: 0, accuracy: 0 },
              writing: { submissions: 0, avg_score: 0 },
              speaking: { submissions: 0, avg_score: 0 },
              vocabulary: { reviewed: 0, accuracy: 0 },
              pronunciation: {
                attempts: thisWeekPron?.totalAttempts || 0,
                correct: thisWeekPron?.totalCorrect || 0,
                accuracy: thisWeekPron?.totalAttempts > 0
                  ? Math.round((thisWeekPron.totalCorrect / thisWeekPron.totalAttempts) * 100)
                  : 0,
              },
            },
            last_week: {
              grammar: {
                attempts: lastWeekStats?.totalAttempts || 0,
                correct: lastWeekStats?.totalCorrect || 0,
                accuracy: lastWeekStats?.totalAttempts > 0
                  ? Math.round((lastWeekStats.totalCorrect / lastWeekStats.totalAttempts) * 100)
                  : 0,
              },
              reading: { attempts: 0, correct: 0, accuracy: 0 },
              listening: { attempts: 0, correct: 0, accuracy: 0 },
              writing: { submissions: 0, avg_score: 0 },
              speaking: { submissions: 0, avg_score: 0 },
              vocabulary: { reviewed: 0, accuracy: 0 },
              pronunciation: {
                attempts: lastWeekPron?.totalAttempts || 0,
                correct: lastWeekPron?.totalCorrect || 0,
                accuracy: lastWeekPron?.totalAttempts > 0
                  ? Math.round((lastWeekPron.totalCorrect / lastWeekPron.totalAttempts) * 100)
                  : 0,
              },
            },
            grammar_improvement: calculateImprovement(thisWeekStats, lastWeekStats),
            reading_improvement: 0,
            listening_improvement: 0,
            writing_improvement: 0,
            speaking_improvement: 0,
            vocabulary_improvement: 0,
            pronunciation_improvement: calculateImprovement(thisWeekPron, lastWeekPron),
          },
        },
      },
    );
  }

  private selectBalancedTopWeaknesses(scored: any[], maxItems = 6): any[] {
    const seenTopic = new Set<string>();
    const deduped = scored.filter((item) => {
      if (seenTopic.has(item.topic_id)) return false;
      seenTopic.add(item.topic_id);
      return true;
    });
    const picked: any[] = [];
    const pickedIds = new Set<string>();
    const seenSkills = new Set<string>();
    // First pass: guarantee up to 1 top weakness per distinct practiced skill (Reading, Listening, Writing, Speaking, Grammar, Pronunciation)
    for (const item of deduped) {
      const s = String(item.skill || '').toLowerCase();
      if (!s || seenSkills.has(s)) continue;
      seenSkills.add(s);
      picked.push(item);
      pickedIds.add(item.topic_id);
      if (picked.length >= maxItems) return picked;
    }
    // Second pass: fill remaining slots with highest overall severity items
    for (const item of deduped) {
      if (pickedIds.has(item.topic_id)) continue;
      picked.push(item);
      pickedIds.add(item.topic_id);
      if (picked.length >= maxItems) break;
    }
    return picked;
  }

  private async generateDiagnosticInsights(userId: string, topWeaknesses: any[], blindSpotsCount: number, period = '7d', range?: { start: string; end: string; timezone: string; observations?: number }, forceNow = false) {
    const scored = (topWeaknesses || []).map(w => {
      const total = Math.max(0, Number(w.total_attempts) || 0);
      const mistakes = Math.max(0, Number(w.total_mistakes) || 0);
      const isRubric = Boolean(w.is_rubric || ['writing', 'speaking'].includes(String(w.skill || '').toLowerCase()));
      const last5: boolean[] = w.history_version === 2 ? (w.last_5_attempts || []).filter(v => typeof v === 'boolean') : [];
      const recentFailures = last5.slice(-2).filter(v => !v).length;
      const errorRate = isRubric
        ? Math.max(0, Math.min(1, (100 - Number(w.avg_score ?? w.accuracy_rate ?? 0)) / 100))
        : (total ? Math.min(mistakes / total, 1) : 0);
      // A few errors in a large sample are not automatically critical.
      const statisticsVerified = w.stats_version === 2;
      const critical = statisticsVerified && (
        (isRubric && total >= 1 && errorRate >= 0.4) ||
        (total >= 5 && last5.length >= 3 && mistakes >= 3 && errorRate >= 0.4 && recentFailures === 2)
      );
      const blindSpot = !critical && total >= 5 && last5.length >= 2 && recentFailures === 2;
      const severity = critical ? 'CRITICAL' : blindSpot ? 'BLIND_SPOT' : 'MODERATE';
      const score = Math.round((statisticsVerified ? errorRate * 50 * Math.min(total / (isRubric ? 2 : 5), 1) : 0) + recentFailures * 10 + Math.min(mistakes, 10));
      const domain = String((w.weakness_type === 'grammar' ? 'grammar' : w.skill || w.domain || '')).toLowerCase();
      const skill = domain || 'context';
      const topic = sanitizeAndTranslateTopic(w.topic_name, w.target_id, domain || '');
      const recovered = last5.length >= 3 && last5.slice(-3).every(Boolean);
      const recurring = last5.length >= 2 && recentFailures === 2;
      const rawTargetId = String(w.target_id || '').trim();
      const buildTargetedActionUrl = (): string => {
        if (skill === 'pronunciation') {
          const cleanSym = rawTargetId.replace(/^\/+|\/+$/g, '').trim();
          return cleanSym && cleanSym !== 'general' && cleanSym.length <= 12
            ? `/ipa?phoneme=${encodeURIComponent(cleanSym)}&action=practice`
            : '/ipa';
        }
        if (skill === 'grammar') {
          if (w.weakness_type === 'context' && rawTargetId) {
            return `/grammar?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`;
          }
          return rawTargetId && rawTargetId !== 'general'
            ? `/grammar?grammar_knowledge_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
            : '/grammar';
        }
        if (skill === 'listening') {
          if (w.weakness_type === 'context' && rawTargetId) {
            return `/listening?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`;
          }
          const upper = rawTargetId.toUpperCase().replace(/[\s-]+/g, '_');
          if (upper.includes('DICTATION') || w.is_dictation) return '/listening?tab=DICTATION';
          const partMatch = /^(?:LISTENING_)?PART_?([1-4])$/.exec(upper);
          if (partMatch) return `/listening?tab=PART_${partMatch[1]}`;
          const aliasMap: Record<string, string> = {
            PICTURE_DESCRIPTION: 'PART_1',
            QUESTION_RESPONSE: 'PART_2',
            SHORT_CONVERSATION: 'PART_3',
            CONVERSATION: 'PART_3',
            CONVERSATIONS: 'PART_3',
            SHORT_TALK: 'PART_4',
            TALKS: 'PART_4',
          };
          if (aliasMap[upper]) return `/listening?tab=${aliasMap[upper]}`;
          return '/listening';
        }
        if (skill === 'reading') {
          if (w.weakness_type === 'context' && rawTargetId) {
            return `/reading?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`;
          }
          return rawTargetId && rawTargetId !== 'general'
            ? `/reading?exercise_type=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`
            : '/reading';
        }
        if (skill === 'writing' || skill === 'speaking') {
          if (w.weakness_type === 'context' && rawTargetId) {
            return `/${skill}?context_id=${encodeURIComponent(rawTargetId)}&topic_name=${encodeURIComponent(topic)}`;
          }
          return `/${skill}`;
        }
        if (skill === 'vocabulary') {
          return '/vocabulary/learn/wrong-words';
        }
        return domain && domain !== 'mixed'
          ? `/practice?domain=${encodeURIComponent(domain)}&topic=${encodeURIComponent(topic)}`
          : '/practice';
      };
      const actionUrl = buildTargetedActionUrl();
      return { ...w, topic_id: `${w.weakness_type}:${skill}:${w.target_id}`, topic_name: topic, display_topic: topic,
        skill, is_rubric: isRubric, statistics_verified: statisticsVerified, severity_score: score, severity_level: severity,
        severity_label: critical ? '🔴 Cần ưu tiên ôn tập' : blindSpot ? '🟠 Sai lặp lại gần đây' : total < 5 && !isRubric ? '📊 Cần thêm lượt làm' : '🟡 Cần củng cố',
        evidence_reliability: total >= 10 ? 'HIGH' : total >= 5 ? 'MEDIUM' : 'LOW',
        evidence_label: statisticsVerified ? `${total} lượt theo dõi — chưa phải độ tin cậy AI` : 'Số liệu lịch sử cần xác minh từ bài làm gốc',
        recovery_status: { status: recovered ? 'RECOVERING' : recurring ? 'RECURRENT' : last5.length >= 3 ? 'FLUCTUATING' : 'NEW',
          label: recovered ? '🟢 Đang khắc phục tốt' : recurring ? '🟠 Lỗi đang lặp lại' : last5.length >= 3 ? '🟡 Kết quả còn xen kẽ' : '⚪ Cần thêm dữ liệu',
          desc: recovered ? '3 câu gần nhất được ghi nhận đều đúng' : recurring ? '2 câu gần nhất được ghi nhận đều sai' : 'Tiếp tục luyện tập để theo dõi tiến trình' },
        practice_action_url: actionUrl,
        diagnosis_source: 'RULES',
        root_cause: isRubric
          ? 'Điểm tiêu chí chấm bài còn thấp; cần AI phân tích bài nộp để xác định lỗi diễn đạt và cấu trúc cụ thể.'
          : 'Chưa đủ bằng chứng để kết luận nguyên nhân cá nhân. Hãy đối chiếu câu sai với đáp án và phần giải thích.',
        exam_trap: isRubric
          ? 'Kiểm tra lại mạch ý, độ chính xác ngữ pháp và vốn từ học thuật theo yêu cầu đề bài.'
          : 'Đọc kỹ yêu cầu và đối chiếu các phương án trong đúng ngữ cảnh của câu hỏi.',
        context_hint: 'Gợi ý ôn tập dựa trên chủ đề, chưa phải chẩn đoán đã xác nhận.',
        next_morning_step: isRubric
          ? 'Đọc lại nhận xét chi tiết của AI ở bài nộp gần nhất và viết/nói lại đoạn còn yếu.'
          : 'Làm lại các câu sai của chủ đề và ghi chú lý do chọn đáp án.',
      };
    }).sort((a, b) => b.severity_score - a.severity_score);
    const topItems = this.selectBalancedTopWeaknesses(scored, 6);
    const criticalCount = topItems.filter(w => w.severity_level === 'CRITICAL').length;
    const baseSummary = {
      status_badge: criticalCount ? '🟠 Cần ưu tiên ôn tập' : topItems.length ? '🟡 Cần củng cố' : '⚪ Chưa ghi nhận điểm yếu',
      headline: topItems.length ? `Có ${topItems.length} chủ đề đa kỹ năng cần xem lại. Nhận xét dưới đây là gợi ý ôn tập, chưa xác nhận nguyên nhân cá nhân.`
        : 'Chưa ghi nhận điểm yếu để phân tích. Tiếp tục làm bài để có thêm dữ liệu đánh giá.',
      total_critical_count: criticalCount, other_mistakes_count: Math.max(scored.length - topItems.length, 0),
      source: 'RULES', diagnosis_status: topItems.length ? 'UNAVAILABLE' : 'INSUFFICIENT_EVIDENCE', generated_at: null,
      next_morning_plan: [
        { step: 1, duration: '5 phút', title: 'Xem lại câu sai và phần giải thích', action_text: 'Mở sổ tay câu sai', action_url: '/practice/mistakes' },
        {
          step: 2,
          duration: '5 phút',
          title: topItems[0]?.display_topic
            ? `Luyện tập trọng tâm: ${topItems[0].display_topic}`
            : 'Luyện thêm để kiểm tra kiến thức',
          action_text: 'Ôn điểm yếu ưu tiên',
          action_url: topItems[0]?.practice_action_url || '/practice',
        },
      ],
    };
    if (!topItems.length) return { enrichedWeaknesses: [], aiDailySummary: baseSummary };
    try {
      const diagnosis = forceNow
        ? await this.dashboardDiagnosis.triggerNow(userId, topItems, blindSpotsCount, period, range)
        : await this.dashboardDiagnosis.readOrQueue(userId, topItems, blindSpotsCount, period, range);
      const byTopic = new Map<string, any>(
        diagnosis.result?.diagnosed_weaknesses.map(d => [`${d.skill}:${d.topic_id}`, d] as [string, any]) || [],
      );
      const bestUrlBySkill = new Map<string, string>();
      for (const w of topItems) {
        if (w.skill && w.practice_action_url && !bestUrlBySkill.has(w.skill)) {
          bestUrlBySkill.set(w.skill, w.practice_action_url);
        }
      }
      const enrichPlanStepUrl = (rawUrl?: string): string => {
        if (!rawUrl) return topItems[0]?.practice_action_url || '/practice';
        if (rawUrl.includes('?')) return rawUrl;
        const clean = rawUrl.trim().toLowerCase();
        const skillByPath: Record<string, string> = {
          '/grammar': 'grammar',
          '/reading': 'reading',
          '/listening': 'listening',
          '/writing': 'writing',
          '/speaking': 'speaking',
          '/ipa': 'pronunciation',
          '/vocabulary/wrong-words': 'vocabulary',
        };
        const matchedSkill = skillByPath[clean];
        return (matchedSkill && bestUrlBySkill.get(matchedSkill)) || rawUrl;
      };
      const rawPlan = diagnosis.result?.next_morning_plan || baseSummary.next_morning_plan;
      const enrichedPlan = Array.isArray(rawPlan)
        ? rawPlan.map((step: any) => ({ ...step, action_url: enrichPlanStepUrl(step?.action_url) }))
        : baseSummary.next_morning_plan;
      return { enrichedWeaknesses: topItems.map(w => {
        const item = byTopic.get(`${w.skill}:${w.topic_id}`);
        if (!item) return w;
        const mergedActionUrl =
          typeof item.practice_action_url === 'string' && item.practice_action_url.includes('?')
            ? item.practice_action_url
            : w.practice_action_url;
        return { ...w, ...item, practice_action_url: mergedActionUrl, diagnosis_source: 'AI' };
      }), aiDailySummary: { ...baseSummary, source: diagnosis.source, diagnosis_status: diagnosis.status,
        generated_at: diagnosis.generated_at, quota: diagnosis.quota, is_stale: diagnosis.stale,
        minimum_new_attempts: diagnosis.minimum_new_attempts, headline: diagnosis.result?.headline || baseSummary.headline,
        next_morning_plan: enrichedPlan } };
    } catch {
      this.logger.warn('Dashboard diagnosis unavailable; statistics remain available');
      return { enrichedWeaknesses: topItems, aiDailySummary: baseSummary };
    }
  }
}
