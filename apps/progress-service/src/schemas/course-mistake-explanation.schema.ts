/**
 * @file course-mistake-explanation.schema.ts
 * @description Kho lưu lời giải thích câu sai do AI sinh ra, dùng lại cho các học viên khác sai cùng câu với cùng
 * đáp án đã chọn để không phải gọi lại AI (tiết kiệm token). Khóa cache = hash(câu hỏi + đáp án chọn + đáp án đúng).
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model } from 'mongoose';

export type CourseMistakeExplanationDocument = CourseMistakeExplanation &
  Document;
export type CourseMistakeExplanationModel =
  Model<CourseMistakeExplanationDocument>;

@Schema({
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  collection: 'course_mistake_explanations',
})
export class CourseMistakeExplanation {
  @Prop({ required: true })
  cache_key: string;

  @Prop({ default: null })
  course_id: string | null;

  @Prop({ default: null })
  question_id: string | null;

  @Prop({ required: true })
  question_text: string;

  @Prop({ required: true })
  user_selected_answer: string;

  @Prop({ required: true })
  correct_answer: string;

  @Prop({ required: true })
  why_wrong: string;

  @Prop({ required: true })
  why_correct: string;

  @Prop({ default: '' })
  trap_identified: string;

  @Prop({ default: '' })
  recommended_topic: string;

  @Prop({ default: '' })
  study_focus: string;

  /** Số lần lời giải thích được dùng lại từ cache (không tính lần AI sinh ra). */
  @Prop({ default: 0 })
  hit_count: number;

  @Prop({ default: null })
  last_used_at: Date | null;
}

export const CourseMistakeExplanationSchema = SchemaFactory.createForClass(
  CourseMistakeExplanation,
);
CourseMistakeExplanationSchema.index({ cache_key: 1 }, { unique: true });
CourseMistakeExplanationSchema.index({ course_id: 1 });
