// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể grammar-point
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type GrammarPointDocument = GrammarPoint & Document;
export type GrammarPointModel = SoftDeleteModel<GrammarPointDocument>;

export enum GrammarCategory {
  TENSES = 'TENSES',
  PARTS_OF_SPEECH = 'PARTS_OF_SPEECH',
  CLAUSES = 'CLAUSES',
  MODALS = 'MODALS',
  PASSIVE_VOICE = 'PASSIVE_VOICE',
  CONDITIONALS = 'CONDITIONALS',
  REPORTED_SPEECH = 'REPORTED_SPEECH',
  COMPARISONS = 'COMPARISONS',
  PREPOSITIONS = 'PREPOSITIONS',
  CONJUNCTIONS = 'CONJUNCTIONS',
  OTHER = 'OTHER',
}

export interface GrammarExample {
  sentence_en: string;
  sentence_vi: string;
  audio_url?: string;
  explanation?: string;
}

export interface GrammarFormulaDetail {
  form_type: 'AFFIRMATIVE' | 'NEGATIVE' | 'INTERROGATIVE' | 'WH_QUESTION' | 'SPECIAL';
  form_label: string;
  pattern: string;
  explanation?: string;
  examples: Array<{
    sentence_en: string;
    sentence_vi: string;
    highlight?: string;
  }>;
}

@Schema({
  collection: 'grammar_points',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class GrammarPoint {
  @Prop({ required: true })
  title_en: string;

  @Prop({ required: true })
  title_vi: string;

  @Prop({ required: true, unique: true, index: true })
  slug: string;

  @Prop({ required: true, enum: GrammarCategory, index: true })
  category: string;

  @Prop({ default: 'B1', index: true })
  cefr_level: string;

  @Prop({ required: false })
  description_en?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: false })
  rule_en?: string;

  @Prop({ required: false })
  rule_vi?: string;

  @Prop({ required: false })
  structure_form?: string;

  @Prop({ required: false })
  image_url?: string;

  @Prop({ type: [Object], default: [] })
  formula_details: GrammarFormulaDetail[];

  @Prop({ required: false })
  usage_notes?: string;

  @Prop({ required: false })
  common_mistakes?: string;

  @Prop({ type: [Object], default: [] })
  examples: GrammarExample[];

  @Prop({ type: [String], default: [] })
  related_grammar_ids: string[];

  @Prop({ default: 0.8 })
  toeic_relevance: number;

  @Prop({ default: 0 })
  practice_count: number;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: true, index: true })
  is_published: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;

  @Prop({ required: false })
  created_at?: Date;

  @Prop({ required: false })
  updated_at?: Date;
}

export const GrammarPointSchema = SchemaFactory.createForClass(GrammarPoint);
GrammarPointSchema.plugin(softDeletePlugin);
