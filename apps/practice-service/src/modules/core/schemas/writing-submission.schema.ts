import { addPracticeReviewFields } from './practice-review.fields';
/**
 * @file writing-submission.schema.ts
 * @description Schema Mongoose định nghĩa kết quả bài viết
 * Practice Service V2
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WritingSubmissionDocument = WritingSubmission & Document;
export type WritingSubmissionModel = SoftDeleteModel<WritingSubmissionDocument>;

// Classification Snapshot
export interface WritingClassificationSnapshot {
  exercise_type: string;
  writing_level: string;
  context_path: string[];
  context_id?: string;
  target_grammar_ids?: string[];
  cefr_level?: string;
}

@Schema({
  collection: 'writing_submissions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingSubmission {
  @Prop() review_session_id?: string;
  @Prop() writing_srs_version?: number;
  @Prop({ type: [Object], default: [] }) writing_srs_summary: Record<string, any>[];
  @Prop({ type: Object }) writing_source?: Record<string, any>;
  @Prop() request_id?: string;
  @Prop({ enum: ['PRACTICAL', 'TOEIC'] }) grading_standard?: string;
  @Prop() raw_score?: number;
  @Prop() max_score?: number;
  @Prop() grading_version?: string;
  @Prop() evaluation_id?: string;
  @Prop() grading_model?: string;

  // Core
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'WritingExercise', index: true })
  exercise_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'WritingSubmission' })
  parent_submission_id?: string;

  // Classification (NEW)
  @Prop({ required: false, index: true })
  exercise_type?: string;

  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: Object, default: null })
  classification_snapshot?: WritingClassificationSnapshot | null;

  // Content
  @Prop({ required: function(this: any) { return !(this.is_empty_submission === true && this.grading_origin === 'TEACHER' && this.teacher_consensus_summary?.outcome === 'UNGRADABLE' && this.overall_score === 0); } })
  content: string;
  @Prop({ default: false }) is_empty_submission?: boolean;

  @Prop({ default: 0 })
  word_count: number;

  @Prop({ default: 1 })
  version_number: number;

  @Prop({ default: false })
  is_draft: boolean;

  // AI Evaluation
  @Prop({ type: Object, default: {} })
  ai_evaluation: Record<string, any>;

  // Scores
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

  @Prop({ default: 0 })
  naturalness_score?: number;

  @Prop({ default: 0 })
  register_score?: number;

  @Prop({ type: Array, default: [] })
  scaffold_blocks?: Array<{ block_id: string; title: string; content: string }>;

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

  // Timing
  @Prop({ default: 0 })
  writing_time_seconds: number;

  // CEFR estimation
  @Prop({ required: false, default: 'B1' })
  estimated_cefr?: string;

  // Domain
  @Prop({ required: true, default: 'WRITING' })
  domain: string;

  // Status
  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  submitted_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const WritingSubmissionSchema = SchemaFactory.createForClass(WritingSubmission);
addPracticeReviewFields(WritingSubmissionSchema);
WritingSubmissionSchema.plugin(softDeletePlugin);

// Indexes
WritingSubmissionSchema.index({ user_id: 1, exercise_id: 1 });
WritingSubmissionSchema.index({ user_id: 1, context_id: 1 });
WritingSubmissionSchema.index({ user_id: 1, exercise_type: 1 });
WritingSubmissionSchema.index({ classification_snapshot: 1 });

WritingSubmissionSchema.index({ user_id: 1, request_id: 1 }, { unique: true, partialFilterExpression: { request_id: { $type: 'string' } } });

WritingSubmissionSchema.index({ user_id: 1, review_session_id: 1 }, { unique: true, partialFilterExpression: { review_session_id: { $type: 'string' } } });
WritingSubmissionSchema.index({ user_id: 1, writing_srs_version: 1, created_at: 1 });
