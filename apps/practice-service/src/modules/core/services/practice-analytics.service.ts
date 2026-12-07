import { PracticeMetricsService } from './practice-metrics.service';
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

import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { differenceInDays } from 'date-fns';
import {
  EvidenceWeight,
  calculateEvidenceLevel,
  TimePeriod,
  getDateRangeFromPeriod,
  CEFREstimation,
} from '../schemas/analytics-common.schema';

export type SkillType =
  | 'grammar'
  | 'reading'
  | 'listening'
  | 'speaking'
  | 'writing'
  | 'pronunciation';

export interface SkillStatsResult {
  skill: SkillType;
  accuracy: number;
  total_attempts: number;
  total_questions: number;
  dictation_words?: number;
  graded_attempts?: number;
  evidence: EvidenceWeight;
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING' | 'INSUFFICIENT_DATA';
  trend_score: number;
  last_practiced_at?: Date;
  by_dimension?: Record<
    string,
    { accuracy: number; correct: number; total: number; name?: string }
  >;
  by_context?: Record<
    string,
    {
      accuracy: number;
      correct: number;
      total: number;
      context_name?: string;
      cefr_level?: string;
    }
  >;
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
  grammar_knowledge?: {
    code: string;
    name_vi: string;
    name_en: string;
    category: string;
    cefr_level: string;
    structure_pattern?: string;
  };
  ai_insights?: {
    root_cause?: string;
    exam_trap?: string;
    context_hint?: string;
    suggested_fix?: string;
  };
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

