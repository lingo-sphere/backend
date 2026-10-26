/**
 * @file dictation-segment.schema.ts
 * =============================================================================
 * SCHEMA: DICTATION SEGMENT
 * =============================================================================
 *
 * ENGLISH:
 *   Stores segments of a dictation exercise.
 *   Each segment contains audio segment URL and blanks to fill.
 *
 * VIETNAMESE:
 *   Lưu trữ các đoạn của bài dictation.
 *   Mỗi đoạn chứa audio segment và các chỗ trống để điền.
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type DictationSegmentDocument = DictationSegment & Document;
export type DictationSegmentModel = SoftDeleteModel<DictationSegmentDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Blank definition within a segment
 */
export interface SegmentBlank {
  /** Unique index within segment */
  blank_index: number;

  /** Global blank index across all segments */
  global_index: number;

  /** Blank type */
  blank_type: 'WORD' | 'PHRASE' | 'SENTENCE';

  /** Correct answer */
  correct_answer: string;

  /** Alternative correct answers (case-insensitive, typos allowed) */
  alternative_answers: string[];

  /** Starting character position in segment text */
  start_char: number;

  /** Ending character position in segment text */
  end_char: number;

  /** Starting word position */
  start_word: number;

  /** Ending word position */
  end_word: number;

  /** Is this a key word (important for meaning) */
  is_key_word: boolean;

  /** Lexical item reference */
  lexical_item_id?: string;

  /** Grammar knowledge reference */
  grammar_knowledge_id?: string;

  /** Difficulty weight (1-3) */
  difficulty_weight: number;

  /** Hints for different difficulty levels */
  hints?: {
    easy?: string[];
    medium?: string[];
    hard?: string[];
  };
}

/**
 * Segment settings for each difficulty
 */
export interface SegmentDifficultyConfig {
  /** Words to hide at this difficulty */
  blanks_to_hide: number[];

  /** Show first letter for hidden blanks */
  show_first_letter: boolean;

  /** Show word length for hidden blanks */
  show_length: boolean;

  /** Preview text with blanks */
  preview_text: string;

  /** Preview text with blanks and hints */
  preview_text_with_hints: string;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'dictation_segments',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class DictationSegment {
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

  // ==========================================================================
  // EN: Segment Info / VI: Thông tin đoạn
  // ==========================================================================
  @Prop({ required: true })
  segment_index: number;

  @Prop({ required: true })
  start_time: number;

  @Prop({ required: true })
  end_time: number;

  @Prop({ required: true })
  duration_seconds: number;

  // ==========================================================================
  // EN: Text Content / VI: Nội dung text
  // ==========================================================================
  @Prop({ required: true })
  text: string;

  @Prop({ required: false })
  text_vi?: string;

  /** Word count in segment */
  @Prop({ required: true, default: 0 })
  word_count: number;

  // ==========================================================================
  // EN: Blanks / VI: Chỗ trống
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  blanks: SegmentBlank[];

  /** Number of blanks in this segment */
  @Prop({ required: true, default: 0 })
  total_blanks: number;

  // ==========================================================================
  // EN: Difficulty Preview / VI: Xem trước theo độ khó
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  difficulty_preview: {
    easy?: SegmentDifficultyConfig;
    medium?: SegmentDifficultyConfig;
    hard?: SegmentDifficultyConfig;
  };

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  /** Audio segment URL (for streaming) */
  @Prop({ required: false })
  audio_segment_url?: string;

  /** Audio segment media ID */
  @Prop({ required: false })
  audio_segment_media_id?: string;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const DictationSegmentSchema = SchemaFactory.createForClass(DictationSegment);
DictationSegmentSchema.plugin(softDeletePlugin);

// Indexes
DictationSegmentSchema.index({ dictation_id: 1, segment_index: 1 }, { unique: true });
DictationSegmentSchema.index({ dictation_id: 1, status: 1 });
