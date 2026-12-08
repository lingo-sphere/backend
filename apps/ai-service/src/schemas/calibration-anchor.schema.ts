import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import {
  CalibrationScoreBand,
  CalibrationSkill,
} from '@libs/common/src/utils/calibration-anchor.util';

export type CalibrationAnchorDocument = CalibrationAnchor & Document;

@Schema({
  collection: 'calibration_anchors',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class CalibrationAnchor {
  @Prop({ required: true, enum: ['SPEAKING', 'WRITING'], index: true })
  skill: CalibrationSkill;

  @Prop({ required: false, index: true })
  exercise_id?: string;

  @Prop({ required: true, index: true })
  exercise_type: string;

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level: string;

  @Prop({ required: true, enum: ['PRACTICAL', 'TOEIC'], default: 'PRACTICAL', index: true })
  grading_standard: 'PRACTICAL' | 'TOEIC';

  @Prop({ required: true, enum: ['LOW', 'MID', 'HIGH'], index: true })
  score_band: CalibrationScoreBand;

  @Prop({ required: true })
  overall_score: number;

  @Prop({ required: false, default: null })
  raw_score?: number | null;

  @Prop({ type: Object, default: {} })
  criteria_scores: Record<string, number | null>;

  @Prop({ required: false })
  task_outcome?: string;

  @Prop({ required: true })
  excerpt: string;

  @Prop({ required: true })
  reviewer_rationale_short: string;

  @Prop({ required: true })
  source_submission_id: string;

  @Prop({ required: true, default: 1 })
  verified_by_teachers_count: number;

  @Prop({ required: true, default: true, index: true })
  is_active: boolean;

  @Prop({ required: false })
  rubric_version?: string;
}

export const CalibrationAnchorSchema = SchemaFactory.createForClass(CalibrationAnchor);

// ESR (Equality -> Sort) compound indexes: O(log N) per-band lookup with zero in-memory sort,
// preventing rare LOW/MID bands from being crowded out when a collection grows to 1,000–100,000+ anchors.
CalibrationAnchorSchema.index(
  {
    skill: 1,
    is_active: 1,
    grading_standard: 1,
    exercise_id: 1,
    score_band: 1,
    verified_by_teachers_count: -1,
    updated_at: -1,
  },
  { name: 'idx_anchor_tier1_exact' },
);

CalibrationAnchorSchema.index(
  {
    skill: 1,
    is_active: 1,
    grading_standard: 1,
    exercise_type: 1,
    cefr_level: 1,
    score_band: 1,
    verified_by_teachers_count: -1,
    updated_at: -1,
  },
  { name: 'idx_anchor_tier2_cefr' },
);

CalibrationAnchorSchema.index(
  {
    skill: 1,
    is_active: 1,
    grading_standard: 1,
    exercise_type: 1,
    score_band: 1,
    verified_by_teachers_count: -1,
    updated_at: -1,
  },
  { name: 'idx_anchor_tier3_type' },
);

CalibrationAnchorSchema.index(
  { skill: 1, source_submission_id: 1 },
  { unique: true },
);
