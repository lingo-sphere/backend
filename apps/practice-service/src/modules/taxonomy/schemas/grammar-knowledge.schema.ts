/**
 * @file grammar-knowledge.schema.ts
 * @description Schema taxonomy cho grammar knowledge
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { GrammarCategory } from '../../common/enums';

export type GrammarKnowledgeDocument = GrammarKnowledge & Document;
export type GrammarKnowledgeModel = SoftDeleteModel<GrammarKnowledgeDocument>;

@Schema({ collection: 'grammar_knowledge', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class GrammarKnowledge {
  @Prop({ required: true, unique: true, index: true }) code: string;
  @Prop({ required: true }) name_en: string;
  @Prop() name_vi?: string;
  @Prop({ required: true, enum: GrammarCategory, index: true }) category: string;
  @Prop({ index: true }) parent_id?: string;
  @Prop() parent_code?: string;
  @Prop({ default: 0 }) level: number;
  @Prop({ type: [String], default: [] }) path: string[];
  @Prop({ required: true }) path_string: string;
  @Prop() description?: string;
  @Prop() description_vi?: string;
  @Prop() structure_pattern?: string;
  @Prop({ type: [Object], default: [] }) example_sentences: Array<{ en: string; vi?: string; is_correct: boolean }>;
  @Prop({ type: [Object], default: [] }) common_mistakes: Array<{ wrong: string; correct: string; explanation: string }>;
  @Prop() cefr_level?: string;
  @Prop({ default: 0 }) usage_count: number;
  @Prop({ required: true, default: 'ACTIVE', index: true }) status: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop() deletedAt?: Date;
}

export const GrammarKnowledgeSchema = SchemaFactory.createForClass(GrammarKnowledge);
GrammarKnowledgeSchema.plugin(softDeletePlugin);
GrammarKnowledgeSchema.index({ category: 1, parent_id: 1 });
GrammarKnowledgeSchema.index({ parent_code: 1 });
GrammarKnowledgeSchema.index({ path: 1 });
GrammarKnowledgeSchema.index({ cefr_level: 1 });
