// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể grammar-point
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type GrammarPointDocument = GrammarPoint & Document;
export type GrammarPointModel = SoftDeleteModel<GrammarPointDocument>;

export enum GrammarCategory {
  TENSES = 'TENSES',
  PARTS_OF_SPEECH = 'PARTS_OF_SPEECH',
  WORD_CLASSES = 'WORD_CLASSES',
  COMPARISONS = 'COMPARISONS',
  COMPARISON = 'COMPARISON',
  MODALS = 'MODALS',
  MODAL_VERBS = 'MODAL_VERBS',
  PASSIVE = 'PASSIVE',
  PASSIVE_VOICE = 'PASSIVE_VOICE',
  CONDITIONALS = 'CONDITIONALS',
  RELATIVE_CLAUSES = 'RELATIVE_CLAUSES',
  CLAUSES = 'CLAUSES',
  VERB_PATTERNS = 'VERB_PATTERNS',
  VERB_FORMS = 'VERB_FORMS',
  GERUNDS_INFINITIVES = 'GERUNDS_INFINITIVES',
  PARTICIPLES = 'PARTICIPLES',
  AGREEMENT = 'AGREEMENT',
  CONJUNCTIONS = 'CONJUNCTIONS',
  CONNECTORS = 'CONNECTORS',
  PREPOSITIONS = 'PREPOSITIONS',
  ARTICLES = 'ARTICLES',
  QUANTIFIERS = 'QUANTIFIERS',
  INVERSION = 'INVERSION',
  SUBJUNCTIVE = 'SUBJUNCTIVE',
  REPORTED_SPEECH = 'REPORTED_SPEECH',
  QUESTIONS = 'QUESTIONS',
  SENTENCE_STRUCTURE = 'SENTENCE_STRUCTURE',
  EMPHASIS = 'EMPHASIS',
  CAUSE_EFFECT = 'CAUSE_EFFECT',
  CONTRAST_CONCESSION = 'CONTRAST_CONCESSION',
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

  @Prop({ type: [{ _id: false, topic_code: { type: String, required: true }, scope_vi: String, scope_en: String }], default: [] })
  practice_links: Array<{ topic_code: string; scope_vi?: string; scope_en?: string }>;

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
