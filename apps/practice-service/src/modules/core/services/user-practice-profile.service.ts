/**
 * @file user-practice-profile.service.ts
 * =============================================================================
 * SERVICE - USER PRACTICE PROFILE
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing user practice profile and skill tracking.
 *   Handles skills statistics, weaknesses, daily stats, and recommendations.
 *
 * VIETNAMESE:
 *   Service quản lý hồ sơ practice và theo dõi kĩ năng của user.
 *   Xử lý thống kê kĩ năng, điểm yếu, daily stats, và gợi ý.
 *
 * DATA FLOW:
 *   - Course → MistakeService → updateProfileFromMistake()
 *   - Remedial → submitAnswer() → updateProfileFromAttempt()
 *   - Practice → recordBatchMistakes() → updateProfileFromMistake()
 *   - Writing/Speaking → updateWritingStats() / updateSpeakingStats()
 *
 * =============================================================================
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { subDays, differenceInDays, startOfWeek, endOfWeek } from 'date-fns';
import {
  UserPracticeProfile,
  UserPracticeProfileModel,
  GrammarSkillStats,
  WritingSkillStats,
  SpeakingSkillStats,
  GrammarWeakness,
  ContextWeakness,
} from '../schemas/user-practice-profile.schema';
import { PracticeAttempt, PracticeAttemptModel } from '../schemas/practice-attempt.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';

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

@Injectable()
export class UserPracticeProfileService {
  private readonly logger = new Logger(UserPracticeProfileService.name);

  constructor(
    @InjectModel(UserPracticeProfile.name)
    private readonly profileModel: UserPracticeProfileModel,
    @InjectModel(PracticeAttempt.name)
    private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(PracticeItem.name)
    private readonly questionModel: PracticeItemModel,
  ) { }

  // ==========================================================================
  // MAIN ENTRY POINTS
  // ==========================================================================

  /**
   * Cập nhật profile từ mistake mới (khi user làm sai bài course/practice)
   */
  async updateProfileFromMistake(userId: string, mistake: any): Promise<ProfileUpdateResult> {
    const today = new Date().toISOString().split('T')[0];
    const domain = this.normalizeDomain(mistake.classification_snapshot?.domain);

    // Get or create profile
    let profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (!profile) {
      profile = await this.profileModel.create({ user_id: userId });
    }

    const result: ProfileUpdateResult = {
      updated: false,
      skill_updated: false,
      weakness_updated: false,
      daily_updated: false,
    };

    // 1. Update skill stats (chỉ count mistake, chưa có attempt)
    await this.incrementSkillStats(userId, domain, {
      attempts: 1,
      correct: 0,
      cefrLevel: mistake.classification_snapshot?.cefr_level,
      exerciseType: mistake.classification_snapshot?.exercise_type,
      grammarKnowledgeId: mistake.classification_snapshot?.grammar_knowledge_id,
    });
    result.skill_updated = true;

    // 2. Update weakness
    if (domain === 'grammar' && mistake.classification_snapshot?.grammar_knowledge_id) {
      await this.updateWeakness(
        userId,
        'grammar',
        mistake.classification_snapshot.grammar_knowledge_id,
        mistake.topic_name_vi,
        false, // isCorrect = false vì đang record mistake
        mistake.classification_snapshot?.cefr_level,
      );
      result.weakness_updated = true;
    } else if (mistake.classification_snapshot?.context_id) {
      await this.updateWeakness(
        userId,
        'context',
        mistake.classification_snapshot.context_id,
        mistake.topic_name_vi,
        false,
        mistake.classification_snapshot?.cefr_level,
      );
      result.weakness_updated = true;
    }

    // 3. Update daily stats
    await this.updateDailyStats(userId, today, domain, { attempts: 1, correct: 0, timeSpent: 0 });
    result.daily_updated = true;

    result.updated = true;
    return result;
  }

  /**
   * Cập nhật profile từ practice attempt (khi user làm bài remedial/practice)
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

    // 1. Update skill stats
    const snapshot = (attempt.classification_snapshot || {}) as Record<string, any>;
    await this.incrementSkillStats(userId, domain, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
      cefrLevel: snapshot.cefr_level,
      exerciseType: snapshot.exercise_type,
      grammarKnowledgeId: snapshot.grammar_knowledge_id,
    });
    result.skill_updated = true;

    // 2. Update weakness only if incorrect
    if (!isCorrect) {
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.updateWeakness(
          userId,
          'grammar',
          snapshot.grammar_knowledge_id,
          undefined,
          false,
          snapshot.cefr_level,
        );
        result.weakness_updated = true;
      } else if (snapshot.context_id) {
        await this.updateWeakness(
          userId,
          'context',
          snapshot.context_id,
          undefined,
          false,
          snapshot.cefr_level,
        );
        result.weakness_updated = true;
      }
    } else {
      // Nếu đúng, cập nhật trend cho weakness đang theo dõi
      if (domain === 'grammar' && snapshot.grammar_knowledge_id) {
        await this.updateWeaknessTrend(userId, 'grammar', snapshot.grammar_knowledge_id, true);
      } else if (snapshot.context_id) {
        await this.updateWeaknessTrend(userId, 'context', snapshot.context_id, true);
      }
    }

    // 3. Update daily stats
    await this.updateDailyStats(userId, today, domain, {
      attempts: 1,
      correct: isCorrect ? 1 : 0,
      timeSpent: attempt.time_spent_seconds || 0,
    });
    result.daily_updated = true;

    // 4. Check weekly comparison
    await this.checkAndUpdateWeeklyComparison(userId);

    result.updated = true;
    return result;
  }

  /**
   * Cập nhật writing stats từ AI evaluation
   */
  async updateWritingStats(
    userId: string,
    scores: {
      grammar_score: number;
      vocabulary_score: number;
      coherence_score: number;
      overall_score: number;
    },
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $inc: {
          'skills.writing.total_submissions': 1,
          [`daily_stats.${today}.writing_submissions`]: 1,
        },
        $set: {
          'skills.writing.last_practiced_at': new Date(),
          last_practice_at: new Date(),
        },
        $push: {
          'skills.writing.recent_scores': {
            $each: [scores.overall_score],
            $slice: -10,
          },
        },
      },
      { upsert: true },
    );

    // Recalculate averages (simplified - in production use aggregation)
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (profile?.skills?.writing) {
      const writing = profile.skills.writing as unknown as WritingSkillStats;
      const total = writing.total_submissions || 1;
      const recentScores = writing.recent_scores || [];

      // Calculate running average
      const avgOverall = recentScores.length > 0
        ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length
        : scores.overall_score;

      await this.profileModel.updateOne(
        { user_id: userId },
        {
          $set: {
            'skills.writing.avg_overall_score': Math.round(avgOverall * 10) / 10,
            'skills.writing.avg_grammar_score': scores.grammar_score,
            'skills.writing.avg_vocabulary_score': scores.vocabulary_score,
            'skills.writing.avg_coherence_score': scores.coherence_score,
          },
        },
      );
    }
  }

  /**
   * Cập nhật speaking stats từ AI evaluation
   */
  async updateSpeakingStats(
    userId: string,
    scores: {
      pronunciation_score: number;
      fluency_score: number;
      grammar_score: number;
      overall_score: number;
    },
  ): Promise<void> {
    const today = new Date().toISOString().split('T')[0];

    await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $inc: {
          'skills.speaking.total_submissions': 1,
          [`daily_stats.${today}.speaking_submissions`]: 1,
        },
        $set: {
          'skills.speaking.last_practiced_at': new Date(),
          last_practice_at: new Date(),
        },
        $push: {
          'skills.speaking.recent_scores': {
            $each: [scores.overall_score],
            $slice: -10,
          },
        },
      },
      { upsert: true },
    );

    // Recalculate averages
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (profile?.skills?.speaking) {
      const speaking = profile.skills.speaking as unknown as SpeakingSkillStats;
      const recentScores = speaking.recent_scores || [];
      const avgOverall = recentScores.length > 0
        ? recentScores.reduce((a, b) => a + b, 0) / recentScores.length
        : scores.overall_score;

      await this.profileModel.updateOne(
        { user_id: userId },
        {
          $set: {
            'skills.speaking.avg_overall_score': Math.round(avgOverall * 10) / 10,
            'skills.speaking.avg_pronunciation_score': scores.pronunciation_score,
            'skills.speaking.avg_fluency_score': scores.fluency_score,
            'skills.speaking.avg_grammar_score': scores.grammar_score,
          },
        },
      );
    }
  }

  // ==========================================================================
  // RECOMMENDATIONS
  // ==========================================================================

  /**
   * Gợi ý bài tập theo topic_tags
   */
  async recommendByTopic(userId: string, topicTags: string[], limit = 10): Promise<RecommendationItem[]> {
    if (!topicTags || topicTags.length === 0) {
      return [];
    }

    // 1. Tìm questions có cùng topic_tags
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

    if (questions.length === 0) {
      return [];
    }

    // 2. Lấy recent attempts (7 ngày) để filter
    const sevenDaysAgo = subDays(new Date(), 7);
    const recentAttempts = await this.attemptModel
      .find({
        user_id: userId,
        created_at: { $gte: sevenDaysAgo },
      })
      .select('question_id is_correct')
      .lean();

    const recentCorrectIds = new Set(
      recentAttempts.filter((a) => a.is_correct).map((a) => a.question_id.toString()),
    );
    const allAttemptedIds = new Set(recentAttempts.map((a) => a.question_id.toString()));

    // 3. Filter và sort
    const recommendations = questions
      .filter((q) => {
        const qId = q._id.toString();
        // Loại bỏ những câu đã làm đúng gần đây
        return !recentCorrectIds.has(qId);
      })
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

    return recommendations;
  }

  /**
   * Gợi ý bài tập theo weaknesses (ưu tiên cao nhất)
   */
  async recommendByWeakness(userId: string, limit = 10): Promise<RecommendationItem[]> {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (!profile) {
      return [];
    }

    const allWeaknesses = [
      ...(profile.grammar_weaknesses || []).map((w) => ({
        ...w,
        type: 'grammar' as const,
      })),
      ...(profile.context_weaknesses || []).map((w) => ({
        ...w,
        type: 'context' as const,
      })),
    ];

    // Sort by priority
    allWeaknesses.sort((a, b) => (b.priority || 0) - (a.priority || 0));

    const topWeaknesses = allWeaknesses.slice(0, 5);
    const recommendations: RecommendationItem[] = [];

    for (const weakness of topWeaknesses) {
      let questions;

      if (weakness.type === 'grammar') {
        questions = await this.questionModel
          .find({
            status: 'PUBLISHED',
            grammar_knowledge_id: (weakness as GrammarWeakness).grammar_knowledge_id,
          })
          .limit(5)
          .lean();
      } else {
        questions = await this.questionModel
          .find({
            status: 'PUBLISHED',
            context_id: (weakness as ContextWeakness).context_id,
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
          source: 'weakness',
          weakness_topic: (weakness as any).topic_name || (weakness as any).context_name,
        });
      }
    }

    // Remove duplicates and limit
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
   * Lấy dashboard data cho user
   */
  async getDashboard(userId: string) {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (!profile) {
      // Return default empty profile
      return {
        skills: {
          grammar: { total_attempts: 0, total_correct: 0, accuracy_rate: 0 },
          reading: { total_attempts: 0, total_correct: 0, accuracy_rate: 0 },
          listening: { total_attempts: 0, total_correct: 0, accuracy_rate: 0 },
          speaking: { total_submissions: 0, avg_overall_score: 0 },
          writing: { total_submissions: 0, avg_overall_score: 0 },
          vocabulary: { total_reviewed: 0, total_mastered: 0, accuracy_rate: 0 },
        },
        weekly_comparison: null,
        top_weaknesses: [],
        today_stats: null,
      };
    }

    const today = new Date().toISOString().split('T')[0];

    return {
      skills: profile.skills,
      weekly_comparison: profile.weekly_comparison,
      top_weaknesses: this.getTopWeaknesses(profile),
      today_stats: profile.daily_stats?.[today] || null,
    };
  }

  // ==========================================================================
  // PRIVATE METHODS
  // ==========================================================================

  /**
   * Normalize domain name
   */
  private normalizeDomain(domain: string): string {
    if (!domain) return 'grammar';
    return domain.toLowerCase();
  }

  /**
   * Increment skill statistics
   */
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
  ): Promise<void> {
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    const existingSkill = (profile?.skills as any)?.[domain];

    const currentAttempts = existingSkill?.total_attempts || 0;
    const currentCorrect = existingSkill?.total_correct || 0;
    const totalAttempts = currentAttempts + data.attempts;
    const totalCorrect = currentCorrect + data.correct;

    const accuracyRate = totalAttempts > 0
      ? Math.round((totalCorrect / totalAttempts) * 100)
      : 0;

    const updateFields: Record<string, any> = {
      $inc: {
        [`skills.${domain}.total_attempts`]: data.attempts,
        [`skills.${domain}.total_correct`]: data.correct,
      },
      $set: {
        [`skills.${domain}.accuracy_rate`]: accuracyRate,
        [`skills.${domain}.last_practiced_at`]: new Date(),
        last_practice_at: new Date(),
      },
    };

    // Update by level
    if (data.cefrLevel) {
      (updateFields.$inc as any)[`skills.${domain}.by_level.${data.cefrLevel}.total`] = data.attempts;
      (updateFields.$inc as any)[`skills.${domain}.by_level.${data.cefrLevel}.correct`] = data.correct;
    }

    // Update by type/part/passage_type depending on domain
    if (data.exerciseType) {
      const typeKey = domain === 'listening' ? 'by_part' : (domain === 'reading' ? 'by_passage_type' : 'by_type');
      (updateFields.$inc as any)[`skills.${domain}.${typeKey}.${data.exerciseType}.total`] = data.attempts;
      (updateFields.$inc as any)[`skills.${domain}.${typeKey}.${data.exerciseType}.correct`] = data.correct;
    }

    // Update by grammar topic if present
    if (domain === 'grammar' && data.grammarKnowledgeId) {
      (updateFields.$inc as any)[`skills.grammar.by_topic.${data.grammarKnowledgeId}.total`] = data.attempts;
      (updateFields.$inc as any)[`skills.grammar.by_topic.${data.grammarKnowledgeId}.correct`] = data.correct;
    }

    await this.profileModel.updateOne(
      { user_id: userId },
      updateFields,
      { upsert: true },
    );
  }

  /**
   * Update weakness tracking
   */
  private async updateWeakness(
    userId: string,
    type: 'grammar' | 'context',
    targetId: string,
    topicName: string | undefined,
    isCorrect: boolean,
    cefrLevel?: string,
  ): Promise<void> {
    const arrayField = type === 'grammar' ? 'grammar_weaknesses' : 'context_weaknesses';

    // Find existing weakness
    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (!profile) return;

    const weaknesses = type === 'grammar'
      ? profile.grammar_weaknesses
      : profile.context_weaknesses;

    const existingIndex = weaknesses?.findIndex(
      (w: any) => (type === 'grammar' ? w.grammar_knowledge_id : w.context_id) === targetId,
    );

    if (existingIndex >= 0) {
      // Update existing
      const existing = weaknesses?.[existingIndex] as any;
      const newTotalAttempts = (existing?.total_attempts || 0) + 1;
      const newTotalMistakes = isCorrect ? existing?.total_mistakes || 0 : (existing?.total_mistakes || 0) + 1;
      const newAccuracy = newTotalAttempts > 0
        ? Math.round(((newTotalAttempts - newTotalMistakes) / newTotalAttempts) * 100)
        : 0;

      // Calculate priority
      const priority = this.calculatePriority(newAccuracy, newTotalMistakes, existing?.last_mistake_at);

      // Update trend
      const last5 = [...(existing?.last_5_attempts || []), !isCorrect].slice(-5);

      await this.profileModel.updateOne(
        {
          user_id: userId,
          [`${arrayField}.${type === 'grammar' ? 'grammar_knowledge_id' : 'context_id'}`]: targetId,
        },
        {
          $set: {
            [`${arrayField}.$.total_attempts`]: newTotalAttempts,
            [`${arrayField}.$.total_mistakes`]: newTotalMistakes,
            [`${arrayField}.$.accuracy_rate`]: newAccuracy,
            [`${arrayField}.$.priority`]: priority,
            [`${arrayField}.$.trend`]: this.calculateTrend(last5),
            [`${arrayField}.$.last_5_attempts`]: last5,
            ...(!isCorrect && { [`${arrayField}.$.last_mistake_at`]: new Date() }),
            ...(topicName && type === 'grammar' && { [`${arrayField}.$.topic_name`]: topicName }),
          },
        },
      );
    } else {
      // Create new weakness
      const newWeakness: any = {
        [type === 'grammar' ? 'grammar_knowledge_id' : 'context_id']: targetId,
        topic_name: topicName,
        total_attempts: 1,
        total_mistakes: isCorrect ? 0 : 1,
        accuracy_rate: isCorrect ? 100 : 0,
        priority: isCorrect ? 0 : 70,
        trend: 'STABLE',
        last_5_attempts: [!isCorrect],
        first_mistake_at: !isCorrect ? new Date() : undefined,
        last_mistake_at: !isCorrect ? new Date() : undefined,
      };

      await this.profileModel.updateOne(
        { user_id: userId },
        {
          $push: {
            [arrayField]: { $each: [newWeakness], $slice: -50 }, // Keep only last 50
          },
        },
        { upsert: true },
      );
    }
  }

  /**
   * Update weakness trend when user gets correct answer
   */
  private async updateWeaknessTrend(
    userId: string,
    type: 'grammar' | 'context',
    targetId: string,
    isCorrect: boolean,
  ): Promise<void> {
    const arrayField = type === 'grammar' ? 'grammar_weaknesses' : 'context_weaknesses';
    const idField = type === 'grammar' ? 'grammar_knowledge_id' : 'context_id';

    const profile = await this.profileModel.findOne({ user_id: userId }).lean();
    if (!profile) return;

    const weaknesses = (type === 'grammar'
      ? profile.grammar_weaknesses
      : profile.context_weaknesses) as any[];

    const existing = weaknesses?.find(
      (w: any) => w[idField] === targetId,
    );

    if (existing) {
      const last5 = [...(existing.last_5_attempts || []), isCorrect].slice(-5);
      const priority = this.calculatePriority(
        existing.accuracy_rate || 0,
        existing.total_mistakes || 0,
        existing.last_mistake_at,
      );

      await this.profileModel.updateOne(
        { user_id: userId, [idField]: targetId },
        {
          $set: {
            [`${arrayField}.$.last_5_attempts`]: last5,
            [`${arrayField}.$.trend`]: this.calculateTrend(last5),
            [`${arrayField}.$.priority`]: priority,
          },
        },
      );
    }
  }

  /**
   * Calculate priority for weakness
   * Formula: (1 - accuracy) * 50 + recency_bonus * 30 + frequency_bonus * 20
   */
  private calculatePriority(
    accuracyRate: number,
    totalMistakes: number,
    lastMistakeAt?: Date,
  ): number {
    const accuracyScore = (1 - (accuracyRate || 0) / 100) * 50;

    // Recency bonus: mới sai gần đây = bonus cao hơn
    let recencyBonus = 0;
    if (lastMistakeAt) {
      const daysSince = differenceInDays(new Date(), lastMistakeAt);
      recencyBonus = Math.max(0, (7 - daysSince) / 7) * 30;
    }

    // Frequency bonus: sai nhiều = bonus cao hơn
    const frequencyBonus = Math.min((totalMistakes || 0) / 10, 1) * 20;

    return Math.round(accuracyScore + recencyBonus + frequencyBonus);
  }

  /**
   * Calculate trend from last 5 attempts
   */
  private calculateTrend(last5Attempts: boolean[]): 'IMPROVING' | 'STABLE' | 'DECLINING' {
    if (last5Attempts.length < 3) return 'STABLE';

    const recent = last5Attempts.slice(-3);
    const older = last5Attempts.slice(-5, -3);

    const recentCorrect = recent.filter((a) => a).length;
    const olderCorrect = older.filter((a) => a).length;

    if (recentCorrect > olderCorrect) return 'IMPROVING';
    if (recentCorrect < olderCorrect) return 'DECLINING';
    return 'STABLE';
  }

  /**
   * Update daily statistics
   */
  private async updateDailyStats(
    userId: string,
    date: string,
    domain: string,
    data: { attempts: number; correct: number; timeSpent: number },
  ): Promise<void> {
    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $inc: {
          [`daily_stats.${date}.${domain}_attempts`]: data.attempts,
          [`daily_stats.${date}.${domain}_correct`]: data.correct,
          [`daily_stats.${date}.${domain}_time_spent`]: data.timeSpent,
        },
      },
      { upsert: true },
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

    // Get stats for this week
    const thisWeekStats = await this.getWeeklyStats(userId, thisWeekStart, thisWeekEnd);

    // Get stats for last week
    const lastWeekStats = await this.getWeeklyStats(userId, lastWeekStart, lastWeekEnd);

    // Calculate improvements
    const calculateImprovement = (thisWeek: any, lastWeek: any) => {
      if (!lastWeek || lastWeek.attempts === 0) return 0;
      return Math.round(((thisWeek.accuracy || 0) - (lastWeek.accuracy || 0)) * 10) / 10;
    };

    await this.profileModel.updateOne(
      { user_id: userId },
      {
        $set: {
          weekly_comparison: {
            this_week: thisWeekStats,
            last_week: lastWeekStats,
            grammar_improvement: calculateImprovement(thisWeekStats.grammar, lastWeekStats.grammar),
            reading_improvement: calculateImprovement(thisWeekStats.reading, lastWeekStats.reading),
            listening_improvement: calculateImprovement(thisWeekStats.listening, lastWeekStats.listening),
            writing_improvement: 0, // TODO: calculate from submissions
            speaking_improvement: 0, // TODO: calculate from submissions
          },
        },
      },
    );
  }

  /**
   * Get weekly statistics
   */
  private async getWeeklyStats(
    userId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<any> {
    const attempts = await this.attemptModel.aggregate([
      {
        $match: {
          user_id: userId,
          created_at: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: '$domain',
          attempts: { $sum: 1 },
          correct: { $sum: { $cond: ['$is_correct', 1, 0] } },
        },
      },
    ]);

    const stats: any = {
      grammar: { attempts: 0, correct: 0, accuracy: 0 },
      reading: { attempts: 0, correct: 0, accuracy: 0 },
      listening: { attempts: 0, correct: 0, accuracy: 0 },
      writing: { attempts: 0, correct: 0, accuracy: 0 },
      speaking: { attempts: 0, correct: 0, accuracy: 0 },
    };

    for (const attempt of attempts) {
      const domain = this.normalizeDomain(attempt._id);
      if (stats[domain]) {
        stats[domain] = {
          attempts: attempt.attempts,
          correct: attempt.correct,
          accuracy: attempt.attempts > 0
            ? Math.round((attempt.correct / attempt.attempts) * 100)
            : 0,
        };
      }
    }

    return stats;
  }

  /**
   * Get top weaknesses sorted by priority
   */
  private getTopWeaknesses(profile: any): any[] {
    const allWeaknesses = [
      ...(profile.grammar_weaknesses || []).map((w: any) => ({
        ...w,
        type: 'grammar',
        topic_name: w.topic_name,
      })),
      ...(profile.context_weaknesses || []).map((w: any) => ({
        ...w,
        type: 'context',
        topic_name: w.context_name,
      })),
    ];

    return allWeaknesses
      .sort((a: any, b: any) => (b.priority || 0) - (a.priority || 0))
      .slice(0, 10);
  }
}
