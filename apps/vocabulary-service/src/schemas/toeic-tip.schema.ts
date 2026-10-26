import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicTipDocument = ToeicTip & Document;
export type ToeicTipModel = SoftDeleteModel<ToeicTipDocument>;

export interface ToeicTipExample {
  question: string;
  options?: string[];
  correct_answer: string;
  explanation: string;
}

@Schema({
  collection: 'toeic_tips',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicTip {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, index: true })
  skill: string; // 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING' | 'GENERAL'

  @Prop({ required: false, index: true })
  part?: string; // 'PART_1' | 'PART_2' | 'PART_3' | 'PART_4' | 'PART_5' | 'PART_6' | 'PART_7' | 'SPEAKING' | 'WRITING'

  @Prop({ required: true })
  summary: string;

  @Prop({ required: true })
  content_markdown: string;

  @Prop({ type: [String], default: [] })
  traps: string[];

  @Prop({ type: [String], default: [] })
  key_takeaways: string[];

  @Prop({ type: [Object], default: [] })
  examples: ToeicTipExample[];

  @Prop({ required: false })
  image_url?: string;

  @Prop({ default: 0 })
  order: number;

  @Prop({ default: true, index: true })
  is_published: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;

  @Prop({ required: false })
  created_at?: Date;

  @Prop({ required: false })
  updated_at?: Date;
}

export const ToeicTipSchema = SchemaFactory.createForClass(ToeicTip);
ToeicTipSchema.plugin(softDeletePlugin);

