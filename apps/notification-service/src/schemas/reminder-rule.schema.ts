/**
 * @file reminder-rule.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể reminder-rule
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReminderRuleDocument = ReminderRule & Document;
export type ReminderRuleModel = SoftDeleteModel<ReminderRuleDocument>;

export type ReminderInstanceDocument = ReminderInstance & Document;
export type ReminderInstanceModel = SoftDeleteModel<ReminderInstanceDocument>;

export enum ReminderType {
  DAILY_STREAK = 'DAILY_STREAK',
  INACTIVE_USER = 'INACTIVE_USER',
  SRS_REVIEW_DUE = 'SRS_REVIEW_DUE',
  COURSE_DEADLINE = 'COURSE_DEADLINE',
  CUSTOM = 'CUSTOM',
}

export interface EscalationStepItem {
  step_number: number;
  delay_minutes: number;
  channel: string;
  template_code: string;
}

@Schema({
  collection: 'reminder_rules',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ReminderRule {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, enum: ReminderType, index: true })
  reminder_type: string;

  @Prop({ required: true, default: 'TIME' })
  trigger_type: string;

  @Prop({ type: Object, required: true })
  conditions: Record<string, unknown>;

  @Prop({ type: Object, required: true })
  notification_data: Record<string, unknown>;

  @Prop({ type: Object, default: {} })
  target_filters: Record<string, unknown>;

  @Prop({ default: false })
  escalation_enabled: boolean;

  @Prop({ type: [Object], default: [] })
  escalation_steps: EscalationStepItem[];

  @Prop({ default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ReminderRuleSchema = SchemaFactory.createForClass(ReminderRule);
ReminderRuleSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'reminder_instances',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ReminderInstance {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReminderRule', index: true })
  rule_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  scheduled_at: Date;

  @Prop({ required: false })
  executed_at?: Date;

  @Prop({ default: 'PENDING', index: true })
  status: string;

  @Prop({ required: false })
  failure_reason?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ReminderInstanceSchema = SchemaFactory.createForClass(ReminderInstance);
ReminderInstanceSchema.plugin(softDeletePlugin);
