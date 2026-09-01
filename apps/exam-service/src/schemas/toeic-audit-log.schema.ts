/**
 * @file toeic-audit-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-audit-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicQuestionVersionDocument = ToeicQuestionVersion & Document;
export type ToeicExamVersionDocument = ToeicExamVersion & Document;
export type ToeicAdminAuditLogDocument = ToeicAdminAuditLog & Document;

@Schema({
  collection: 'toeic_question_versions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ToeicQuestionVersion {
  @Prop({ required: true, index: true })
  question_id: string;

  @Prop({ required: true })
  version: number;

  @Prop({ required: true })
  change_type: string;

  @Prop({ required: false })
  changes_summary: string;

  @Prop({ type: Object, default: {} })
  changes_before: Record<string, any>;

  @Prop({ type: Object, default: {} })
  changes_after: Record<string, any>;

  @Prop({ required: false })
  editor_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ToeicQuestionVersionSchema = SchemaFactory.createForClass(ToeicQuestionVersion);
ToeicQuestionVersionSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_exam_versions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ToeicExamVersion {
  @Prop({ required: true, index: true })
  exam_id: string;

  @Prop({ required: true })
  version: number;

  @Prop({ required: true })
  change_type: string;

  @Prop({ required: false })
  changes_summary: string;

  @Prop({ type: Object, default: {} })
  changes_before: Record<string, any>;

  @Prop({ type: Object, default: {} })
  changes_after: Record<string, any>;

  @Prop({ required: false })
  editor_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ToeicExamVersionSchema = SchemaFactory.createForClass(ToeicExamVersion);
ToeicExamVersionSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_admin_audit_log',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ToeicAdminAuditLog {
  @Prop({ required: true, index: true })
  admin_id: string;

  @Prop({ required: true, default: 'ADMIN' })
  admin_role: string;

  @Prop({ required: true, index: true })
  action_type: string;

  @Prop({ required: true, index: true })
  target_type: string;

  @Prop({ required: true })
  target_id: string;

  @Prop({ required: false })
  target_name: string;

  @Prop({ required: false })
  changes_summary: string;

  @Prop({ type: Object, default: {} })
  changes_before: Record<string, any>;

  @Prop({ type: Object, default: {} })
  changes_after: Record<string, any>;

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ToeicAdminAuditLogSchema = SchemaFactory.createForClass(ToeicAdminAuditLog);
ToeicAdminAuditLogSchema.plugin(softDeletePlugin);
