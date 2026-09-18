/**
 * @file blank-definition.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể blank-definition
 * Practice Service V2
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type BlankDefinitionDocument = BlankDefinition & Document;
export type BlankDefinitionModel = SoftDeleteModel<BlankDefinitionDocument>;

@Schema({
  collection: 'blank_definitions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class BlankDefinition {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'BlankConfiguration', index: true })
  config_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'TranscriptSegment', index: true })
  segment_id: string;

  @Prop({ required: true })
  blank_index: number;

  @Prop({ required: true, default: 'WORD' })
  blank_type: string;

  @Prop({ required: false })
  word_start?: number;

  @Prop({ required: false })
  word_end?: number;

  @Prop({ required: true })
  correct_answer: string;

  @Prop({ type: [String], default: [] })
  alternative_answers: string[];

  @Prop({ required: false, index: true })
  lexical_item_id?: string;

  @Prop({ required: false, index: true })
  grammar_point_id?: string;

  // NEW: Grammar knowledge reference (V2)
  @Prop({ required: false, index: true })
  grammar_knowledge_id?: string;

  @Prop({ required: false })
  phonetics_knowledge_id?: string;

  @Prop({ default: 1 })
  difficulty_weight: number;

  @Prop({ type: Object, default: {} })
  hint_level_1: Record<string, any>;

  @Prop({ type: Object, default: {} })
  hint_level_2: Record<string, any>;

  @Prop({ type: Object, default: {} })
  hint_level_3: Record<string, any>;

  @Prop({ default: true })
  is_required: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const BlankDefinitionSchema = SchemaFactory.createForClass(BlankDefinition);
BlankDefinitionSchema.plugin(softDeletePlugin);
BlankDefinitionSchema.index({ config_id: 1, blank_index: 1 });
BlankDefinitionSchema.index({ grammar_knowledge_id: 1 });
