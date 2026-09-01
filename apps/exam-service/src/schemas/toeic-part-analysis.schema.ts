/**
 * @file toeic-part-analysis.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-part-analysis
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicPartAnalysisDocument = ToeicPartAnalysis & Document;
export type ToeicPartAnalysisModel = SoftDeleteModel<ToeicPartAnalysisDocument>;

@Schema({
  collection: 'toeic_part_analysis',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicPartAnalysis {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  part_number: number;

  @Prop({ required: true })
  section: string;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  incorrect_count: number;

  @Prop({ default: 0 })
  skipped_count: number;

  @Prop({ default: 0 })
  raw_score: number;

  @Prop({ default: 0 })
  scaled_score: number;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ default: 0 })
  avg_answer_time_seconds: number;

  @Prop({ type: [String], default: [] })
  weak_topics: string[];

  @Prop({ type: [String], default: [] })
  weak_grammar: string[];

  @Prop({ type: [String], default: [] })
  weak_vocabulary: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicPartAnalysisSchema = SchemaFactory.createForClass(ToeicPartAnalysis);
ToeicPartAnalysisSchema.plugin(softDeletePlugin);
ToeicPartAnalysisSchema.index({ attempt_id: 1, part_number: 1 });
ToeicPartAnalysisSchema.index({ user_id: 1, part_number: 1 });
