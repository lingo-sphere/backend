import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeSessionDocument = PracticeSession & Document;

@Schema({
  collection: 'practice_sessions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeSession {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  session_type: string;

  @Prop({ required: true })
  domain: string;

  @Prop({ required: true })
  started_at: Date;

  @Prop({ required: false })
  ended_at: Date;

  @Prop({ required: false })
  duration_seconds: number;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ required: false })
  score_percent: number;

  @Prop({ required: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeSessionSchema = SchemaFactory.createForClass(PracticeSession);
PracticeSessionSchema.plugin(softDeletePlugin);
