/**
 * @file lesson-question.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể lesson-question
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LessonQuestionDocument = LessonQuestion & Document;
export type LessonQuestionModel = SoftDeleteModel<LessonQuestionDocument>;

export enum LessonQuestionType {
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  FILL_IN_BLANK = 'FILL_IN_BLANK',
  AUDIO_LISTENING = 'AUDIO_LISTENING',
}

@Schema({ _id: false })
export class QuestionOption {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true })
  text: string;
}

@Schema({
  collection: 'lesson_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class LessonQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'CourseLesson', index: true })
  lesson_id: string;

  @Prop({ required: true, enum: LessonQuestionType, default: LessonQuestionType.MULTIPLE_CHOICE })
  question_type: string;

  @Prop({ required: false })
  audio_url: string;

  @Prop({ required: false })
  image_url: string;

  @Prop({ required: true })
  prompt: string;

  @Prop({ type: [QuestionOption], required: true, default: [] })
  options: QuestionOption[];

  @Prop({ required: true })
  correct_option: string;

  @Prop({ required: false })
  explanation: string;

  @Prop({ required: false })
  domain?: string;

  @Prop({ required: false, enum: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'] })
  skill_type?: string;

  @Prop({ required: false })
  context_id?: string;

  @Prop({ required: false })
  grammar_knowledge_id?: string;

  @Prop({ required: false })
  exercise_type?: string;

  @Prop({ default: 1 })
  order_index: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const LessonQuestionSchema = SchemaFactory.createForClass(LessonQuestion);
LessonQuestionSchema.plugin(softDeletePlugin);
LessonQuestionSchema.index({ lesson_id: 1, order_index: 1 });
