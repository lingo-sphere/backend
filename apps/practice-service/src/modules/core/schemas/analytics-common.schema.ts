/**
 * @file analytics-common.schema.ts
 * =============================================================================
 * SHARED SCHEMAS FOR ANALYTICS
 * =============================================================================
 *
 * ENGLISH:
 *   Common schemas used across analytics components:
 *   - EvidenceWeight: Metadata about data reliability
 *   - TimeFilter: Query params for time-based filtering
 *
 * VIETNAMESE:
 *   Schemas dùng chung cho analytics:
 *   - EvidenceWeight: Metadata về độ tin cậy của dữ liệu
 *   - TimeFilter: Query params cho lọc theo thời gian
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * Evidence Weight - độ tin cậy của thống kê
 * Dựa trên số lượng bằng chứng (attempts, questions)
 */
@Schema({ _id: false })
export class EvidenceWeight {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_questions: number;

  // Computed fields
  @Prop({ default: 'LOW', enum: ['LOW', 'MEDIUM', 'HIGH'] }) level: 'LOW' | 'MEDIUM' | 'HIGH';
  @Prop({ default: 0 }) confidence_percent: number;

  // Breakdown by time periods
  @Prop({ default: 0 }) attempts_7d: number;
  @Prop({ default: 0 }) attempts_30d: number;
  @Prop({ default: 0 }) questions_7d: number;
  @Prop({ default: 0 }) questions_30d: number;

  // Last update
  @Prop() last_updated_at?: Date;
}

export const EvidenceWeightSchema = SchemaFactory.createForClass(EvidenceWeight);

/**
 * Thresholds cho Evidence Weight calculation
 */
export const EVIDENCE_THRESHOLDS = {
  LOW: {
    level: 'LOW',
    minAttempts: 1,
    minQuestions: 5,
    confidence: 25,
  },
  MEDIUM: {
    level: 'MEDIUM',
    minAttempts: 3,
    minQuestions: 15,
    confidence: 50,
  },
  HIGH: {
    level: 'HIGH',
    minAttempts: 10,
    minQuestions: 50,
    confidence: 75,
  },
} as const;

/**
 * Helper function để calculate evidence weight
 */
export function calculateEvidenceLevel(attempts: number, questions: number): {
  level: 'LOW' | 'MEDIUM' | 'HIGH';
  confidence: number;
} {
  if (attempts >= 10 || questions >= 50) {
    return { level: 'HIGH', confidence: EVIDENCE_THRESHOLDS.HIGH.confidence };
  }
  if (attempts >= 3 || questions >= 15) {
    return { level: 'MEDIUM', confidence: EVIDENCE_THRESHOLDS.MEDIUM.confidence };
  }
  return { level: 'LOW', confidence: EVIDENCE_THRESHOLDS.LOW.confidence };
}

/**
 * Weakness Status - trạng thái phân tích của một điểm yếu
 */
@Schema({ _id: false })
export class WeaknessStatus {
  @Prop({ default: 'INSUFFICIENT_DATA', enum: ['INSUFFICIENT_DATA', 'NEEDS_IMPROVEMENT', 'DECLINING', 'STABLE', 'IMPROVING'] })
  status: 'INSUFFICIENT_DATA' | 'NEEDS_IMPROVEMENT' | 'DECLINING' | 'STABLE' | 'IMPROVING';

  // Trend score: -1 (declining strongly) to +1 (improving strongly)
  @Prop({ default: 0 }) trend_score: number;

  // How many consecutive attempts were wrong (if applicable)
  @Prop({ default: 0 }) consecutive_errors: number;

  // Last error date
  @Prop() last_error_at?: Date;
}

export const WeaknessStatusSchema = SchemaFactory.createForClass(WeaknessStatus);

/**
 * CEFR Estimation
 */
@Schema({ _id: false })
export class CEFREstimation {
  @Prop({ default: 'B1' }) estimated_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
  @Prop({ default: 'LOW', enum: ['LOW', 'MEDIUM', 'HIGH'] }) confidence: 'LOW' | 'MEDIUM' | 'HIGH';

  // Criteria breakdown
  @Prop({ default: false }) level_attempted_meet: boolean;
  @Prop({ default: false }) lower_level_meet: boolean;
  @Prop({ default: 0 }) attempts_at_level: number;

  // Recommendation
  @Prop() recommendation?: string;
}

export const CEFREstimationSchema = SchemaFactory.createForClass(CEFREstimation);

/**
 * Time Period enum
 */
export type TimePeriod = '7d' | '30d' | '90d' | 'all';

/**
 * Helper function để calculate date range từ period
 */
export function getDateRangeFromPeriod(period: TimePeriod): { gte: Date; lte: Date } {
  const now = new Date();
  const lte = now;

  switch (period) {
    case '7d':
      return { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), lte };
    case '30d':
      return { gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), lte };
    case '90d':
      return { gte: new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000), lte };
    case 'all':
      return { gte: new Date(0), lte };
    default:
      return { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), lte };
  }
}
