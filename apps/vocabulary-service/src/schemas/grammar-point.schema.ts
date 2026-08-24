import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type GrammarPointDocument = GrammarPoint & Document;
export type GrammarPointModel = SoftDeleteModel<GrammarPointDocument>;

@Schema({
  collection: 'grammar_points',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class GrammarPoint {
  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: false, unique: true, sparse: true, index: true })
  slug?: string;

  @Prop({ required: true, default: 'TENSE' })
  grammar_type: string; // TENSE, VOICE, CONDITIONAL, CLAUSE, MODAL_VERB, COMPARISON

  @Prop({ required: false })
  category?: string;

  @Prop({ required: true, default: 'A1', index: true })
  cefr_level: string; // A1, A2, B1, B2, C1, C2

  @Prop({ required: false })
  description_en?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: false })
  rule_en?: string;

  @Prop({ required: false })
  rule_vi?: string;

  @Prop({ required: false })
  structure_form?: string; // e.g. "S + have/has + V3/V-ed"

  @Prop({ required: false })
  usage_notes?: string;

  @Prop({ required: false })
  common_mistakes?: string;

  @Prop({ type: [Object], default: [] })
  examples: any[];

  @Prop({ type: [String], default: [] })
  related_grammar_ids: string[];

  @Prop({ default: 0.8 })
  toeic_relevance: number; // Tầm quan trọng trong đề thi TOEIC

  @Prop({ default: 0 })
  practice_count: number;

  @Prop({ default: false })
  is_featured: boolean;

  @Prop({ default: 0 })
  display_order: number;

  @Prop({ default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const GrammarPointSchema = SchemaFactory.createForClass(GrammarPoint);
GrammarPointSchema.plugin(softDeletePlugin);
