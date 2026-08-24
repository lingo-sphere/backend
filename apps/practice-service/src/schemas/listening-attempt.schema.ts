import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningAttemptDocument = ListeningAttempt & Document;
export type ListeningAttemptModel = SoftDeleteModel<ListeningAttemptDocument>;

@Schema({
  collection: 'listening_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ListeningAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise', index: true })
  exercise_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'BlankConfiguration' })
  config_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  current_difficulty: string; // EASY, MEDIUM, HARD, FULL_SENTENCE

  @Prop({ default: 0 })
  total_questions: number;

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
  answers: any[];

  @Prop({ type: [Object], default: [] })
  full_sentence_answers: any[];

  @Prop({ type: Object, default: {} })
  ai_analysis: Record<string, any>;

  @Prop({ type: [Object], default: [] })
  vocabulary_results: any[];

  @Prop({ required: true, default: 'LISTENING' })
  domain: string;

  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string; // IN_PROGRESS, COMPLETED, EXPIRED

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ListeningAttemptSchema = SchemaFactory.createForClass(ListeningAttempt);
ListeningAttemptSchema.plugin(softDeletePlugin);
ListeningAttemptSchema.index({ user_id: 1, exercise_id: 1 });
