/**
 * @file user-wrong-word.schema.ts
 * @description Schema Mongoose lưu trữ danh sách từ sai của học viên (Reference-only, Zero content duplicate)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserWrongWordDocument = UserWrongWord & Document;
export type UserWrongWordModel = SoftDeleteModel<UserWrongWordDocument>;

export enum WrongWordStatus {
  ACTIVE = 'ACTIVE',       // Đang cần ôn lại
  RECOVERED = 'RECOVERED', // Đã phục hồi/nắm vững sau khi làm đúng nhiều lần
}

@Schema({
  collection: 'user_wrong_words',
  timestamps: { createdAt: 'first_wrong_at', updatedAt: 'last_wrong_at' },
})
export class UserWrongWord {
  @Prop({ default: 0 }) meaning_index?: number;
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: String, ref: 'Vocabulary', index: true })
  lexical_item_id: string;

  @Prop({ default: 1 })
  wrong_count: number;

  @Prop({ default: 0 })
  consecutive_correct: number;

  @Prop({ required: false })
  last_mode?: string;

  @Prop({ required: false })
  last_mistake_type?: string;

  @Prop({ required: true, enum: WrongWordStatus, default: WrongWordStatus.ACTIVE, index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserWrongWordSchema = SchemaFactory.createForClass(UserWrongWord);
UserWrongWordSchema.plugin(softDeletePlugin);

// Compound unique index để tránh duplicate word trong wrong list của 1 user
UserWrongWordSchema.index({ user_id: 1, lexical_item_id: 1, meaning_index: 1 }, { unique: true });
UserWrongWordSchema.index({ user_id: 1, status: 1, updatedAt: -1 });
UserWrongWordSchema.index({ user_id: 1, wrong_count: -1 });
