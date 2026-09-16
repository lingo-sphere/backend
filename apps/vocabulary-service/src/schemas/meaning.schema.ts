/**
 * @file meaning.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể meaning
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MeaningDocument = Meaning & Document;
export type MeaningModel = SoftDeleteModel<MeaningDocument>;

@Schema({
  collection: 'meanings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Meaning {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ default: 1 })
  meaning_order: number;

  @Prop({ required: false, default: 'noun' })
  part_of_speech?: string;

  @Prop({ required: true })
  definition_en: string;

  @Prop({ required: true })
  definition_vi: string;

  @Prop({ required: false })
  short_meaning_vi?: string;

  @Prop({ required: false })
  definition_note?: string;

  // examples được lưu trong bảng example_sentences riêng, không trùng lặp ở đây

  @Prop({ type: [String], default: [] })
  synonyms: string[];

  @Prop({ type: [String], default: [] })
  antonyms: string[];

  @Prop({ type: [String], default: [] })
  collocations: string[];

  @Prop({ default: true })
  is_primary: boolean;

  @Prop({ required: false, default: 'A1' })
  cefr_level?: string;

  @Prop({ required: false })
  domain?: string;

  @Prop({ default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MeaningSchema = SchemaFactory.createForClass(Meaning);
MeaningSchema.plugin(softDeletePlugin);
MeaningSchema.index({ lexical_item_id: 1, is_primary: 1 });
