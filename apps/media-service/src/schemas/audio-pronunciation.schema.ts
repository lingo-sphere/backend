/**
 * @file audio-pronunciation.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể audio-pronunciation
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AudioPronunciationDocument = AudioPronunciation & Document;
export type AudioPronunciationModel = SoftDeleteModel<AudioPronunciationDocument>;

export enum AudioSourceType {
  LEXICAL_ITEM = 'LEXICAL_ITEM',
  IPA_SYMBOL = 'IPA_SYMBOL',
  GRAMMAR_EXAMPLE = 'GRAMMAR_EXAMPLE',
  SENTENCE = 'SENTENCE',
  LISTENING = 'LISTENING',
  TOEIC_PASSAGE = 'TOEIC_PASSAGE',
}

@Schema({
  collection: 'audio_pronunciations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AudioPronunciation {
  @Prop({ required: true, enum: AudioSourceType, index: true })
  source_type: string;

  @Prop({ required: true, index: true })
  source_id: string;

  @Prop({ required: true })
  text: string;

  @Prop({ required: false })
  ipa_notation?: string;

  @Prop({ required: true, default: 'en-US' })
  language_code: string;

  @Prop({ required: false })
  voice_id?: string;

  @Prop({ required: false, default: 'US' })
  voice_type?: string;

  @Prop({ default: 1.0 })
  speed: number;

  @Prop({ default: 1.0 })
  pitch: number;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'MediaFile' })
  media_file_id?: string;

  @Prop({ default: 0 })
  duration_ms: number;

  @Prop({ default: 0 })
  file_size_bytes: number;

  @Prop({ default: 0 })
  usage_count: number;

  @Prop({ required: false })
  last_used_at?: Date;

  @Prop({ default: false })
  is_generated: boolean;

  @Prop({ required: false })
  generated_by?: string;

  @Prop({ default: 0 })
  generation_cost: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AudioPronunciationSchema = SchemaFactory.createForClass(AudioPronunciation);
AudioPronunciationSchema.plugin(softDeletePlugin);
AudioPronunciationSchema.index({ source_type: 1, source_id: 1, voice_type: 1 }, { unique: true });
