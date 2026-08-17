import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeSetDocument = PracticeSet & Document;

@Schema({
  collection: 'practice_sets',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeSet {
  @Prop({ required: true })
  name: string;

  @Prop({ required: false })
  name_vi: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true })
  set_type: string;

  @Prop({ required: true })
  domain: string;

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 'DRAFT' })
  visibility: string;

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeSetSchema = SchemaFactory.createForClass(PracticeSet);
PracticeSetSchema.plugin(softDeletePlugin);
