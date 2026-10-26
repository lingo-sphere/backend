/**
 * @file dictation-attempt.schema.ts
 * =============================================================================
 * SCHEMA: DICTATION ATTEMPT
 * =============================================================================
 *
 * ENGLISH:
 *   Stores user attempts for dictation exercises.
 *   Tracks segment-by-segment progress and answers.
 *
 * VIETNAMESE:
 *   Lưu trữ lượt làm của user cho bài dictation.
 *   Theo dõi tiến độ và đáp án từng đoạn.
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { DictationDifficulty } from '../dto/dictation.dto';

export type DictationAttemptDocument = DictationAttempt & Document;
export type DictationAttemptModel = SoftDeleteModel<DictationAttemptDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Answer for a single blank
 */
export interface BlankAnswer {
  /** Blank global index */
  blank_index: number;

  /** Segment index */
  segment_index: number;

  /** User's answer */
  user_answer: string;

  /** Correct answer */
  correct_answer: string;

  /** Is answer correct (case-insensitive, trimmed) */
  is_correct: boolean;

  /** Is skipped */
  is_skipped: boolean;

  /** Levenshtein distance (for partial scoring) */
  edit_distance?: number;

  /** Time spent on this blank (seconds) */
  time_spent_seconds: number;
}

/**
 * Segment attempt record
 */
export interface SegmentAttempt {
  /** Segment index */
  segment_index: number;

  /** Total blanks in segment */
  total_blanks: number;

  /** Correct blanks */
  correct_blanks: number;

  /** Incorrect blanks */
  incorrect_blanks: number;

  /** Skipped blanks */
  skipped_blanks: number;

  /** Score percentage for this segment */
  score_percent: number;

  /** Time spent on this segment (seconds) */
  time_spent_seconds: number;

  /** Number of replays */
  replay_count: number;

  /** Answers for each blank */
  answers: BlankAnswer[];

  /** Started at */
  started_at: Date;

  /** Completed at */
  completed_at?: Date;
}

/**
 * Hint usage tracking
 */
export interface HintUsage {
  /** Segment index */
  segment_index: number;

  /** Blank index */
  blank_index: number;

  /** Hint level used (1, 2, 3) */
  hint_level: number;

  /** Timestamp */
  used_at: Date;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'dictation_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updatedAt' },
})
export class DictationAttempt {
  @Prop({ type: Object, default: null })
  practice_state?: any;

  // ==========================================================================
  // EN: References / VI: Liên kết
  // ==========================================================================
  @Prop({
    required: true,
    type: MongooseSchema.Types.ObjectId,
    ref: 'ListeningDictation',
    index: true,
  })
  dictation_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  session_id?: string;

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: true, enum: DictationDifficulty, type: String })
  difficulty: DictationDifficulty;

  // ==========================================================================
  // EN: Overall Stats / VI: Thống kê tổng
  // ==========================================================================
  @Prop({ required: true, default: 0 })
  total_segments: number;

  @Prop({ required: true, default: 0 })
  completed_segments: number;

  @Prop({ required: true, default: 0 })
  total_blanks: number;

  @Prop({ required: true, default: 0 })
  correct_blanks: number;

  @Prop({ required: true, default: 0 })
  incorrect_blanks: number;

  @Prop({ required: true, default: 0 })
  skipped_blanks: number;

  /** Overall score percentage */
  @Prop({ required: true, default: 0 })
  score_percent: number;

  /** Weighted score (considering difficulty) */
  @Prop({ required: false, default: 0 })
  weighted_score?: number;

  // ==========================================================================
  // EN: Segment Attempts / VI: Lượt làm từng đoạn
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  segment_attempts: SegmentAttempt[];

  /** Current segment index (for resume) */
  @Prop({ required: false, default: 0 })
  current_segment_index: number;

  // ==========================================================================
  // EN: Hints / VI: Gợi ý
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  hint_usage: HintUsage[];

  /** Total hints used */
  @Prop({ required: true, default: 0 })
  total_hints_used: number;

  // ==========================================================================
  // EN: Time Tracking / VI: Theo dõi thời gian
  // ==========================================================================
  @Prop({ required: true, default: 0 })
  total_time_seconds: number;

  @Prop({ type: Date })
  started_at: Date;

  @Prop({ type: Date })
  completed_at?: Date;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({
    required: true,
    default: 'IN_PROGRESS',
    enum: ['IN_PROGRESS', 'COMPLETED', 'ABANDONED'],
    index: true,
  })
  status: string;

  // ==========================================================================
  // EN: Context / VI: Ngữ cảnh
  // ==========================================================================
  @Prop({ required: false })
  context_id?: string;

  @Prop({ required: false })
  cefr_level?: string;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const DictationAttemptSchema = SchemaFactory.createForClass(DictationAttempt);
DictationAttemptSchema.plugin(softDeletePlugin);

// Indexes
DictationAttemptSchema.index({ dictation_id: 1, user_id: 1, status: 1 });
DictationAttemptSchema.index({ user_id: 1, status: 1, created_at: -1 });
DictationAttemptSchema.index({ dictation_id: 1, difficulty: 1, score_percent: -1 });