  constructor(private readonly metrics: PracticeMetricsService) {}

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
  calculateEvidenceWeight(
    attempts: number,
    questions: number,
    recentAttempts: number = 0,
  ): EvidenceWeight {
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

    const lastDate = new Date(
      Math.max(...dates.map((d) => new Date(d).getTime())),
    );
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
    const variance =
      history.reduce((sum, val) => sum + (val - mean) ** 2, 0) / history.length;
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
      -trendScore * 25 +
      recencyError * 20 +
      consistencyError * 10 +
      volumePenalty * 10
    );
  }

  /**
   * Analyze weaknesses for a skill
   */
  async analyzeWeaknesses(
    userId: string,
    skill: SkillType,
    period: TimePeriod = '7d',
  ): Promise<WeaknessAnalysisResult[]> {
    const snapshot = await this.metrics.read(userId, period);
    return snapshot.weaknesses.filter((w) => w.skill === skill);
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
      recommendations.push(
        'Xu hướng giảm - nên ôn lại lý thuyết trước khi tiếp tục',
      );
    }

    if (attempts < 10) {
      recommendations.push('Cần thêm dữ liệu để đưa ra gợi ý chính xác hơn');
    }

    return recommendations;
  }

  // ============================================================================
  // G5: CEFR ESTIMATION
  // ============================================================================

  private readonly LEVEL_THRESHOLDS: Record<
    'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2',
    {
      minQuestions: number;
      minRubricAttempts: number;
      accuracy: number;
      lowerLevelAccuracy?: number;
    }
  > = {
    A1: { minQuestions: 5, minRubricAttempts: 2, accuracy: 65 },
    A2: { minQuestions: 5, minRubricAttempts: 2, accuracy: 68 },
    B1: {
      minQuestions: 5,
      minRubricAttempts: 2,
      accuracy: 70,
      lowerLevelAccuracy: 70,
    },
    B2: {
      minQuestions: 8,
      minRubricAttempts: 2,
      accuracy: 70,
      lowerLevelAccuracy: 72,
    },
    C1: {
      minQuestions: 10,
      minRubricAttempts: 3,
      accuracy: 68,
      lowerLevelAccuracy: 70,
    },
    C2: {
      minQuestions: 10,
      minRubricAttempts: 3,
      accuracy: 65,
      lowerLevelAccuracy: 70,
    },
  };

  /**
   * Estimate CEFR level based on accuracy by level
   */
  async estimateCEFR(
    userId: string,
    skill: SkillType,
    period: TimePeriod = '7d',
  ): Promise<CEFREstimation> {
    const levels: Array<'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2'> = [
      'C2',
      'C1',
      'B2',
      'B1',
      'A2',
      'A1',
    ];
    const isRubric = skill === 'speaking' || skill === 'writing';

    try {
      // Get level stats from canonical snapshot
      const levelStats = await this.getLevelStats(userId, skill, period);
      const getEvidence = (stats?: {
        attempts: number;
        correct: number;
        total: number;
        graded?: number;
        accuracy?: number;
      }) => {
        if (!stats) return { count: 0, accuracy: 0 };
        const count = isRubric
          ? stats.graded ?? stats.total ?? stats.attempts ?? 0
          : stats.total ?? 0;
        const accuracy =
          typeof stats.accuracy === 'number'
            ? stats.accuracy
            : stats.total > 0
            ? Math.round((stats.correct / stats.total) * 10000) / 100
            : 0;
        return { count, accuracy };
      };

      for (const level of levels) {
        const stats = levelStats[level];
        const threshold = this.LEVEL_THRESHOLDS[level];
        const minEvidence = isRubric
          ? threshold.minRubricAttempts
          : threshold.minQuestions;
        const { count, accuracy } = getEvidence(stats);

        const currentMet = count >= minEvidence && accuracy >= threshold.accuracy;

        // Only enforce lower-level mastery on lower levels that actually have evidence
        let lowerMet = true;
        if (threshold.lowerLevelAccuracy) {
          const lowerLevels = levels.slice(levels.indexOf(level) + 1);
          for (const lower of lowerLevels) {
            const lowerThreshold = this.LEVEL_THRESHOLDS[lower];
            const lowerMinEvidence = isRubric
              ? lowerThreshold.minRubricAttempts
              : lowerThreshold.minQuestions;
            const { count: lowerCount, accuracy: lowerAcc } = getEvidence(
              levelStats[lower],
            );
            if (
              lowerCount >= lowerMinEvidence &&
              lowerAcc < threshold.lowerLevelAccuracy
            ) {
              lowerMet = false;
              break;
            }
          }
        }

        if (currentMet && lowerMet) {
          const confidence = this.calculateCEFRConfidence(count, minEvidence);
          return {
            estimated_level: level,
            confidence,
            level_attempted_meet: currentMet,
            lower_level_meet: lowerMet,
            attempts_at_level: count,
          };
        }
      }
    } catch (error) {
      this.logger.error(`Error estimating CEFR for ${skill}: ${error}`);
    }

    return {
      estimated_level: null,
      confidence: 'LOW',
      level_attempted_meet: false,
      lower_level_meet: false,
      attempts_at_level: 0,
      recommendation: 'Cần thêm dữ liệu để ước lượng chính xác',
    };
  }

  private calculateCEFRConfidence(
    attempts: number,
    minAttempts: number,
  ): 'LOW' | 'MEDIUM' | 'HIGH' {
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
  async getSkillStats(
    userId: string,
    skill: SkillType,
    period: TimePeriod = '7d',
  ): Promise<SkillStatsResult> {
    const snapshot = await this.metrics.read(userId, period);
    if (!snapshot.skills[skill])
      throw new BadRequestException('Kỹ năng thống kê không hợp lệ');
    return snapshot.skills[skill];
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  private async getLevelStats(
    userId: string,
    skill: SkillType,
    period: TimePeriod = '7d',
  ): Promise<
    Record<
      string,
      {
        attempts: number;
        correct: number;
        total: number;
        graded?: number;
        accuracy?: number;
      }
    >
  > {
    const snapshot = await this.metrics.read(userId, period);
    return snapshot.levels[skill] || {};
  }

  // ============================================================================
  // FULL SKILL ANALYSIS
  // ============================================================================

  /**
   * Get full analysis for a skill: stats + weaknesses + CEFR
   * Used for detailed skill view in frontend
   */
  async getFullSkillAnalysis(
    userId: string,
    skill: SkillType,
    period: TimePeriod = '7d',
  ): Promise<{
    stats: SkillStatsResult;
    weaknesses: WeaknessAnalysisResult[];
    cefr: CEFREstimation;
  } | null> {
    const effectivePeriod: TimePeriod = period || '7d';
    try {
      const [stats, weaknesses, cefr] = await Promise.all([
        this.getSkillStats(userId, skill, effectivePeriod),
        this.analyzeWeaknesses(userId, skill, effectivePeriod),
        this.estimateCEFR(userId, skill, effectivePeriod),
      ]);

      return { stats, weaknesses, cefr };
    } catch (error) {
      this.logger.error(
        `Error getting full skill analysis for ${skill}: ${error}`,
      );
      return null;
    }
  }

  /**
   * Get all skills weaknesses for dashboard
   */
  async getAllWeaknesses(
    userId: string,
    limit = 10,
    period: TimePeriod = '7d',
  ): Promise<WeaknessAnalysisResult[]> {
    const snapshot = await this.metrics.read(userId, period);
    return snapshot.weaknesses.slice(0, Math.min(50, Math.max(1, limit)));
  }

  /**
   * Get grammar performance broken down by context
   * Giúp user biết: Yếu ngữ pháp GÌ trong ngữ cảnh NÀO
   */
  async getGrammarContextBreakdown(userId: string, period: TimePeriod = '7d') {
    return (await this.metrics.read(userId, period)).grammar_context;
  }
}
