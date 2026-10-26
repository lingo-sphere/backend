/**
 * @file writing-exercise.schema.ts
 * =============================================================================
 * SCHEMA: BÀI TẬP VIẾT (Writing Exercise)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores writing exercises where users write text. Types include:
 *   WORD_REORDERING, SENTENCE_COMPLETION, SENTENCE_REWRITING, PARAGRAPH_WRITING.
 *   AI evaluates task achievement, coherence, lexical resource, and grammatical accuracy.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập viết nơi user viết văn bản. Các loại gồm:
 *   WORD_REORDERING, SENTENCE_COMPLETION, SENTENCE_REWRITING, PARAGRAPH_WRITING.
 *   AI đánh giá nhiệm vụ, liên kết, từ vựng, và độ chính xác ngữ pháp.
 *
 * EXAMPLE / VÍ DỤ:
 *   Exercise: "Write a paragraph about your hometown" (PARAGRAPH_WRITING)
 *   User writes 100 words
 *   AI scores: task_achievement=7.5, coherence=8.0, lexical=7.0
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - writing_submissions (qua exercise_id) - bài nộp của user
 *   - writing_ai_evaluations (qua submission_id) - đánh giá AI
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { WritingExerciseType } from '../../common/enums';

export type WritingExerciseDocument = WritingExercise & Document;
export type WritingExerciseModel = SoftDeleteModel<WritingExerciseDocument>;

@Schema({ collection: 'writing_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class WritingExercise {
  @Prop({ enum: ['PRACTICAL', 'TOEIC'], default: 'PRACTICAL' })
  grading_standard: 'PRACTICAL' | 'TOEIC';

  @Prop({ type: [String], default: [] })
  task_requirements: string[];

  @Prop({ default: '' })
  image_description: string;

  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string; // Tiêu đề bài tập

  @Prop({ required: false })
  title_vi?: string; // Tiêu đề tiếng Việt

  @Prop({ required: false })
  description?: string; // Mô tả

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  @Prop({ required: true, default: 'WRITING', index: true })
  domain: string; // Domain (WRITING)

  // ==========================================================================
  // EN: Exercise type / VI: Loại bài tập
  // ==========================================================================
  @Prop({ required: true, enum: WritingExerciseType, default: WritingExerciseType.SENTENCE_COMPLETION, index: true })
  exercise_type: string; // WORD_REORDERING, SENTENCE_COMPLETION, SENTENCE_REWRITING, PARAGRAPH_WRITING

  // ==========================================================================
  // EN: Taxonomy / VI: Phân loại
  // ==========================================================================
  @Prop({ required: false, index: true })
  context_id?: string; // Link to practice_contexts

  @Prop({ required: false, index: true })
  grammar_knowledge_id?: string; // Link to grammar_knowledge

  // ==========================================================================
  // EN: Instructions / VI: Hướng dẫn
  // ==========================================================================
  @Prop({ required: false })
  instruction_en?: string; // Hướng dẫn tiếng Anh

  @Prop({ required: false })
  instruction_vi?: string; // Hướng dẫn tiếng Việt

  @Prop({ required: false })
  prompt_text?: string; // Đề bài tiếng Anh

  @Prop({ required: false })
  prompt_text_vi?: string; // Đề bài tiếng Việt

  @Prop({ required: false })
  prompt_image_id?: string; // Hình ảnh đề bài

  @Prop({ required: false })
  source_text?: string; // Văn bản nguồn (cho rewriting)

  @Prop({ required: false })
  source_text_vi?: string; // Bản dịch tiếng Việt

  // ==========================================================================
  // EN: Word pool (for reordering) / VI: Bộ từ (cho sắp xếp)
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  word_pool?: string[]; // Danh sách từ cần sắp xếp

  @Prop({ required: false })
  word_pool_instruction?: string; // Hướng dẫn sử dụng word pool

  // ==========================================================================
  // EN: Reference & Keywords / VI: Tham khảo & Từ khóa
  // ==========================================================================
  @Prop({ required: false })
  reference_answer?: string; // Đáp án mẫu

  @Prop({ type: [String], default: [] })
  alternative_answers?: string[]; // Đáp án thay thế

  @Prop({ type: [String], default: [] })
  keywords?: string[]; // Từ khóa cần có

  @Prop({ type: [String], default: [] })
  target_grammar_structures?: string[]; // Cấu trúc ngữ pháp cần thể hiện

  // ==========================================================================
  // EN: Rubric / VI: Rubric
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  rubric?: { task_achievement?: number; vocabulary?: number; grammar?: number; coherence_cohesion?: number; naturalness?: number; register?: number };

  // ==========================================================================
  // EN: Word count limits / VI: Giới hạn số từ
  // ==========================================================================
  @Prop({ default: 0 })
  min_words?: number; // Số từ tối thiểu

  @Prop({ default: 0 })
  max_words?: number; // Số từ tối đa

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts?: number; // Tổng lượt làm

  @Prop({ default: 0 })
  avg_score?: number; // Điểm trung bình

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

export const WritingExerciseSchema = SchemaFactory.createForClass(WritingExercise);
WritingExerciseSchema.plugin(softDeletePlugin);

// Indexes
WritingExerciseSchema.index({ exercise_type: 1, status: 1 });
WritingExerciseSchema.index({ context_id: 1, status: 1 });
WritingExerciseSchema.index({ grammar_knowledge_id: 1, status: 1 });
WritingExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
