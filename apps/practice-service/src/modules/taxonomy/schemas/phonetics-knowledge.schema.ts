/**
 * @file phonetics-knowledge.schema.ts
 * @description Schema taxonomy cho phonetics/IPA knowledge
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PhoneticsCategory } from '../../common/enums';

export type PhoneticsKnowledgeDocument = PhoneticsKnowledge & Document;
export type PhoneticsKnowledgeModel = SoftDeleteModel<PhoneticsKnowledgeDocument>;

@Schema({ collection: 'phonetics_knowledge', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PhoneticsKnowledge {
  @Prop({ required: true, unique: true, index: true }) code: string;
  @Prop({ required: true }) name_en: string;
  @Prop() name_vi?: string;
  @Prop({ required: true, enum: PhoneticsCategory, index: true }) category: string;
  @Prop() sub_category?: string;
  @Prop({ index: true }) parent_id?: string;
  @Prop() parent_code?: string;
  @Prop({ default: 0 }) level: number;
  @Prop({ type: [String], default: [] }) path: string[];
  @Prop({ required: true }) path_string: string;
  @Prop() description?: string;
  @Prop() description_vi?: string;
  @Prop() ipa_symbol?: string;
  @Prop() ipa_symbol_uk?: string;
  @Prop() phoneme_type?: string;
  @Prop({ type: [Object], default: [] }) examples: Array<{ word: string; ipa: string; meaning_vi?: string }>;
  @Prop({ type: [Object], default: [] }) minimal_pairs: Array<{ word_a: string; word_b: string; ipa_a: string; ipa_b: string; contrast_with: string }>;
  @Prop({ type: [Object], default: [] }) common_mistakes: Array<{ wrong: string; correct: string; explanation: string; learner_nationality?: string }>;
  @Prop({ type: [String], default: [] }) spelling_patterns: string[];
  @Prop() stress_type?: string;
  @Prop() stress_example?: string;
  @Prop() linking_rule?: string;
  @Prop() linking_example?: string;
  @Prop() cefr_level?: string;
  @Prop({ default: 0 }) usage_count: number;
  @Prop({ required: true, default: 'ACTIVE', index: true }) status: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop() deletedAt?: Date;
}

export const PhoneticsKnowledgeSchema = SchemaFactory.createForClass(PhoneticsKnowledge);
PhoneticsKnowledgeSchema.plugin(softDeletePlugin);
PhoneticsKnowledgeSchema.index({ category: 1, sub_category: 1 });
PhoneticsKnowledgeSchema.index({ parent_code: 1 });
PhoneticsKnowledgeSchema.index({ path: 1 });
PhoneticsKnowledgeSchema.index({ ipa_symbol: 1 });
