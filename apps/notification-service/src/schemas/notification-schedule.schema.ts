import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type NotificationScheduleDocument = NotificationSchedule & Document;
export type NotificationScheduleModel = SoftDeleteModel<NotificationScheduleDocument>;

@Schema({
  collection: 'notification_schedule',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class NotificationSchedule {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, default: 'SCHEDULED', index: true })
  schedule_type: string; // IMMEDIATE, SCHEDULED, RECURRING, TRIGGERED

  @Prop({ required: true, default: 'USER' })
  recipient_type: string;

  @Prop({ type: Object, default: {} })
  recipient_filters: Record<string, any>; // is_premium, streak_days

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'NotificationTemplate' })
  template_id?: string;

  @Prop({ type: Object, default: {} })
  custom_notification?: Record<string, any>;

  @Prop({ type: [String], default: ['IN_APP'] })
  channels: string[];

  @Prop({ default: 'NORMAL' })
  priority: string;

  @Prop({ required: false, index: true })
  scheduled_at?: Date;

  @Prop({ required: false })
  cron_expression?: string;

  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string; // DRAFT, ACTIVE, PAUSED, COMPLETED, FAILED

  @Prop({ required: false })
  last_run_at?: Date;

  @Prop({ required: false, index: true })
  next_run_at?: Date;

  @Prop({ default: 0 })
  total_sent: number;

  @Prop({ default: 0 })
  total_delivered: number;

  @Prop({ default: 0 })
  total_read: number;

  @Prop({ required: false })
  n8n_workflow_id?: string;

  @Prop({ required: false })
  created_by?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const NotificationScheduleSchema = SchemaFactory.createForClass(NotificationSchedule);
NotificationScheduleSchema.plugin(softDeletePlugin);
