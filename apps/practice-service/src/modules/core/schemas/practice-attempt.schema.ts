/**
 * @file practice-attempt.schema.ts
 * @description Schema Mongoose định nghĩa kết quả câu hỏi trong phiên luyện tập
 * Practice Service V2 - Context-Based Learning
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeAttemptDocument = PracticeAttempt & Document;
export type PracticeAttemptModel = SoftDeleteModel<PracticeAttemptDocument>;

// Classification Snapshot - lưu tại thời điểm làm bài
export interface ClassificationSnapshot {
  domain: string;
  question_type?: string;
  exercise_type?: string;
  context_path: string[];
  context_id?: string;
  grammar_knowledge_id?: string;
  grammar_structure?: string;
  cefr_level?: string;
  passage_id?: string;
  exercise_id?: string;
}

@Schema({
  collection: 'practice_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeAttempt {
  // Core
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession', index: true })
  session_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeQuestion', index: true })
  question_id: string;

  // Answer
  @Prop({ required: true })
  user_answer: string;

  @Prop({ required: true })
  correct_answer: string;

  @Prop({ required: true, index: true })
  is_correct: boolean;

  // Classification Snapshot (NEW - quan trọng cho phân tích lỗi)
  @Prop({ type: Object, default: null })
  classification_snapshot: ClassificationSnapshot | null;

  // Metadata
  @Prop({ required: false, default: 1 })
  question_order: number;

  @Prop({ required: false, default: 0 })
  time_spent_seconds: number;

  @Prop({ default: 1 })
  attempt_number: number;

  @Prop({ default: 0 })
  hints_used: number;

  @Prop({ default: false })
  was_skipped: boolean;

  @Prop({ required: false, default: 3 })
  confidence_level?: number;

  // AI Feedback
  @Prop({ type: Object, default: {} })
  ai_feedback?: {
    explanation?: string;
    why_wrong?: string;
    why_correct?: string;
    recommended_topic?: string;
    study_focus?: string;
  };

  // Source reference (NEW)
  @Prop({ required: false })
  source_type?: string;

  @Prop({ required: false })
  source_id?: string;

  @Prop({ required: false })
  source_question_id?: string;

  // Domain (for quick filtering)
  @Prop({ required: true, default: 'GRAMMAR', index: true })
  domain: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const PracticeAttemptSchema = SchemaFactory.createForClass(PracticeAttempt);
PracticeAttemptSchema.plugin(softDeletePlugin);

// Indexes
PracticeAttemptSchema.index({ user_id: 1, session_id: 1 });
PracticeAttemptSchema.index({ user_id: 1, is_correct: 1, created_at: -1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.domain': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.exercise_type': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.grammar_knowledge_id': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.context_id': 1 });

// NOTE: Removed practice_set_id - not needed for dynamic practice
