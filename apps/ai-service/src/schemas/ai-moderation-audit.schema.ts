import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserAiInteractionDocument = UserAiInteraction & Document;
export type AiContentFlagDocument = AiContentFlag & Document;
export type AiErrorDocument = AiError & Document;
export type AdminAiAuditDocument = AdminAiAudit & Document;

// 1. User AI Interactions
@Schema({
  collection: 'user_ai_interactions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserAiInteraction {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ default: false, index: true })
  is_premium_at_time: boolean;

  @Prop({ required: false })
  plan_type_at_time: string;

  @Prop({ required: true, index: true })
  interaction_type: string; // CHAT, EVALUATION, TRANSLATION, EXPLANATION

  @Prop({ required: false })
  source_content_type: string;

  @Prop({ required: false })
  source_content_id: string;

  @Prop({ required: false })
  user_query: string;

  @Prop({ required: false })
  ai_response: string;

  @Prop({ type: Object, default: {} })
  context_used: Record<string, any>;

  @Prop({ type: [String], default: [] })
  knowledge_sources: string[];

  @Prop({ default: 0 })
  tokens_used: number;

  @Prop({ default: 0 })
  response_time_ms: number;

  @Prop({ required: false })
  satisfaction_score: number;

  @Prop({ default: 0 })
  follow_up_count: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const UserAiInteractionSchema = SchemaFactory.createForClass(UserAiInteraction);
UserAiInteractionSchema.plugin(softDeletePlugin);
UserAiInteractionSchema.index({ user_id: 1, interaction_type: 1, created_at: -1 });

// 2. Content Moderation
@Schema({
  collection: 'ai_content_flags',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiContentFlag {
  @Prop({ required: true, index: true })
  flag_type: string; // SAFETY, ACCURACY, APPROPRIATENESS, POLICY

  @Prop({ required: true, index: true })
  content_type: string; // AI_RESPONSE, USER_INPUT, PRACTICE_CONTENT, SUBMISSION, CHAT_MESSAGE

  @Prop({ required: true })
  content_id: string;

  @Prop({ required: false })
  content_preview: string;

  @Prop({ required: true, default: 'SYSTEM', index: true })
  flagged_by: string; // SYSTEM, ADMIN, USER

  @Prop({ required: false })
  flag_reason: string;

  @Prop({ default: 0.95 })
  ai_confidence: number;

  @Prop({ type: [String], default: [] })
  ai_labels: string[];

  @Prop({ required: false })
  reviewed_by: string;

  @Prop({ required: false })
  reviewed_at: Date;

  @Prop({ required: true, default: 'PENDING', index: true })
  review_status: string; // PENDING, REVIEWED, RESOLVED

  @Prop({ required: false })
  review_notes: string;

  @Prop({ required: false })
  action_taken: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiContentFlagSchema = SchemaFactory.createForClass(AiContentFlag);
AiContentFlagSchema.plugin(softDeletePlugin);
AiContentFlagSchema.index({ flag_type: 1, review_status: 1 });

// 3. Error Tracking
@Schema({
  collection: 'ai_errors',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiError {
  @Prop({ required: false })
  request_id: string;

  @Prop({ required: false, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  error_type: string; // RATE_LIMIT, TIMEOUT, MODEL_ERROR, PARSING, VALIDATION

  @Prop({ required: false })
  error_code: string;

  @Prop({ required: true })
  error_message: string;

  @Prop({ type: Object, default: {} })
  error_details: Record<string, any>;

  @Prop({ required: false })
  service_type: string;

  @Prop({ required: false })
  model_id: string;

  @Prop({ type: Object, default: {} })
  request_data: Record<string, any>;

  @Prop({ type: Object, default: {} })
  response_data: Record<string, any>;

  @Prop({ required: true, default: 'NEW', index: true })
  status: string; // NEW, INVESTIGATING, RESOLVED

  @Prop({ required: false })
  resolved_by: string;

  @Prop({ required: false })
  resolved_at: Date;

  @Prop({ required: false })
  resolution_notes: string;

  @Prop({ default: false })
  alert_sent: boolean;

  @Prop({ default: false })
  alert_threshold_reached: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AiErrorSchema = SchemaFactory.createForClass(AiError);
AiErrorSchema.plugin(softDeletePlugin);
AiErrorSchema.index({ error_type: 1, status: 1, created_at: -1 });

// 4. Admin Audit
@Schema({
  collection: 'admin_ai_audit',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AdminAiAudit {
  @Prop({ required: true, index: true })
  admin_id: string;

  @Prop({ required: true, default: 'ADMIN' })
  admin_role: string;

  @Prop({ required: true, index: true })
  action_type: string; // CREATE, UPDATE, DELETE, ACTIVATE, DEACTIVATE, TEST

  @Prop({ required: true, index: true })
  target_type: string; // MODEL, PROMPT, CONTEXT_CORPUS, COLLECTION, SETTINGS, QUOTA

  @Prop({ required: true })
  target_id: string;

  @Prop({ required: false })
  target_name: string;

  @Prop({ type: Object, default: {} })
  changes_before: Record<string, any>;

  @Prop({ type: Object, default: {} })
  changes_after: Record<string, any>;

  @Prop({ required: false })
  changes_summary: string;

  @Prop({ required: false })
  reason: string;

  @Prop({ required: false })
  ip_address: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const AdminAiAuditSchema = SchemaFactory.createForClass(AdminAiAudit);
AdminAiAuditSchema.plugin(softDeletePlugin);
AdminAiAuditSchema.index({ admin_id: 1, target_type: 1, created_at: -1 });
