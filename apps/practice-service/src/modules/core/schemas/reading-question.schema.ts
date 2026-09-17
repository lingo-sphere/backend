/**
 * @file reading-question.schema.ts
 * @description Schema câu hỏi đọc hiểu
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { ReadingExerciseType, ReadingQuestionType } from '../../common/enums';

export type ReadingQuestionDocument = ReadingQuestion & Document;
export type ReadingQuestionModel = SoftDeleteModel<ReadingQuestionDocument>;

export interface ReadingOption {
  key: string;
  text: string;
  is_correct: boolean;
}

export interface ReadingQuestionPlain {
  _id: unknown;
  passage_id: string;
  question_number: number;
  question_type: string;
  exercise_type: string;
  line_start?: number;
  line_end?: number;
  paragraph_index?: number;
  question_text: string;
  question_text_vi?: string;
  instruction?: string;
  instruction_vi?: string;
  options: ReadingOption[];
  correct_answer: string;
  explanation?: string;
  explanation_vi?: string;
  alternative_answers: string[];
  target_skill?: string;
  grammar_knowledge_id?: string;
  vocabulary_ids: string[];
  context_id?: string;
  context_path: string[];
  difficulty_level?: string;
  cefr_level?: string;
  total_attempts: number;
  correct_count: number;
  avg_time_seconds: number;
  status: string;
  creator_id?: string;
}

@Schema({ collection: 'reading_questions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class ReadingQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReadingPassage', index: true }) passage_id: string;
  @Prop({ required: true }) question_number: number;
  @Prop({ required: true, enum: ReadingQuestionType, default: ReadingQuestionType.MULTIPLE_CHOICE }) question_type: string;
  @Prop({ required: true, enum: ReadingExerciseType }) exercise_type: string;
  @Prop({ required: false }) line_start?: number;
  @Prop({ required: false }) line_end?: number;
  @Prop({ required: false }) paragraph_index?: number;
  @Prop({ required: true }) question_text: string;
  @Prop({ required: false }) question_text_vi?: string;
  @Prop({ required: false }) instruction?: string;
  @Prop({ required: false }) instruction_vi?: string;
  @Prop({ type: [Object], default: [] }) options: ReadingOption[];
  @Prop({ required: true }) correct_answer: string;
  @Prop({ required: false }) explanation?: string;
  @Prop({ required: false }) explanation_vi?: string;
  @Prop({ type: [String], default: [] }) alternative_answers: string[];
  @Prop({ required: false }) target_skill?: string;
  @Prop({ required: false, index: true }) grammar_knowledge_id?: string;
  @Prop({ type: [String], default: [] }) vocabulary_ids: string[];
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, default: 'MEDIUM', index: true }) difficulty_level?: string;
  @Prop({ required: false, default: 'B1', index: true }) cefr_level?: string;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) correct_count: number;
  @Prop({ default: 0 }) avg_time_seconds: number;
  @Prop({ required: true, default: 'PUBLISHED', index: true }) status: string;
  @Prop({ required: false }) creator_id?: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const ReadingQuestionSchema = SchemaFactory.createForClass(ReadingQuestion);
ReadingQuestionSchema.plugin(softDeletePlugin);
ReadingQuestionSchema.index({ passage_id: 1, question_number: 1 }, { unique: true });
ReadingQuestionSchema.index({ exercise_type: 1, difficulty_level: 1, status: 1 });
ReadingQuestionSchema.index({ context_id: 1, status: 1 });
ReadingQuestionSchema.index({ grammar_knowledge_id: 1, status: 1 });
