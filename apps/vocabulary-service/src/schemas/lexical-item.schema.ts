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

  @Prop({ required: true, default: 'WORD' })
  word_type: string; // NOUN, VERB, ADJECTIVE, ADVERB, PHRASE, IDIOM

  @Prop({ required: false, default: 'A1', index: true })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  @Prop({ required: false })
  frequency_rank?: number;

  @Prop({ required: false })
  pronunciation_us?: string; // IPA US metadata

  @Prop({ required: false })
  pronunciation_uk?: string; // IPA UK metadata

  @Prop({ required: false })
  audio_url_us?: string; // Reference tới Media Service

  @Prop({ required: false })
  audio_url_uk?: string; // Reference tới Media Service

  @Prop({ required: false, default: 1 })
  syllables?: number;

  @Prop({ required: false })
  stress_pattern?: string; // 1, 2, 1-2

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
