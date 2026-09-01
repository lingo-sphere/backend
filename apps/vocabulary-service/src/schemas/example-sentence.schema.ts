/**
 * @file example-sentence.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể example-sentence
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ExampleSentenceDocument = ExampleSentence & Document;
export type ExampleSentenceModel = SoftDeleteModel<ExampleSentenceDocument>;

@Schema({
  collection: 'example_sentences',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ExampleSentence {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'Meaning', index: true })
  meaning_id?: string;

  @Prop({ required: true })
  sentence_en: string;

  @Prop({ required: false })
  sentence_vi?: string;

  @Prop({ required: false })
  sentence_with_blank?: string;

  @Prop({ required: false })
  blank_word_position?: number;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ required: false })
  audio_media_id?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false })
  usage_notes?: string;

  @Prop({ default: true })
  is_verified: boolean;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ExampleSentenceSchema = SchemaFactory.createForClass(ExampleSentence);
ExampleSentenceSchema.plugin(softDeletePlugin);
