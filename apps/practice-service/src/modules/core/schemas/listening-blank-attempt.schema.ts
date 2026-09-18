/**
 * @file listening-blank-attempt.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể listening-blank-attempt
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningBlankAttemptDocument = ListeningBlankAttempt & Document;
export type ListeningBlankAttemptModel = SoftDeleteModel<ListeningBlankAttemptDocument>;

@Schema({
  collection: 'listening_blank_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ListeningBlankAttempt {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'BlankDefinition', index: true })
  blank_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'TranscriptSegment', index: true })
  segment_id: string;

  @Prop({ required: false })
  user_answer?: string;

  @Prop({ required: false })
  correct_answer?: string;

  @Prop({ default: false })
  is_correct: boolean;

  @Prop({ default: false })
  is_skipped: boolean;

  @Prop({ required: false })
  user_sentence?: string;

  @Prop({ required: false })
  sentence_score?: number;

  @Prop({ default: 0 })
  hints_used: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  @Prop({ default: 0 })
  replay_count: number;

  @Prop({ required: false, index: true })
  lexical_item_id?: string;

  @Prop({ default: false })
  needs_vocabulary_review: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ListeningBlankAttemptSchema = SchemaFactory.createForClass(ListeningBlankAttempt);
ListeningBlankAttemptSchema.plugin(softDeletePlugin);
ListeningBlankAttemptSchema.index({ attempt_id: 1, blank_id: 1 }, { unique: true });
