/**
 * @file grammar-example.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể grammar-example
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type GrammarExampleDocument = GrammarExample & Document;
export type GrammarExampleModel = SoftDeleteModel<GrammarExampleDocument>;

@Schema({
  collection: 'grammar_examples',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class GrammarExample {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'GrammarPoint', index: true })
  grammar_point_id: string;

  @Prop({ required: true })
  example_en: string;

  @Prop({ required: false })
  example_vi?: string;

  @Prop({ required: false })
  example_type?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false })
  usage_context?: string;

  @Prop({ required: false })
  audio_media_id?: string;

  @Prop({ required: false })
  audio_url?: string;

  @Prop({ default: true })
  is_verified: boolean;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const GrammarExampleSchema = SchemaFactory.createForClass(GrammarExample);
GrammarExampleSchema.plugin(softDeletePlugin);
