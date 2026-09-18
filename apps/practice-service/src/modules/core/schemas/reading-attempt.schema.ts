/**
 * @file reading-attempt.schema.ts
 * @description Schema Mongoose định nghĩa kết quả bài đọc hiểu
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReadingAttemptDocument = ReadingAttempt & Document;
export type ReadingAttemptModel = SoftDeleteModel<ReadingAttemptDocument>;

export interface ReadingAnswer {
  question_id: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  time_spent_seconds: number;
}

export interface ReadingSkillScores {
  main_idea?: { correct: number; total: number };
  detail?: { correct: number; total: number };
  inference?: { correct: number; total: number };
  vocabulary?: { correct: number; total: number };
  reference?: { correct: number; total: number };
  paraphrase?: { correct: number; total: number };
  cause_effect?: { correct: number; total: number };
  attitude?: { correct: number; total: number };
}

export interface ReadingAiFeedback {
  strengths: string[];
  weaknesses: string[];
  tips: string[];
  recommended_practice: string[];
  overall_feedback?: string;
}

export interface ReadingClassificationSnapshot {
  context_path: string[];
  context_id?: string;
  cefr_level?: string;
  passage_difficulty?: string;
}

@Schema({
  collection: 'reading_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ReadingAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReadingPassage', index: true })
  passage_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: true, default: 'READING' })
  domain: string;

  @Prop({ type: [Object], default: [] })
  answers: ReadingAnswer[];

  @Prop({ type: Object, default: {} })
  skill_scores: ReadingSkillScores;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  score_percent: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  @Prop({ type: Object, default: {} })
  ai_feedback: ReadingAiFeedback;

  @Prop({ type: Object, default: null })
  classification_snapshot: ReadingClassificationSnapshot | null;

  @Prop({ required: false })
  started_at?: Date;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ReadingAttemptSchema = SchemaFactory.createForClass(ReadingAttempt);
ReadingAttemptSchema.plugin(softDeletePlugin);

ReadingAttemptSchema.index({ user_id: 1, passage_id: 1 });
ReadingAttemptSchema.index({ user_id: 1, completed_at: -1 });
ReadingAttemptSchema.index({ passage_id: 1, status: 1 });
ReadingAttemptSchema.index({ session_id: 1 });
