import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LexicalItemDocument = LexicalItem & Document;

@Schema({
  collection: 'lexical_items',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class LexicalItem {
  @Prop({ required: true })
  word: string;

  @Prop({ required: true, lowercase: true, index: true })
  word_lowercase: string;

  @Prop({ required: true })
  word_type: string;

  @Prop({ required: false })
  pronunciation_uk: string;

  @Prop({ required: false })
  pronunciation_us: string;

  @Prop({ required: false })
  ipa_uk: string;

  @Prop({ required: false })
  ipa_us: string;

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ required: false })
  frequency_rank: number;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const LexicalItemSchema = SchemaFactory.createForClass(LexicalItem);
LexicalItemSchema.plugin(softDeletePlugin);
