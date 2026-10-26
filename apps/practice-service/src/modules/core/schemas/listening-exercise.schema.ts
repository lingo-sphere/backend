/**
 * @file listening-exercise.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING EXERCISE (PART 1 & DICTATION)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores listening exercises with audio files. Supports:
 *   - Part 1: Picture Description (4 options, A-D)
 *   - Dictation: Fill-in-the-blank exercises
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập nghe với file audio. Hỗ trợ:
 *   - Part 1: Mô tả tranh (4 đáp án, A-D)
 *   - Dictation: Bài tập điền từ
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - transcript_segments (qua exercise_id) - các đoạn transcript
 *   - blank_configurations (qua exercise_id) - cấu hình điền từ
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { Part1PictureType } from '../enums/listening.enums';

export type ListeningExerciseDocument = ListeningExercise & Document;
export type ListeningExerciseModel = SoftDeleteModel<ListeningExerciseDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Part 1 Question Options
 */
export interface Part1Option {
  key: string; // "A", "B", "C", "D"
  text: string;
  text_vi?: string;
  is_correct: boolean;
}

/**
 * Part 1 Settings
 */
export interface Part1Settings {
  /** Allow replay of audio */
  allow_replay?: boolean;

  /** Replay limit in practice mode */
  replay_limit?: number;

  /** Time allowed per question (seconds) */
  time_per_question?: number;

  /** Show image during audio or before */
  show_image_before?: boolean;
}

/**
 * Settings for Dictation exercises
 */
export interface DictationSettings {
  /** Blank difficulty mode */
  difficulty_mode?: 'EASY' | 'MEDIUM' | 'HARD';

  /** Hide ratio (0.0 - 1.0) */
  hide_ratio?: number;

  /** Show hints */
  allow_hints?: boolean;

  /** Hint count */
  hint_count?: number;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'listening_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningExercise {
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

  @Prop({ required: true, default: 'LISTENING', index: true })
  domain: string;

  @Prop({ required: false, index: true })
  exercise_type?: string; // PICTURE_DESCRIPTION, DICTATION

  @Prop({ required: true, default: 1 })
  toeic_part: number; // 1 for Part 1, 1 for Dictation

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true, index: true })
  media_id: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  @Prop({ required: false })
  transcript?: string;

  @Prop({ required: false })
  transcript_vi?: string;

  // ==========================================================================
  // EN: Part 1 Specific Fields / VI: Trường riêng Part 1
  // ==========================================================================
  /** Image for Part 1 */
  @Prop({ required: false })
  image_media_id?: string;

  @Prop({ required: false })
  image_url?: string;

  /** Picture type for Part 1 */
  @Prop({ required: false, enum: Part1PictureType })
  picture_type?: Part1PictureType;

  /** 4 options for Part 1 (A, B, C, D) */
  @Prop({ type: [Object], default: [] })
  options?: Part1Option[];

  /** Correct answer for Part 1 */
  @Prop({ required: false })
  correct_answer?: string;

  /** Explanation for Part 1 */
  @Prop({ required: false })
  explanation?: string;

  @Prop({ required: false })
  explanation_vi?: string;

  // ==========================================================================
  // EN: Knowledge targets / VI: Mục tiêu kiến thức
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[];

  @Prop({ type: [String], default: [] })
  target_grammar_knowledge_ids: string[];

  @Prop({ type: [String], default: [] })
  target_phonetics_knowledge_ids: string[];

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
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  // ==========================================================================
  // EN: Settings / VI: Cài đặt
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  settings: Part1Settings | DictationSettings;

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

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

export const ListeningExerciseSchema = SchemaFactory.createForClass(ListeningExercise);
ListeningExerciseSchema.plugin(softDeletePlugin);

// Indexes
ListeningExerciseSchema.index({ domain: 1, exercise_type: 1, toeic_part: 1, status: 1 });
ListeningExerciseSchema.index({ toeic_part: 1, context_id: 1, status: 1 });
ListeningExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
ListeningExerciseSchema.index({ context_id: 1, status: 1 });
