// Service quản lý hồ sơ năng lực nói và điểm yếu của học viên.


import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { normalizeToRelativePath } from '@libs/common/src';
import {
  UserSpeakingProfile,
  UserSpeakingProfileModel,
  UserSpeakingProfileDocument,
  ChronicPhonemeError,
  ChronicGrammarError,
  PhonemeSkillItem,
  PhonemeRecentEvent,
} from '../schemas/user-speaking-profile.schema';
import { SpeakingAttemptDocument } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysisDocument } from '../schemas/speaking-analysis.schema';
import { SpeakingExerciseDocument } from '../schemas/speaking-exercise.schema';
import {
  computePhonemeMastery,
  createDefaultEvidenceStats,
  PhonemeEvidenceStats,
} from '../utils/ipa-mastery-calculator';

@Injectable()
export class UserSpeakingProfileService {
  private readonly logger = new Logger(UserSpeakingProfileService.name);

  constructor(
    @InjectModel(UserSpeakingProfile.name)
    private readonly profileModel: UserSpeakingProfileModel,
  ) {}

  /**
   * Lấy hoặc khởi tạo hồ sơ Speaking của user
   */
  async getOrCreateProfile(userId: string): Promise<UserSpeakingProfileDocument> {
    let profile = await this.profileModel.findOne({ user_id: userId }).exec();
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_practice_sessions: 0,
        total_speaking_seconds: 0,
        overall_speaking_score: 0,
        radar_skills: {
          pronunciation: 0,
          fluency: 0,
          grammar: 0,
          vocabulary: 0,
          task_achievement: 0,
          naturalness: 0,
        },
        exercise_type_stats: {},
        context_stats: {},
        grammar_target_stats: {},
        chronic_weaknesses: {
          top_phoneme_errors: [],
          top_grammar_errors: [],
          average_wpm: 0,
          is_frequent_pauser: false,
        },
        insights: {
          strongest_area: 'Chưa đủ dữ liệu',
          weakest_area: 'Chưa đủ dữ liệu',
          recommended_focus_vi: 'Bắt đầu làm các bài tập Read Aloud hoặc Short Dialogue',
        },
        last_calculated_at: new Date(),
      });
    }
    return profile;
  }

  /**
   * Cập nhật hồ sơ Speaking từ kết quả phân tích AI chi tiết (SpeakingAnalysis)
   */
  async updateProfileFromAnalysis(
    userId: string,
    exercise: SpeakingExerciseDocument,
    attempt: SpeakingAttemptDocument,
    analysis: SpeakingAnalysisDocument,
  ): Promise<UserSpeakingProfileDocument> {
    try {
      const profile = await this.getOrCreateProfile(userId);
      const prevSessions = profile.total_practice_sessions || 0;
      const newSessions = prevSessions + 1;

      // 1. Cập nhật thời lượng & số phiên
      profile.total_practice_sessions = newSessions;
      profile.total_speaking_seconds =
        (profile.total_speaking_seconds || 0) + (attempt.recording_duration_seconds || 0);

      // 2. Cập nhật Radar 6 kỹ năng cốt lõi (Rolling weighted average)
      const currentRadar = profile.radar_skills || {
        pronunciation: 0,
        fluency: 0,
        grammar: 0,
        vocabulary: 0,
        task_achievement: 0,
        naturalness: 0,
      };

      const pScore = analysis.pronunciation_analysis?.score ?? attempt.pronunciation_score ?? 0;
      const fScore = analysis.fluency_analysis?.score ?? attempt.fluency_score ?? 0;
      const gScore = analysis.grammar_analysis?.score ?? attempt.grammar_score ?? 0;
      const vScore = analysis.vocabulary_analysis?.score ?? attempt.vocabulary_score ?? 0;
      const tScore = analysis.task_achievement_analysis?.score ?? attempt.content_score ?? 0;
      const nScore = analysis.naturalness_analysis?.score ?? attempt.coherence_score ?? 0;

      // Tính toán EWMA (Exponential Moving Average với alpha = 0.25) chuẩn hóa
      const updateEwma = (oldVal: number, newVal: number) => {
        if (!oldVal || oldVal === 0) return Math.round(newVal);
        return Math.round(0.25 * newVal + 0.75 * oldVal);
      };

      const normalizedExType = (exercise.exercise_type || 'READ_ALOUD').toUpperCase();
      const isControlled = ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(normalizedExType);
      const isGuided = ['DESCRIBE_PICTURE', 'ANSWER_QUESTION'].includes(normalizedExType);

      profile.radar_skills = {
        pronunciation: updateEwma(currentRadar.pronunciation || 0, pScore),
        fluency: updateEwma(currentRadar.fluency || 0, fScore),
        grammar: isControlled
          ? (currentRadar.grammar || 0)
          : updateEwma(currentRadar.grammar || 0, gScore),
        vocabulary: isControlled
          ? (currentRadar.vocabulary || 0)
          : updateEwma(currentRadar.vocabulary || 0, vScore),
        task_achievement: isControlled
          ? (currentRadar.task_achievement || 0)
          : updateEwma(currentRadar.task_achievement || 0, tScore),
        naturalness: isControlled || isGuided
          ? (currentRadar.naturalness || 0)
          : updateEwma(currentRadar.naturalness || 0, nScore),
      };

      // Điểm tổng quát
      const radarValues = Object.values(profile.radar_skills);
      profile.overall_speaking_score = Math.round(
        radarValues.reduce((sum, val) => sum + val, 0) / radarValues.length,
      );

      // 3. Thống kê theo từng dạng bài (Exercise Type Breakdown)
      const exType = exercise.exercise_type || 'READ_ALOUD';
      const stats = profile.exercise_type_stats || {};
      const currentExStat = stats[exType] || { attempts: 0, avg_score: 0 };
      const newExAttempts = (currentExStat.attempts || 0) + 1;
      const newExAvg = Math.round(
        ((currentExStat.avg_score || 0) * (currentExStat.attempts || 0) +
          (attempt.overall_score || 0)) /
          newExAttempts,
      );

      stats[exType] = {
        attempts: newExAttempts,
        avg_score: newExAvg,
        last_attempt_at: new Date(),
      };
            profile.exercise_type_stats = stats;

      // 3.1. Thống kê tiến độ theo Ngữ cảnh giao tiếp (Context Progress)
      if (exercise.context_id) {
        const cStats = (profile.context_stats || {}) as any;
        const ctxKey = exercise.context_id;
        const prevC = cStats[ctxKey] || {
          context_id: exercise.context_id,
          context_name: exercise.context_path?.join(' > '),
          attempts: 0,
          avg_score: 0,
        };
        const newCAttempts = (prevC.attempts || 0) + 1;
        const newCAvg = Math.round(
          ((prevC.avg_score || 0) * (prevC.attempts || 0) + (attempt.overall_score || 0)) / newCAttempts,
        );
        cStats[ctxKey] = {
          context_id: exercise.context_id,
          context_name: exercise.context_path?.join(' > ') || prevC.context_name,
          attempts: newCAttempts,
          avg_score: newCAvg,
          last_practiced_at: new Date(),
        };
        profile.context_stats = cStats;
      }

      // 3.2. Thống kê tiến độ theo Ngữ pháp mục tiêu (Target Grammar Progress)
      if (Array.isArray(analysis.grammar_target_evaluation) && analysis.grammar_target_evaluation.length > 0) {
        const gStats = (profile.grammar_target_stats || {}) as any;
        for (const gt of analysis.grammar_target_evaluation) {
          if (!gt.grammar_id) continue;
          const prevG = gStats[gt.grammar_id] || {
            grammar_id: gt.grammar_id,
            grammar_name: gt.grammar_name,
            attempts: 0,
            avg_score: 0,
          };
          const newGAttempts = (prevG.attempts || 0) + 1;
          const newGAvg = Math.round(
            ((prevG.avg_score || 0) * (prevG.attempts || 0) + (gt.score ?? attempt.overall_score ?? 0)) / newGAttempts,
          );
          gStats[gt.grammar_id] = {
            grammar_id: gt.grammar_id,
            grammar_name: gt.grammar_name || prevG.grammar_name,
            attempts: newGAttempts,
            avg_score: newGAvg,
            last_practiced_at: new Date(),
          };
        }
        profile.grammar_target_stats = gStats;
      }

      // 4. Cập nhật Điểm yếu cố hữu (Chronic Weaknesses)
      const weaknesses = profile.chronic_weaknesses || {
        top_phoneme_errors: [],
        top_grammar_errors: [],
        average_wpm: 0,
        is_frequent_pauser: false,
      };

      // Lưu ý: Lỗi âm vị lặp lại chỉ ghi nhận từ bài luyện Ngữ Âm có kiểm chứng (Pronunciation module),
      // không nhận từ Speaking để tránh ô nhiễm dữ liệu Bảng IPA.

      // Lỗi ngữ pháp lặp lại
      const newGrammarErrors = analysis.grammar_analysis?.error_breakdown || [];
      const grammarMap = new Map<string, ChronicGrammarError>();
      (weaknesses.top_grammar_errors || []).forEach((g) => {
        grammarMap.set(g.error_category, g);
      });

      for (const gErr of newGrammarErrors) {
        const cat = gErr.error_category || 'OTHER';
        if (grammarMap.has(cat)) {
          const item = grammarMap.get(cat)!;
          item.frequency += 1;
        } else {
          grammarMap.set(cat, {
            error_category: cat,
            frequency: 1,
          });
        }
      }

      weaknesses.top_grammar_errors = Array.from(grammarMap.values())
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, 5);

      // WPM & Khoảng dừng
      const currentWpm = analysis.fluency_analysis?.words_per_minute || 0;
      if (currentWpm > 0) {
        weaknesses.average_wpm = Math.round(
          ((weaknesses.average_wpm || 0) * prevSessions + currentWpm) / newSessions,
        );
      }
      weaknesses.is_frequent_pauser =
        (analysis.fluency_analysis?.long_pauses_count || 0) >= 2;
      profile.chronic_weaknesses = weaknesses;

      // 5. Sinh nhận định sư phạm & Gợi ý cải thiện
      const skillsArray = [
        { name: 'Phát âm (Pronunciation)', key: 'pronunciation', score: profile.radar_skills.pronunciation },
        { name: 'Độ lưu loát (Fluency)', key: 'fluency', score: profile.radar_skills.fluency },
        { name: 'Ngữ pháp (Grammar)', key: 'grammar', score: profile.radar_skills.grammar },
        { name: 'Từ vựng (Vocabulary)', key: 'vocabulary', score: profile.radar_skills.vocabulary },
        { name: 'Nội dung (Task Achievement)', key: 'task_achievement', score: profile.radar_skills.task_achievement },
        { name: 'Độ tự nhiên (Naturalness)', key: 'naturalness', score: profile.radar_skills.naturalness },
      ].sort((a, b) => b.score - a.score);

      const strongest = skillsArray[0];
      const weakest = skillsArray[skillsArray.length - 1];

      let recText = `Nên tập trung cải thiện ${weakest.name}.`;
      if (weaknesses.top_phoneme_errors.length > 0) {
        const topPhoneme = weaknesses.top_phoneme_errors[0];
        recText += ` Đặc biệt chú ý luyện cặp âm ${topPhoneme.expected_phoneme} (đang hay bị nhầm sang ${topPhoneme.actual_phoneme}).`;
      }

      profile.insights = {
        strongest_area: `${strongest.name} (${strongest.score}/100)`,
        weakest_area: `${weakest.name} (${weakest.score}/100)`,
        recommended_focus_vi: recText,
      };

      // 6. Đồng bộ Best Voice Sample Showcase nếu bài làm có audio và điểm cao
      if (attempt.audio_url && (attempt.overall_score || 0) >= (profile.best_sample_score || 0)) {
        profile.best_sample_audio_url = normalizeToRelativePath(attempt.audio_url);
        profile.best_sample_score = attempt.overall_score || 0;
        profile.best_sample_exercise_title = exercise.title || exercise.title_vi || 'Bài luyện nói';
      }

      profile.last_calculated_at = new Date();
      await profile.save();
      return profile;
    } catch (err) {
      this.logger.error(`Error updating user speaking profile: ${err}`);
      throw err;
    }
  }

  /**
   * Cập nhật phoneme_skills khi học sinh làm bài Speaking
   */
  private async internalUpdateSpeakingPhonemeEvidence(
    profile: UserSpeakingProfileDocument,
    phonemeErrors: any[],
    transcript?: string,
  ) {
    const phonemeSkills = profile.phoneme_skills || {};

    for (const pErr of phonemeErrors) {
      let expected = (pErr.expected_phoneme || '').trim();
      if (!expected) continue;
      if (!expected.startsWith('/')) expected = `/${expected}`;
      if (!expected.endsWith('/')) expected = `${expected}/`;

      let actual = (pErr.actual_phoneme || '').trim();
      if (actual && !actual.startsWith('/')) actual = `/${actual}`;
      if (actual && !actual.endsWith('/')) actual = `${actual}/`;

      const current: PhonemeSkillItem = phonemeSkills[expected] || {
        phoneme: expected,
        mastery_score: 0,
        perception_score: 0,
        recognition_score: 0,
        production_score: 0,
        speaking_score: 0,
        status: 'NOT_STARTED',
        speaking_error_count: 0,
        speaking_success_count: 0,
        recent_events: [],
        evidence_stats: createDefaultEvidenceStats(),
      };

      current.top_substitution = actual || current.top_substitution;

      // Tính toán dựa trên mô hình bão hòa và bằng chứng tích lũy
      const calcResult = computePhonemeMastery(
        expected,
        current.evidence_stats as PhonemeEvidenceStats,
        {
          isSpeakingAssessment: true,
          isCorrect: false,
          contextWord: pErr.word || '',
          speakingSubstitution: actual || '',
        },
        current.recent_events || [],
      );

      current.mastery_score = calcResult.mastery_score;
      current.perception_score = calcResult.perception_score;
      current.recognition_score = calcResult.recognition_score;
      current.production_score = calcResult.production_score;
      current.speaking_score = calcResult.speaking_score;
      current.status = calcResult.status;
      current.evidence_stats = calcResult.evidence_stats;
      current.speaking_error_count = calcResult.evidence_stats.speaking_error_count;
      current.speaking_success_count = calcResult.evidence_stats.speaking_success_count;

      const recentEvents = current.recent_events || [];
      recentEvents.unshift({
        date: new Date(),
        source: 'SPEAKING',
        result: 'INCORRECT',
        delta: calcResult.delta,
        context_word: pErr.word || '',
      });
      current.recent_events = recentEvents.slice(0, 10);
      current.last_practiced_at = new Date();

      phonemeSkills[expected] = current;
    }

    profile.phoneme_skills = phonemeSkills;
    profile.markModified('phoneme_skills');
  }

  /**
   * Cập nhật phoneme_skills khi học sinh hoàn thành bài luyện tập IPA
   */
  async recordIpaPracticeEvidence(
    userId: string,
    targetPhonemes: string[],
    exerciseType: string,
    isCorrect: boolean,
    score: number,
    contextWord?: string,
    targetIpa?: string,
  ): Promise<UserSpeakingProfileDocument> {
    const profile = await this.getOrCreateProfile(userId);
    const phonemeSkills = profile.phoneme_skills || {};

    const cleanPhonemes = (targetPhonemes || []).map((p) => {
      let cleaned = p.trim();
      if (!cleaned.startsWith('/')) cleaned = `/${cleaned}`;
      if (!cleaned.endsWith('/')) cleaned = `${cleaned}/`;
      return cleaned;
    });

    for (const phoneme of cleanPhonemes) {
      const current: PhonemeSkillItem = phonemeSkills[phoneme] || {
        phoneme,
        mastery_score: 0,
        perception_score: 0,
        recognition_score: 0,
        production_score: 0,
        speaking_score: 0,
        status: 'NOT_STARTED',
        speaking_error_count: 0,
        speaking_success_count: 0,
        recent_events: [],
        evidence_stats: createDefaultEvidenceStats(),
      };

      let source: PhonemeRecentEvent['source'] = 'IPA_LISTEN';
      if (['PHONEME_LISTEN', 'MINIMAL_PAIR_LISTEN', 'ODD_SOUND_OUT', 'SOUND_IN_CONTEXT'].includes(exerciseType)) {
        source = exerciseType === 'MINIMAL_PAIR_LISTEN' ? 'IPA_MINIMAL_PAIR' : 'IPA_LISTEN';
      } else if (['WORD_CHOOSE_IPA', 'CONFUSING_WORDS_LISTEN', 'WORD_STRESS_IDENTIFY', 'WORD_TRANSCRIPTION'].includes(exerciseType)) {
        source = 'IPA_RECOGNIZE';
      } else if (['WORD_RECORD', 'SENTENCE_RECORD', 'PHONEME_RECORD'].includes(exerciseType)) {
        source = 'IPA_RECORD';
      }

      // Tính toán dựa trên mô hình bão hòa và bằng chứng tích lũy
      const calcResult = computePhonemeMastery(
        phoneme,
        current.evidence_stats as PhonemeEvidenceStats,
        {
          exerciseType,
          isCorrect,
          score,
          contextWord,
          targetIpa,
        },
        current.recent_events || [],
      );

      current.mastery_score = calcResult.mastery_score;
      current.perception_score = calcResult.perception_score;
      current.recognition_score = calcResult.recognition_score;
      current.production_score = calcResult.production_score;
      current.speaking_score = calcResult.speaking_score;
      current.status = calcResult.status;
      current.evidence_stats = calcResult.evidence_stats;
      current.speaking_error_count = calcResult.evidence_stats.speaking_error_count;
      current.speaking_success_count = calcResult.evidence_stats.speaking_success_count;

      const recentEvents = current.recent_events || [];
      recentEvents.unshift({
        date: new Date(),
        source,
        result: isCorrect ? 'CORRECT' : 'INCORRECT',
        delta: calcResult.delta,
        context_word: contextWord || '',
      });
      current.recent_events = recentEvents.slice(0, 10);
      current.last_practiced_at = new Date();

      phonemeSkills[phoneme] = current;
    }

    profile.phoneme_skills = phonemeSkills;
    profile.markModified('phoneme_skills');

    profile.last_calculated_at = new Date();
    await profile.save();
    return profile;
  }

  /**
   * Tính toán trạng thái sư phạm
   */
  private calculateMasteryStatus(
    mastery: number,
    speakingScore: number,
    speakingSuccessCount: number,
  ): 'NOT_STARTED' | 'CRITICAL' | 'WEAK' | 'DEVELOPING' | 'STRONG' | 'MASTERED' {
    if (mastery === 0) return 'NOT_STARTED';
    if (mastery >= 85) {
      if (speakingScore >= 75 && speakingSuccessCount >= 3) {
        return 'MASTERED';
      }
      return 'STRONG';
    }
    if (mastery >= 70) return 'STRONG';
    if (mastery >= 30) return 'DEVELOPING';
    return 'WEAK';
  }

  /**
   * Lấy chi tiết hồ sơ kèm lịch sử cho API
   */
  async getProfileByUserId(userId: string) {
    return this.getOrCreateProfile(userId);
  }

  /**
   * Lấy danh sách Mastery 44 âm vị cho UI Bảng IPA
   */
  async getPhonemeMasteryList(userId: string) {
    const profile = await this.getOrCreateProfile(userId);
    return {
      user_id: userId,
      overall_speaking_score: profile.overall_speaking_score,
      phoneme_skills: profile.phoneme_skills || {},
      top_chronic_phonemes: profile.chronic_weaknesses?.top_phoneme_errors || [],
      last_calculated_at: profile.last_calculated_at,
    };
  }

  /**
   * Ghi nhận lỗi âm vị vào chronic_weaknesses
   */
  async recordPhonemeError(userId: string, expectedPhoneme: string, actualPhoneme: string): Promise<void> {
    if (!expectedPhoneme || !actualPhoneme) return;
    let exp = expectedPhoneme.trim();
    if (!exp.startsWith('/')) exp = `/${exp}`;
    if (!exp.endsWith('/')) exp = `${exp}/`;

    let act = actualPhoneme.trim();
    if (!act.startsWith('/')) act = `/${act}`;
    if (!act.endsWith('/')) act = `${act}/`;

    if (exp === act) return;

    const profile = await this.getOrCreateProfile(userId);
    const weaknesses = profile.chronic_weaknesses || {
      top_phoneme_errors: [],
      top_grammar_errors: [],
      average_wpm: 0,
      is_frequent_pauser: false,
    };

    const key = `${exp}->${act}`;
    const phonemeMap = new Map<string, ChronicPhonemeError>();
    (weaknesses.top_phoneme_errors || []).forEach((e) => {
      phonemeMap.set(`${e.expected_phoneme}->${e.actual_phoneme}`, e);
    });

    if (phonemeMap.has(key)) {
      const item = phonemeMap.get(key)!;
      item.frequency += 1;
      item.last_occurred_at = new Date();
    } else {
      phonemeMap.set(key, {
        expected_phoneme: exp,
        actual_phoneme: act,
        frequency: 1,
        last_occurred_at: new Date(),
      });
    }

    weaknesses.top_phoneme_errors = Array.from(phonemeMap.values())
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, 10);

    profile.chronic_weaknesses = weaknesses;
    profile.markModified('chronic_weaknesses');
    await profile.save();
  }

  /**
   * Cập nhật bản ghi xuất sắc nhất (Showcase audio sample)
   */
  async updateBestSample(userId: string, audioUrl: string, score: number, exerciseTitle: string) {
    return this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          best_sample_audio_url: normalizeToRelativePath(audioUrl),
          best_sample_score: score,
          best_sample_exercise_title: exerciseTitle,
        },
      },
    );
  }
}

