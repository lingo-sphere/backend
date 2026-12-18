/**
 * @file vocabulary.schema.ts
 * @description Schema Mongoose - Gộp lexical_items, meanings, example_sentences thành 1 collection
 *
 * Cấu trúc embedded:
 * - vocabularies: 1 document = 1 word với meanings + examples embedded
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

// ============================================================
// NESTED SCHEMAS (Embedded)
// ============================================================

// Example embedded schema
@Schema({ _id: false })
export class VocabularyExample {
  @Prop({ required: true })
  e: string;  // sentence_en

  @Prop({ required: true })
  v: string; // sentence_vi
}

// Meaning embedded schema
@Schema({ _id: false })
export class VocabularyMeaning {
  @Prop({ default: 1 })
  o: number;  // meaning_order

  @Prop({ default: 'noun' })
  p: string;  // part_of_speech

  @Prop({ required: true })
  d: string;  // definition_vi

  @Prop()
  sm: string; // short_meaning

  @Prop({ type: [String], default: [] })
  syn: string[];  // synonyms

  @Prop({ type: [String], default: [] })
  ant: string[];  // antonyms

  @Prop({ type: [String], default: [] })
  col: string[];  // collocations

  @Prop({ default: true })
  pri: boolean; // is_primary

  @Prop({ default: 'A1' })
  lvl: string;  // cefr_level

  @Prop()
  dom: string; // domain

  @Prop({ type: [VocabularyExample], default: [] })
  ex: VocabularyExample[]; // examples embedded
}

// ============================================================
// MAIN SCHEMA
// ============================================================

export type VocabularyDocument = Vocabulary & Document;
export type VocabularyModel = SoftDeleteModel<VocabularyDocument>;

@Schema({
  collection: 'vocabularies',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Vocabulary {
  @Prop({ type: String, default: () => new Types.ObjectId().toHexString() })
  _id: string;

  // === Core Fields ===
  @Prop({ required: true })
  w: string;   // word

  @Prop({ required: true, lowercase: true })
  wl: string;  // word_lowercase

  @Prop({ type: [String], default: [] })
  search_aliases: string[];

  @Prop({ type: [String], default: [] })
  usage_patterns: string[];

  @Prop()
  base_word: string;

  @Prop({ index: true })
  s: string;  // slug

  @Prop({ default: 'word' })
  t: string;  // lexical_type

  // === Pronunciation ===
  @Prop()
  p: string;  // pronunciation (IPA)

  // === CEFR & Level ===
  @Prop({ default: 'A1', index: true })
  l: string;  // cefr_level

  @Prop({ default: true })
  r: boolean; // is_root_word

  @Prop({ default: true })
  v: boolean; // is_verified

  @Prop({ default: true, index: true })
  a: boolean; // is_active

  @Prop()
  src: string; // source

  // === Audio Paths (Relative) ===
  // VD: audio/vocabulary/us/A1/c/computer.mp3
  @Prop()
  us: string; // audio_path_us

  @Prop()
  uk: string; // audio_path_uk

  // === Embedded Meanings ===
  @Prop({ type: [VocabularyMeaning], default: [] })
  m: VocabularyMeaning[]; // meanings embedded

  // === Metadata ===
  @Prop({ default: false })
  isDeleted: boolean;

  @Prop()
  deletedAt: Date;
}

export const VocabularySchema = SchemaFactory.createForClass(Vocabulary);
VocabularySchema.plugin(softDeletePlugin);

// ============================================================
// INDEXES
// ============================================================

// Text search index
VocabularySchema.index({ wl: 'text', 'm.d': 'text' }, {
  weights: { wl: 10, 'm.d': 5 },
  name: 'idx_text_search'
});

// Compound indexes
VocabularySchema.index({ l: 1, 'm.p': 1 }, { name: 'idx_cefr_pos' });
VocabularySchema.index({ wl: 1 }, { name: 'idx_word' });
VocabularySchema.index({ search_aliases: 1 }, { name: 'idx_search_aliases' });
