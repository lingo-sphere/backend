import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReminderRuleDocument = ReminderRule & Document;
export type ReminderRuleModel = SoftDeleteModel<ReminderRuleDocument>;
export type ReminderInstanceDocument = ReminderInstance & Document;
export type ReminderInstanceModel = SoftDeleteModel<ReminderInstanceDocument>;

export enum ReminderType {
  STREAK = 'STREAK',
  PRACTICE = 'PRACTICE',
  SRS = 'SRS',
  GOAL = 'GOAL',
  CUSTOM = 'CUSTOM',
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
  trigger_type: string; // TIME, ACTION, CONDITION, SCHEDULE

  @Prop({ type: Object, required: true })
  conditions: Record<string, any>; // { time: '20:00', timezone: 'Asia/Ho_Chi_Minh' }

  @Prop({ type: Object, required: true })
  notification_data: Record<string, any>; // { title: 'Duy trì chuỗi Streak!', content: '...' }

  @Prop({ type: Object, default: {} })
  target_filters: Record<string, any>;

  @Prop({ default: false })
  escalation_enabled: boolean;

  @Prop({ type: [Object], default: [] })
  escalation_steps: any[];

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
  reminder_type: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  notification_id?: string;

  @Prop({ required: true, default: () => new Date() })
  trigger_at: Date;

  @Prop({ required: true, default: 'SENT', index: true })
  status: string; // PENDING, SENT, DELIVERED, ACKNOWLEDGED, DISMISSED, EXPIRED

  @Prop({ required: false })
  responded_at?: Date;

  @Prop({ required: false })
  response_action?: string; // COMPLETED, SKIPPED, SNOOZED

  @Prop({ default: false })
  isDeleted?: boolean;
}
export const ReminderInstanceSchema = SchemaFactory.createForClass(ReminderInstance);
ReminderInstanceSchema.plugin(softDeletePlugin);
ReminderInstanceSchema.index({ user_id: 1, status: 1 });
