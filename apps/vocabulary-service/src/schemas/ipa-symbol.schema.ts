/**
 * @file ipa-symbol.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể ipa-symbol
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type IpaSymbolDocument = IpaSymbol & Document;
export type IpaSymbolModel = SoftDeleteModel<IpaSymbolDocument>;

export enum IpaSymbolType {
  VOWEL = 'VOWEL',
  CONSONANT = 'CONSONANT',
  DIPHTHONG = 'DIPHTHONG',
}

@Schema({
  collection: 'ipa_symbols',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class IpaSymbol {
  @Prop({ required: true, unique: true, index: true, immutable: true })
  symbol: string;

  @Prop({ default: 0 })
  revision: number;

  @Prop({ required: true, enum: IpaSymbolType, default: IpaSymbolType.VOWEL, index: true })
  symbol_type: string;

  @Prop({ required: false })
  description_en?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true })
  example_word: string;

  @Prop({ required: true })
  example_word_ipa: string;

  // Audio URL cho IPA symbol - direct R2 path (chuẩn: ipa/audio/...)
  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  audio_url_us?: string;

  @Prop({ required: false })
  audio_url_uk?: string;

  // Audio URL cho example word - dùng chung kho vocabulary (chuẩn: vocabulary/audio/...)
  @Prop({ required: false })
  example_audio_url?: string;

  @Prop({ required: false })
  example_audio_url_us?: string;

  @Prop({ required: false })
  example_audio_url_uk?: string;

  @Prop({ type: [String], default: [] })
  related_symbols: string[];

  @Prop({ required: false, default: 'A1' })
  cefr_min_level?: string;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const IpaSymbolSchema = SchemaFactory.createForClass(IpaSymbol);
IpaSymbolSchema.plugin(softDeletePlugin);
