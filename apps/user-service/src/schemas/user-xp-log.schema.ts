import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserXpLogDocument = UserXpLog & Document;
export type UserXpLogModel = SoftDeleteModel<UserXpLogDocument>;

export enum XpSourceType {
  PRACTICE = 'PRACTICE',
  LISTENING = 'LISTENING',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
  LESSON = 'LESSON',
  EXAM = 'EXAM',
  DAILY_LOGIN = 'DAILY_LOGIN',
  STREAK_BONUS = 'STREAK_BONUS',
  ACHIEVEMENT = 'ACHIEVEMENT',
  ADMIN_ADJUST = 'ADMIN_ADJUST',
}

@Schema({
  collection: 'user_xp_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserXpLog {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  xp_amount: number;

  @Prop({ required: true, enum: XpSourceType, default: XpSourceType.PRACTICE, index: true })
  source_type: string;

  @Prop({ required: false, index: true })
  source_id?: string; // lesson_id, session_id, exam_id...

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
