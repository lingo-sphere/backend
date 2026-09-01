/**
 * @file transcript-segment.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể transcript-segment
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type TranscriptSegmentDocument = TranscriptSegment & Document;
export type TranscriptSegmentModel = SoftDeleteModel<TranscriptSegmentDocument>;

@Schema({
  collection: 'transcript_segments',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class TranscriptSegment {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise', index: true })
  exercise_id: string;

  @Prop({ required: true })
  segment_index: number;

  @Prop({ required: true })
  start_time: number;

  @Prop({ required: true })
  end_time: number;

  @Prop({ required: true })
  text_en: string;

  @Prop({ required: false })
  text_vi?: string;

  @Prop({ required: false, default: 'SPEAKER_A' })
  speaker?: string;

  @Prop({ type: [String], default: [] })
  lexical_item_ids: string[];

  @Prop({ default: false })
  is_punctuation_only: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const TranscriptSegmentSchema = SchemaFactory.createForClass(TranscriptSegment);
TranscriptSegmentSchema.plugin(softDeletePlugin);
TranscriptSegmentSchema.index({ exercise_id: 1, segment_index: 1 }, { unique: true });
