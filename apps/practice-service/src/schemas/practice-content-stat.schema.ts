/**
 * @file practice-content-stat.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể practice-content-stat
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeContentStatDocument = PracticeContentStat & Document;
export type PracticeContentStatModel = SoftDeleteModel<PracticeContentStatDocument>;

@Schema({
  collection: 'practice_content_stats',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeContentStat {
  @Prop({ required: true, index: true, unique: true })
  date: string;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  active_questions: number;

  @Prop({ type: Object, default: {} })
  questions_by_type: Record<string, any>;

  @Prop({ type: Object, default: {} })
  questions_by_level: Record<string, any>;

  @Prop({ type: Object, default: {} })
  questions_by_domain: Record<string, any>;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  total_correct: number;

  @Prop({ default: 0 })
  avg_accuracy: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const PracticeContentStatSchema = SchemaFactory.createForClass(PracticeContentStat);
PracticeContentStatSchema.plugin(softDeletePlugin);
