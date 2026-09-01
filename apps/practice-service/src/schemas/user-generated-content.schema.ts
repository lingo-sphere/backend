/**
 * @file user-generated-content.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-generated-content
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserGeneratedContentDocument = UserGeneratedContent & Document;
export type UserGeneratedContentModel = SoftDeleteModel<UserGeneratedContentDocument>;

@Schema({
  collection: 'user_generated_content',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserGeneratedContent {
  @Prop({ required: true, default: 'PRACTICE_SET' })
  content_type: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ type: Object, required: true })
  content_data: Record<string, any>;

  @Prop({ required: true, default: 'APPROVED', index: true })
  status: string;

  @Prop({ default: true })
  is_public: boolean;

  @Prop({ default: 0 })
  views: number;

  @Prop({ default: 0 })
  saves: number;

  @Prop({ default: 0 })
  quality_score: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserGeneratedContentSchema = SchemaFactory.createForClass(UserGeneratedContent);
UserGeneratedContentSchema.plugin(softDeletePlugin);
