import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserBehaviorTrackingDocument = UserBehaviorTracking & Document;
export type UserBehaviorTrackingModel = SoftDeleteModel<UserBehaviorTrackingDocument>;

@Schema({
  collection: 'user_behavior_tracking',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserBehaviorTracking {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  event_type: string; // e.g. PRACTICE_START, PRACTICE_COMPLETE, LESSON_OPEN, VIDEO_WATCH, SEARCH, VOCAB_LOOKUP

  @Prop({ type: Object, default: {} })
  event_data: Record<string, any>;

  @Prop({ required: false, default: 0 })
  session_duration_seconds: number;

  @Prop({ required: false, default: 'WEB' })
  platform: string; // WEB, MOBILE_IOS, MOBILE_ANDROID

  @Prop({ required: false })
  device_type?: string;

  @Prop({ required: false })
  ip_address?: string;

  @Prop({ required: false })
  user_agent?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserBehaviorTrackingSchema = SchemaFactory.createForClass(UserBehaviorTracking);
UserBehaviorTrackingSchema.plugin(softDeletePlugin);
UserBehaviorTrackingSchema.index({ user_id: 1, event_type: 1 });
UserBehaviorTrackingSchema.index({ user_id: 1, created_at: -1 });
