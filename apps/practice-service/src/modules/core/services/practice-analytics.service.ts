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
import { Model, Types } from 'mongoose';
import { differenceInDays } from 'date-fns';
import {
  EvidenceWeight,
  calculateEvidenceLevel,
  TimePeriod,
  getDateRangeFromPeriod,
  CEFREstimation,
} from '../schemas/analytics-common.schema';
import { ReadingAttempt, ReadingAttemptDocument } from '../schemas/reading-attempt.schema';
import { ListeningAttempt, ListeningAttemptDocument } from '../schemas/listening-attempt.schema';
import { DictationAttempt, DictationAttemptDocument } from '../schemas/dictation-attempt.schema';
import { PracticeAttempt, PracticeAttemptDocument } from '../schemas/practice-attempt.schema';
import { SpeakingAttempt, SpeakingAttemptDocument } from '../schemas/speaking-attempt.schema';
import { WritingSubmission, WritingSubmissionDocument } from '../schemas/writing-submission.schema';
import { UserWeakness, UserWeaknessDocument } from '../schemas/user-weakness.schema';
import { PronunciationAttempt, PronunciationAttemptDocument } from '../../pronunciation/schemas/pronunciation-attempt.schema';
import { GrammarKnowledge, GrammarKnowledgeDocument } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { PracticeContext, PracticeContextDocument } from '../../taxonomy/schemas/practice-context.schema';

