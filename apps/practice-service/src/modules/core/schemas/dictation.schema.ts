/**
 * @file dictation.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING DICTATION EXERCISE
 * =============================================================================
 *
 * ENGLISH:
 *   Stores long audio dictation exercises with 3 difficulty levels.
 *   Audio is split into segments, each segment has blanks to fill.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập nghe-dictation với audio dài.
 *   Audio được chia thành các đoạn, mỗi đoạn có chỗ trống để điền.
 *
 * DIFFICULTY LEVELS:
 *   - EASY: Hide 20% → Fill in missing words/phrases
 *   - MEDIUM: Hide 50% → Fill in more
 *   - HARD: Hide 90% → Listen and type everything
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningDictationDocument = ListeningDictation & Document;
export type ListeningDictationModel = SoftDeleteModel<ListeningDictationDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Difficulty configuration for each level
 */
export interface DifficultyLevelConfig {
  /** Percentage of words to hide (0.0 - 1.0) */
  hide_ratio: number;

  /** Blank types: WORD, PHRASE, SENTENCE */
  blank_types: ('WORD' | 'PHRASE' | 'SENTENCE')[];

  /** Show first letter of blank */
  show_first_letter: boolean;

  /** Show word/character count */
  show_length: boolean;

  /** Time limit per segment in seconds */
  time_per_segment: number;

  /** Allow replay within segment */
  allow_replay: boolean;

  /** Replay limit per segment */
  replay_limit: number;
}

/**
 * Full difficulty settings
 */
export interface DictationDifficultySettings {
  easy: DifficultyLevelConfig;
  medium: DifficultyLevelConfig;
  hard: DifficultyLevelConfig;
}

/**
 * Practice settings for Dictation exercises
 */
export interface DictationExerciseSettings {
  /** Show transcript after completion */
  show_transcript_after: boolean;

  /** Show correct answers immediately */
  show_answers_immediately: boolean;

  /** Enable hints */
  enable_hints: boolean;

  /** Max hints per segment */
  max_hints_per_segment: number;

  /** Playback speed options */
  playback_speeds: number[];

  /** Default playback speed */
  default_playback_speed: number;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'listening_dictations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningDictation {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic Info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'LISTENING' })
  domain: string;

  @Prop({ required: true, default: 'DICTATION' })
  exercise_type: string;

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true, index: true })
  audio_media_id: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: true, default: 0 })
  duration_seconds: number;

  /** Full transcript text */
  @Prop({ required: false })
  transcript?: string;

  @Prop({ required: false })
  transcript_vi?: string;

  // ==========================================================================
  // EN: Segments / VI: Các đoạn
  // ==========================================================================
  /** Total number of segments */
  @Prop({ required: true, default: 0 })
  total_segments: number;

  /** Total words in full transcript */
  @Prop({ required: true, default: 0 })
  total_words: number;

  // ==========================================================================
  // EN: Difficulty Settings / VI: Cài đặt độ khó
  // ==========================================================================
  @Prop({ type: Object, required: true })
  difficulty_settings: DictationDifficultySettings;

  // ==========================================================================
  // EN: Practice Settings / VI: Cài đặt luyện tập
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  settings: DictationExerciseSettings;

  // ==========================================================================
  // EN: Context / VI: Ngữ cảnh
  // ==========================================================================
  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: [String], default: [] })
  context_path: string[];

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  // ==========================================================================
  // EN: Knowledge targets / VI: Mục tiêu kiến thức
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[];

  @Prop({ type: [String], default: [] })
  target_grammar_knowledge_ids: string[];

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ default: 0 })
  avg_completion_time_seconds: number;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ required: false })
  creator_id?: string;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

// Default difficulty settings
export const DEFAULT_DICTATION_DIFFICULTY: DictationDifficultySettings = {
  easy: {
    hide_ratio: 0.2,
    blank_types: ['WORD'],
    show_first_letter: false,
    show_length: false,
    time_per_segment: 60,
    allow_replay: true,
    replay_limit: 3,
  },
  medium: {
    hide_ratio: 0.5,
    blank_types: ['WORD', 'PHRASE'],
    show_first_letter: true,
    show_length: true,
    time_per_segment: 90,
    allow_replay: true,
    replay_limit: 2,
  },
  hard: {
    hide_ratio: 0.9,
    blank_types: ['WORD', 'PHRASE', 'SENTENCE'],
    show_first_letter: false,
    show_length: false,
    time_per_segment: 120,
    allow_replay: true,
    replay_limit: 1,
  },
};

export const ListeningDictationSchema = SchemaFactory.createForClass(ListeningDictation);
ListeningDictationSchema.plugin(softDeletePlugin);

// Indexes
ListeningDictationSchema.index({ domain: 1, exercise_type: 1, status: 1 });
ListeningDictationSchema.index({ context_id: 1, status: 1 });
ListeningDictationSchema.index({ cefr_level: 1, difficulty_level: 1 });
ListeningDictationSchema.index({ status: 1, total_segments: 1 });
