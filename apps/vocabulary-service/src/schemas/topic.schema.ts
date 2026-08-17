import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type TopicDocument = Topic & Document;

@Schema({
  collection: 'topics',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class Topic {
  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: false, index: true })
  slug: string;

  @Prop({ required: false })
  description_en: string;

  @Prop({ required: false })
  description_vi: string;

  @Prop({ required: false })
  cefr_level: string;

  @Prop({ required: false })
  icon_url: string;

  @Prop({ default: 0 })
  lexical_count: number;

  @Prop({ default: 'ACTIVE' })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const TopicSchema = SchemaFactory.createForClass(Topic);
TopicSchema.plugin(softDeletePlugin);
