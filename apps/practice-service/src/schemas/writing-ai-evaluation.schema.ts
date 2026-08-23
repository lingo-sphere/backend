import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WritingAiEvaluationDocument = WritingAiEvaluation & Document;
export type WritingAiEvaluationModel = SoftDeleteModel<WritingAiEvaluationDocument>;

@Schema({
  collection: 'writing_ai_evaluations',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingAiEvaluation {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'WritingSubmission', index: true, unique: true })
  submission_id: string;

  @Prop({ required: true })
  overall_feedback: string;

  @Prop({ required: false })
  overall_strengths?: string;

  @Prop({ required: false })
  overall_weaknesses?: string;

  @Prop({ required: false })
  recommended_level?: string;

  @Prop({ type: Object, default: {} })
  scores: Record<string, any>; // { task_achievement, coherence, lexical_resource, grammatical_accuracy, overall }

  @Prop({ required: false })
  task_achievement_feedback?: string;

  @Prop({ required: false })
  coherence_feedback?: string;

  @Prop({ required: false })
  lexical_resource_feedback?: string;

  @Prop({ required: false })
  grammatical_accuracy_feedback?: string;

  @Prop({ type: [Object], default: [] })
  errors: any[]; // [{ type, severity, original, correction, explanation }]

  @Prop({ type: Object, default: {} })
  vocabulary_analysis: Record<string, any>;

  @Prop({ type: Object, default: {} })
  grammar_analysis: Record<string, any>;

  @Prop({ required: false })
  suggested_version?: string;

  @Prop({ type: [String], default: [] })
  improvement_tips: string[];

  @Prop({ required: false, default: 'GPT-4o' })
  ai_model?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const WritingAiEvaluationSchema = SchemaFactory.createForClass(WritingAiEvaluation);
WritingAiEvaluationSchema.plugin(softDeletePlugin);
