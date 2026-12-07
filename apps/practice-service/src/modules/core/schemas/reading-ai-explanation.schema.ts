/**
 * @file reading-ai-explanation.schema.ts
 * =============================================================================
 * SCHEMA: READING AI EXPLANATION
 * =============================================================================
 *
 * ENGLISH:
 *   Stores AI-generated explanations for wrong answers in reading practice.
 *   This is created asynchronously after a reading attempt is submitted.
 *
 * VIETNAMESE:
 *   Lưu trữ explanation do AI tạo cho các câu trả lời sai trong bài reading.
 *   Được tạo bất đồng bộ sau khi user submit bài reading.
 *
 * DATA FLOW:
 *   1. User submits reading attempt
 *   2. Backend queues AI explanation job (via outbox)
 *   3. Worker processes job → calls AI service
 *   4. Worker saves explanation to this collection
 *   5. Frontend polls/refreshes to get explanation
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ReadingAIExplanationDocument = ReadingAIExplanation & Document;

export enum AIExplanationStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'reading_ai_explanations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ReadingAIExplanation {
  @Prop() started_at?: Date;
  @Prop() processing_token?: string;
  // ==========================================================================
  // EN: Identification / VI: Thông tin định danh
  // ==========================================================================
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  attempt_id: string;

  @Prop({ required: true, index: true })
  passage_id: string;

  // ==========================================================================
  // EN: Passage Info / VI: Thông tin bài đọc
  // ==========================================================================
  @Prop({ required: true })
  passage_title: string;

  @Prop({ required: false })
  passage_title_vi?: string;

  @Prop({ required: false })
  reading_type?: string;

  // ==========================================================================
  // EN: AI Result / VI: Kết quả AI
  // ==========================================================================
  @Prop({ type: Object, default: null })
  ai_result: {
    summary?: string;
    overall_advice?: string;
    explanations?: Array<{
      question_number: number;
      question_text: string;
      user_selected: string;
      correct_answer: string;
      why_wrong?: string;
      why_correct?: string;
      trap_identified?: string;
      recommended_topic?: string;
      study_focus?: string;
    }>;
  } | null;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({
    required: true,
    enum: AIExplanationStatus,
    default: AIExplanationStatus.PENDING,
    index: true,
  })
  status: AIExplanationStatus;

  @Prop({ required: false })
  error_message?: string;

  @Prop({ required: false })
  error_code?: string;

  @Prop({ required: false })
  retry_count: number;

  @Prop({ required: false })
  processed_at?: Date;

  // ==========================================================================
  // EN: Priority / VI: Độ ưu tiên
  // ==========================================================================
  @Prop({ required: false, default: 'NORMAL' })
  priority: 'HIGH' | 'NORMAL' | 'LOW';

  // ==========================================================================
  // EN: Processing metadata / VI: Metadata xử lý
  // ==========================================================================
  @Prop({ required: false })
  model_id?: string;

  @Prop({ required: false })
  tokens_used?: number;

  @Prop({ required: false })
  processing_time_ms?: number;

  @Prop({ required: false })
  cost_usd?: number;
}

export const ReadingAIExplanationSchema = SchemaFactory.createForClass(ReadingAIExplanation);

// Indexes
ReadingAIExplanationSchema.index({ user_id: 1, attempt_id: 1 }, { unique: true });
ReadingAIExplanationSchema.index({ user_id: 1, status: 1, created_at: -1 });
ReadingAIExplanationSchema.index({ status: 1, priority: 1, created_at: 1 });
ReadingAIExplanationSchema.index({ passage_id: 1 });
