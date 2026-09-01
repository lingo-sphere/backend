/**
 * @file media-audit.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-audit
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaAuditDocument = MediaAudit & Document;
export type MediaAuditModel = SoftDeleteModel<MediaAuditDocument>;

export enum AuditType {
  QUALITY = 'QUALITY',
  COPYRIGHT = 'COPYRIGHT',
  SAFETY = 'SAFETY',
}

@Schema({
  collection: 'media_audits',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class MediaAudit {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile', index: true })
  media_id: string;

  @Prop({ required: true, enum: AuditType, index: true })
  audit_type: string;

  @Prop({ required: true, default: 'PASSED', index: true })
  status: string;

  @Prop({ default: 100 })
  quality_score: number;

  @Prop({ type: [String], default: [] })
  quality_issues: string[];

  @Prop({ default: true })
  copyright_verified: boolean;

  @Prop({ required: false })
  copyright_source?: string;

  @Prop({ default: 1.0 })
  copyright_confidence: number;

  @Prop({ default: true })
  content_safe: boolean;

  @Prop({ type: [String], default: [] })
  content_labels: string[];

  @Prop({ required: false })
  reviewed_by?: string;

  @Prop({ required: false })
  reviewed_at?: Date;

  @Prop({ required: false })
  review_notes?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const MediaAuditSchema = SchemaFactory.createForClass(MediaAudit);
MediaAuditSchema.plugin(softDeletePlugin);
