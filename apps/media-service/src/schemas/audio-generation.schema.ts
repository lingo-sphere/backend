/**
 * @file audio-generation.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể audio-generation
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AudioGenerationDocument = AudioGeneration & Document;
export type AudioGenerationModel = SoftDeleteModel<AudioGenerationDocument>;

export enum AudioGenStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

@Schema({
  collection: 'audio_generations',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class AudioGeneration {
  @Prop({ required: true })
  text: string;

  @Prop({ required: true, default: 'en-US' })
  language_code: string;

  @Prop({ required: false })
  voice_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile' })
  media_file_id?: string;

  @Prop({ required: true, enum: AudioGenStatus, default: AudioGenStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false, default: 'GOOGLE_TTS' })
  tts_provider?: string;

  @Prop({ default: 0 })
  tts_cost?: number;

  @Prop({ required: false })
  error_message?: string;

  @Prop({ default: 0 })
  retry_count: number;

  @Prop({ required: false, index: true })
  requested_by?: string;

  @Prop({ required: false })
  source_service?: string;

  @Prop({ required: false })
  source_context?: string;

  @Prop({ required: false })
  completed_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AudioGenerationSchema = SchemaFactory.createForClass(AudioGeneration);
AudioGenerationSchema.plugin(softDeletePlugin);
