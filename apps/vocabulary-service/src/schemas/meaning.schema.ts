import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MeaningDocument = Meaning & Document;

@Schema({
  collection: 'meanings',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Meaning {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LexicalItem', index: true })
  lexical_item_id: string;

  @Prop({ required: false })
  part_of_speech: string;

  @Prop({ required: false })
  definition_en: string;

  @Prop({ required: false })
  definition_vi: string;

  @Prop({ type: [String], default: [] })
  examples: string[];

  @Prop({ type: [String], default: [] })
  synonyms: string[];

  @Prop({ type: [String], default: [] })
  antonyms: string[];

  @Prop({ default: false })
  is_primary: boolean;

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MeaningSchema = SchemaFactory.createForClass(Meaning);
MeaningSchema.plugin(softDeletePlugin);
