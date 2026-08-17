import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicExamDocument = ToeicExam & Document;
export type ToeicExamModel = SoftDeleteModel<ToeicExamDocument>;

export enum ExamCategory {
  FULL_TEST = 'FULL_TEST',
  MINI_TEST = 'MINI_TEST',
  PART_PRACTICE = 'PART_PRACTICE',
}

@Schema({
  collection: 'toeic_exams',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicExam {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  code: string;

  @Prop({ default: 120 })
  duration_minutes: number;

  @Prop({ default: 200 })
  total_questions: number;

  @Prop({ default: 990 })
  max_score: number;

  @Prop({ required: true, enum: ExamCategory, index: true })
  category: string;

  @Prop({ required: false })
  target_part: number;

  @Prop({ default: false })
  is_published: boolean;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicExamSchema = SchemaFactory.createForClass(ToeicExam);
ToeicExamSchema.plugin(softDeletePlugin);
