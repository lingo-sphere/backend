/**
 * @file practice-analytics.service.ts
 * =============================================================================
 * SERVICE: PRACTICE ANALYTICS
 * =============================================================================
 *
 * ENGLISH:
 *   Service for computing analytics from practice attempts.
 *   Implements: Evidence Weight, Weakness Detection, CEFR Estimation.
 *
 * VIETNAMESE:
 *   Service tính toán analytics từ practice attempts.
 *   Implements: Evidence Weight, Weakness Detection, CEFR Estimation.
 *
 * PHASE 1: G1 (Time Filter) + G2 (Evidence Weight) + G3 (Weakness) + G5 (CEFR)
 *
 * =============================================================================
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { differenceInDays } from 'date-fns';
import {
  EvidenceWeight,
  calculateEvidenceLevel,
  TimePeriod,
  getDateRangeFromPeriod,
  WeaknessStatus,
  CEFREstimation,
} from '../schemas/analytics-common.schema';
import { ReadingAttempt, ReadingAttemptDocument } from '../schemas/reading-attempt.schema';
import { ListeningAttempt, ListeningAttemptDocument } from '../schemas/listening-attempt.schema';
import { PracticeAttempt, PracticeAttemptDocument } from '../schemas/practice-attempt.schema';
import { SpeakingAttempt, SpeakingAttemptDocument } from '../schemas/speaking-attempt.schema';
import { WritingSubmission, WritingSubmissionDocument } from '../schemas/writing-submission.schema';
import { UserWeakness, UserWeaknessDocument } from '../schemas/user-weakness.schema';
import { PronunciationAttempt, PronunciationAttemptDocument } from '../../pronunciation/schemas/pronunciation-attempt.schema';

export type SkillType = 'grammar' | 'reading' | 'listening' | 'speaking' | 'writing' | 'pronunciation';

export interface SkillStatsResult {
  skill: SkillType;
  accuracy: number;
  total_attempts: number;
  total_questions: number;
  evidence: EvidenceWeight;
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
  trend_score: number;
  last_practiced_at?: Date;
  by_dimension?: Record<string, { accuracy: number; correct: number; total: number }>;
}

export interface WeaknessAnalysisResult {
  skill: SkillType;
  dimension_id: string;
  dimension_name: string;
  accuracy: number;
  attempts: number;
  questions: number;
  evidence_level: 'LOW' | 'MEDIUM' | 'HIGH';
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
  trend_score: number;
  weakness_score: number;
  recommended_actions: string[];
}

export interface PracticeAnalyticsQuery {
  user_id: string;
  period?: TimePeriod;
  start_date?: Date;
  end_date?: Date;
}

@Injectable()
export class PracticeAnalyticsService {
  private readonly logger = new Logger(PracticeAnalyticsService.name);

  constructor(
    @InjectModel(ReadingAttempt.name) private readingAttemptModel: Model<ReadingAttemptDocument>,
    @InjectModel(ListeningAttempt.name) private listeningAttemptModel: Model<ListeningAttemptDocument>,
    @InjectModel(PracticeAttempt.name) private practiceAttemptModel: Model<PracticeAttemptDocument>,
    @InjectModel(SpeakingAttempt.name) private speakingAttemptModel: Model<SpeakingAttemptDocument>,
    @InjectModel(WritingSubmission.name) private writingSubmissionModel: Model<WritingSubmissionDocument>,
    @InjectModel(UserWeakness.name) private userWeaknessModel: Model<UserWeaknessDocument>,
    @InjectModel(PronunciationAttempt.name) private pronunciationAttemptModel: Model<PronunciationAttemptDocument>,
  ) {}

  // ============================================================================
  // G1: TIME FILTER SUPPORT
  // ============================================================================

  /**
   * Get date range from period query
   */
  getDateRange(query: PracticeAnalyticsQuery): { gte: Date; lte: Date } {
    if (query.start_date && query.end_date) {
      return { gte: query.start_date, lte: query.end_date };
    }
    return getDateRangeFromPeriod(query.period || '7d');
  }

  // ============================================================================
  // G2: EVIDENCE WEIGHT CALCULATION
  // ============================================================================

  /**
   * Calculate evidence weight from attempts and questions count
   */
  calculateEvidenceWeight(attempts: number, questions: number, recentAttempts: number = 0): EvidenceWeight {
    const { level, confidence } = calculateEvidenceLevel(attempts, questions);

    return {
      total_attempts: attempts,
      total_questions: questions,
      level,
      confidence_percent: confidence,
      attempts_7d: recentAttempts,
      attempts_30d: attempts,
      questions_7d: questions,
      questions_30d: questions,
      last_updated_at: new Date(),
    };
  }

  // ============================================================================
  // G3: WEAKNESS DETECTION ALGORITHM
  // ============================================================================

  /**
   * Calculate trend score from accuracy history
   * Uses simple linear regression
   * Returns: -1 (declining strongly) to +1 (improving strongly)
   */
  calculateTrendScore(history: number[]): number {
    if (history.length < 2) return 0;

    const n = history.length;
    const xMean = (n - 1) / 2;
    const yMean = history.reduce((a, b) => a + b, 0) / n;

    let numerator = 0;
    let denominator = 0;

    for (let i = 0; i < n; i++) {
      numerator += (i - xMean) * (history[i] - yMean);
      denominator += (i - xMean) ** 2;
    }

    const slope = denominator === 0 ? 0 : numerator / denominator;

    // Normalize: slope ~5/attempt = strongly improving, ~-5 = strongly declining
    return Math.max(-1, Math.min(1, slope / 5));
  }

  /**
   * Calculate recency error score
   * 0 = fresh data, 1 = stale data
   */
  calculateRecencyError(dates: Date[]): number {
    if (dates.length === 0) return 1;

    const lastDate = new Date(Math.max(...dates.map(d => new Date(d).getTime())));
    const daysSince = differenceInDays(new Date(), lastDate);

    // 0 days = 0 error (fresh data)
    // 7+ days = 1 error (stale data)
    return Math.min(1, daysSince / 7);
  }

  /**
   * Calculate consistency error score
   * 0 = consistent, 1 = very inconsistent
   */
  calculateConsistencyError(history: number[]): number {
    if (history.length <= 1) return 0;

    const mean = history.reduce((a, b) => a + b, 0) / history.length;
    const variance = history.reduce((sum, val) => sum + (val - mean) ** 2, 0) / history.length;
    const stdDev = Math.sqrt(variance);

    // Normalize: stdDev 30 = 1 error, 0 = 0 error
    return Math.min(1, stdDev / 30);
  }

  /**
   * Calculate weakness score
   * Higher = more weak
   * Formula: 0.35 * (100 - accuracy) + 0.25 * (-trend) + 0.20 * recency + 0.10 * consistency + 0.10 * volume_penalty
   */
  calculateWeaknessScore(
    accuracy: number,
    trendScore: number,
    recencyError: number,
    consistencyError: number,
    questions: number,
  ): number {
    const performanceScore = 100 - accuracy;
    const volumePenalty = Math.max(0, (50 - questions) / 50) * 0.1;

    return (
      performanceScore * 0.35 +
      (-trendScore) * 25 +
      recencyError * 20 +
      consistencyError * 10 +
      volumePenalty * 10
    );
  }

  /**
   * Analyze weaknesses for a skill
   */
  async analyzeWeaknesses(userId: string, skill: SkillType, period: TimePeriod = '30d'): Promise<WeaknessAnalysisResult[]> {
    const dateRange = getDateRangeFromPeriod(period);
    const weaknesses: WeaknessAnalysisResult[] = [];

    try {
      // Get attempts based on skill type
      const attempts = await this.getAttemptsForSkill(userId, skill, dateRange);

      if (attempts.length === 0) {
        return [];
      }

      // Group by dimension (exercise_type, grammar_topic, etc.)
      const dimensionStats = await this.groupByDimension(attempts, skill);

      // Analyze each dimension
      for (const [dimensionId, stats] of Object.entries(dimensionStats)) {
        if (stats.total < 5) continue; // Skip if too few questions

        const accuracy = stats.total > 0 ? (stats.correct / stats.total) * 100 : 0;
        const { level: evidenceLevel } = calculateEvidenceLevel(stats.attempts, stats.total);

        // Get history for trend calculation
        const history = await this.getAccuracyHistory(userId, skill, dimensionId, dateRange);
        const historyValues = history.map(h => h.accuracy);
        const trendScore = this.calculateTrendScore(historyValues);
        const dates = history.map(h => h.date);

        const recencyError = this.calculateRecencyError(dates);
        const consistencyError = this.calculateConsistencyError(historyValues);

        // Determine trend
        let trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
        if (trendScore > 0.2) trend = 'IMPROVING';
        else if (trendScore < -0.2) trend = 'DECLINING';
        else trend = 'STABLE';

        // Calculate weakness score
        const weaknessScore = this.calculateWeaknessScore(
          accuracy,
          trendScore,
          recencyError,
          consistencyError,
          stats.total,
        );

        // Generate recommendations
        const recommendations = this.generateRecommendations(accuracy, trend, stats.attempts, dimensionId);

        weaknesses.push({
          skill,
          dimension_id: dimensionId,
          dimension_name: stats.name || dimensionId,
          accuracy,
          attempts: stats.attempts,
          questions: stats.total,
          evidence_level: evidenceLevel,
          trend,
          trend_score: trendScore,
          weakness_score: Math.round(weaknessScore * 100) / 100,
          recommended_actions: recommendations,
        });
      }

      // Sort by weakness score (highest first)
      weaknesses.sort((a, b) => b.weakness_score - a.weakness_score);

    } catch (error) {
      this.logger.error(`Error analyzing weaknesses for ${skill}: ${error}`);
    }

    return weaknesses;
  }

  /**
   * Generate recommendations based on analysis
   */
  private generateRecommendations(
    accuracy: number,
    trend: string,
    attempts: number,
    dimensionId: string,
  ): string[] {
    const recommendations: string[] = [];

    if (accuracy < 50) {
      recommendations.push('Cần ôn lại lý thuyết cơ bản trước khi luyện bài');
    } else if (accuracy < 70) {
      recommendations.push('Cần luyện thêm bài ở chủ đề này');
    }

    if (trend === 'DECLINING') {
      recommendations.push('Xu hướng giảm - nên ôn lại lý thuyết trước khi tiếp tục');
    }

    if (attempts < 10) {
      recommendations.push('Cần thêm dữ liệu để đưa ra gợi ý chính xác hơn');
    }

    return recommendations;
  }

  // ============================================================================
  // G5: CEFR ESTIMATION
  // ============================================================================

  private readonly LEVEL_THRESHOLDS = {
    A1: { minAttempts: 20, accuracy: 70 },
    A2: { minAttempts: 25, accuracy: 72 },
    B1: { minAttempts: 30, accuracy: 75, lowerLevelAccuracy: 85 },
    B2: { minAttempts: 35, accuracy: 70, lowerLevelAccuracy: 82 },
    C1: { minAttempts: 40, accuracy: 65, lowerLevelAccuracy: 78 },
    C2: { minAttempts: 45, accuracy: 60, lowerLevelAccuracy: 75 },
  };

  /**
   * Estimate CEFR level based on accuracy by level
   */
  async estimateCEFR(userId: string, skill: SkillType): Promise<CEFREstimation> {
    const levels: Array<'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'> = ['C2', 'C1', 'B2', 'B1', 'A2', 'A1'];

    try {
      // Get level stats from attempts
      const levelStats = await this.getLevelStats(userId, skill);

      for (const level of levels) {
        const stats = levelStats[level];
        const threshold = this.LEVEL_THRESHOLDS[level];
        const accuracy = stats ? (stats.correct / stats.total) * 100 : 0;

        const currentMet = stats && stats.attempts >= threshold.minAttempts && accuracy >= threshold.accuracy;

        // Check lower level accuracy for B1+
        let lowerMet = true;
        if ('lowerLevelAccuracy' in threshold && threshold.lowerLevelAccuracy) {
          const lowerLevels = levels.slice(levels.indexOf(level) + 1);
          for (const lower of lowerLevels) {
            const lowerStats = levelStats[lower];
            const lowerAcc = lowerStats ? (lowerStats.correct / lowerStats.total) * 100 : 0;
            if (lowerAcc < threshold.lowerLevelAccuracy) {
              lowerMet = false;
              break;
            }
          }
        }

        if (currentMet && lowerMet) {
          const confidence = this.calculateCEFRConfidence(stats?.attempts || 0, threshold.minAttempts);
          return {
            estimated_level: level,
            confidence,
            level_attempted_meet: currentMet,
            lower_level_meet: lowerMet,
            attempts_at_level: stats?.attempts || 0,
          };
        }
      }
    } catch (error) {
      this.logger.error(`Error estimating CEFR for ${skill}: ${error}`);
    }

    return {
      estimated_level: 'B1',
      confidence: 'LOW',
      level_attempted_meet: false,
      lower_level_meet: false,
      attempts_at_level: 0,
      recommendation: 'Cần thêm dữ liệu để ước lượng chính xác',
    };
  }

  private calculateCEFRConfidence(attempts: number, minAttempts: number): 'LOW' | 'MEDIUM' | 'HIGH' {
    const ratio = attempts / minAttempts;
    if (ratio >= 2) return 'HIGH';
    if (ratio >= 1) return 'MEDIUM';
    return 'LOW';
  }

  // ============================================================================
  // SKILL STATS AGGREGATION
  // ============================================================================

  /**
   * Get skill stats with evidence weight
   */
  async getSkillStats(userId: string, skill: SkillType, period: TimePeriod = '7d'): Promise<SkillStatsResult> {
    const dateRange = getDateRangeFromPeriod(period);

    const attempts = await this.getAttemptsForSkill(userId, skill, dateRange);

    let totalCorrect = 0;
    let totalQuestions = 0;
    const byDimension: Record<string, { accuracy: number; correct: number; total: number }> = {};

    for (const attempt of attempts) {
      const stats = this.extractAttemptStats(attempt, skill);
      totalCorrect += stats.correct;
      totalQuestions += stats.total;

      for (const [dim, s] of Object.entries(stats.byDimension)) {
        if (!byDimension[dim]) {
          byDimension[dim] = { accuracy: 0, correct: 0, total: 0 };
        }
        byDimension[dim].correct += s.correct;
        byDimension[dim].total += s.total;
      }
    }

    // Calculate accuracy
    const accuracy = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0;

    // Calculate evidence weight
    const evidence = this.calculateEvidenceWeight(attempts.length, totalQuestions);

    // Calculate trend
    const history = await this.getOverallAccuracyHistory(userId, skill, dateRange);
    const trendScore = this.calculateTrendScore(history);

    let trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
    if (trendScore > 0.2) trend = 'IMPROVING';
    else if (trendScore < -0.2) trend = 'DECLINING';
    else trend = 'STABLE';

    // Calculate dimension accuracies
    const dimensionAccuracy: Record<string, { accuracy: number; correct: number; total: number }> = {};
    for (const [dim, s] of Object.entries(byDimension)) {
      dimensionAccuracy[dim] = {
        accuracy: s.total > 0 ? (s.correct / s.total) * 100 : 0,
        correct: s.correct,
        total: s.total,
      };
    }

    return {
      skill,
      accuracy: Math.round(accuracy * 100) / 100,
      total_attempts: attempts.length,
      total_questions: totalQuestions,
      evidence,
      trend,
      trend_score: Math.round(trendScore * 100) / 100,
      last_practiced_at: attempts[0]?.completed_at,
      by_dimension: dimensionAccuracy,
    };
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  private async getAttemptsForSkill(
    userId: string,
    skill: SkillType,
    dateRange: { gte: Date; lte: Date },
  ): Promise<any[]> {
    const timeFilter = {
      $or: [
        { completed_at: { $gte: dateRange.gte, $lte: dateRange.lte } },
        { created_at: { $gte: dateRange.gte, $lte: dateRange.lte } },
        { evaluated_at: { $gte: dateRange.gte, $lte: dateRange.lte } },
      ],
    };

    switch (skill) {
      case 'reading':
        return this.readingAttemptModel
          .find({
            user_id: userId,
            ...timeFilter,
          })
          .sort({ created_at: -1, completed_at: -1 })
          .lean();

      case 'listening': {
        const [dictationAttempts, sessionAttempts] = await Promise.all([
          this.listeningAttemptModel
            .find({
              user_id: userId,
              ...timeFilter,
            })
            .sort({ created_at: -1 })
            .lean(),
          this.practiceAttemptModel
            .find({
              user_id: userId,
              domain: { $in: ['LISTENING', 'listening'] },
              ...timeFilter,
            })
            .sort({ created_at: -1 })
            .lean(),
        ]);
        return [...dictationAttempts, ...sessionAttempts];
      }

      case 'grammar':
        return this.practiceAttemptModel
          .find({
            user_id: userId,
            domain: { $in: ['GRAMMAR', 'grammar'] },
            ...timeFilter,
          })
          .sort({ created_at: -1 })
          .lean();

      case 'speaking':
        return this.speakingAttemptModel
          .find({
            user_id: userId,
            ...timeFilter,
          })
          .sort({ evaluated_at: -1, created_at: -1 })
          .lean();

      case 'writing':
        return this.writingSubmissionModel
          .find({
            user_id: userId,
            ...timeFilter,
          })
          .sort({ evaluated_at: -1, created_at: -1 })
          .lean();

      case 'pronunciation':
        return this.pronunciationAttemptModel
          .find({
            user_id: userId,
            status: 'COMPLETED',
            ...timeFilter,
          })
          .sort({ completed_at: -1, created_at: -1 })
          .lean();

      default:
        return [];
    }
  }

  private extractAttemptStats(attempt: any, skill: SkillType): { correct: number; total: number; byDimension: Record<string, { correct: number; total: number }> } {
    const byDimension: Record<string, { correct: number; total: number }> = {};
    let correct = 0;
    let total = 0;

    if (skill === 'reading') {
      if (attempt.skill_scores && Object.keys(attempt.skill_scores).length > 0) {
        for (const [sk, sc] of Object.entries(attempt.skill_scores)) {
          if (sc && typeof sc === 'object') {
            const dim = sk.toLowerCase();
            const c = (sc as any).correct || 0;
            const t = (sc as any).total || 0;
            if (!byDimension[dim]) byDimension[dim] = { correct: 0, total: 0 };
            byDimension[dim].correct += c;
            byDimension[dim].total += t;
            correct += c;
            total += t;
          }
        }
      } else if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
        for (const answer of attempt.answers) {
          const dim = (answer.exercise_type || answer.question_type || 'reading_comprehension').toLowerCase();
          if (!byDimension[dim]) {
            byDimension[dim] = { correct: 0, total: 0 };
          }
          byDimension[dim].total++;
          total++;
          if (answer.is_correct) {
            byDimension[dim].correct++;
            correct++;
          }
        }
      }
    } else if (skill === 'listening' || skill === 'grammar') {
      if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
        for (const answer of attempt.answers) {
          const dim = answer.exercise_type || answer.question_type || 'general';
          if (!byDimension[dim]) {
            byDimension[dim] = { correct: 0, total: 0 };
          }
          byDimension[dim].total++;
          total++;
          if (answer.is_correct) {
            byDimension[dim].correct++;
            correct++;
          }
        }
      } else if (Array.isArray(attempt.full_sentence_answers) && attempt.full_sentence_answers.length > 0) {
        for (const sentence of attempt.full_sentence_answers) {
          const dim = 'dictation_sentence';
          if (!byDimension[dim]) {
            byDimension[dim] = { correct: 0, total: 0 };
          }
          byDimension[dim].total++;
          total++;
          if ((sentence.accuracy_percentage || 0) >= 70) {
            byDimension[dim].correct++;
            correct++;
          }
        }
      } else if (attempt.total_correct !== undefined || attempt.total_incorrect !== undefined) {
        const itemCorrect = attempt.total_correct || 0;
        const itemTotal = itemCorrect + (attempt.total_incorrect || 0);
        if (itemTotal > 0) {
          correct += itemCorrect;
          total += itemTotal;
          const dim = attempt.mode || 'listening_dictation';
          byDimension[dim] = { correct: itemCorrect, total: itemTotal };
        }
      } else if (typeof attempt.is_correct === 'boolean') {
        const dim = attempt.classification_snapshot?.exercise_type || attempt.exercise_type || 'general';
        if (!byDimension[dim]) {
          byDimension[dim] = { correct: 0, total: 0 };
        }
        byDimension[dim].total++;
        total++;
        if (attempt.is_correct) {
          byDimension[dim].correct++;
          correct++;
        }
      }
    } else if (skill === 'pronunciation') {
      const isCorrect = (attempt.overall_score || 0) >= 70 || attempt.is_minimal_pair_correct === true || attempt.is_transcription_correct === true;
      correct = isCorrect ? 1 : 0;
      total = 1;
      const dim = attempt.classification_snapshot?.exercise_type || attempt.exercise_type || 'pronunciation';
      byDimension[dim] = { correct, total };
    } else if (skill === 'speaking' || skill === 'writing') {
      correct = attempt.evaluation?.overall_score ?? attempt.overall_score ?? 0;
      total = 100;
      byDimension['overall'] = { correct, total };
    }

    return { correct, total, byDimension };
  }

  private async groupByDimension(attempts: any[], skill: SkillType): Promise<Record<string, any>> {
    const dimensions: Record<string, { attempts: number; correct: number; total: number; name?: string }> = {};

    for (const attempt of attempts) {
      const stats = this.extractAttemptStats(attempt, skill);
      for (const [dim, s] of Object.entries(stats.byDimension)) {
        if (!dimensions[dim]) {
          dimensions[dim] = { attempts: 0, correct: 0, total: 0, name: dim };
        }
        dimensions[dim].attempts++;
        dimensions[dim].total += s.total;
        dimensions[dim].correct += s.correct;
      }
    }

    return dimensions;
  }

  private async getAccuracyHistory(
    userId: string,
    skill: SkillType,
    dimensionId: string,
    dateRange: { gte: Date; lte: Date },
  ): Promise<Array<{ accuracy: number; date: Date }>> {
    // This would normally aggregate by day/dimension
    // Simplified for now
    return [];
  }

  private async getOverallAccuracyHistory(
    userId: string,
    skill: SkillType,
    dateRange: { gte: Date; lte: Date },
  ): Promise<number[]> {
    // Return last N accuracy values for trend calculation
    // Simplified: return empty array (trend will be STABLE)
    return [];
  }

  private async getLevelStats(userId: string, skill: SkillType): Promise<Record<string, { attempts: number; correct: number; total: number }>> {
    const attempts = await this.getAttemptsForSkill(userId, skill, getDateRangeFromPeriod('90d'));
    const result: Record<string, { attempts: number; correct: number; total: number }> = {};
    for (const att of attempts) {
      const snap = att.classification_snapshot || {};
      const lvl = (snap.cefr_level || att.cefr_level || 'B1').toUpperCase();
      if (!result[lvl]) result[lvl] = { attempts: 0, correct: 0, total: 0 };
      result[lvl].attempts++;
      result[lvl].correct += (att.correct_count ?? (att.is_correct ? 1 : 0) ?? 0);
      result[lvl].total += (att.total_questions ?? (Array.isArray(att.answers) ? att.answers.length : 1) ?? 1);
    }
    return result;
  }

  // ============================================================================
  // FULL SKILL ANALYSIS
  // ============================================================================

  /**
   * Get full analysis for a skill: stats + weaknesses + CEFR
   * Used for detailed skill view in frontend
   */
  async getFullSkillAnalysis(userId: string, skill: SkillType): Promise<{
    stats: SkillStatsResult;
    weaknesses: WeaknessAnalysisResult[];
    cefr: CEFREstimation;
  } | null> {
    try {
      const [stats, weaknesses, cefr] = await Promise.all([
        this.getSkillStats(userId, skill, '30d'),
        this.analyzeWeaknesses(userId, skill, '30d'),
        this.estimateCEFR(userId, skill),
      ]);

      return { stats, weaknesses, cefr };
    } catch (error) {
      this.logger.error(`Error getting full skill analysis for ${skill}: ${error}`);
      return null;
    }
  }

  /**
   * Get all skills weaknesses for dashboard
   */
  async getAllWeaknesses(userId: string, limit: number = 10): Promise<WeaknessAnalysisResult[]> {
    const skills: SkillType[] = ['reading', 'listening', 'grammar', 'pronunciation'];
    const allWeaknesses: WeaknessAnalysisResult[] = [];

    try {
      for (const skill of skills) {
        const weaknesses = await this.analyzeWeaknesses(userId, skill, '30d');
        allWeaknesses.push(...weaknesses);
      }

      // Sort by weakness score and limit
      return allWeaknesses
        .sort((a, b) => b.weakness_score - a.weakness_score)
        .slice(0, limit);
    } catch (error) {
      this.logger.error(`Error getting all weaknesses: ${error}`);
      return [];
    }
  }
}