export type SkillType = 'grammar' | 'reading' | 'listening' | 'speaking' | 'writing' | 'pronunciation';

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
  by_dimension?: Record<string, { accuracy: number; correct: number; total: number; name?: string }>;
  by_context?: Record<string, {
    accuracy: number;
    correct: number;
    total: number;
    context_name?: string;
    cefr_level?: string;
  }>;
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

  constructor(
    @InjectModel(ReadingAttempt.name) private readingAttemptModel: Model<ReadingAttemptDocument>,
    @InjectModel(ListeningAttempt.name) private listeningAttemptModel: Model<ListeningAttemptDocument>,
    @InjectModel(PracticeAttempt.name) private practiceAttemptModel: Model<PracticeAttemptDocument>,
    @InjectModel(SpeakingAttempt.name) private speakingAttemptModel: Model<SpeakingAttemptDocument>,
    @InjectModel(WritingSubmission.name) private writingSubmissionModel: Model<WritingSubmissionDocument>,
    @InjectModel(UserWeakness.name) private userWeaknessModel: Model<UserWeaknessDocument>,
    @InjectModel(PronunciationAttempt.name) private pronunciationAttemptModel: Model<PronunciationAttemptDocument>,
    @InjectModel(GrammarKnowledge.name) private grammarModel: Model<GrammarKnowledgeDocument>,
    @InjectModel(PracticeContext.name) private contextModel: Model<PracticeContextDocument>,
    @InjectModel(DictationAttempt.name) private dictationAttemptModel: Model<DictationAttemptDocument>,
  ) { }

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
        const history = await this.getAccuracyHistory(attempts, skill, dimensionId);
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

        let grammarKnowledge = undefined;
        let dimensionDisplayName = stats.name || dimensionId;
        if (skill === 'grammar' && dimensionId !== 'general') {
          const grammar = stats.grammar;

          if (grammar) {
            dimensionDisplayName = (grammar as any).name_vi || (grammar as any).name_en || dimensionDisplayName;
            grammarKnowledge = {
              code: (grammar as any).code,
              name_vi: (grammar as any).name_vi || (grammar as any).name_en,
              name_en: (grammar as any).name_en,
              category: (grammar as any).category,
              cefr_level: (grammar as any).cefr_level,
              structure_pattern: (grammar as any).structure_pattern,
            };
          }
        }

        weaknesses.push({
          skill,
          dimension_id: dimensionId,
          dimension_name: dimensionDisplayName,
          accuracy,
          attempts: stats.attempts,
          questions: stats.total,
          evidence_level: evidenceLevel,
          trend,
          trend_score: trendScore,
          weakness_score: Math.round(weaknessScore * 100) / 100,
          recommended_actions: recommendations,
          grammar_knowledge: grammarKnowledge,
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

    const dimensionStats = await this.groupByDimension(attempts, skill);
    for (const stats of Object.values(dimensionStats)) {
      totalCorrect += stats.correct;
      totalQuestions += stats.total;
    }

    // Calculate accuracy
    const accuracy = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0;

    // Calculate evidence weight
    const attemptCount = skill === 'listening' || skill === 'grammar'
      ? new Set(attempts.map(a => a.session_id ? `session:${a.session_id}` : `attempt:${a._id}`)).size
      : attempts.length;
    const evidence = this.calculateEvidenceWeight(attemptCount, totalQuestions);

    // Calculate trend
    const history = await this.getOverallAccuracyHistory(attempts, skill);
    const trendScore = this.calculateTrendScore(history);

    let trend: 'IMPROVING' | 'STABLE' | 'DECLINING' | 'INSUFFICIENT_DATA';
    if (history.length < 2) trend = 'INSUFFICIENT_DATA';
    else if (trendScore > 0.2) trend = 'IMPROVING';
    else if (trendScore < -0.2) trend = 'DECLINING';
    else trend = 'STABLE';

    // Calculate dimension accuracies
    const dimensionAccuracy: Record<string, { accuracy: number; correct: number; total: number; name?: string }> = {};
    for (const [dim, s] of Object.entries(dimensionStats)) {
      dimensionAccuracy[dim] = {
        accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
        correct: s.correct,
        total: s.total,
        name: s.name,
      };
    }

    // Calculate context breakdown (shared across all skills)
    const byContext = await this.groupByContext(attempts, skill);

    return {
      skill,
      accuracy: Math.round(accuracy * 100) / 100,
      total_attempts: attemptCount,
      total_questions: skill === 'listening' ? totalQuestions - (dimensionStats.dictation?.total || 0) : skill === 'writing' || skill === 'speaking' ? attempts.length : totalQuestions,
      ...(skill === 'listening' ? { dictation_words: dimensionStats.dictation?.total || 0 } : {}),
      ...(skill === 'writing' || skill === 'speaking' ? { graded_attempts: totalQuestions / 100 } : {}),
      evidence,
      trend,
      trend_score: Math.round(trendScore * 100) / 100,
      last_practiced_at: attempts[0]?.completed_at || attempts[0]?.created_at,
      by_dimension: dimensionAccuracy,
      by_context: byContext,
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
            status: 'COMPLETED',
            isDeleted: { $ne: true },
            ...timeFilter,
          })
          .sort({ created_at: -1, completed_at: -1 })
          .lean();

      case 'listening': {
        const [legacyAttempts, sessionAttempts, dictationAttempts] = await Promise.all([
          this.listeningAttemptModel
            .find({
              user_id: userId,
              isDeleted: { $ne: true },
              ...timeFilter,
            })
            .sort({ created_at: -1 })
            .lean(),
          this.practiceAttemptModel
            .find({
              user_id: userId,
              domain: { $in: ['LISTENING', 'listening'] },
              isDeleted: { $ne: true },
              ...timeFilter,
            })
            .sort({ created_at: -1 })
            .lean(),
          this.dictationAttemptModel.find({
            user_id: userId,
            status: 'COMPLETED',
            isDeleted: { $ne: true },
            completed_at: { $gte: dateRange.gte, $lte: dateRange.lte },
          }).sort({ completed_at: -1 }).lean(),
        ]);
        return ([...legacyAttempts, ...sessionAttempts, ...dictationAttempts.map(a => ({ ...a, analytics_dictation: true }))] as any[]).sort((a, b) => new Date(b.completed_at || b.created_at).getTime() - new Date(a.completed_at || a.created_at).getTime());
      }

      case 'grammar':
        return this.practiceAttemptModel
          .find({
            user_id: userId,
            domain: { $in: ['GRAMMAR', 'grammar'] },
            isDeleted: { $ne: true },
            ...timeFilter,
          })
          .sort({ created_at: -1 })
          .lean();

      case 'speaking':
        return this.speakingAttemptModel
          .find({
            user_id: userId,
            status: 'COMPLETED',
            isDeleted: { $ne: true },
            ...timeFilter,
          })
          .sort({ evaluated_at: -1, created_at: -1 })
          .lean();

      case 'writing':
        return this.writingSubmissionModel
          .find({
            user_id: userId,
            status: 'COMPLETED',
            isDeleted: { $ne: true },
            ...timeFilter,
          })
          .sort({ evaluated_at: -1, created_at: -1 })
          .lean();

      case 'pronunciation':
        return this.pronunciationAttemptModel
          .find({
            user_id: userId,
            status: 'COMPLETED',
            isDeleted: { $ne: true },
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
      if (skill === 'listening' && attempt.analytics_dictation) {
        correct = attempt.correct_blanks || 0;
        total = attempt.total_blanks || 0;
        byDimension.dictation = { correct, total };
      } else if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
        for (const answer of attempt.answers) {
          const dim =
            (skill === 'grammar'
              ? answer.grammar_knowledge_id ||
              answer.classification_snapshot?.grammar_knowledge_id ||
              attempt.classification_snapshot?.grammar_knowledge_id ||
              attempt.grammar_knowledge_id
              : null) ||
            answer.exercise_type ||
            answer.question_type ||
            'general';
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
          const dim =
            (skill === 'grammar'
              ? attempt.classification_snapshot?.grammar_knowledge_id || attempt.grammar_knowledge_id
              : null) ||
            attempt.mode ||
            'listening_dictation';
          byDimension[dim] = { correct: itemCorrect, total: itemTotal };
        }
      } else if (typeof attempt.is_correct === 'boolean') {
        let dim =
          (skill === 'grammar'
            ? attempt.classification_snapshot?.grammar_knowledge_id || attempt.grammar_knowledge_id
            : null) ||
          attempt.classification_snapshot?.exercise_type ||
          attempt.exercise_type ||
          'general';
        if (skill === 'listening') {
          if (dim === 'PICTURE_DESCRIPTION' || dim === 'PART_1') dim = 'PART1';
          else if (dim === 'QUESTION_RESPONSE' || dim === 'PART_2') dim = 'PART2';
          else if (dim === 'SHORT_CONVERSATION' || dim === 'CONVERSATIONS' || dim === 'PART_3') dim = 'PART3';
          else if (dim === 'SHORT_TALK' || dim === 'TALKS' || dim === 'PART_4') dim = 'PART4';
        }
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
      const hasScoreEvidence = typeof attempt.ai_evaluation?.overall_score === 'number' || typeof attempt.evaluation?.overall_score === 'number' || typeof attempt.raw_score === 'number' || Number(attempt.overall_score) > 0;
      if (!hasScoreEvidence) return { correct: 0, total: 0, byDimension };
      correct = attempt.evaluation?.overall_score ?? attempt.overall_score ?? 0;
      total = 100;
      byDimension['overall'] = { correct, total };
    }

    return { correct, total, byDimension };
  }

  private async groupByDimension(attempts: any[], skill: SkillType): Promise<Record<string, { attempts: number; correct: number; total: number; name?: string; grammar?: any }>> {
    const dimensions: Record<string, { attempts: number; correct: number; total: number; name?: string; grammar?: any }> = {};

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

    if (skill === 'grammar') {
      const dimKeys = Object.keys(dimensions).filter((k) => k !== 'general');
      if (dimKeys.length > 0) {
        const objectIdKeys = dimKeys
          .filter((k) => /^[0-9a-fA-F]{24}$/.test(k))
          .map((k) => new Types.ObjectId(k));
        const codeKeys = dimKeys.filter((k) => !/^[0-9a-fA-F]{24}$/.test(k));

        const grammars = await this.grammarModel
          .find({
            $or: [
              ...(objectIdKeys.length > 0 ? [{ _id: { $in: objectIdKeys } }] : []),
              ...(codeKeys.length > 0 ? [{ code: { $in: codeKeys } }] : []),
            ],
          })
          .lean();

        const grammarById = new Map<string, any>();
        const grammarByCode = new Map<string, any>();
        for (const g of grammars) {
          const idStr = (g as any)._id.toString();
          const codeStr = (g as any).code;
          const name = (g as any).name_vi || (g as any).name_en;
          if (dimensions[idStr]) dimensions[idStr].name = name;
          if (codeStr && dimensions[codeStr]) dimensions[codeStr].name = name;
          if (!grammarById.has(idStr)) grammarById.set(idStr, g);
          if (codeStr && !grammarByCode.has(codeStr)) grammarByCode.set(codeStr, g);
        }
        for (const key of dimKeys) {
          dimensions[key].grammar = /^[0-9a-fA-F]{24}$/.test(key)
            ? grammarById.get(key.toLowerCase()) : grammarByCode.get(key);
        }
      }
    }

    return dimensions;
  }

  /**
   * Group attempts by context_id - CHUNG cho tất cả skills
   */
  private async groupByContext(
    attempts: any[],
    _skill: SkillType,
  ): Promise<
    Record<
      string,
      {
        accuracy: number;
        correct: number;
        total: number;
        context_name?: string;
        cefr_level?: string;
      }
    >
  > {
    const contexts: Record<string, { correct: number; total: number; context_id: string }> = {};

    for (const attempt of attempts) {
      const contextId =
        attempt.classification_snapshot?.context_id ||
        attempt.context_id ||
        attempt.session_context_id ||
        attempt.metadata?.context_id ||
        null;

      if (!contextId) continue;
      const ctxKey = contextId.toString();

      if (!contexts[ctxKey]) {
        contexts[ctxKey] = { correct: 0, total: 0, context_id: ctxKey };
      }

      if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
        contexts[ctxKey].total += attempt.answers.length;
        contexts[ctxKey].correct += attempt.answers.filter((a: any) => a.is_correct).length;
      } else if (attempt.total_correct !== undefined) {
        const c = attempt.total_correct || 0;
        const inc = attempt.total_incorrect || 0;
        contexts[ctxKey].correct += c;
        contexts[ctxKey].total += c + inc;
      } else if (typeof attempt.is_correct === 'boolean') {
        contexts[ctxKey].total += 1;
        if (attempt.is_correct) contexts[ctxKey].correct += 1;
      } else if (attempt.overall_score !== undefined || attempt.evaluation?.overall_score !== undefined) {
        const score = attempt.evaluation?.overall_score ?? attempt.overall_score ?? 0;
        contexts[ctxKey].total += 100;
        contexts[ctxKey].correct += score;
      }
    }

    const result: Record<
      string,
      { accuracy: number; correct: number; total: number; context_name?: string; cefr_level?: string }
    > = {};

    const contextIds = Object.keys(contexts).filter((id) => id !== 'general');
    const contextMap = new Map<string, any>();

    if (contextIds.length > 0) {
      const objectIdKeys = contextIds
        .filter((k) => /^[0-9a-fA-F]{24}$/.test(k))
        .map((k) => new Types.ObjectId(k));
      const codeKeys = contextIds.filter((k) => !/^[0-9a-fA-F]{24}$/.test(k));

      const foundContexts = await this.contextModel
        .find({
          $or: [
            ...(objectIdKeys.length > 0 ? [{ _id: { $in: objectIdKeys } }] : []),
            ...(codeKeys.length > 0 ? [{ code: { $in: codeKeys } }] : []),
          ],
        })
        .lean();

      for (const c of foundContexts) {
        contextMap.set((c as any)._id.toString(), c);
        if ((c as any).code) contextMap.set((c as any).code, c);
      }
    }

    for (const [ctxId, stats] of Object.entries(contexts)) {
      const ctx = contextMap.get(ctxId);
      result[ctxId] = {
        accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
        correct: stats.correct,
        total: stats.total,
        context_name: ctx?.name_vi || ctx?.name_en || ctxId,
        cefr_level: ctx?.cefr_level || undefined,
      };
    }

    return result;
  }

  private async getAccuracyHistory(
    attempts: any[],
    skill: SkillType,
    dimensionId: string,
  ): Promise<Array<{ accuracy: number; date: Date }>> {
    const days = new Map<string, { correct: number; total: number }>();
    for (const attempt of attempts) {
      const date = attempt.completed_at || attempt.evaluated_at || attempt.created_at;
      if (!date) continue;
      const dim = this.extractAttemptStats(attempt, skill).byDimension[dimensionId];
      if (!dim || !dim.total) continue;
      const key = new Date(date).toISOString().slice(0, 10);
      const day = days.get(key) || { correct: 0, total: 0 };
      day.correct += dim.correct; day.total += dim.total; days.set(key, day);
    }
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, x]) => ({ date: new Date(date), accuracy: x.correct / x.total * 100 }));
  }

  private async getOverallAccuracyHistory(
    attempts: any[],
    skill: SkillType,
  ): Promise<number[]> {
    const days = new Map<string, { correct: number; total: number }>();
    for (const attempt of attempts) {
      const date = attempt.completed_at || attempt.evaluated_at || attempt.created_at;
      if (!date) continue;
      const stats = this.extractAttemptStats(attempt, skill);
      if (!stats.total) continue;
      const key = new Date(date).toISOString().slice(0, 10);
      const day = days.get(key) || { correct: 0, total: 0 };
      day.correct += stats.correct; day.total += stats.total; days.set(key, day);
    }
    return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, x]) => x.correct / x.total * 100);
  }

  private async getLevelStats(userId: string, skill: SkillType): Promise<Record<string, { attempts: number; correct: number; total: number }>> {
    const attempts = await this.getAttemptsForSkill(userId, skill, getDateRangeFromPeriod('90d'));
    const result: Record<string, { attempts: number; correct: number; total: number }> = {};
    for (const att of attempts) {
      const attAny = att as any;
      const snap = attAny.classification_snapshot || {};
      const lvl = (snap.cefr_level || attAny.cefr_level || 'B1').toUpperCase();
      if (!result[lvl]) result[lvl] = { attempts: 0, correct: 0, total: 0 };
      result[lvl].attempts++;
      result[lvl].correct += (attAny.correct_count ?? (attAny.is_correct ? 1 : 0));
      result[lvl].total += (attAny.total_questions ?? (Array.isArray(attAny.answers) ? attAny.answers.length : 1));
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

  /**
   * Get grammar performance broken down by context
   * Giúp user biết: Yếu ngữ pháp GÌ trong ngữ cảnh NÀO
   */
  async getGrammarContextBreakdown(
    userId: string,
    period: TimePeriod = '30d',
  ): Promise<{
    by_grammar_topic: Record<
      string,
      {
        name_vi: string;
        cefr_level: string;
        total: number;
        correct: number;
        accuracy: number;
        by_context: Record<
          string,
          {
            context_name: string;
            total: number;
            correct: number;
            accuracy: number;
          }
        >;
      }
    >;
    by_context: Record<
      string,
      {
        context_name: string;
        cefr_level: string;
        total: number;
        correct: number;
        accuracy: number;
        grammar_topics: string[];
      }
    >;
  }> {
    const dateRange = getDateRangeFromPeriod(period);

    // Get grammar attempts
    const attempts = await this.practiceAttemptModel
      .find({
        user_id: userId,
        domain: { $in: ['GRAMMAR', 'grammar'] },
        $or: [
          { completed_at: { $gte: dateRange.gte, $lte: dateRange.lte } },
          { created_at: { $gte: dateRange.gte, $lte: dateRange.lte } },
        ],
      })
      .lean();

    // Group by grammar_knowledge_id AND context_id
    const grammarContextMap: Record<string, { grammar_id: string; context_id: string; total: number; correct: number }> = {};

    for (const attempt of attempts) {
      const grammarId =
        (attempt as any).classification_snapshot?.grammar_knowledge_id ||
        (attempt as any).grammar_knowledge_id ||
        'general';
      const contextId =
        (attempt as any).classification_snapshot?.context_id ||
        (attempt as any).context_id ||
        (attempt as any).session_context_id ||
        'general';

      const key = `${grammarId}__${contextId}`;

      if (!grammarContextMap[key]) {
        grammarContextMap[key] = {
          grammar_id: grammarId,
          context_id: contextId,
          total: 0,
          correct: 0,
        };
      }

      const attemptAny = attempt as any;
      if (Array.isArray(attemptAny.answers) && attemptAny.answers.length > 0) {
        grammarContextMap[key].total += attemptAny.answers.length;
        grammarContextMap[key].correct += attemptAny.answers.filter((a: any) => a.is_correct).length;
      } else {
        grammarContextMap[key].total += 1;
        if (attemptAny.is_correct) grammarContextMap[key].correct += 1;
      }
    }

    // Get GrammarKnowledge names
    const grammarIds = [
      ...new Set(
        Object.values(grammarContextMap)
          .map((v) => v.grammar_id)
          .filter((id) => id !== 'general'),
      ),
    ];

    const grammarObjIds = grammarIds.filter((k) => /^[0-9a-fA-F]{24}$/.test(k)).map((k) => new Types.ObjectId(k));
    const grammarCodes = grammarIds.filter((k) => !/^[0-9a-fA-F]{24}$/.test(k));

    const grammars = await this.grammarModel
      .find({
        $or: [
          ...(grammarObjIds.length > 0 ? [{ _id: { $in: grammarObjIds } }] : []),
          ...(grammarCodes.length > 0 ? [{ code: { $in: grammarCodes } }] : []),
        ],
      })
      .lean();

    const grammarMap = new Map<string, any>();
    for (const g of grammars) {
      grammarMap.set((g as any)._id.toString(), g);
      if ((g as any).code) grammarMap.set((g as any).code, g);
    }

    // Get PracticeContext names
    const contextIds = [
      ...new Set(
        Object.values(grammarContextMap)
          .map((v) => v.context_id)
          .filter((id) => id !== 'general'),
      ),
    ];

    const contextObjIds = contextIds.filter((k) => /^[0-9a-fA-F]{24}$/.test(k)).map((k) => new Types.ObjectId(k));
    const contextCodes = contextIds.filter((k) => !/^[0-9a-fA-F]{24}$/.test(k));

    const contexts = await this.contextModel
      .find({
        $or: [
          ...(contextObjIds.length > 0 ? [{ _id: { $in: contextObjIds } }] : []),
          ...(contextCodes.length > 0 ? [{ code: { $in: contextCodes } }] : []),
        ],
      })
      .lean();

    const contextMap = new Map<string, any>();
    for (const c of contexts) {
      contextMap.set((c as any)._id.toString(), c);
      if ((c as any).code) contextMap.set((c as any).code, c);
    }

    // Build response
    const byGrammarTopic: Record<string, any> = {};
    const byContext: Record<string, any> = {};

    for (const [key, stats] of Object.entries(grammarContextMap)) {
      const [grammarId, contextId] = key.split('__');

      const grammar = grammarMap.get(grammarId);
      const context = contextMap.get(contextId);

      const grammarName = grammar?.name_vi || grammar?.name_en || (grammarId === 'general' ? 'Ngữ pháp chung' : grammarId);
      const contextName = context?.name_vi || context?.name_en || (contextId === 'general' ? 'Ngữ cảnh tổng quát' : contextId);

      // By grammar topic
      if (!byGrammarTopic[grammarId]) {
        byGrammarTopic[grammarId] = {
          name_vi: grammarName,
          cefr_level: grammar?.cefr_level || '',
          total: 0,
          correct: 0,
          accuracy: 0,
          by_context: {},
        };
      }
      byGrammarTopic[grammarId].total += stats.total;
      byGrammarTopic[grammarId].correct += stats.correct;
      byGrammarTopic[grammarId].by_context[contextId] = {
        context_name: contextName,
        total: stats.total,
        correct: stats.correct,
        accuracy: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
      };

      // By context
      if (!byContext[contextId]) {
        byContext[contextId] = {
          context_name: contextName,
          cefr_level: context?.cefr_level || '',
          total: 0,
          correct: 0,
          accuracy: 0,
          grammar_topics: [],
        };
      }
      byContext[contextId].total += stats.total;
      byContext[contextId].correct += stats.correct;
      if (!byContext[contextId].grammar_topics.includes(grammarName)) {
        byContext[contextId].grammar_topics.push(grammarName);
      }
    }

    // Calculate overall accuracies
    for (const topic of Object.values(byGrammarTopic)) {
      topic.accuracy = topic.total > 0 ? Math.round((topic.correct / topic.total) * 100) : 0;
    }

    for (const ctx of Object.values(byContext)) {
      ctx.accuracy = ctx.total > 0 ? Math.round((ctx.correct / ctx.total) * 100) : 0;
    }

    return { by_grammar_topic: byGrammarTopic, by_context: byContext };
  }
}
