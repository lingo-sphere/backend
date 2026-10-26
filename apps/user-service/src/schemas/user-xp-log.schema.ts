/**
 * @file user-xp-log.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-xp-log
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserXpLogDocument = UserXpLog & Document;
export type UserXpLogModel = SoftDeleteModel<UserXpLogDocument>;

export enum XpSourceType {
  LESSON_COMPLETE = 'LESSON_COMPLETE',
  PRACTICE_COMPLETE = 'PRACTICE_COMPLETE',
  DAILY_STREAK = 'DAILY_STREAK',
  ACHIEVEMENT = 'ACHIEVEMENT',
  EXAM_PASS = 'EXAM_PASS',
  DAILY_LOGIN = 'DAILY_LOGIN',
  ADMIN_ADJUST = 'ADMIN_ADJUST',
  MODULE_COMPLETE = 'MODULE_COMPLETE',
  COURSE_COMPLETE = 'COURSE_COMPLETE',
  CHALLENGE_PASSED = 'CHALLENGE_PASSED',
}

@Schema({
  collection: 'user_xp_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserXpLog {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true, enum: XpSourceType, default: XpSourceType.PRACTICE_COMPLETE, index: true })
  source: string;

  @Prop({ required: false, index: true })
  source_id?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false, default: 0 })
  balance_after: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserXpLogSchema = SchemaFactory.createForClass(UserXpLog);
UserXpLogSchema.plugin(softDeletePlugin);
UserXpLogSchema.index({ user_id: 1, created_at: -1 });
UserXpLogSchema.index({ user_id: 1, source: 1 });


