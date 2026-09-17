/**
 * @file reading-passage.schema.ts
 * @description Schema Mongoose định nghĩa bài đọc hiểu
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReadingPassageDocument = ReadingPassage & Document;
export type ReadingPassageModel = SoftDeleteModel<ReadingPassageDocument>;

@Schema({
  collection: 'reading_passages',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ReadingPassage {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: false })
  content_summary?: string;

  @Prop({ required: false })
  source?: string;

  @Prop({ required: false })
  source_url?: string;

  @Prop({ required: false })
  author?: string;

  @Prop({ required: false })
  published_date?: Date;

  @Prop({ required: false, default: 0 })
  word_count: number;

  @Prop({ required: false, default: 5 })
  estimated_reading_time_minutes: number;

  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: [String], default: [] })
  context_path: string[];

  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level?: string;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ required: false })
  media_id?: string;

  @Prop({ required: false })
  media_type?: string;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

  @Prop({ required: false })
  creator_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ReadingPassageSchema = SchemaFactory.createForClass(ReadingPassage);
ReadingPassageSchema.plugin(softDeletePlugin);

ReadingPassageSchema.index({ context_id: 1, difficulty_level: 1, status: 1 });
ReadingPassageSchema.index({ cefr_level: 1, word_count: 1 });
ReadingPassageSchema.index({ status: 1, created_at: -1 });
