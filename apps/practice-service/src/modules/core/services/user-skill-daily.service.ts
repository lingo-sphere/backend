import { ClientSession } from 'mongoose';
/**
 * @file user-skill-daily.service.ts
 * =============================================================================
 * SERVICE - USER SKILL DAILY STATS
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing daily practice stats per skill per user.
 *   Each document = (user_id, skill, date).
 *   Replaces embedded daily_stats inside user_practice_profiles.
 *
 * VIETNAMESE:
 *   Service quản lý thống kê luyện tập hàng ngày theo kỹ năng và user.
 *   Mỗi document = (user_id, skill, date).
 *
 * =============================================================================
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { subDays } from 'date-fns';
import { UserSkillDaily, UserSkillDailyModel, SkillType } from '../schemas/user-skill-daily.schema';

export interface UpdateDailyStatsInput {
  userId: string;
  skill: SkillType;
  date?: string;
  // Grammar / Vocabulary
  attempts?: number;
  correct?: number;
  timeSpentSeconds?: number;
  learningTimeSeconds?: number;
  reviewTimeSeconds?: number;
  learningSessionsCount?: number;
  reviewSessionsCount?: number;
  wordsLearned?: number;
  wordsReviewed?: number;
  // Reading / Listening
  passagesCompleted?: number;
  questionsAttempted?: number;
  questionsCorrect?: number;
  avgScorePercent?: number;
  // Speaking / Writing
  submissions?: number;
  avgOverallScore?: number;
  // Speaking sub-scores
  avgPronunciationScore?: number;
  avgFluencyScore?: number;
  avgGrammarScore?: number;
  avgVocabularyScore?: number;
  avgCoherenceScore?: number;
  avgContentScore?: number;
  // Writing sub-scores
  avgTaskAchievementScore?: number;
  avgLexicalResourceScore?: number;
  avgGrammaticalAccuracyScore?: number;
  avgNaturalnessScore?: number;
  avgRegisterScore?: number;
  // XP
  xpEarned?: number;
}

@Injectable()
export class UserSkillDailyService {
  private readonly logger = new Logger(UserSkillDailyService.name);

  constructor(
    @InjectModel(UserSkillDaily.name)
    public readonly dailyModel: UserSkillDailyModel,
  ) {}

  /**
   * Create or update daily stats for a skill
   * Uses upsert to increment existing values or create new document
   */
  async upsert(input: UpdateDailyStatsInput, session?: ClientSession): Promise<void> {
    const date = input.date || new Date().toISOString().split('T')[0];
    const today = new Date().toISOString().split('T')[0];
    const isToday = date === today;

    const setFields: Record<string, any> = {};
    const incFields: Record<string, any> = {};

    // Grammar / Vocabulary
    if (input.attempts !== undefined) incFields['attempts'] = input.attempts;
    if (input.correct !== undefined) incFields['correct'] = input.correct;
    if (input.timeSpentSeconds !== undefined) incFields['time_spent_seconds'] = input.timeSpentSeconds;
    if (input.learningTimeSeconds !== undefined) incFields['learning_time_seconds'] = input.learningTimeSeconds;
    if (input.reviewTimeSeconds !== undefined) incFields['review_time_seconds'] = input.reviewTimeSeconds;
    if (input.learningSessionsCount !== undefined) incFields['learning_sessions_count'] = input.learningSessionsCount;
    if (input.reviewSessionsCount !== undefined) incFields['review_sessions_count'] = input.reviewSessionsCount;
    if (input.wordsLearned !== undefined) incFields['words_learned'] = input.wordsLearned;
    if (input.wordsReviewed !== undefined) incFields['words_reviewed'] = input.wordsReviewed;

    // Reading / Listening
    if (input.passagesCompleted !== undefined) incFields['passages_completed'] = input.passagesCompleted;
    if (input.questionsAttempted !== undefined) incFields['questions_attempted'] = input.questionsAttempted;
    if (input.questionsCorrect !== undefined) incFields['questions_correct'] = input.questionsCorrect;
    if (input.avgScorePercent !== undefined) {
      // For avg, we need to calculate weighted average across submissions
      // This is handled by recalculateAverages() after all increments
    }

    // Speaking / Writing
    if (input.submissions !== undefined) incFields['submissions'] = input.submissions;
    if (input.xpEarned !== undefined) incFields['xp_earned'] = input.xpEarned;

    await this.dailyModel.findOneAndUpdate(
      { user_id: input.userId, skill: input.skill, date },
      {
        $set: {
          ...setFields,
          ...(isToday ? { updated_at: new Date() } : {}),
        },
        $inc: incFields,
        $setOnInsert: {
          user_id: input.userId,
          skill: input.skill,
          date,
        },
      },
      { upsert: true, new: true, session },
    );

    // Recalculate averages if needed
    if (this.hasScoreMetrics(input)) {
      await this.recalculateAverages(input.userId, input.skill, date, session);
    }
  }

  /**
   * Check if input has score-based metrics that need recalculation
   */
  private hasScoreMetrics(input: UpdateDailyStatsInput): boolean {
    return (
      input.avgScorePercent !== undefined ||
      input.avgOverallScore !== undefined ||
      input.avgPronunciationScore !== undefined ||
      input.avgFluencyScore !== undefined ||
      input.avgGrammarScore !== undefined ||
      input.avgVocabularyScore !== undefined ||
      input.avgCoherenceScore !== undefined ||
      input.avgContentScore !== undefined ||
      input.avgTaskAchievementScore !== undefined ||
      input.avgLexicalResourceScore !== undefined ||
      input.avgGrammaticalAccuracyScore !== undefined ||
      input.avgNaturalnessScore !== undefined ||
      input.avgRegisterScore !== undefined
    );
  }

  /**
   * Recalculate weighted averages for a day's record
   * Called after upsert to update avg_* fields correctly
   */
  async recalculateAverages(userId: string, skill: SkillType, date: string, session?: ClientSession): Promise<void> {
    const doc = await this.dailyModel.findOne({ user_id: userId, skill, date }).session(session || null).lean();
    if (!doc) return;

    const setFields: Record<string, any> = {};

    // Reading / Listening: avg_score_percent
    if (doc.questions_attempted > 0) {
      const newAvg = Math.round((doc.questions_correct / doc.questions_attempted) * 100 * 10) / 10;
      setFields['avg_score_percent'] = newAvg;
    }

    // Speaking / Writing: avg_overall_score
    if (doc.submissions > 0 && doc.avg_overall_score > 0) {
      // Weighted average: (old_avg * old_count + new_score) / new_count
      // Simplified: just use the latest value for now, can be improved with score history
    }

    if (Object.keys(setFields).length > 0) {
      await this.dailyModel.updateOne({ user_id: userId, skill, date }, { $set: setFields }, { session });
    }
  }

  /**
   * Update AI score averages for Speaking / Writing
   * Called when a new submission is made
   */
  async updateAIAverages(userId: string, skill: SkillType, scores: {
    overallScore?: number;
    timeSpentSeconds?: number;
    pronunciationScore?: number;
    fluencyScore?: number;
    grammarScore?: number;
    vocabularyScore?: number;
    coherenceScore?: number;
    contentScore?: number;
    taskAchievementScore?: number;
    lexicalResourceScore?: number;
    grammaticalAccuracyScore?: number;
    naturalnessScore?: number;
    registerScore?: number;
  }): Promise<void> {
    const date = new Date().toISOString().split('T')[0];

    // Get current doc
    let doc = await this.dailyModel.findOne({ user_id: userId, skill, date }).lean();

    if (!doc) {
      // Create new doc with these scores
      const newDoc: any = {
        user_id: userId,
        skill,
        date,
        submissions: 1,
        time_spent_seconds: scores.timeSpentSeconds || 0,
        avg_overall_score: scores.overallScore || 0,
      };

      if (skill === 'speaking') {
        newDoc.avg_pronunciation_score = scores.pronunciationScore || 0;
        newDoc.avg_fluency_score = scores.fluencyScore || 0;
        newDoc.avg_grammar_score = scores.grammarScore || 0;
        newDoc.avg_vocabulary_score = scores.vocabularyScore || 0;
        newDoc.avg_coherence_score = scores.coherenceScore || 0;
        newDoc.avg_content_score = scores.contentScore || 0;
      } else if (skill === 'writing') {
        newDoc.avg_task_achievement_score = scores.taskAchievementScore || 0;
        newDoc.avg_coherence_score = scores.coherenceScore || 0;
        newDoc.avg_lexical_resource_score = scores.lexicalResourceScore || 0;
        newDoc.avg_grammatical_accuracy_score = scores.grammaticalAccuracyScore || 0;
        newDoc.avg_naturalness_score = scores.naturalnessScore || 0;
        newDoc.avg_register_score = scores.registerScore || 0;
      }

      await this.dailyModel.create(newDoc);
    } else {
      // Update with weighted average
      const prevSubmissions = doc.submissions || 0;
      const count = prevSubmissions + 1;
      const setFields: Record<string, any> = {
        submissions: count,
        updated_at: new Date(),
      };

      if (scores.timeSpentSeconds) {
        setFields['time_spent_seconds'] = (doc.time_spent_seconds || 0) + scores.timeSpentSeconds;
      }

      if (scores.overallScore !== undefined) {
        const prev = doc.avg_overall_score || 0;
        setFields['avg_overall_score'] = prevSubmissions > 0 && prev > 0
          ? Math.round(((prev * prevSubmissions) + scores.overallScore) / count * 10) / 10
          : scores.overallScore;
      }

      if (skill === 'speaking') {
        if (scores.pronunciationScore !== undefined) {
          const prev = doc.avg_pronunciation_score || 0;
          setFields['avg_pronunciation_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.pronunciationScore) / count * 10) / 10
            : scores.pronunciationScore;
        }
        if (scores.fluencyScore !== undefined) {
          const prev = doc.avg_fluency_score || 0;
          setFields['avg_fluency_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.fluencyScore) / count * 10) / 10
            : scores.fluencyScore;
        }
        if (scores.grammarScore !== undefined) {
          const prev = doc.avg_grammar_score || 0;
          setFields['avg_grammar_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.grammarScore) / count * 10) / 10
            : scores.grammarScore;
        }
        if (scores.vocabularyScore !== undefined) {
          const prev = doc.avg_vocabulary_score || 0;
          setFields['avg_vocabulary_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.vocabularyScore) / count * 10) / 10
            : scores.vocabularyScore;
        }
        if (scores.coherenceScore !== undefined) {
          const prev = doc.avg_coherence_score || 0;
          setFields['avg_coherence_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.coherenceScore) / count * 10) / 10
            : scores.coherenceScore;
        }
        if (scores.contentScore !== undefined) {
          const prev = doc.avg_content_score || 0;
          setFields['avg_content_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.contentScore) / count * 10) / 10
            : scores.contentScore;
        }
      } else if (skill === 'writing') {
        if (scores.taskAchievementScore !== undefined) {
          const prev = doc.avg_task_achievement_score || 0;
          setFields['avg_task_achievement_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.taskAchievementScore) / count * 10) / 10
            : scores.taskAchievementScore;
        }
        if (scores.coherenceScore !== undefined) {
          const prev = doc.avg_coherence_score || 0;
          setFields['avg_coherence_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.coherenceScore) / count * 10) / 10
            : scores.coherenceScore;
        }
        if (scores.lexicalResourceScore !== undefined) {
          const prev = doc.avg_lexical_resource_score || 0;
          setFields['avg_lexical_resource_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.lexicalResourceScore) / count * 10) / 10
            : scores.lexicalResourceScore;
        }
        if (scores.grammaticalAccuracyScore !== undefined) {
          const prev = doc.avg_grammatical_accuracy_score || 0;
          setFields['avg_grammatical_accuracy_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.grammaticalAccuracyScore) / count * 10) / 10
            : scores.grammaticalAccuracyScore;
        }
        if (scores.naturalnessScore !== undefined) {
          const prev = doc.avg_naturalness_score || 0;
          setFields['avg_naturalness_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.naturalnessScore) / count * 10) / 10
            : scores.naturalnessScore;
        }
        if (scores.registerScore !== undefined) {
          const prev = doc.avg_register_score || 0;
          setFields['avg_register_score'] = prevSubmissions > 0 && prev > 0
            ? Math.round(((prev * prevSubmissions) + scores.registerScore) / count * 10) / 10
            : scores.registerScore;
        }
      }

      await this.dailyModel.updateOne({ user_id: userId, skill, date }, { $set: setFields });
    }
  }

  /**
   * Get daily stats for a user for the last N days
   */
  async getUserDailyStats(userId: string, days: number = 30): Promise<UserSkillDaily[]> {
    const startDate = subDays(new Date(), days).toISOString().split('T')[0];

    return this.dailyModel
      .find({ user_id: userId, date: { $gte: startDate } })
      .sort({ date: -1 })
      .lean();
  }

  /**
   * Get single date stats for a user across all skills
   */
  async getDateStats(userId: string, date: string): Promise<UserSkillDaily[]> {
    return this.dailyModel
      .find({ user_id: userId, date, isDeleted: { $ne: true } })
      .lean();
  }

  /**
   * Get today's stats for a specific skill
   */
  async getTodayStats(userId: string, skill: SkillType): Promise<UserSkillDaily | null> {
    const today = new Date().toISOString().split('T')[0];
    return this.dailyModel.findOne({ user_id: userId, skill, date: today }).lean();
  }

  /**
   * Aggregate stats for a skill over date range
   */
  async aggregateStats(
    userId: string,
    skill: SkillType,
    startDate: string,
    endDate: string,
  ): Promise<any> {
    const result = await this.dailyModel.aggregate([
      {
        $match: {
          user_id: userId,
          skill,
          date: { $gte: startDate, $lte: endDate },
        },
      },
      {
        $group: {
          _id: null,
          totalAttempts: { $sum: '$attempts' },
          totalCorrect: { $sum: '$correct' },
          totalTimeSpent: { $sum: '$time_spent_seconds' },
          totalPassages: { $sum: '$passages_completed' },
          totalQuestions: { $sum: '$questions_attempted' },
          totalCorrectQuestions: { $sum: '$questions_correct' },
          totalSubmissions: { $sum: '$submissions' },
          totalXp: { $sum: '$xp_earned' },
          avgOverallScore: { $avg: '$avg_overall_score' },
          avgPronunciation: { $avg: '$avg_pronunciation_score' },
          avgFluency: { $avg: '$avg_fluency_score' },
          avgGrammar: { $avg: '$avg_grammar_score' },
          avgVocabulary: { $avg: '$avg_vocabulary_score' },
          avgCoherence: { $avg: '$avg_coherence_score' },
          avgContent: { $avg: '$avg_content_score' },
          avgTaskAchievement: { $avg: '$avg_task_achievement_score' },
          avgLexicalResource: { $avg: '$avg_lexical_resource_score' },
          avgGrammaticalAccuracy: { $avg: '$avg_grammatical_accuracy_score' },
          avgNaturalness: { $avg: '$avg_naturalness_score' },
          avgRegister: { $avg: '$avg_register_score' },
        },
      },
    ]);

    return result[0] || null;
  }

  async cleanupOldStats(daysToKeep: number = 90): Promise<number> {
    const safeDaysToKeep = Math.max(1, daysToKeep);
    const cutoffDate = subDays(new Date(), safeDaysToKeep).toISOString().split('T')[0];

    const result = await this.dailyModel.deleteMany({
      date: { $lt: cutoffDate },
      isDeleted: { $ne: true },
    });

    this.logger.log(`Cleaned up ${result.deletedCount} old daily stats`);
    return result.deletedCount;
  }
}
