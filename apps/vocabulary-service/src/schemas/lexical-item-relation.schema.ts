/**
 * @file lexical-item-relation.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể lexical-item-relation
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LexicalItemRelationDocument = LexicalItemRelation & Document;
export type LexicalItemRelationModel = SoftDeleteModel<LexicalItemRelationDocument>;

export enum RelationType {
  SYNONYM = 'SYNONYM',
  ANTONYM = 'ANTONYM',
  COLLOCATION = 'COLLOCATION',
}

@Schema({
  collection: 'lexical_item_relations',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class LexicalItemRelation {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  related_item_id?: string;

  @Prop({ required: true, enum: RelationType, default: RelationType.SYNONYM, index: true })
  relation_type: string;

  @Prop({ required: false })
  collocation_text?: string;

  @Prop({ required: false })
  example_usage?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const LexicalItemRelationSchema = SchemaFactory.createForClass(LexicalItemRelation);
LexicalItemRelationSchema.plugin(softDeletePlugin);
