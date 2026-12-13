import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
@Schema({
  collection: 'writing_learning_evidence',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingLearningEvidence {
  @Prop({ required: true }) observed_at: Date;
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, unique: true }) submission_id: string;
  @Prop({ required: true }) exercise_id: string;
  @Prop() context_id?: string;
  @Prop() review_session_id?: string;
  @Prop({ default: 'PRACTICE' }) source_type?: string;
  @Prop({ type: Object }) source_meta?: Record<string, any>;
  @Prop({ type: [Object], default: [] }) observations: Record<string, any>[];
}
export const WritingLearningEvidenceSchema = SchemaFactory.createForClass(
  WritingLearningEvidence,
);
WritingLearningEvidenceSchema.index({ user_id: 1, observed_at: -1 });
WritingLearningEvidenceSchema.index({ user_id: 1, 'observations.key': 1, observed_at: -1 });
@Schema({
  collection: 'writing_review_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class WritingReviewSession {
  @Prop({ default: 0 }) exercise_revision: number;
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true }) exercise_id: string;
  @Prop({ type: [String], required: true }) target_ids: string[];
  @Prop({ enum: ['REWRITE', 'TRANSFER'], required: true }) mode: string;
  @Prop({ default: false }) assisted: boolean;
  @Prop() submission_id?: string;
  @Prop({ required: true }) expires_at: Date;
}
export const WritingReviewSessionSchema =
  SchemaFactory.createForClass(WritingReviewSession);
// Expiration is checked by the API; retain session assistance history for reliable reconciliation.
WritingReviewSessionSchema.index({ expires_at: 1 });
