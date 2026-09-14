/**
 * @file lexical-item.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể lexical-item
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LexicalItemDocument = LexicalItem & Document;
export type LexicalItemModel = SoftDeleteModel<LexicalItemDocument>;

@Schema({
  collection: 'lexical_items',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class LexicalItem {
  @Prop({ required: true, index: true })
  word: string;

  @Prop({ required: true, lowercase: true, index: true })
  word_lowercase: string;

  @Prop({ required: false, index: true })
  slug?: string;

  // word_type đã được chuyển vào Meaning - một từ có thể có nhiều loại từ khác nhau tùy nghĩa

  @Prop({ required: false, default: 'word' })
  lexical_type: string;

  @Prop({ required: false })
  phrase_type?: string;

  @Prop({ required: false, default: 'A1', index: true })
  cefr_level?: string;

  @Prop({ required: false })
  frequency_rank?: number;

  @Prop({ required: false })
  pronunciation_us?: string;

  @Prop({ required: false })
  pronunciation_uk?: string;

  @Prop({ required: false })
  audio_url_us?: string;

  @Prop({ required: false })
  audio_url_uk?: string;

  @Prop({ required: false, default: 1 })
  syllables?: number;

  @Prop({ required: false })
  stress_pattern?: string;

  @Prop({ default: false })
  is_root_word: boolean;

  @Prop({ default: false })
  is_homograph: boolean;

  @Prop({ required: false })
  homograph_number?: number;

  @Prop({ default: false })
  is_irregular: boolean;

  @Prop({ default: true })
  is_verified: boolean;

  @Prop({ default: true, index: true })
  is_active: boolean;

  @Prop({ required: false })
  source?: string;

  @Prop({ required: false })
  license?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const LexicalItemSchema = SchemaFactory.createForClass(LexicalItem);
LexicalItemSchema.plugin(softDeletePlugin);
LexicalItemSchema.index({ word_lowercase: 'text' });
