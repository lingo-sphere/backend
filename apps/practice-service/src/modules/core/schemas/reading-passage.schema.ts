/**
 * @file reading-passage.schema.ts
 * =============================================================================
 * SCHEMA: BÀI ĐỌC (Reading Passage)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores reading passages for reading comprehension exercises. Each passage has
 *   multiple questions attached via reading_questions. Users read the passage then
 *   answer questions.
 *
 * VIETNAMESE:
 *   Lưu trữ các bài đọc cho bài tập đọc hiểu. Mỗi bài đọc có nhiều câu hỏi
 *   đính kèm qua reading_questions. Người dùng đọc bài rồi trả lời câu hỏi.
 *
 * EXAMPLE / VÍ DỤ:
 *   Passage: "The Benefits of Exercise" (500 words)
 *   Questions: 5 questions about main idea, details, inference
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - reading_questions (qua passage_id) - câu hỏi của bài đọc
 *   - practice_contexts (qua context_id) - ngữ cảnh của bài
 *   - reading_attempts (qua passage_id) - lượt đọc của user
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReadingPassageDocument = ReadingPassage & Document;
export type ReadingPassageModel = SoftDeleteModel<ReadingPassageDocument>;

@Schema({
  collection: 'reading_passages',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ReadingPassage {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string; // Tiêu đề bài đọc

  @Prop({ required: false })
  title_vi?: string; // Tiêu đề tiếng Việt

  @Prop({ default: '' })
  content: string; // Nội dung bài đọc

  @Prop({ required: false })
  content_summary?: string; // Tóm tắt nội dung

  // ==========================================================================
  // EN: Source / VI: Nguồn
  // ==========================================================================
  @Prop({ required: false })
  source?: string; // Nguồn (VD: "BBC Learning English")

  @Prop({ required: false })
  source_url?: string; // URL nguồn

  @Prop({ required: false })
  author?: string; // Tác giả

  @Prop({ required: false })
  published_date?: Date; // Ngày xuất bản

  // ==========================================================================
  // EN: Content stats / VI: Thống kê nội dung
  // ==========================================================================
  @Prop({ required: false, default: 0 })
  word_count: number; // Số từ

  @Prop({ required: false, default: 5 })
  estimated_reading_time_minutes: number; // Thời gian đọc ước tính (phút)

  // ==========================================================================
  @Prop({ required: false, index: true })
  context_id?: string; // Link to practice_contexts

  @Prop({ required: false, default: 'PART_7', index: true })
  reading_type?: string; // PART_6, PART_7, REAL_WORLD_TASK, INFO_MATCHING

  @Prop({ type: Object, required: false })
  passage_metadata?: Record<string, any>; // Lưu scenario detail, Task requirements, etc.

  // ==========================================================================
  // EN: Difficulty & Level / VI: Độ khó & Cấp độ
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Media & Tags / VI: Media & Tags
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  tags: string[]; // Tags: ['health', 'science']

  @Prop({ required: false })
  media_id?: string; // Hình ảnh/video đính kèm

  @Prop({ required: false })
  media_type?: string; // IMAGE, VIDEO

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number; // Tổng lượt đọc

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

export const ReadingPassageSchema = SchemaFactory.createForClass(ReadingPassage);
ReadingPassageSchema.plugin(softDeletePlugin);

// Indexes
ReadingPassageSchema.index({ context_id: 1, difficulty_level: 1, status: 1 });
ReadingPassageSchema.index({ cefr_level: 1, word_count: 1 });
ReadingPassageSchema.index({ status: 1, created_at: -1 });
