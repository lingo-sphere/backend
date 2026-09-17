/**
 * @file practice-question.schema.ts
 * @description Schema câu hỏi luyện tập
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { QuestionType, PracticeDomain } from '../../common/enums';

export type PracticeQuestionDocument = PracticeQuestion & Document;
export type PracticeQuestionModel = SoftDeleteModel<PracticeQuestionDocument>;

export interface PracticeOption { key: string; text: string; is_correct: boolean; }

@Schema({ collection: 'practice_questions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PracticeQuestion {
  @Prop({ required: true, default: PracticeDomain.GRAMMAR, index: true }) domain: string;
  @Prop({ required: true, enum: QuestionType, default: QuestionType.MULTIPLE_CHOICE }) question_type: string;
  @Prop({ required: false, index: true }) exercise_type?: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, index: true }) grammar_knowledge_id?: string;
  @Prop({ required: false }) grammar_structure?: string;
  @Prop({ type: [String], default: [] }) vocabulary_ids: string[];
  @Prop({ required: false }) phonetics_knowledge_id?: string;
  @Prop({ required: true }) question_text_en: string;
  @Prop({ required: false }) question_text_vi?: string;
  @Prop({ required: false }) instruction_en?: string;
  @Prop({ required: false }) instruction_vi?: string;
  @Prop({ required: false }) media_id?: string;
  @Prop({ required: false }) media_type?: string;
  @Prop({ type: Object, default: {} }) question_data: {
    options?: PracticeOption[]; correct_answer?: string; alternative_answers?: string[];
    matching_pairs?: Array<{ left: string; right: string }>; ordering_items?: string[]; correct_order?: number[];
  };
  @Prop({ required: false }) passage_id?: string;
  @Prop({ required: false }) listening_exercise_id?: string;
  @Prop({ required: false }) speaking_exercise_id?: string;
  @Prop({ required: false }) writing_exercise_id?: string;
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

export const PracticeQuestionSchema = SchemaFactory.createForClass(PracticeQuestion);
PracticeQuestionSchema.plugin(softDeletePlugin);
PracticeQuestionSchema.index({ domain: 1, exercise_type: 1, status: 1 });
PracticeQuestionSchema.index({ context_id: 1, status: 1 });
PracticeQuestionSchema.index({ grammar_knowledge_id: 1, status: 1 });
PracticeQuestionSchema.index({ passage_id: 1, status: 1 });
PracticeQuestionSchema.index({ cefr_level: 1, difficulty_level: 1 });
