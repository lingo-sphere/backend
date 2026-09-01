/**
 * @file toeic-passage.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-passage
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicPassageDocument = ToeicPassage & Document;
export type ToeicPassageModel = SoftDeleteModel<ToeicPassageDocument>;

export enum PassageType {
  CONVERSATION = 'CONVERSATION',
  TALK = 'TALK',
  SINGLE_PASSAGE = 'SINGLE_PASSAGE',
  DOUBLE_PASSAGE = 'DOUBLE_PASSAGE',
  TRIPLE_PASSAGE = 'TRIPLE_PASSAGE',
}

@Schema({
  collection: 'toeic_passages',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicPassage {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicPart', index: true })
  part_id: string;

  @Prop({ required: true, enum: PassageType, index: true })
  passage_type: string;

  @Prop({ required: false })
  title: string;

  @Prop({ required: true })
  content_en: string;

  @Prop({ required: false })
  content_vi: string;

  @Prop({ required: false })
  transcript_en: string;

  @Prop({ required: false })
  transcript_vi: string;

  @Prop({ required: false })
  audio_media_id: string;

  @Prop({ required: false })
  image_media_id: string;

  @Prop({ default: 3 })
  question_count: number;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level: string;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ required: false })
  source_info: string;

  @Prop({ required: false })
  creator_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicPassageSchema = SchemaFactory.createForClass(ToeicPassage);
ToeicPassageSchema.plugin(softDeletePlugin);
ToeicPassageSchema.index({ part_id: 1, passage_type: 1 });
