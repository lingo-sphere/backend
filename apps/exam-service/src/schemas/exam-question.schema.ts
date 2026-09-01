/**
 * @file exam-question.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể exam-question
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ExamQuestionDocument = ExamQuestion & Document;
export type ExamQuestionModel = SoftDeleteModel<ExamQuestionDocument>;

export class OptionItem {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true })
  text: string;
}

@Schema({
  collection: 'exam_questions',
  timestamps: { createdAt: false, updatedAt: false },
})
export class ExamQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicExam', index: true })
  exam_id: string;

  @Prop({ required: true, index: true })
  part_number: number;

  @Prop({ required: true })
  question_number: number;

  @Prop({ required: false })
  group_id: string;

  @Prop({ required: false })
  passage_text: string;

  @Prop({ required: false })
  image_url: string;

  @Prop({ required: false })
  audio_url: string;

  @Prop({ required: false })
  question_text: string;

  @Prop({ type: [OptionItem], required: true })
  options: OptionItem[];

  @Prop({ required: true })
  correct_option: string;

  @Prop({ required: false })
  explanation: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ExamQuestionSchema = SchemaFactory.createForClass(ExamQuestion);
ExamQuestionSchema.index({ exam_id: 1, question_number: 1 }, { unique: true });
ExamQuestionSchema.plugin(softDeletePlugin);
