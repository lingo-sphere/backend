/**
 * @file writing-submission.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể writing-submission
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WritingSubmissionDocument = WritingSubmission & Document;
export type WritingSubmissionModel = SoftDeleteModel<WritingSubmissionDocument>;

@Schema({
  collection: 'writing_submissions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingSubmission {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'WritingExercise', index: true })
  exercise_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: true })
  content: string;

  @Prop({ default: 0 })
  word_count: number;

  @Prop({ default: 1 })
  version_number: number;

  @Prop({ default: false })
  is_draft: boolean;

  @Prop({ type: Object, default: {} })
  ai_evaluation: Record<string, any>;

  @Prop({ default: 0 })
  overall_score: number;

  @Prop({ default: 0 })
  task_achievement_score: number;

  @Prop({ default: 0 })
  coherence_score: number;

  @Prop({ default: 0 })
  lexical_resource_score: number;

  @Prop({ default: 0 })
  grammatical_accuracy_score: number;

  @Prop({ type: [String], default: [] })
  keywords_included: string[];

  @Prop({ type: [String], default: [] })
  keywords_missing: string[];

  @Prop({ default: 0 })
  keyword_score: number;

  @Prop({ required: false })
  is_correct?: boolean;

  @Prop({ required: false })
  correct_answer?: string;

  @Prop({ default: 0 })
  writing_time_seconds: number;

  @Prop({ required: false, default: 'B1' })
  estimated_cefr?: string;

  @Prop({ required: true, default: 'WRITING' })
  domain: string;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  submitted_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const WritingSubmissionSchema = SchemaFactory.createForClass(WritingSubmission);
WritingSubmissionSchema.plugin(softDeletePlugin);
WritingSubmissionSchema.index({ user_id: 1, exercise_id: 1 });
