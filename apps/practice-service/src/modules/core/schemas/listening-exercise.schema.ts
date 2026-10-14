/**
 * @file listening-exercise.schema.ts
 * =============================================================================
 * SCHEMA: BÀI TẬP NGHE (Listening Exercise)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores listening exercises with audio files. Users listen to audio and complete
 *   dictation/transcription exercises. Contains transcript segments and blank
 *   configurations for dictation.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập nghe với file audio. Người dùng nghe audio và hoàn thành
 *   bài tập điền từ/transcription. Chứa transcript segments và blank configurations.
 *
 * EXAMPLE / VÍ DỤ:
 *   Exercise: "Weather Report Dictation"
 *   Audio: weather_report.mp3
 *   Task: Fill in the blanks as you listen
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

export type ListeningExerciseDocument = ListeningExercise & Document;
export type ListeningExerciseModel = SoftDeleteModel<ListeningExerciseDocument>;

@Schema({
  collection: 'listening_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningExercise {
  // ==========================================================================
  // EN: Basic info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string; // Tiêu đề bài nghe

  @Prop({ required: false })
  title_vi?: string; // Tiêu đề tiếng Việt

  @Prop({ required: false })
  description?: string; // Mô tả tiếng Anh

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  @Prop({ required: true, default: 'LISTENING', index: true })
  domain: string; // Domain (LISTENING)

  @Prop({ required: false, index: true })
  exercise_type?: string; // Loại bài: DICTATION, TRANSCRIPTION

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true, index: true })
  media_id: string; // ID của file audio

  @Prop({ required: false, default: 0 })
  duration_seconds: number; // Thời lượng (giây)

  @Prop({ required: false })
  transcript?: string; // Bản ghi đầy đủ

  // ==========================================================================
  // EN: Knowledge targets / VI: Mục tiêu kiến thức
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[]; // Từ vựng cần học

  @Prop({ type: [String], default: [] })
  target_grammar_knowledge_ids: string[]; // Ngữ pháp cần ôn

  @Prop({ type: [String], default: [] })
  target_phonetics_knowledge_ids: string[]; // Kiến thức phát âm

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Settings / VI: Cài đặt
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  settings: Record<string, any>; // Cấu hình bài tập

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number; // Tổng lượt làm

  @Prop({ default: 0 })
  avg_score: number; // Điểm trung bình

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, PUBLISHED, ARCHIVED

  @Prop({ required: false })
  creator_id?: string; // Người tạo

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
ListeningExerciseSchema.index({ domain: 1, exercise_type: 1, difficulty_level: 1, status: 1 });
ListeningExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
