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

import { Injectable, Logger } from '@nestjs/common';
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
          targetId: snapshot.grammar_knowledge_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
        result.weakness_updated = true;
      } else if (snapshot.context_id) {
        await this.weaknessService.track({
          userId,
          weaknessType: 'context',
          targetId: snapshot.context_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
        result.weakness_updated = true;
      }
    } else {
      // Update trend if previously tracked
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.weaknessService.updateTrend(userId, 'grammar', snapshot.grammar_knowledge_id, true);
      } else if (snapshot.context_id) {
        await this.weaknessService.updateTrend(userId, 'context', snapshot.context_id, true);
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

    // 2. Update weakness tracking
    if (!data.is_correct) {
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.weaknessService.track({
          userId,
          weaknessType: 'grammar',
          targetId: snapshot.grammar_knowledge_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
      } else if (snapshot.context_id) {
        await this.weaknessService.track({
          userId,
          weaknessType: 'context',
          targetId: snapshot.context_id,
          isCorrect: false,
          cefrLevel: snapshot.cefr_level,
        });
      }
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

    // 3. Update XP & last practice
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

    // 3. Update XP & last practice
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

    // 3. Update XP & last practice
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

    // 3. Update XP & last practice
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

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================

  /**
   * Lấy dashboard data cho user kèm phân tích tăng trưởng toàn diện (growth_analytics & advanced insights)
   */
  async getDashboard(userId: string, period = '7d') {
    const dashboardStarted = Date.now();
    // Pair independent reads to reduce serial latency without launching all
    // five operations simultaneously against the small connection pool.
    const [profile, todayStats] = await Promise.all([
      this.profileModel.findOne({ user_id: userId }).lean(),
      this.dailyService.getUserDailyStats(userId, 1),
    ]);
    const [topWeaknesses, recentAttempts] = await Promise.all([
      this.weaknessService.getTopWeaknesses(userId, 10),
      this.attemptModel.find({ user_id: userId }).sort({ created_at: -1 }).limit(20).lean(),
    ]);
    const recentReadingAttempts = await this.readingAttemptModel.find({ user_id: userId, status: 'COMPLETED' }).sort({ completed_at: -1 }).limit(10).lean();
    const initialReadsMs = Date.now() - dashboardStarted;

    // Get today's stats from daily collection
    const todayBySkill: Record<string, any> = {};
    for (const stat of todayStats) {
      todayBySkill[stat.skill] = stat;
    }

    // 1. Compute rolling performance (last 20 attempts)
    const db = this.attemptModel.db;

    // Expand reading attempts to individual question attempts for sparkline
    const expandedReadingQuestions: Array<{
      is_correct: boolean;
      time_spent_seconds?: number;
      domain: string;
      classification_snapshot: any;
      created_at: Date;
      exercise_type: string;
      question_number?: number;
      passage_id?: string;
    }> = [];

    for (const attempt of recentReadingAttempts) {
      if (attempt.answers && Array.isArray(attempt.answers)) {
        // Cast attempt to any to access Mongoose auto-generated fields
        const attemptAny = attempt as any;
        for (const answer of attempt.answers) {
          expandedReadingQuestions.push({
            is_correct: !!answer.is_correct,
            time_spent_seconds: answer.time_spent_seconds,
            domain: 'reading',
            classification_snapshot: {
              ...attempt.classification_snapshot,
              exercise_type: 'READING_COMPREHENSION',
              passage_id: attempt.passage_id,
            },
            created_at: attemptAny.completed_at || attemptAny.created_at,
            exercise_type: 'READING_COMPREHENSION',
            question_number: (answer as any).question_number,
            passage_id: attempt.passage_id,
          });
        }
      }
    }

    // Merge and sort all option-based question attempts (practice_attempts + expanded reading questions)
    // Exclude open-ended skills like Speaking and Writing from Rolling Performance
    const allAttempts: Array<any> = [
      ...recentAttempts.map(a => ({
        ...a,
        created_at: (a as any).created_at,
        source: 'practice' as const,
        score: a.is_correct ? 100 : 0,
      })),
      ...expandedReadingQuestions.map(a => ({
        ...a,
        created_at: a.created_at,
        source: 'reading' as const,
        score: a.is_correct ? 100 : 0,
      })),
    ].sort((a, b) => {
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return dateB - dateA; // Descending (most recent first)
    }).slice(0, 20);

    const SKILL_ICONS: Record<string, { label: string; icon: string }> = {
      grammar: { label: 'Ngữ pháp', icon: '📚' },
      reading: { label: 'Đọc hiểu', icon: '📖' },
      listening: { label: 'Nghe hiểu', icon: '🎧' },
      vocabulary: { label: 'Từ vựng', icon: '📝' },
      pronunciation: { label: 'Ngữ âm', icon: '🗣️' },
    };

    const sparklineDetails = [...allAttempts].reverse().map((a, idx) => {
      const dom = (a.domain || 'grammar').toLowerCase();
      const cfg = SKILL_ICONS[dom] || { label: dom, icon: '⚡' };
      const snap: any = a.classification_snapshot || {};
      const cleanTopic = sanitizeAndTranslateTopic(
        snap.topic_name || a.topic_name,
        snap.question_type || snap.exercise_type || a.exercise_type,
        dom,
      );

      let timeAgo = '';
      const createdAt = a.created_at;
      if (createdAt) {
        const diffMs = Date.now() - new Date(createdAt).getTime();
        const diffMins = Math.round(diffMs / 60000);
        const diffHours = Math.floor(diffMins / 60);
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays > 0) timeAgo = `${diffDays} ngày trước`;
        else if (diffHours > 0) timeAgo = `${diffHours} giờ trước`;
        else if (diffMins > 0) timeAgo = `${diffMins} phút trước`;
        else timeAgo = 'Vừa xong';
      }

      // Special display for reading questions
      let displayTopic = cleanTopic;
      if (dom === 'reading' && snap.passage_id) {
        displayTopic = `Câu ${a.question_number || '?'} - ${cleanTopic}`;
      }

      const scoreVal = typeof a.score === 'number' ? a.score : (a.is_correct ? 100 : 0);

      return {
        order: idx + 1,
        is_correct: !!a.is_correct,
        score: scoreVal,
        skill: dom,
        skill_label: `${cfg.icon} ${cfg.label}`,
        topic: displayTopic,
        cefr_level: snap.cefr_level || undefined,
        time_spent_seconds: a.time_spent_seconds || undefined,
        time_spent_formatted: a.time_spent_seconds ? `${a.time_spent_seconds}s` : undefined,
        created_at: createdAt ? new Date(createdAt).toISOString() : undefined,
        time_ago: timeAgo,
        passage_id: snap.passage_id || a.passage_id,
      };
    });

    const recentScoresSparkline = sparklineDetails.map((s) => s.score);
    const recentCorrectCount = allAttempts.filter((a) => a.is_correct).length;
    const recentAttemptsCount = allAttempts.length;
    const recentAccuracy =
      recentAttemptsCount > 0 ? Math.round((recentCorrectCount / recentAttemptsCount) * 100 * 10) / 10 : 0;

    let lifetimeAttempts = 0;
    let lifetimeCorrect = 0;
    if (profile?.skills) {
      // Chỉ tính các bài tập dạng trắc nghiệm / câu hỏi có đúng-sai (Option-based)
      lifetimeAttempts += (profile.skills.grammar?.total_attempts || 0);
      lifetimeCorrect += (profile.skills.grammar?.total_correct || 0);
      lifetimeAttempts += (profile.skills.reading?.total_attempts || 0);
      lifetimeCorrect += (profile.skills.reading?.total_correct || 0);
      lifetimeAttempts += (profile.skills.listening?.total_attempts || 0);
      lifetimeCorrect += (profile.skills.listening?.total_correct || 0);
      lifetimeAttempts += (profile.skills.vocabulary?.total_reviewed || 0);
      lifetimeCorrect += (profile.skills.vocabulary?.total_mastered || 0);
      lifetimeAttempts += ((profile.skills as any)?.pronunciation?.total_attempts || 0);
      lifetimeCorrect += ((profile.skills as any)?.pronunciation?.total_correct || 0);
    }
    const lifetimeAccuracy =
      lifetimeAttempts > 0
        ? Math.round((lifetimeCorrect / lifetimeAttempts) * 100 * 10) / 10
        : recentAccuracy;

    const momentumDelta = Math.round((recentAccuracy - lifetimeAccuracy) * 10) / 10;
    let momentumStatus: 'ACCELERATING' | 'STABLE' | 'DECLINING' = 'STABLE';
    let statusLabel = 'Phong độ ổn định';
    if (momentumDelta >= 5) {
      momentumStatus = 'ACCELERATING';
      statusLabel = `Đang bứt phá (+${momentumDelta}%)`;
    } else if (momentumDelta <= -5) {
      momentumStatus = 'DECLINING';
      statusLabel = `Cần phục hồi (${momentumDelta}%)`;
    }

    // Skills recent for Group 1 footer (all option-based and skill-specific subsystems)
    const skillsRecent = {
      reading: {
        accuracy: profile?.skills?.reading?.accuracy_rate || 0,
        total: profile?.skills?.reading?.total_attempts || 0,
        has_data: (profile?.skills?.reading?.total_attempts || 0) > 0,
      },
      listening: {
        accuracy: profile?.skills?.listening?.accuracy_rate || 0,
        total: profile?.skills?.listening?.total_attempts || 0,
        has_data: (profile?.skills?.listening?.total_attempts || 0) > 0,
      },
      grammar: {
        accuracy: profile?.skills?.grammar?.accuracy_rate || 0,
        total: profile?.skills?.grammar?.total_attempts || 0,
        has_data: (profile?.skills?.grammar?.total_attempts || 0) > 0,
      },
      vocabulary: {
        accuracy: profile?.skills?.vocabulary?.accuracy_rate || 0,
        reviewed: profile?.skills?.vocabulary?.total_reviewed || 0,
        has_data: (profile?.skills?.vocabulary?.total_reviewed || 0) > 0,
      },
      pronunciation: {
        accuracy: (profile?.skills as any)?.pronunciation?.accuracy_rate || 0,
        total: (profile?.skills as any)?.pronunciation?.total_attempts || 0,
        has_data: ((profile?.skills as any)?.pronunciation?.total_attempts || 0) > 0,
      },
    };

    const rollingPerformance = {
      window_size: 20,
      recent_accuracy: recentAccuracy,
      lifetime_accuracy: lifetimeAccuracy,
      momentum_delta: momentumDelta,
      momentum_status: momentumStatus,
      status_label: statusLabel,
      recent_attempts_count: recentAttemptsCount,
      recent_scores_sparkline: recentScoresSparkline,
      sparkline_details: sparklineDetails,
      skills_recent: skillsRecent,
    };

    // 2. Compute time growth & velocity (based on windowDays)
    const allDaily = period === 'all' ? await this.dailyService.dailyModel.find({ user_id: userId, isDeleted: { $ne: true } }).sort({ date: 1 }).lean() : null;
    const earliestDay = allDaily?.[0]?.date;
    const allDays = earliestDay ? Math.max(1, Math.ceil((Date.now() - new Date(`${earliestDay}T00:00:00Z`).getTime()) / 86400000)) : 1;
    const windowDays = period === '30d' ? 30 : period === '90d' ? 90 : period === 'all' ? allDays : 7;
    const periodLabel =
      period === '30d'
        ? '30 ngày qua so với 30 ngày trước'
        : period === '90d'
          ? '90 ngày qua so với 90 ngày trước'
          : period === 'all'
            ? 'Toàn bộ thời gian'
            : '7 ngày qua so với 7 ngày trước';

    const dailyStatsData = allDaily || await this.dailyService.getUserDailyStats(userId, windowDays * 2);
    const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const fullDayNames = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

    const SKILL_CONFIG: Record<string, { name: string; icon: string; is_rubric: boolean }> = {
      reading: { name: 'Đọc hiểu', icon: '📖', is_rubric: false },
      listening: { name: 'Nghe hiểu', icon: '🎧', is_rubric: false },
      grammar: { name: 'Ngữ pháp', icon: '📚', is_rubric: false },
      vocabulary: { name: 'Từ vựng', icon: '📝', is_rubric: false },
      writing: { name: 'Viết', icon: '✍️', is_rubric: true },
      speaking: { name: 'Nói', icon: '🎤', is_rubric: true },
      pronunciation: { name: 'Ngữ âm', icon: '🗣️', is_rubric: false },
    };

    const statsByDate: Record<string, {
      attempts: number;
      correct: number;
      time: number;
      xp: number;
      passages: number;
      questions_att: number;
      questions_cor: number;
      subs: number;
      skills: any[];
    }> = {};

    // Calibrate speaking records in dailyStatsData with actual attempts if count looks off
    try {
      const db = this.attemptModel.db;
      const speakingDates = dailyStatsData.filter(d => d.skill === 'speaking').map(d => d.date);
      if (speakingDates.length > 0) {
        const speakingAttempts = await db.collection('speaking_attempts').find({
          user_id: userId,
          isDeleted: { $ne: true },
        }).toArray();

        for (const d of dailyStatsData) {
          if (d.skill === 'speaking') {
            const dayAttempts = speakingAttempts.filter((a: any) => {
              const aDate = (a.created_at || a.completed_at || new Date()).toISOString().split('T')[0];
              return aDate === d.date;
            });
            if (dayAttempts.length > 0) {
              const count = dayAttempts.length;
              d.submissions = count;
              const sumOverall = dayAttempts.reduce((acc: number, a: any) => acc + (a.overall_score || 0), 0);
              const sumPron = dayAttempts.reduce((acc: number, a: any) => acc + (a.pronunciation_score || 0), 0);
              const sumFlu = dayAttempts.reduce((acc: number, a: any) => acc + (a.fluency_score || 0), 0);
              const sumGram = dayAttempts.reduce((acc: number, a: any) => acc + (a.grammar_score || 0), 0);
              const sumVoc = dayAttempts.reduce((acc: number, a: any) => acc + (a.vocabulary_score || 0), 0);
              const sumCoh = dayAttempts.reduce((acc: number, a: any) => acc + (a.coherence_score || 0), 0);
              const sumCont = dayAttempts.reduce((acc: number, a: any) => acc + (a.content_score || 0), 0);
              const sumDur = dayAttempts.reduce((acc: number, a: any) => acc + (a.recording_duration_seconds || 0), 0);

              d.avg_overall_score = Math.round((sumOverall / count) * 10) / 10;
              d.avg_pronunciation_score = Math.round((sumPron / count) * 10) / 10;
              d.avg_fluency_score = Math.round((sumFlu / count) * 10) / 10;
              d.avg_grammar_score = Math.round((sumGram / count) * 10) / 10;
              d.avg_vocabulary_score = Math.round((sumVoc / count) * 10) / 10;
              d.avg_coherence_score = Math.round((sumCoh / count) * 10) / 10;
              d.avg_content_score = Math.round((sumCont / count) * 10) / 10;
              if (sumDur > 0) d.time_spent_seconds = sumDur;

              // Repair database record if needed
              this.dailyService.dailyModel.updateOne(
                { user_id: userId, skill: 'speaking', date: d.date },
                {
                  $set: {
                    submissions: count,
                    avg_overall_score: d.avg_overall_score,
                    avg_pronunciation_score: d.avg_pronunciation_score,
                    avg_fluency_score: d.avg_fluency_score,
                    avg_grammar_score: d.avg_grammar_score,
                    avg_vocabulary_score: d.avg_vocabulary_score,
                    avg_coherence_score: d.avg_coherence_score,
                    avg_content_score: d.avg_content_score,
                    time_spent_seconds: d.time_spent_seconds,
                  },
                }
              ).catch(() => { });
            }
          }
        }
      }
    } catch { }

    for (const d of dailyStatsData) {
      const dt = d.date;
      if (!statsByDate[dt]) {
        statsByDate[dt] = {
          attempts: 0,
          correct: 0,
          time: 0,
          xp: 0,
          passages: 0,
          questions_att: 0,
          questions_cor: 0,
          subs: 0,
          skills: [],
        };
      }
      const itemAtt = (d.skill === 'reading' || d.skill === 'listening')
        ? ((d.questions_attempted || 0) > 0 ? d.questions_attempted : (d.attempts || 0))
        : ((d.attempts || 0) > 0 ? d.attempts : (d.questions_attempted || 0));
      const itemCor = (d.skill === 'reading' || d.skill === 'listening')
        ? ((d.questions_correct || 0) > 0 ? d.questions_correct : (d.correct || 0))
        : ((d.correct || 0) > 0 ? d.correct : (d.questions_correct || 0));

      const att = itemAtt + (d.submissions || 0);
      const cor = itemCor;
      statsByDate[dt].attempts += att;
      statsByDate[dt].correct += cor;
      statsByDate[dt].time += (d.time_spent_seconds || 0);
      statsByDate[dt].xp += (d.xp_earned || 0);
      statsByDate[dt].passages += (d.passages_completed || 0);
      statsByDate[dt].questions_att += itemAtt;
      statsByDate[dt].questions_cor += itemCor;
      statsByDate[dt].subs += (d.submissions || 0);

      // Check if skill has active learning
      const hasSkillActivity = (d.time_spent_seconds || 0) > 0 ||
        (d.questions_attempted || 0) > 0 ||
        (d.attempts || 0) > 0 ||
        (d.submissions || 0) > 0;

      if (hasSkillActivity) {
        const cfg = SKILL_CONFIG[d.skill] || { name: d.skill, icon: '⚡', is_rubric: false };
        if (cfg.is_rubric) {
          statsByDate[dt].skills.push({
            skill: d.skill,
            skill_name: cfg.name,
            icon: cfg.icon,
            is_rubric: true,
            submissions: d.submissions || 0,
            exercises_count: d.submissions || 0,
            overall_score: d.avg_overall_score || 0,
            avg_overall_score: d.avg_overall_score || 0,
            time_spent_seconds: d.time_spent_seconds || 0,
            sub_scores: d.skill === 'speaking' ? {
              pronunciation: d.avg_pronunciation_score || 0,
              fluency: d.avg_fluency_score || 0,
              grammar: d.avg_grammar_score || 0,
              vocabulary: d.avg_vocabulary_score || 0,
              coherence: d.avg_coherence_score || 0,
              content: d.avg_content_score || 0,
            } : {
              task_achievement: d.avg_task_achievement_score || 0,
              coherence: d.avg_coherence_score || 0,
              lexical_resource: d.avg_lexical_resource_score || 0,
              grammatical_accuracy: d.avg_grammatical_accuracy_score || 0,
              naturalness: d.avg_naturalness_score || 0,
              register: d.avg_register_score || 0,
            },
          });
        } else {
          const qAtt = itemAtt;
          const qCor = itemCor;
          const acc = qAtt > 0 ? Math.round((qCor / qAtt) * 100) : 0;
          const avgSec = qAtt > 0 ? Math.round((d.time_spent_seconds || 0) / qAtt) : 0;



          statsByDate[dt].skills.push({
            skill: d.skill,
            skill_name: cfg.name,
            icon: cfg.icon,
            is_rubric: false,
            questions_attempted: qAtt,
            questions_correct: qCor,
            accuracy: acc,
            exercises_completed: d.passages_completed || (qAtt > 0 ? 1 : 0),
            exercises_count: d.passages_completed || (qAtt > 0 ? 1 : 0),
            time_spent_seconds: d.time_spent_seconds || 0,
            avg_time_per_question: avgSec,
          });
        }
      }
    }

    const dailyBreakdown7d: any[] = [];
    const dailyBreakdown14d: any[] = [];
    const dailyBreakdown30d: any[] = [];

    let thisWeekAttempts = 0;
    let thisWeekCorrect = 0;
    let thisWeekTime = 0;
    let thisWeekExercises = 0;
    let thisWeekQuestions = 0;
    let thisWeekQuestionsCorrect = 0;

    // Tính tổng cho chu kỳ hiện tại (tối thiểu 30 ngày để đủ dữ liệu 7d, 14d, 30d toggle)
    const scanDays = Math.max(windowDays, 30);
    for (let i = scanDays - 1; i >= 0; i--) {
      const dateObj = subDays(new Date(), i);
      const dateStr = dateObj.toISOString().split('T')[0];
      const dayName = dayNames[dateObj.getDay()];
      const fullDateLabel = `${fullDayNames[dateObj.getDay()]}, ${dateObj.getDate()} thg ${dateObj.getMonth() + 1}`;
      const dayStat = statsByDate[dateStr] || {
        attempts: 0,
        correct: 0,
        time: 0,
        xp: 0,
        passages: 0,
        questions_att: 0,
        questions_cor: 0,
        subs: 0,
        skills: [],
      };
      const accuracy = dayStat.questions_att > 0
        ? Math.round((dayStat.questions_cor / dayStat.questions_att) * 100)
        : (dayStat.attempts > 0 ? Math.round((dayStat.correct / dayStat.attempts) * 100) : 0);

      // Tính số "bài" (session/đơn vị bài tập) theo từng skill:
      // Reading/Listening: passages_completed (1 passage/session = 1 bài)
      // Writing/Speaking: submissions (1 bài viết/nói = 1 bài)
      // Grammar/Vocabulary: 1 phiên luyện tập = 1 bài (không đếm từng câu trắc nghiệm)
      const readingExercises = countReadingExercises(dayStat.skills);
      const listeningExercises = dayStat.skills.filter(s => s.skill === 'listening').reduce((sum, s) => sum + (s.exercises_count || s.exercises_completed || 0), 0) || 0;
      const writingExercises = dayStat.skills.filter(s => s.skill === 'writing').reduce((sum, s) => sum + (s.exercises_count || s.submissions || 0), 0) || 0;
      const speakingExercises = dayStat.skills.filter(s => s.skill === 'speaking').reduce((sum, s) => sum + (s.exercises_count || s.submissions || 0), 0) || 0;
      const grammarExercises = dayStat.skills.filter(s => s.skill === 'grammar').reduce((sum, s) => sum + (s.exercises_completed || (s.questions_attempted > 0 ? 1 : 0)), 0);
      const vocabExercises = dayStat.skills.filter(s => s.skill === 'vocabulary').reduce((sum, s) => sum + (s.exercises_completed || (s.questions_attempted > 0 ? 1 : 0)), 0);
      const pronunciationExercises = dayStat.skills.filter(s => s.skill === 'pronunciation').reduce((sum, s) => sum + (s.exercises_completed || (s.questions_attempted > 0 ? 1 : 0)), 0);

      const dayExercises = readingExercises + listeningExercises + writingExercises + speakingExercises + grammarExercises + vocabExercises + pronunciationExercises;
      const m = Math.round((dayStat.time || 0) / 60);
      const h = Math.floor(m / 60);
      const dayTimeFormatted = h > 0 ? `${h}h ${m % 60}m` : `${m}m`;

      // Tính breakdown chi tiết theo skill
      const skillBreakdown = {
        grammar: { exercises: grammarExercises, questions: dayStat.skills.filter(s => s.skill === 'grammar').reduce((sum, s) => sum + (s.questions_attempted || 0), 0) || 0 },
        vocabulary: { exercises: vocabExercises, questions: dayStat.skills.filter(s => s.skill === 'vocabulary').reduce((sum, s) => sum + (s.questions_attempted || 0), 0) || 0 },
        reading: { exercises: readingExercises, questions: dayStat.skills.filter(s => s.skill === 'reading').reduce((sum, s) => sum + (s.questions_attempted || 0), 0) || 0 },
        listening: { exercises: listeningExercises, questions: dayStat.skills.filter(s => s.skill === 'listening').reduce((sum, s) => sum + (s.questions_attempted || 0), 0) || 0 },
        writing: { exercises: writingExercises, questions: dayStat.skills.filter(s => s.skill === 'writing').reduce((sum, s) => sum + (s.questions_attempted || s.submissions || 0), 0) || 0 },
        speaking: { exercises: speakingExercises, questions: dayStat.skills.filter(s => s.skill === 'speaking').reduce((sum, s) => sum + (s.questions_attempted || s.submissions || 0), 0) || 0 },
        pronunciation: { exercises: pronunciationExercises, questions: dayStat.skills.filter(s => s.skill === 'pronunciation').reduce((sum, s) => sum + (s.questions_attempted || 0), 0) || 0 },
      };

      const dayItem = {
        date: dateStr,
        day_name: dayName,
        full_date_label: fullDateLabel,
        attempts: dayStat.attempts,
        correct: dayStat.correct,
        accuracy,
        time_spent_seconds: dayStat.time,
        time_spent_formatted: dayTimeFormatted,
        exercises_count: dayExercises,
        questions_attempted: dayStat.questions_att,
        questions_correct: dayStat.questions_cor,
        has_activity: dayStat.time > 0 || dayStat.questions_att > 0 || dayExercises > 0,
        skills_practiced: dayStat.skills || [],
        skill_breakdown: skillBreakdown,
      };

      if (i < 7) {
        dailyBreakdown7d.push(dayItem);
      }
      if (i < 14) {
        dailyBreakdown14d.push(dayItem);
      }
      if (i < 30) {
        dailyBreakdown30d.push(dayItem);
      }

      if (i < windowDays) {
        thisWeekAttempts += dayStat.attempts;
        thisWeekCorrect += dayStat.correct;
        thisWeekTime += dayStat.time;
        thisWeekExercises += dayExercises;
        thisWeekQuestions += dayStat.questions_att;
        thisWeekQuestionsCorrect += dayStat.questions_cor;
      }
    }

    // Đảm bảo dailyBreakdown sắp xếp theo thứ tự ngày tăng dần
    dailyBreakdown7d.sort((a, b) => a.date.localeCompare(b.date));
    dailyBreakdown14d.sort((a, b) => a.date.localeCompare(b.date));
    dailyBreakdown30d.sort((a, b) => a.date.localeCompare(b.date));

    let lastWeekAttempts = 0;
    let lastWeekCorrect = 0;
    let lastWeekTime = 0;
    let lastWeekQuestions = 0;
    let lastWeekQuestionsCorrect = 0;
    for (let i = windowDays * 2 - 1; i >= windowDays; i--) {
      const dateObj = subDays(new Date(), i);
      const dateStr = dateObj.toISOString().split('T')[0];
      const dayStat = statsByDate[dateStr] || {
        attempts: 0,
        correct: 0,
        time: 0,
        xp: 0,
        passages: 0,
        questions_att: 0,
        questions_cor: 0,
        subs: 0,
        skills: [],
      };
      lastWeekAttempts += dayStat.attempts;
      lastWeekCorrect += dayStat.correct;
      lastWeekTime += dayStat.time;
      lastWeekQuestions += dayStat.questions_att;
      lastWeekQuestionsCorrect += dayStat.questions_cor;
    }

    const activityGrowthPct =
      lastWeekAttempts > 0
        ? Math.round(((thisWeekAttempts - lastWeekAttempts) / lastWeekAttempts) * 100)
        : thisWeekAttempts > 0
          ? 100
          : 0;

    const timeGrowthPct =
      lastWeekTime > 0
        ? Math.round(((thisWeekTime - lastWeekTime) / lastWeekTime) * 100)
        : thisWeekTime > 0
          ? 100
          : 0;

    const totalWeekMinutes = Math.round(thisWeekTime / 60);
    const hours = Math.floor(totalWeekMinutes / 60);
    const minutes = totalWeekMinutes % 60;
    const thisWeekTimeFormatted = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;

    const studyVelocity = Math.round((thisWeekAttempts / windowDays) * 10) / 10;
    const thisWeekAccuracy = thisWeekQuestions > 0
      ? Math.round((thisWeekQuestionsCorrect / thisWeekQuestions) * 100)
      : (thisWeekAttempts > 0 ? Math.round((thisWeekCorrect / thisWeekAttempts) * 100) : 0);
    const lastWeekAccuracy = lastWeekQuestions > 0 ? Math.round((lastWeekQuestionsCorrect / lastWeekQuestions) * 100) : 0;
    const comparableAccuracy = thisWeekQuestions > 0 && lastWeekQuestions > 0;
    const overallDeltaAccuracy = comparableAccuracy ? thisWeekAccuracy - lastWeekAccuracy : 0;

    let trendDirection: 'UP' | 'STEADY' | 'DOWN' = 'STEADY';
    let trendLabel = 'Nhịp độ đều đặn';
    if (overallDeltaAccuracy > 2 || activityGrowthPct > 15) {
      trendDirection = 'UP';
      trendLabel = 'Tăng trưởng tích cực';
    } else if (overallDeltaAccuracy < -5 || activityGrowthPct < -20) {
      trendDirection = 'DOWN';
      trendLabel = 'Nhịp học chững lại';
    }

    // 3. Learning Activity Overview
    const activityOverview = {
      this_week_time_seconds: thisWeekTime,
      this_week_time_formatted: thisWeekTimeFormatted,
      last_week_time_seconds: lastWeekTime,
      time_growth_pct: timeGrowthPct,
      this_week_exercises: thisWeekExercises,
      this_week_questions: thisWeekQuestions > 0 ? thisWeekQuestions : thisWeekAttempts,
      this_week_correct: thisWeekQuestions > 0 ? thisWeekQuestionsCorrect : thisWeekCorrect,
      this_week_accuracy: thisWeekAccuracy,
    };

    const timeGrowth = {
      period_label: periodLabel,
      this_week_total: thisWeekAttempts,
      last_week_total: lastWeekAttempts,
      activity_growth_pct: activityGrowthPct,
      study_velocity: studyVelocity,
      overall_delta_accuracy: overallDeltaAccuracy,
      has_accuracy_comparison: comparableAccuracy,
      trend_direction: trendDirection,
      trend_label: trendLabel,
      skills_delta: {
        grammar: 0,
        reading: 0,
        listening: 0,
        writing: 0,
        speaking: 0,
        vocabulary: 0,
        pronunciation: 0,
      },
      daily_breakdown_7d: dailyBreakdown7d,
      daily_breakdown_14d: dailyBreakdown14d,
      daily_breakdown_30d: dailyBreakdown30d,
    };

    // 4. Context Performance Analysis (via Mongo db)
    let contextPerformance: any[] = [];
    try {
      const db = this.attemptModel.db;
      const [practiceAgg, readingAgg] = await Promise.all([
        db.collection('practice_attempts').aggregate([
          { $match: { user_id: userId, 'classification_snapshot.context_id': { $exists: true, $ne: null } } },
          {
            $group: {
              _id: '$classification_snapshot.context_id',
              total_questions: { $sum: 1 },
              correct_count: { $sum: { $cond: ['$is_correct', 1, 0] } },
              domains: { $addToSet: '$domain' },
            },
          },
        ]).toArray(),
        db.collection('reading_attempts').aggregate([
          { $match: { user_id: userId, 'classification_snapshot.context_id': { $exists: true, $ne: null } } },
          {
            $group: {
              _id: '$classification_snapshot.context_id',
              total_questions: { $sum: { $cond: [{ $gt: ['$total_questions', 0] }, '$total_questions', 1] } },
              correct_count: { $sum: { $cond: [{ $gt: ['$total_correct', 0] }, '$total_correct', 0] } },
              domains: { $addToSet: 'READING' },
            },
          },
        ]).toArray(),
      ]);

      const mergedMap = new Map<string, { total_questions: number; correct_count: number; domains: Set<string> }>();
      for (const item of [...practiceAgg, ...readingAgg]) {
        if (!item._id) continue;
        const key = item._id.toString();
        const existing = mergedMap.get(key) || { total_questions: 0, correct_count: 0, domains: new Set<string>() };
        existing.total_questions += item.total_questions || 0;
        existing.correct_count += item.correct_count || 0;
        if (Array.isArray(item.domains)) {
          item.domains.forEach((d: string) => existing.domains.add(d));
        }
        mergedMap.set(key, existing);
      }

      const mergedList = Array.from(mergedMap.entries()).map(([contextId, data]) => ({
        _id: contextId,
        total_questions: data.total_questions,
        correct_count: data.correct_count,
        domains: Array.from(data.domains),
      })).sort((a, b) => b.total_questions - a.total_questions).slice(0, 6);

      if (mergedList.length > 0) {
        const rawIds = mergedList.map((c) => c._id);
        const { Types } = require('mongoose');
        const objectIds: any[] = [];
        const stringIds: string[] = [];

        for (const idStr of rawIds) {
          stringIds.push(idStr);
          if (Types.ObjectId.isValid(idStr)) {
            try {
              objectIds.push(new Types.ObjectId(idStr));
            } catch { }
          }
        }

        const contexts = await db.collection('practice_contexts').find({
          $or: [
            { _id: { $in: objectIds } },
            { _id: { $in: stringIds } },
            { code: { $in: stringIds } },
          ],
        }).toArray();

        const contextNameMap = new Map<string, string>();
        for (const ctx of contexts) {
          const name = ctx.name_vi || ctx.name_en || ctx.name || ctx.title || ctx.code;
          if (ctx._id) {
            contextNameMap.set(ctx._id.toString(), name);
          }
          if (ctx.code) {
            contextNameMap.set(ctx.code, name);
          }
        }

        contextPerformance = mergedList.map((item) => ({
          context_id: item._id,
          context_name: contextNameMap.get(item._id) || 'Chủ đề tổng hợp',
          total_questions: item.total_questions,
          correct_count: item.correct_count,
          accuracy: item.total_questions > 0 ? Math.round((item.correct_count / item.total_questions) * 100) : 0,
          domains: item.domains || [],
        }));
      }
    } catch (err: any) {
      this.logger.warn(`Could not compute context performance: ${err.message}`);
    }

    // 5. Advanced Insights: Confidence vs Accuracy & Hint usage
    let confidenceBreakdown = {
      high_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      medium_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      low_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      blind_spots_count: 0,
    };
    let hintAnalysis = {
      total_with_hints: 0,
      total_without_hints: 0,
      accuracy_with_hints: 0,
      accuracy_without_hints: 0,
      hint_dependency_pct: 0,
    };
    let behavioralMetrics = {
      writing: {
        avg_word_count: 0,
        avg_writing_time_minutes: 0,
        words_per_minute: 0,
        total_submissions: profile?.skills?.writing?.total_submissions || 0,
      },
      speaking: {
        avg_speaking_time_seconds: 0,
        total_recordings: profile?.skills?.speaking?.total_submissions || 0,
      },
      listening: {
        avg_replays: 0,
        avg_time_seconds: 0,
        total_completed: 0,
      },
      reading: {
        avg_reading_speed_wpm: 0,
        avg_time_per_question_seconds: 0,
        total_passages_completed: 0,
        total_questions_attempted: 0,
        total_reading_time_seconds: 0,
      },
    };

    try {
      const db = this.attemptModel.db;
      const listeningWindow = period === 'all' ? {} : { completed_at: { $gte: subDays(new Date(), windowDays), $lte: new Date() } };
      const [listeningSessions, listeningDictations] = await Promise.all([
        db.collection('practice_sessions').find({ user_id: userId, domain: 'LISTENING', status: 'COMPLETED', isDeleted: { $ne: true }, ...listeningWindow }).toArray(),
        db.collection('dictation_attempts').find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, ...listeningWindow }).toArray(),
      ]);
      const listeningSeconds = listeningSessions.reduce((sum, item) => sum + (item.metadata?.listening_result?.total_time_seconds ?? item.metadata?.part1_result?.total_time_seconds ?? item.time_spent_seconds ?? 0), 0) + listeningDictations.reduce((sum, item) => sum + (item.total_time_seconds || 0), 0);
      const listeningCount = listeningSessions.length + listeningDictations.length;
      behavioralMetrics.listening = { avg_replays: 0, avg_time_seconds: listeningCount ? Math.round(listeningSeconds / listeningCount) : 0, total_completed: listeningCount };
      // Confidence
      const confAgg = await db.collection('practice_attempts').aggregate([
        { $match: { user_id: userId, confidence_level: { $exists: true, $gte: 1 } } },
        {
          $group: {
            _id: '$confidence_level',
            total: { $sum: 1 },
            correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
          },
        },
      ]).toArray();

      let highAtt = 0, highCor = 0;
      let medAtt = 0, medCor = 0;
      let lowAtt = 0, lowCor = 0;
      for (const row of confAgg) {
        const rating = Number(row._id);
        if (rating >= 4) {
          highAtt += row.total;
          highCor += row.correct;
        } else if (rating === 3) {
          medAtt += row.total;
          medCor += row.correct;
        } else {
          lowAtt += row.total;
          lowCor += row.correct;
        }
      }
      confidenceBreakdown = {
        high_confidence: {
          attempts: highAtt,
          correct: highCor,
          accuracy: highAtt > 0 ? Math.round((highCor / highAtt) * 100) : 0,
        },
        medium_confidence: {
          attempts: medAtt,
          correct: medCor,
          accuracy: medAtt > 0 ? Math.round((medCor / medAtt) * 100) : 0,
        },
        low_confidence: {
          attempts: lowAtt,
          correct: lowCor,
          accuracy: lowAtt > 0 ? Math.round((lowCor / lowAtt) * 100) : 0,
        },
        blind_spots_count: highAtt - highCor,
      };

      // Hint usage
      const hintAgg = await db.collection('practice_attempts').aggregate([
        { $match: { user_id: userId } },
        {
          $group: {
            _id: { $gt: ['$hints_used', 0] },
            total: { $sum: 1 },
            correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
          },
        },
      ]).toArray();

      let wHintTotal = 0, wHintCor = 0;
      let woHintTotal = 0, woHintCor = 0;
      for (const row of hintAgg) {
        if (row._id === true) {
          wHintTotal = row.total;
          wHintCor = row.correct;
        } else {
          woHintTotal = row.total;
          woHintCor = row.correct;
        }
      }
      const allHintsQ = wHintTotal + woHintTotal;
      hintAnalysis = {
        total_with_hints: wHintTotal,
        total_without_hints: woHintTotal,
        accuracy_with_hints: wHintTotal > 0 ? Math.round((wHintCor / wHintTotal) * 100) : 0,
        accuracy_without_hints: woHintTotal > 0 ? Math.round((woHintCor / woHintTotal) * 100) : 0,
        hint_dependency_pct: allHintsQ > 0 ? Math.round((wHintTotal / allHintsQ) * 100) : 0,
      };

      // Behavioral stats
      const writingAgg = await db.collection('writing_submissions').aggregate([
        { $match: { user_id: userId } },
        {
          $group: {
            _id: null,
            avgWords: { $avg: '$word_count' },
            avgTime: { $avg: '$writing_time_seconds' },
            count: { $sum: 1 },
          },
        },
      ]).toArray();

      if (writingAgg.length > 0 && writingAgg[0].count > 0) {
        const wRow = writingAgg[0];
        const avgWords = Math.round(wRow.avgWords || 0);
        const avgSec = Math.round(wRow.avgTime || 0);
        const avgMin = Math.round((avgSec / 60) * 10) / 10;
        const wpm = avgMin > 0 ? Math.round(avgWords / avgMin) : 0;
        behavioralMetrics.writing = {
          avg_word_count: avgWords,
          avg_writing_time_minutes: avgMin,
          words_per_minute: wpm,
          total_submissions: wRow.count,
        };
      }

      const speakingAgg = await db.collection('speaking_attempts').aggregate([
        { $match: { user_id: userId } },
        {
          $group: {
            _id: null,
            avgDuration: { $avg: '$recording_duration_seconds' },
            count: { $sum: 1 },
          },
        },
      ]).toArray();

      if (speakingAgg.length > 0 && speakingAgg[0].count > 0) {
        behavioralMetrics.speaking = {
          avg_speaking_time_seconds: Math.round(speakingAgg[0].avgDuration || 0),
          total_recordings: speakingAgg[0].count,
        };
      }

      const readingAttemptsForMetrics = await db.collection('reading_attempts')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, ...(period === 'all' ? {} : { completed_at: { $gte: subDays(new Date(), windowDays), $lte: new Date() } }) },
          { projection: { time_spent_seconds: 1, total_questions: 1, answers: 1, passage_id: 1 } })
        .toArray();

      if (readingAttemptsForMetrics.length > 0) {
        let totalReadingSec = 0;
        let totalReadingQ = 0;
        for (const r of readingAttemptsForMetrics) {
          totalReadingSec += (r.time_spent_seconds || 0);
          totalReadingQ += (r.total_questions || (r.answers ? r.answers.length : 0));
        }
        let totalWordCount = 0;
        let hasAllWordCounts = true;
        const passageIds = readingAttemptsForMetrics.map((r: any) => r.passage_id).filter(Boolean);
        if (passageIds.length > 0) {
          const passages = await db.collection('reading_passages')
            .find({ _id: { $in: passageIds.map((id: any) => typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id) } }, { projection: { word_count: 1 } })
            .toArray();
          const wordCountMap = new Map(passages.map((p: any) => [p._id.toString(), p.word_count || 0]));
          for (const r of readingAttemptsForMetrics) {
            const wordCount = wordCountMap.get(r.passage_id?.toString()) || 0;
            if (!wordCount) hasAllWordCounts = false;
            totalWordCount += wordCount;
          }
        } else hasAllWordCounts = false;
        const totalReadingMin = totalReadingSec > 0 ? totalReadingSec / 60 : 0;
        const readingWpm = hasAllWordCounts && totalReadingMin > 0 ? Math.round(totalWordCount / totalReadingMin) : 0;
        behavioralMetrics.reading = {
          avg_reading_speed_wpm: readingWpm,
          avg_time_per_question_seconds: totalReadingQ > 0 ? Math.round(totalReadingSec / totalReadingQ) : 0,
          total_passages_completed: readingAttemptsForMetrics.length,
          total_questions_attempted: totalReadingQ,
          total_reading_time_seconds: totalReadingSec,
        };
      }
    } catch (err: any) {
      this.logger.warn(`Could not compute advanced insights: ${err.message}`);
    }

    // 6. Speaking & Writing Radar Data preparation
    const speakingSkills = {
      ...(profile?.skills?.speaking || { total_submissions: 0, avg_overall_score: 0 }),
      radar_data: [
        { axis: 'Phát âm', key: 'pronunciation', value: profile?.skills?.speaking?.avg_pronunciation_score || 0, fullMark: 100 },
        { axis: 'Lưu loát', key: 'fluency', value: profile?.skills?.speaking?.avg_fluency_score || 0, fullMark: 100 },
        { axis: 'Ngữ pháp', key: 'grammar', value: profile?.skills?.speaking?.avg_grammar_score || 0, fullMark: 100 },
        { axis: 'Từ vựng', key: 'vocabulary', value: profile?.skills?.speaking?.avg_vocabulary_score || 0, fullMark: 100 },
        { axis: 'Mạch lạc', key: 'coherence', value: profile?.skills?.speaking?.avg_coherence_score || 0, fullMark: 100 },
        { axis: 'Nội dung', key: 'content', value: profile?.skills?.speaking?.avg_content_score || 0, fullMark: 100 },
      ],
    };

    const writingSkills = {
      ...(profile?.skills?.writing || { total_submissions: 0, avg_overall_score: 0 }),
      radar_data: [
        {
          axis: 'Đáp ứng đề',
          key: 'task_achievement',
          value: (profile?.skills?.writing as any)?.avg_task_achievement_score || (profile?.skills?.writing?.avg_overall_score ? Math.max(profile.skills.writing.avg_overall_score - 4, 0) : 0),
          fullMark: 100,
        },
        {
          axis: 'Mạch lạc',
          key: 'coherence',
          value: (profile?.skills?.writing as any)?.avg_coherence_score || 0,
          fullMark: 100,
        },
        {
          axis: 'Vốn từ vựng',
          key: 'lexical_resource',
          value: (profile?.skills?.writing as any)?.avg_lexical_resource_score || (profile?.skills?.writing as any)?.avg_vocabulary_score || 0,
          fullMark: 100,
        },
        {
          axis: 'Chuẩn ngữ pháp',
          key: 'grammatical_accuracy',
          value: (profile?.skills?.writing as any)?.avg_grammatical_accuracy_score || (profile?.skills?.writing as any)?.avg_grammar_score || 0,
          fullMark: 100,
        },
        {
          axis: 'Tính tự nhiên',
          key: 'naturalness',
          value: (profile?.skills?.writing as any)?.avg_naturalness_score || (profile?.skills?.writing?.avg_overall_score ? Math.max(profile.skills.writing.avg_overall_score - 6, 0) : 0),
          fullMark: 100,
        },
        {
          axis: 'Văn phong',
          key: 'register',
          value: (profile?.skills?.writing as any)?.avg_register_score || (profile?.skills?.writing?.avg_overall_score ? Math.max(profile.skills.writing.avg_overall_score - 2, 0) : 0),
          fullMark: 100,
        },
      ],
    };

    // Reading Radar Data & Sub-skills preparation
    const readingSubSkillsTotal: Record<string, { correct: number; total: number; accuracy: number }> = {};
    let readingAttemptsForRadar: any[] = [];
    try {
      const db = this.attemptModel.db;
      readingAttemptsForRadar = await db.collection('reading_attempts')
        .find({ user_id: userId, status: 'COMPLETED' },
          { projection: { skill_scores: 1, correct_count: 1, total_questions: 1, answers: 1, passage_id: 1 } })
        .toArray();

      for (const r of readingAttemptsForRadar) {
        if (r.skill_scores) {
          for (const [sk, sc] of Object.entries(r.skill_scores)) {
            if (sc && typeof sc === 'object') {
              const key = sk.toUpperCase();
              if (!readingSubSkillsTotal[key]) readingSubSkillsTotal[key] = { correct: 0, total: 0, accuracy: 0 };
              readingSubSkillsTotal[key].correct += (sc as any).correct || 0;
              readingSubSkillsTotal[key].total += (sc as any).total || 0;
            }
          }
        }
      }

      for (const k of Object.keys(readingSubSkillsTotal)) {
        const item = readingSubSkillsTotal[k];
        item.accuracy = item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0;
      }
    } catch {
      // ignore
    }

    const calcSkillAcc = (keys: string[], defaultVal: number): number => {
      let c = 0, t = 0;
      for (const k of keys) {
        if (readingSubSkillsTotal[k]) {
          c += readingSubSkillsTotal[k].correct;
          t += readingSubSkillsTotal[k].total;
        }
      }
      return t > 0 ? Math.round((c / t) * 100) : defaultVal;
    };

    const overallReadingAcc = profile?.skills?.reading?.accuracy_rate ||
      (readingAttemptsForRadar.length > 0
        ? Math.round((readingAttemptsForRadar.reduce((s: number, a: any) => s + (a.correct_count || 0), 0) /
          Math.max(1, readingAttemptsForRadar.reduce((s: number, a: any) => s + (a.total_questions || 1), 0))) * 100)
        : 0);

    const byPassageTypeDyn: Record<string, { total: number; correct: number; accuracy: number }> = {
      PART_6: { total: 0, correct: 0, accuracy: 0 },
      PART_7: { total: 0, correct: 0, accuracy: 0 },
      REAL_WORLD_TASK: { total: 0, correct: 0, accuracy: 0 },
      INFO_MATCHING: { total: 0, correct: 0, accuracy: 0 },
    };

    if (readingAttemptsForRadar.length > 0) {
      try {
        const db = this.attemptModel.db;
        const passageIds = readingAttemptsForRadar.map((r: any) => r.passage_id).filter(Boolean);
        const passages = await db.collection('reading_passages')
          .find({ _id: { $in: passageIds.map((id: any) => typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id) } }, { projection: { reading_type: 1 } })
          .toArray();
        const pTypeMap = new Map(passages.map((p: any) => [p._id.toString(), p.reading_type || 'PART_6']));

        for (const r of readingAttemptsForRadar) {
          const pType = pTypeMap.get(r.passage_id?.toString()) || 'PART_6';
          const qCount = r.total_questions || (r.answers ? r.answers.length : 0);
          const cCount = r.correct_count || 0;
          if (!byPassageTypeDyn[pType]) byPassageTypeDyn[pType] = { total: 0, correct: 0, accuracy: 0 };
          byPassageTypeDyn[pType].total += qCount;
          byPassageTypeDyn[pType].correct += cCount;
        }

        for (const k of Object.keys(byPassageTypeDyn)) {
          const item = byPassageTypeDyn[k];
          item.accuracy = item.total > 0 ? Math.min(100, Math.round((item.correct / item.total) * 100)) : 0;
        }
      } catch {
        // ignore
      }
    }

    const readingSkills = {
      ...(profile?.skills?.reading || { total_attempts: 0, total_correct: 0, accuracy_rate: 0 }),
      by_passage_type: readingAttemptsForRadar.length > 0 ? byPassageTypeDyn : (profile?.skills?.reading?.by_passage_type || {}),
      passages_completed: readingAttemptsForRadar.length || (profile?.skills?.reading as any)?.passages_completed || 0,
      accuracy_rate: overallReadingAcc,
      avg_overall_score: overallReadingAcc,
      radar_data: [
        {
          axis: 'Ý chính & Mục đích',
          key: 'main_idea',
          value: calcSkillAcc(['MAIN_IDEA', 'PURPOSE'], overallReadingAcc),
          fullMark: 100,
        },
        {
          axis: 'Chi tiết cụ thể',
          key: 'detail',
          value: calcSkillAcc(['DETAIL', 'SPECIFIC_INFORMATION', 'DETAIL_INFORMATION'], overallReadingAcc),
          fullMark: 100,
        },
        {
          axis: 'Suy luận ngữ cảnh',
          key: 'inference',
          value: calcSkillAcc(['INFERENCE', 'IMPLIED_INFORMATION'], overallReadingAcc),
          fullMark: 100,
        },
        {
          axis: 'Từ vựng ngữ cảnh',
          key: 'vocabulary',
          value: calcSkillAcc(['VOCABULARY', 'VOCABULARY_IN_CONTEXT'], overallReadingAcc),
          fullMark: 100,
        },
        {
          axis: 'Cấu trúc & Điền đoạn',
          key: 'text_completion',
          value: calcSkillAcc(['SENTENCE_INSERTION', 'PARTS_OF_SPEECH', 'VERB_TENSE'], overallReadingAcc),
          fullMark: 100,
        },
        {
          axis: 'Tham chiếu & Diễn đạt',
          key: 'reference_paraphrase',
          value: calcSkillAcc(['REFERENCE', 'PARAPHRASE', 'ATTITUDE', 'CAUSE_EFFECT'], overallReadingAcc),
          fullMark: 100,
        },
      ],
      by_sub_skill: readingSubSkillsTotal,
    };

    let pronunciationSkills = (profile?.skills as any)?.pronunciation;
    if (!pronunciationSkills || !pronunciationSkills.total_attempts) {
      try {
        const db = this.attemptModel.db;
        const pronAttempts = await db.collection('pronunciation_attempts')
          .find({ user_id: userId, status: 'COMPLETED' })
          .toArray();
        if (pronAttempts.length > 0) {
          const total = pronAttempts.length;
          const correct = pronAttempts.filter((p: any) =>
            (p.overall_score || 0) >= 70 || p.is_minimal_pair_correct === true || p.is_transcription_correct === true
          ).length;
          pronunciationSkills = {
            total_attempts: total,
            total_correct: correct,
            accuracy_rate: Math.round((correct / total) * 100),
          };
        } else {
          pronunciationSkills = { total_attempts: 0, total_correct: 0, accuracy_rate: 0 };
        }
      } catch (err) {
        pronunciationSkills = { total_attempts: 0, total_correct: 0, accuracy_rate: 0 };
      }
    }

    const enrichedSkills = {
      grammar: profile?.skills?.grammar || { total_attempts: 0, total_correct: 0, accuracy_rate: 0 },
      reading: readingSkills,
      listening: profile?.skills?.listening || { total_attempts: 0, total_correct: 0, accuracy_rate: 0 },
      speaking: speakingSkills,
      writing: writingSkills,
      vocabulary: profile?.skills?.vocabulary || { total_reviewed: 0, total_mastered: 0, accuracy_rate: 0 },
      pronunciation: pronunciationSkills,
    };

    // Recompute seven-day comparisons from the same daily records as the overview.
    const recentRubricFilter = { user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, created_at: { $gte: subDays(new Date(), 14) } };
    const [weeklyWriting, weeklySpeaking] = await Promise.all([
      this.attemptModel.db.collection('writing_submissions').find(recentRubricFilter).toArray(),
      this.attemptModel.db.collection('speaking_attempts').find(recentRubricFilter).toArray(),
    ]);
    const weekFor = (offset: number) => {
      const start = subDays(new Date(), offset + 6).toISOString().slice(0, 10);
      const end = subDays(new Date(), offset).toISOString().slice(0, 10);
      const rows = dailyStatsData.filter(d => d.date >= start && d.date <= end);
      const objective = (skill: string) => {
        const group = rows.filter(d => d.skill === skill);
        const attempts = group.reduce((sum, d) => sum + (d.questions_attempted || d.attempts || 0), 0);
        const correct = group.reduce((sum, d) => sum + ((d.questions_attempted || 0) > 0 ? (d.questions_correct || 0) : (d.correct || 0)), 0);
        return { attempts, correct, accuracy: attempts ? Math.round(correct / attempts * 100) : 0 };
      };
      const rubric = (skill: string) => {
        const group = (skill === 'writing' ? weeklyWriting : weeklySpeaking).filter(d => {
          const day = new Date(d.completed_at || d.created_at).toISOString().slice(0, 10);
          return day >= start && day <= end;
        });
        const graded = group.filter(d => typeof d.ai_evaluation?.overall_score === 'number' || typeof d.evaluation?.overall_score === 'number' || typeof d.raw_score === 'number' || Number(d.overall_score) > 0);
        const total = graded.reduce((sum, d) => sum + (d.evaluation?.overall_score ?? d.overall_score ?? 0), 0);
        return { submissions: group.length, graded_submissions: graded.length, avg_score: graded.length ? Math.round(total / graded.length * 10) / 10 : 0 };
      };
      const vocabulary = objective('vocabulary');
      return { grammar: objective('grammar'), reading: objective('reading'), listening: objective('listening'), pronunciation: objective('pronunciation'), writing: rubric('writing'), speaking: rubric('speaking'), vocabulary: { reviewed: vocabulary.attempts, accuracy: vocabulary.accuracy } };
    };
    const currentWeek = weekFor(0), previousWeek = weekFor(7);
    const weeklyComparison = {
      this_week: currentWeek, last_week: previousWeek,
      grammar_improvement: currentWeek.grammar.accuracy - previousWeek.grammar.accuracy,
      reading_improvement: currentWeek.reading.accuracy - previousWeek.reading.accuracy,
      listening_improvement: currentWeek.listening.accuracy - previousWeek.listening.accuracy,
      pronunciation_improvement: currentWeek.pronunciation.accuracy - previousWeek.pronunciation.accuracy,
      writing_improvement: currentWeek.writing.avg_score - previousWeek.writing.avg_score,
      speaking_improvement: currentWeek.speaking.avg_score - previousWeek.speaking.avg_score,
      vocabulary_improvement: currentWeek.vocabulary.accuracy - previousWeek.vocabulary.accuracy,
    };

    const growthAnalytics = {
      activity_overview: activityOverview,
      rolling_performance: rollingPerformance,
      time_growth: timeGrowth,
      context_performance: contextPerformance,
      advanced_insights: {
        confidence_accuracy: confidenceBreakdown,
        hint_analysis: hintAnalysis,
        behavioral_metrics: behavioralMetrics,
      },
    };

    // 6. Recent Practice History (Lịch sử luyện tập gần đây - Khu vực D)
    const recentHistory: Array<{
      id: string;
      skill: string;
      skill_label: string;
      title: string;
      score_display: string;
      is_passed: boolean;
      time_spent_formatted: string;
      created_at: string;
      review_url: string;
    }> = [];

    try {
      const db = this.attemptModel.db;
      const range = getDateRangeFromPeriod((['7d', '30d', '90d', 'all'].includes(period) ? period : '7d') as TimePeriod);
      const completedInPeriod = { $gte: range.gte, $lte: range.lte };
      const sessions = await db.collection('practice_sessions')
        .find({ user_id: userId, domain: { $in: ['GRAMMAR', 'LISTENING'] }, status: 'COMPLETED', isDeleted: { $ne: true }, completed_at: completedInPeriod })
        .sort({ completed_at: -1 })
        .limit(10)
        .toArray();
      const dictations = await db.collection('dictation_attempts')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, completed_at: completedInPeriod })
        .sort({ completed_at: -1 }).limit(10).toArray();

      const writings = await db.collection('writing_submissions')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, created_at: completedInPeriod })
        .sort({ created_at: -1 })
        .limit(5)
        .toArray();

      const speakings = await db.collection('speaking_attempts')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, created_at: completedInPeriod })
        .sort({ created_at: -1 })
        .limit(5)
        .toArray();

      const readings = await db.collection('reading_attempts')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, completed_at: completedInPeriod })
        .sort({ completed_at: -1 })
        .limit(5)
        .toArray();

      // Add reading attempts to recent history
      for (const r of readings) {
        const timeSec = r.time_spent_seconds || 0;
        const timeFmt = timeSec >= 60 ? `${Math.floor(timeSec / 60)}m ${timeSec % 60}s` : `${timeSec}s`;
        const score = r.score_percent || 0;
        const passageTitle = (r as any).passage_title || (r as any).title || 'Bài đọc';
        recentHistory.push({
          id: r._id ? r._id.toString() : '',
          skill: 'reading',
          skill_label: 'Đọc hiểu',
          title: passageTitle,
          score_display: `${score}% (${r.correct_count || 0}/${r.total_questions || 0})`,
          is_passed: score >= 60,
          time_spent_formatted: timeFmt,
          created_at: r.completed_at ? new Date(r.completed_at).toISOString() : new Date().toISOString(),
          review_url: `/reading`,
        });
      }

      for (const a of sessions) {
        const dom = a.domain.toLowerCase();
        const skillLabel = dom === 'listening' ? 'Nghe hiểu' : 'Ngữ pháp';
        const timeSec = a.metadata?.listening_result?.total_time_seconds ?? a.time_spent_seconds ?? 0;
        const timeFmt = timeSec >= 60 ? `${Math.floor(timeSec / 60)}m ${timeSec % 60}s` : `${timeSec}s`;
        const cleanTitle = sanitizeAndTranslateTopic(a.topic_name, a.exercise_type, dom);
        const part = a.metadata?.toeic_part;
        recentHistory.push({
          id: a._id ? a._id.toString() : '',
          skill: dom,
          skill_label: skillLabel,
          title: cleanTitle,
          score_display: `${a.score_percent ?? 0}% (${a.correct_answers ?? 0}/${a.total_questions ?? 0})`,
          is_passed: (a.score_percent ?? 0) >= 60,
          time_spent_formatted: timeFmt,
          created_at: new Date(a.completed_at).toISOString(),
          review_url: dom === 'listening' ? (part >= 1 && part <= 4 ? `/listening?view=history&result_kind=part${part}&result_id=${a._id}` : '/listening?view=history') : '/grammar',
        });
      }
      for (const a of dictations) {
        const score = a.score_percent ?? 0;
        const seconds = a.total_time_seconds || 0;
        recentHistory.push({ id: String(a._id), skill: 'listening', skill_label: 'Nghe chép chính tả', title: a.practice_state?.result?.title || 'Chép chính tả', score_display: `${score}% (${a.correct_blanks ?? 0}/${a.total_blanks ?? 0} ô)`, is_passed: score >= 60, time_spent_formatted: seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`, created_at: new Date(a.completed_at).toISOString(), review_url: `/listening?view=history&result_kind=dictation&result_id=dict_${a._id}` });
      }

      for (const w of writings) {
        const timeSec = w.writing_time_seconds || 0;
        const timeFmt = timeSec >= 60 ? `${Math.floor(timeSec / 60)}m ${timeSec % 60}s` : `${timeSec}s`;
        const score = w.overall_score || 0;
        const hasScore = typeof w.ai_evaluation?.overall_score === 'number' || typeof w.evaluation?.overall_score === 'number' || typeof w.raw_score === 'number' || Number(w.overall_score) > 0;
        const cleanTitle = sanitizeAndTranslateTopic(w.topic_name || w.task_title, (w as any).exercise_type, 'writing');
        recentHistory.push({
          id: w._id ? w._id.toString() : '',
          skill: 'writing',
          skill_label: 'Bài viết',
          title: cleanTitle,
          score_display: hasScore ? `${score}/100 điểm` : 'Chưa có điểm',
          is_passed: hasScore && score >= 60,
          time_spent_formatted: timeFmt,
          created_at: w.created_at ? new Date(w.created_at).toISOString() : new Date().toISOString(),
          review_url: `/writing`,
        });
      }

      for (const s of speakings) {
        const timeSec = s.recording_duration_seconds || 0;
        const timeFmt = timeSec >= 60 ? `${Math.floor(timeSec / 60)}m ${timeSec % 60}s` : `${timeSec}s`;
        const score = s.overall_score || 0;
        const cleanTitle = sanitizeAndTranslateTopic(s.topic_name, (s as any).exercise_type, 'speaking');
        recentHistory.push({
          id: s._id ? s._id.toString() : '',
          skill: 'speaking',
          skill_label: 'Bài nói',
          title: cleanTitle,
          score_display: `${score}/100 điểm`,
          is_passed: score >= 60,
          time_spent_formatted: timeFmt,
          created_at: s.created_at ? new Date(s.created_at).toISOString() : new Date().toISOString(),
          review_url: `/speaking`,
        });
      }

      // Add pronunciation attempts (IPA) to recent history
      const pronunciations = await db.collection('pronunciation_attempts')
        .find({ user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, completed_at: completedInPeriod })
        .sort({ completed_at: -1, created_at: -1 })
        .limit(10)
        .toArray();

      const pronExIds = pronunciations.map((p) => p.exercise_id).filter(Boolean);
      const pronExMap = new Map<string, any>();
      if (pronExIds.length > 0) {
        const exDocs = await db.collection('pronunciation_exercises')
          .find({ _id: { $in: pronExIds } })
          .toArray();
        for (const e of exDocs) {
          pronExMap.set(e._id.toString(), e);
        }
      }

      for (const p of pronunciations) {
        const timeSec = p.time_spent_seconds || p.preparation_time_seconds || 5;
        const timeFmt = timeSec >= 60 ? `${Math.floor(timeSec / 60)}m ${timeSec % 60}s` : `${timeSec}s`;
        const ex = p.exercise_id ? pronExMap.get(p.exercise_id.toString()) : null;
        const isPassed = (p.overall_score || 0) >= 70 || p.is_minimal_pair_correct === true || p.is_transcription_correct === true;

        const targetPhoneme = p.classification_snapshot?.target_phonemes?.[0] || ex?.target_phonemes?.[0] || '';
        const cleanPhoneme = targetPhoneme.replace(/^\/+|\/+$/g, '');

        let cleanTitle = ex?.title_vi || ex?.title;
        if (!cleanTitle) {
          if (targetPhoneme) {
            cleanTitle = `Luyện âm /${cleanPhoneme}/`;
          } else {
            cleanTitle = 'Luyện tập Ngữ âm IPA';
          }
        }

        const replays = Math.max(1, p.audio_replays_count || 1);
        const replaysText = replays > 1 ? ` • 🎧 ${replays} lần nghe` : '';

        recentHistory.push({
          id: p._id ? p._id.toString() : '',
          skill: 'pronunciation',
          skill_label: 'Ngữ âm IPA',
          title: cleanTitle,
          score_display: isPassed ? 'Đúng (100%)' : 'Chưa đúng (0%)',
          is_passed: isPassed,
          time_spent_formatted: `${timeFmt}${replaysText}`,
          created_at: p.completed_at
            ? new Date(p.completed_at).toISOString()
            : (p.created_at ? new Date(p.created_at).toISOString() : new Date().toISOString()),
          review_url: cleanPhoneme ? `/ipa?phoneme=${encodeURIComponent(cleanPhoneme)}&action=practice` : '/ipa',
        });
      }

      recentHistory.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    } catch (err: any) {
      this.logger.warn(`Could not compute recent history: ${err.message}`);
    }

    // 7. Chẩn đoán AI cho Top 5 lỗi cốt lõi & kế hoạch hành động
    const diagnosticStarted = Date.now();
    const { enrichedWeaknesses, aiDailySummary } = await this.generateDiagnosticInsights(
      userId,
      topWeaknesses,
      confidenceBreakdown.blind_spots_count,
    );

    const finishedAt = Date.now();
    if (finishedAt - dashboardStarted >= 2000 && finishedAt - this.lastDashboardTimingLogAt >= 10000) {
      this.lastDashboardTimingLogAt = finishedAt;
      this.logger.warn(JSON.stringify({ event: 'dashboard_slow_phases', initial_reads_ms: initialReadsMs,
        other_work_ms: diagnosticStarted - dashboardStarted - initialReadsMs,
        diagnostic_ms: finishedAt - diagnosticStarted, total_ms: finishedAt - dashboardStarted, sampled: true }));
    }

    return {
      skills: enrichedSkills,
      weekly_comparison: weeklyComparison,
      top_weaknesses: enrichedWeaknesses,
      ai_daily_summary: aiDailySummary,
      today_stats: todayBySkill,
      growth_analytics: growthAnalytics,
      recent_history: recentHistory.slice(0, 10),
      period: period,
    };
  }

  /**
   * Get single-day drilldown details for a user
   */
  async getDayDetail(userId: string, date: string): Promise<any> {
    const rawSkills = await this.dailyService.getDateStats(userId, date);
    const dateObj = new Date(date);
    const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const fullDayNames = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
    const dayName = isNaN(dateObj.getTime()) ? '' : dayNames[dateObj.getDay()];
    const fullDateLabel = isNaN(dateObj.getTime())
      ? date
      : `${fullDayNames[dateObj.getDay()]}, ${dateObj.getDate()} thg ${dateObj.getMonth() + 1}`;

    const SKILL_CONFIG: Record<string, { name: string; icon: string; is_rubric: boolean }> = {
      reading: { name: 'Đọc hiểu', icon: '📖', is_rubric: false },
      listening: { name: 'Nghe hiểu', icon: '🎧', is_rubric: false },
      grammar: { name: 'Ngữ pháp', icon: '📚', is_rubric: false },
      vocabulary: { name: 'Từ vựng', icon: '📝', is_rubric: false },
      writing: { name: 'Viết', icon: '✍️', is_rubric: true },
      speaking: { name: 'Nói', icon: '🎤', is_rubric: true },
    };

    let totalTime = 0;
    let totalQuestions = 0;
    let totalCorrect = 0;
    let totalExercises = 0;
    const skillsPracticed: any[] = [];

    for (const d of rawSkills) {
      const cfg = SKILL_CONFIG[d.skill] || { name: d.skill, icon: '⚡', is_rubric: false };
      totalTime += (d.time_spent_seconds || 0);

      if (cfg.is_rubric) {
        let subs = d.submissions || 0;
        if (d.skill === 'writing') {
          try {
            const db = this.attemptModel.db;
            const actualWritings = await db.collection('writing_submissions').countDocuments({
              user_id: userId,
              $or: [
                { created_at: { $gte: new Date(`${date}T00:00:00.000Z`), $lte: new Date(`${date}T23:59:59.999Z`) } },
                { completed_at: { $gte: new Date(`${date}T00:00:00.000Z`), $lte: new Date(`${date}T23:59:59.999Z`) } },
              ],
            });
            if (actualWritings > 0) subs = actualWritings;
          } catch { }
        }
        if (d.skill === 'speaking') {
          try {
            const db = this.attemptModel.db;
            const actualSpeakings = await db.collection('speaking_attempts').find({
              user_id: userId,
              $or: [
                { created_at: { $gte: new Date(`${date}T00:00:00.000Z`), $lte: new Date(`${date}T23:59:59.999Z`) } },
                { completed_at: { $gte: new Date(`${date}T00:00:00.000Z`), $lte: new Date(`${date}T23:59:59.999Z`) } },
              ],
              isDeleted: { $ne: true },
            }).toArray();
            if (actualSpeakings.length > 0) {
              subs = actualSpeakings.length;
              const sumOverall = actualSpeakings.reduce((acc: number, a: any) => acc + (a.overall_score || 0), 0);
              const sumPron = actualSpeakings.reduce((acc: number, a: any) => acc + (a.pronunciation_score || 0), 0);
              const sumFlu = actualSpeakings.reduce((acc: number, a: any) => acc + (a.fluency_score || 0), 0);
              const sumGram = actualSpeakings.reduce((acc: number, a: any) => acc + (a.grammar_score || 0), 0);
              const sumVoc = actualSpeakings.reduce((acc: number, a: any) => acc + (a.vocabulary_score || 0), 0);
              const sumCoh = actualSpeakings.reduce((acc: number, a: any) => acc + (a.coherence_score || 0), 0);
              const sumCont = actualSpeakings.reduce((acc: number, a: any) => acc + (a.content_score || 0), 0);
              const sumDur = actualSpeakings.reduce((acc: number, a: any) => acc + (a.recording_duration_seconds || 0), 0);

              d.avg_overall_score = Math.round((sumOverall / subs) * 10) / 10;
              d.avg_pronunciation_score = Math.round((sumPron / subs) * 10) / 10;
              d.avg_fluency_score = Math.round((sumFlu / subs) * 10) / 10;
              d.avg_grammar_score = Math.round((sumGram / subs) * 10) / 10;
              d.avg_vocabulary_score = Math.round((sumVoc / subs) * 10) / 10;
              d.avg_coherence_score = Math.round((sumCoh / subs) * 10) / 10;
              d.avg_content_score = Math.round((sumCont / subs) * 10) / 10;
              if (sumDur > 0) d.time_spent_seconds = sumDur;

              // Self-heal daily record
              if (d.submissions !== subs) {
                this.dailyService.dailyModel.updateOne(
                  { user_id: userId, skill: 'speaking', date },
                  {
                    $set: {
                      submissions: subs,
                      avg_overall_score: d.avg_overall_score,
                      avg_pronunciation_score: d.avg_pronunciation_score,
                      avg_fluency_score: d.avg_fluency_score,
                      avg_grammar_score: d.avg_grammar_score,
                      avg_vocabulary_score: d.avg_vocabulary_score,
                      avg_coherence_score: d.avg_coherence_score,
                      avg_content_score: d.avg_content_score,
                      time_spent_seconds: d.time_spent_seconds,
                    },
                  }
                ).catch(() => { });
              }
            } else if (subs > 0) {
              subs = 0;
            }
          } catch { }
        }
        totalExercises += subs;
        if (subs > 0 || (d.time_spent_seconds || 0) > 0) {
          skillsPracticed.push({
            skill: d.skill,
            skill_name: cfg.name,
            icon: cfg.icon,
            is_rubric: true,
            submissions: subs,
            exercises_count: subs,
            overall_score: d.avg_overall_score || 0,
            avg_overall_score: d.avg_overall_score || 0,
            time_spent_seconds: d.time_spent_seconds || 0,
            sub_scores: d.skill === 'speaking' ? {
              pronunciation: d.avg_pronunciation_score || 0,
              fluency: d.avg_fluency_score || 0,
              grammar: d.avg_grammar_score || 0,
              vocabulary: d.avg_vocabulary_score || 0,
              coherence: d.avg_coherence_score || 0,
              content: d.avg_content_score || 0,
            } : {
              task_achievement: d.avg_task_achievement_score || 0,
              coherence: d.avg_coherence_score || 0,
              lexical_resource: d.avg_lexical_resource_score || 0,
              grammatical_accuracy: d.avg_grammatical_accuracy_score || 0,
              naturalness: d.avg_naturalness_score || 0,
              register: d.avg_register_score || 0,
            },
          });
        }
      } else {
        const qAtt = (d.skill === 'reading' || d.skill === 'listening')
          ? ((d.questions_attempted || 0) > 0 ? d.questions_attempted : (d.attempts || 0))
          : ((d.attempts || 0) > 0 ? d.attempts : (d.questions_attempted || 0));
        const qCor = (d.skill === 'reading' || d.skill === 'listening')
          ? ((d.questions_correct || 0) > 0 ? d.questions_correct : (d.correct || 0))
          : ((d.correct || 0) > 0 ? d.correct : (d.questions_correct || 0));
        totalQuestions += qAtt;
        totalCorrect += qCor;
        totalExercises += (d.passages_completed || 0);

        if (qAtt > 0 || (d.time_spent_seconds || 0) > 0) {
          const acc = qAtt > 0 ? Math.round((qCor / qAtt) * 100) : 0;
          const avgSec = qAtt > 0 ? Math.round((d.time_spent_seconds || 0) / qAtt) : 0;



          skillsPracticed.push({
            skill: d.skill,
            skill_name: cfg.name,
            icon: cfg.icon,
            is_rubric: false,
            questions_attempted: qAtt,
            questions_correct: qCor,
            accuracy: acc,
            exercises_completed: d.passages_completed || 0,
            exercises_count: d.passages_completed || 0,
            time_spent_seconds: d.time_spent_seconds || 0,
            avg_time_per_question: avgSec,
          });
        }
      }
    }

    const accuracy = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
    const m = Math.round(totalTime / 60);
    const h = Math.floor(m / 60);
    const timeFormatted = h > 0 ? `${h}h ${m % 60}m` : `${m}m`;

    return {
      date,
      day_name: dayName,
      full_date_label: fullDateLabel,
      has_activity: totalTime > 0 || totalQuestions > 0 || totalExercises > 0,
      summary: {
        practice_time_seconds: totalTime,
        practice_time_formatted: timeFormatted,
        exercises_completed: totalExercises,
        questions_attempted: totalQuestions,
        questions_correct: totalCorrect,
        accuracy,
      },
      skills_practiced: skillsPracticed,
    };
  }

  // ==========================================================================
  // PRIVATE METHODS
  // ==========================================================================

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

  private async generateDiagnosticInsights(
    userId: string,
    topWeaknesses: any[],
    blindSpotsCount: number,
  ): Promise<{
    enrichedWeaknesses: any[];
    aiDailySummary: any;
  }> {
    if (!topWeaknesses || topWeaknesses.length === 0) {
      return {
        enrichedWeaknesses: [],
        aiDailySummary: {
          status_badge: '🟢 Kiểm soát tốt',
          headline: 'Chưa phát hiện điểm yếu nghiêm trọng nào trong các lần làm bài gần đây.',
          total_critical_count: 0,
          other_mistakes_count: 0,
          next_morning_plan: [
            {
              step: 1,
              duration: '5 phút',
              title: 'Duy trì phản xạ từ vựng',
              action_text: 'Vào ôn 10 thẻ từ vựng SRS',
              action_url: '/vocabulary/notebook',
            },
            {
              step: 2,
              duration: '10 phút',
              title: 'Luyện 1 bài đọc hoặc nghe mới',
              action_text: 'Chọn bài đọc ngẫu nhiên',
              action_url: '/reading',
            },
          ],
        },
      };
    }

    const scored = topWeaknesses.map((w) => {
      let score = (w.total_mistakes || 1) * 12 + (100 - (w.accuracy_rate || 0)) * 0.8;
      const last5 = w.last_5_attempts || [];
      const recentFails = last5.slice(-2).filter((x: boolean) => !x).length;
      if (recentFails === 2) score += 25;
      if (w.cefr_level === 'A1' || w.cefr_level === 'A2') score += 20;
      if (blindSpotsCount > 0) score += 10;

      let severityLevel: 'CRITICAL' | 'BLIND_SPOT' | 'MODERATE' = 'MODERATE';
      let severityLabel = '🟡 Cần củng cố';
      if (score >= 70 || (w.total_mistakes || 0) >= 3) {
        severityLevel = 'CRITICAL';
        severityLabel = '🔴 Nghiêm trọng nhất';
      } else if (recentFails >= 1 && (w.total_attempts || 0) >= 5) {
        severityLevel = 'BLIND_SPOT';
        severityLabel = '🔴 Điểm mù nhận thức';
      }

      const topicLower = (w.topic_name || w.target_id || '').toLowerCase();
      let contextHint = 'Part 5 & Part 6 (Giao tiếp công sở & Thương mại)';
      let rootCause = 'Hay bị nhầm lẫn khi gặp cấu trúc câu phức hoặc phân vân giữa 2 đáp án gần nghĩa.';
      let examTrap = 'Bẫy đề thi: Chú ý các từ hạn định và cụm từ đứng liền trước chỗ trống.';
      let nextMorningStep = 'Làm lại các câu sai của chủ đề này trong Sổ tay câu sai.';

      if (topicLower.includes('article') || topicLower.includes('mạo từ')) {
        contextHint = 'Part 5 & Part 6 (Thư tín thương mại, Đơn đặt hàng)';
        rootCause = 'Dễ nhầm giữa mạo từ xác định "the" và không xác định "a/an" trước danh từ đã nhắc tới trước đó.';
        examTrap = 'Bẫy danh từ đếm được vs không đếm được và danh từ số nhiều không đi với "a/an".';
        nextMorningStep = 'Dành 4 phút đọc lại quy tắc "Danh từ đã xác định" trong Sổ tay ngữ pháp.';
      } else if (topicLower.includes('tense') || topicLower.includes('thì')) {
        contextHint = 'Part 5 (Báo cáo tài chính, Lịch trình công tác)';
        rootCause = 'Bị nhầm lẫn dấu hiệu thời gian giữa Quá khứ đơn (mốc thời gian cũ) và Hiện tại hoàn thành (kéo dài đến nay).';
        examTrap = 'Bẫy mệnh đề trạng ngữ chỉ thời gian như "since", "for", "over the past...".';
        nextMorningStep = 'Luyện 3 câu trắc nghiệm bẫy Thì trong Sổ tay câu sai.';
      } else if (topicLower.includes('preposition') || topicLower.includes('giới từ')) {
        contextHint = 'Part 5 & Part 7 (Hợp đồng, Quy định an toàn lao động)';
        rootCause = 'Dịch word-by-word từ tiếng Việt thay vì học theo cụm cố định (collocation) đi kèm động từ/tính từ.';
        examTrap = 'Bẫy giới từ chỉ thời gian vs nơi chốn (in, on, at, by, within).';
        nextMorningStep = 'Học thuộc 5 cụm giới từ cố định xuất hiện trong các câu sai.';
      } else if (topicLower.includes('relative') || topicLower.includes('quan hệ')) {
        contextHint = 'Part 6 & Part 7 (Thông báo nội bộ, Bài viết giới thiệu)';
        rootCause = 'Chưa xác định đúng đại từ quan hệ thay thế cho người hay vật khi có mệnh đề xen giữa.';
        examTrap = 'Bẫy lược bỏ đại từ quan hệ và rút gọn mệnh đề dạng V-ing / V-ed.';
        nextMorningStep = 'Xem lại cấu trúc rút gọn mệnh đề quan hệ dạng V-ing / V-ed.';
      } else if (topicLower.includes('inference') || topicLower.includes('suy luận')) {
        contextHint = 'Part 7 (Email đàm phán, Bản tin doanh nghiệp)';
        rootCause = 'Đọc lướt qua các từ khóa mang tính phủ định hoặc hạn định (hardly, rarely, except).';
        examTrap = 'Bẫy suy diễn quá đà vượt khỏi thông tin bài đọc cung cấp.';
        nextMorningStep = 'Đọc lại đoạn văn và gạch chân câu then chốt (key sentence).';
      }

      // Evidence reliability calculation
      const totalAtt = w.total_attempts || 0;
      let evidenceReliability: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
      let evidenceLabel = 'Ít dữ liệu (< 3 câu)';
      if (totalAtt >= 5) {
        evidenceReliability = 'HIGH';
        evidenceLabel = 'Độ tin cậy cao (≥ 5 câu)';
      } else if (totalAtt >= 3) {
        evidenceReliability = 'MEDIUM';
        evidenceLabel = 'Độ tin cậy vừa (3-4 câu)';
      }

      // Recovery status from last_5_attempts
      let recoveryStatus = {
        status: 'NEW',
        label: '⚪ Mới phát hiện',
        desc: 'Cần làm thêm bài tập để đo lường tiến trình khắc phục',
      };
      if (last5.length >= 3) {
        const last3 = last5.slice(-3);
        const last2 = last5.slice(-2);
        if (last3.every((x: boolean) => x === true)) {
          recoveryStatus = {
            status: 'RECOVERING',
            label: '🟢 Đang khắc phục tốt',
            desc: '3 câu gần nhất đều chọn đúng, kiến thức đang vững dần',
          };
        } else if (last2.every((x: boolean) => x === false)) {
          recoveryStatus = {
            status: 'RECURRENT',
            label: '🔴 Đang tái diễn liên tiếp',
            desc: '2 câu gần nhất đều chọn sai, cần xem lại lý thuyết trước khi luyện tiếp',
          };
        } else {
          recoveryStatus = {
            status: 'FLUCTUATING',
            label: '🟡 Phong độ chưa ổn định',
            desc: 'Tỉ lệ đúng sai còn xen kẽ, cần làm thêm bài củng cố',
          };
        }
      }

      const domainParam = (w.weakness_type || 'grammar').toLowerCase();
      const cleanTopic = sanitizeAndTranslateTopic(w.topic_name, w.target_id, domainParam);
      const topicParam = encodeURIComponent(cleanTopic || w.target_id || '');
      const practiceActionUrl = `/practice?domain=${domainParam}&topic=${topicParam}`;

      return {
        ...w,
        topic_name: cleanTopic,
        display_topic: cleanTopic,
        severity_score: Math.round(score),
        severity_level: severityLevel,
        severity_label: severityLabel,
        evidence_reliability: evidenceReliability,
        evidence_label: evidenceLabel,
        recovery_status: recoveryStatus,
        practice_action_url: practiceActionUrl,
        context_hint: contextHint,
        root_cause: rootCause,
        exam_trap: examTrap,
        next_morning_step: nextMorningStep,
      };
    });

    scored.sort((a, b) => b.severity_score - a.severity_score);
    const top5 = scored.slice(0, 5);
    const otherMistakesCount = Math.max(scored.length - 5, 0);

    const hasCritical = top5.some((x) => x.severity_level === 'CRITICAL');
    const hasBlindSpot = top5.some((x) => x.severity_level === 'BLIND_SPOT');

    let statusBadge = hasCritical
      ? '🔴 Phát hiện lỗi lặp lại nghiêm trọng'
      : hasBlindSpot
        ? '⚠️ Cần xử lý điểm mù nhận thức'
        : '🟡 Cần củng cố kiến thức';

    let headline = hasCritical
      ? `Hệ thống đã phát hiện ${top5.length} lỗ hổng kiến thức cốt lõi đang kéo tụt điểm số của bạn nhiều nhất. Hãy ưu tiên xử lý trước khi làm đề mới.`
      : `Bạn có ${top5.length} điểm cần lưu ý để cải thiện độ chính xác và tránh các bẫy đề thi thường gặp.`;

    const topTopic = top5[0]?.topic_name || top5[0]?.target_id || 'Ngữ pháp';
    const topType = top5[0]?.weakness_type || 'grammar';

    let nextMorningPlan = [
      {
        step: 1,
        duration: '4 phút',
        title: `Nạp lại quy tắc cốt lõi: ${topTopic}`,
        action_text: 'Xem lý thuyết chuyên đề',
        action_url: topType === 'grammar' ? `/grammar?search=${encodeURIComponent(topTopic)}` : `/${topType}`,
      },
      {
        step: 2,
        duration: '5 phút',
        title: `Làm lại các câu sai của ${topTopic}`,
        action_text: 'Mở Sổ tay câu sai',
        action_url: `/practice/mistakes?domain=${topType.toUpperCase()}&topic=${encodeURIComponent(topTopic)}`,
      },
      {
        step: 3,
        duration: '5 phút',
        title: 'Luyện 3 câu củng cố theo ngữ cảnh',
        action_text: 'Luyện tập thực hành',
        action_url: '/practice',
      },
    ];

    // =========================================================================
    // NÂNG CẤP AI: KẾT NỐI AI-SERVICE ĐỂ CHẨN ĐOÁN CÁ NHÂN HÓA QUA NGỮ CẢNH & CÂU SAI
    // =========================================================================
    try {
      const today = new Date().toISOString().split('T')[0];
      const cacheKey = `ai:diagnosis:${userId}:${today}`;
      const cached = await this.redisService.get<any>(cacheKey);

      if (cached && cached.diagnosed_weaknesses) {
        this.logger.log(`⚡ [AI Diagnosis] Lấy kết quả chẩn đoán từ Redis cache cho user: ${userId}`);
        const diagMap = new Map<string, any>(
          cached.diagnosed_weaknesses.map((item: any) => [
            `${(item.skill || '').toLowerCase()}:${(item.topic_name || '').toLowerCase()}`,
            item,
          ]),
        );

        const enrichedWithCache = top5.map((w) => {
          const key = `${(w.weakness_type || w.skill || 'grammar').toLowerCase()}:${(w.topic_name || '').toLowerCase()}`;
          const aiItem = diagMap.get(key);
          if (aiItem) {
            return {
              ...w,
              root_cause: aiItem.root_cause || w.root_cause,
              exam_trap: aiItem.exam_trap || w.exam_trap,
              context_hint: aiItem.context_hint || w.context_hint,
              next_morning_step: aiItem.next_morning_step || w.next_morning_step,
            };
          }
          return w;
        });

        return {
          enrichedWeaknesses: enrichedWithCache,
          aiDailySummary: {
            status_badge: cached.status_badge || statusBadge,
            headline: cached.headline || headline,
            total_critical_count: top5.length,
            other_mistakes_count: otherMistakesCount,
            next_morning_plan: cached.next_morning_plan && cached.next_morning_plan.length > 0 ? cached.next_morning_plan : nextMorningPlan,
          },
        };
      }

      // 1. Gom các câu sai thực tế của từng topic để gửi cho AI
      const db = this.attemptModel.db;
      const weaknessesPayload = await Promise.all(
        top5.map(async (w) => {
          const targetId = w.target_id || '';
          const topicName = w.topic_name || '';
          const domain = (w.weakness_type || w.skill || 'grammar').toLowerCase();

          // Tìm các câu sai cụ thể từ user_mistakes hoặc practice_attempts
          let sampleMistakes: any[] = [];
          try {
            const mistakes = await db.collection('user_mistakes')
              .find({
                user_id: userId,
                $or: [
                  { 'classification_snapshot.grammar_knowledge_id': targetId },
                  { 'classification_snapshot.context_id': targetId },
                  { topic_name_vi: topicName },
                  { 'classification_snapshot.domain': domain.toUpperCase() },
                ],
              })
              .sort({ created_at: -1 })
              .limit(3)
              .toArray();

            sampleMistakes = mistakes.map((m: any) => ({
              question: m.question_text,
              user_answer: m.user_answer,
              correct_answer: m.correct_answer,
              context_name: m.classification_snapshot?.context_path?.join(' > ') || '',
              domain: m.classification_snapshot?.domain || domain,
            }));
          } catch { }

          return {
            topic_name: topicName,
            skill: domain,
            accuracy_rate: w.accuracy_rate,
            total_mistakes: w.total_mistakes,
            total_attempts: w.total_attempts,
            cefr_level: w.cefr_level,
            sample_mistakes: sampleMistakes,
          };
        }),
      );

      // 2. Gọi sang ai-service thông qua DiscoveryClient
      const aiResponse = await this.discoveryClient.callService<any>(
        'ai',
        `/ai/evaluations/diagnose-weaknesses/${userId}`,
        {
          method: 'POST',
          body: {
            weaknesses: weaknessesPayload,
            blind_spots_count: blindSpotsCount,
          },
          timeout: 10000,
        },
      );

      if (aiResponse && aiResponse.diagnosed_weaknesses && Array.isArray(aiResponse.diagnosed_weaknesses)) {
        this.logger.log(`🤖 [AI Diagnosis] Đã nhận phân tích AI chẩn đoán điểm yếu cá nhân hóa cho user: ${userId}`);

        // Lưu Redis cache 24h (86400s)
        await this.redisService.set(cacheKey, aiResponse, 86400).catch(() => { });

        const diagMap = new Map<string, any>(
          aiResponse.diagnosed_weaknesses.map((item: any) => [
            `${(item.skill || '').toLowerCase()}:${(item.topic_name || '').toLowerCase()}`,
            item,
          ]),
        );

        const enrichedWithAI = top5.map((w) => {
          const key = `${(w.weakness_type || w.skill || 'grammar').toLowerCase()}:${(w.topic_name || '').toLowerCase()}`;
          const aiItem = diagMap.get(key);
          if (aiItem) {
            return {
              ...w,
              root_cause: aiItem.root_cause || w.root_cause,
              exam_trap: aiItem.exam_trap || w.exam_trap,
              context_hint: aiItem.context_hint || w.context_hint,
              next_morning_step: aiItem.next_morning_step || w.next_morning_step,
            };
          }
          return w;
        });

        return {
          enrichedWeaknesses: enrichedWithAI,
          aiDailySummary: {
            status_badge: aiResponse.status_badge || statusBadge,
            headline: aiResponse.headline || headline,
            total_critical_count: top5.length,
            other_mistakes_count: otherMistakesCount,
            next_morning_plan: aiResponse.next_morning_plan && aiResponse.next_morning_plan.length > 0 ? aiResponse.next_morning_plan : nextMorningPlan,
          },
        };
      }
    } catch (aiErr: any) {
      this.logger.warn(`[AI Diagnosis] Không thể gọi AI service hoặc timeout: ${aiErr?.message}. Dùng rule-based fallback.`);
    }

    return {
      enrichedWeaknesses: top5,
      aiDailySummary: {
        status_badge: statusBadge,
        headline,
        total_critical_count: top5.length,
        other_mistakes_count: otherMistakesCount,
        next_morning_plan: nextMorningPlan,
      },
    };
  }
}
