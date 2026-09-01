/**
 * @file media-retention-schedule.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể media-retention-schedule
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaRetentionScheduleDocument = MediaRetentionSchedule & Document;
export type MediaRetentionScheduleModel = SoftDeleteModel<MediaRetentionScheduleDocument>;

@Schema({
  collection: 'media_retention_schedule',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MediaRetentionSchedule {
  @Prop({ required: false })
  owner_type?: string;

  @Prop({ required: false })
  content_type?: string;

  @Prop({ required: false })
  retention_category?: string;

  @Prop({ required: true, default: 30 })
  retention_days: number;

  @Prop({ default: 100 })
  batch_size: number;

  @Prop({ required: false, default: '0 0 * * *' })
  cron_expression?: string;

  @Prop({ required: false })
  last_run_at?: Date;

  @Prop({ required: false })
  next_run_at?: Date;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: true })
  dry_run_enabled: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const MediaRetentionScheduleSchema = SchemaFactory.createForClass(MediaRetentionSchedule);
MediaRetentionScheduleSchema.plugin(softDeletePlugin);
