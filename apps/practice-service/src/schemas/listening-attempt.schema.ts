/**
 * @file listening-attempt.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể listening-attempt
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningAttemptDocument = ListeningAttempt & Document;
export type ListeningAttemptModel = SoftDeleteModel<ListeningAttemptDocument>;

export interface DictationBlankAnswer {
  blank_index: number;
  expected_word: string;
  user_input: string;
  is_correct: boolean;
  attempt_count?: number;
}

export interface DictationSentenceAnswer {
  segment_id: string;
  expected_sentence: string;
  user_input: string;
  accuracy_percentage: number;
  word_matches?: number;
  total_words?: number;
}

export interface DictationVocabResult {
  word: string;
  meaning_vi?: string;
  is_learned: boolean;
}

@Schema({
  collection: 'listening_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ListeningAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise', index: true })
  exercise_id: string;

  @Prop({ required: true })
  mode: string;

  @Prop({ default: 0 })
  total_correct: number;

  @Prop({ default: 0 })
  total_incorrect: number;

  @Prop({ default: 0 })
  total_skipped: number;

  @Prop({ default: 0 })
  score_percent: number;

  @Prop({ default: 0 })
  total_time_seconds: number;

  @Prop({ default: 0 })
  total_replays: number;

  @Prop({ type: [Object], default: [] })
  answers: DictationBlankAnswer[];

  @Prop({ type: [Object], default: [] })
  full_sentence_answers: DictationSentenceAnswer[];

  @Prop({ type: Object, default: {} })
  ai_analysis: Record<string, unknown>;

  @Prop({ type: [Object], default: [] })
  vocabulary_results: DictationVocabResult[];

  @Prop({ required: true, default: 'LISTENING' })
  domain: string;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ListeningAttemptSchema = SchemaFactory.createForClass(ListeningAttempt);
ListeningAttemptSchema.plugin(softDeletePlugin);
