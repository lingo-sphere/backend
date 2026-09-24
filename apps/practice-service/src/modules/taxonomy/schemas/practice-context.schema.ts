/**
 * @file practice-context.schema.ts
 * =============================================================================
 * SCHEMA: NGỮ CẢNH (Practice Context)
 * =============================================================================
 *
 * ENGLISH:
 *   BẢNG CONTEXT CHÍNH - Lưu TẤT CẢ ngữ cảnh cho practice, reading, speaking,
 *   listening, writing. Các bảng khác chỉ lưu context_id, không lưu trùng lặp.
 *   Ví dụ: "At the Restaurant", "Travel Booking", "Job Interview"
 *
 * VIETNAMESE:
 *   Lưu trữ hệ thống phân loại ngữ cảnh/học liệu theo chủ đề. Dùng để:
 *   - Lọc câu hỏi theo ngữ cảnh
 *   - Hiển thị tree ngữ cảnh cho user chọn
 *   - Theo dõi thống kê theo ngữ cảnh
 *
 * EXAMPLE / VÍ DỤ:
 *   - Context: "Restaurant Ordering" (code: RESTAURANT_ORDERING)
 *     domains: ["SPEAKING", "LISTENING", "VOCABULARY"]
 *     cefr_level: "B1"
 *     path: ["Food & Dining", "Restaurant", "Ordering Food"]
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_questions (qua context_id) - câu hỏi thuộc context
 *   - reading_passages (qua context_id) - bài đọc thuộc context
 *   - speaking_exercises (qua context_id) - bài nói thuộc context
 *   - listening_exercises (qua context_id) - bài nghe thuộc context
 *   - writing_exercises (qua context_id) - bài viết thuộc context
 *   - practice_sessions (qua context_id) - phiên luyện theo context
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeContextDocument = PracticeContext & Document;
export type PracticeContextModel = SoftDeleteModel<PracticeContextDocument>;

@Schema({
  collection: 'practice_contexts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeContext {
  // ==========================================================================
  // EN: Identification / VI: Thông tin định danh
  // ==========================================================================
  @Prop({ required: true, unique: true, index: true })
  code: string; // Mã duy nhất: "RESTAURANT_ORDERING"

  @Prop({ required: true })
  name_en: string; // Tên tiếng Anh: "Ordering Food"

  @Prop({ required: false })
  name_vi?: string; // Tên tiếng Việt: "Gọi món ăn"

  @Prop({ required: false })
  description?: string; // Mô tả tiếng Anh

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  // ==========================================================================
  // EN: Hierarchy (tree structure) / VI: Phân cấp (cây thư mục)
  // ==========================================================================
  @Prop({ index: true })
  parent_id?: string; // ID của context cha (null = root)

  @Prop({ required: true, default: 0 })
  level: number; // Cấp độ (0 = root, 1 = child, 2 = grandchild)

  // Computed path - auto-generated từ parent hierarchy
  @Prop({ type: [String], default: [] })
  path: string[]; // VD: ["Food & Dining", "Restaurant", "Ordering Food"]

  @Prop({ required: true })
  path_string: string; // VD: "Food & Dining > Restaurant > Ordering Food"

  // ==========================================================================
  // EN: Context properties / VI: Thuộc tính ngữ cảnh
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  domains: string[]; // Domains áp dụng: ['SPEAKING', 'LISTENING', 'VOCABULARY']

  @Prop({ required: false })
  cefr_level?: string; // CEFR của context: A1, A2, B1, B2, C1, C2

  @Prop({ required: false })
  target_level?: string; // CEFR mục tiêu sau khi học context

  @Prop({ type: [String], default: [] })
  tags: string[]; // Tags: ['daily-life', 'conversation']

  @Prop({ required: false })
  icon?: string; // Icon name: "restaurant"

  @Prop({ required: false })
  media_id?: string; // Media preview (image/video)

  // ==========================================================================
  // EN: Usage settings / VI: Cài đặt sử dụng
  // ==========================================================================
  @Prop({ default: true })
  is_selectable: boolean; // User có thể chọn không

  @Prop({ default: 0 })
  sort_order: number; // Thứ tự sắp xếp

  @Prop({ default: 0 })
  usage_count: number; // Số lần được chọn

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_questions: number; // Tổng câu hỏi

  @Prop({ default: 0 })
  total_exercises: number; // Tổng bài tập

  @Prop({ default: 0 })
  avg_accuracy: number; // Độ chính xác trung bình

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string; // ACTIVE, INACTIVE

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeContextSchema = SchemaFactory.createForClass(PracticeContext);
PracticeContextSchema.plugin(softDeletePlugin);

// Indexes
PracticeContextSchema.index({ parent_id: 1, sort_order: 1 });
PracticeContextSchema.index({ level: 1, is_selectable: 1 });
PracticeContextSchema.index({ path: 1 });
PracticeContextSchema.index({ domains: 1, status: 1 });
PracticeContextSchema.index({ cefr_level: 1, status: 1 });
