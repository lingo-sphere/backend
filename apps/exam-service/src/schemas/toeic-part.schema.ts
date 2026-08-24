import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicPartDocument = ToeicPart & Document;
export type ToeicPartModel = SoftDeleteModel<ToeicPartDocument>;

export enum ToeicSection {
  LISTENING = 'LISTENING',
  READING = 'READING',
  SPEAKING = 'SPEAKING',
  WRITING = 'WRITING',
}

@Schema({
  collection: 'toeic_parts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicPart {
  @Prop({ required: true, unique: true, index: true })
  part_number: number; // 1-7 cho 2 kỹ năng, 101-107 cho Speaking, 201-204 cho Writing

  @Prop({ required: true, enum: ToeicSection, index: true })
  section: string;

  @Prop({ required: false, index: true })
  skill_type: string; // LISTENING, READING, SPEAKING, WRITING

  @Prop({ required: true })
  name_en: string;

  @Prop({ required: true })
  name_vi: string;

  @Prop({ required: false })
  description_en: string;

  @Prop({ required: false })
  description_vi: string;

  @Prop({ required: true })
  question_type: string; // PHOTOGRAPHS, QUESTION_RESPONSE, CONVERSATIONS, TALKS, INCOMPLETE_SENTENCES, TEXT_COMPLETION, READING_COMPREHENSION

  @Prop({ default: 30 })
  standard_question_count: number;

  @Prop({ default: false })
  has_audio: boolean;

  @Prop({ default: false })
  has_image: boolean;

  @Prop({ default: false })
  has_passage: boolean;

  @Prop({ default: false })
  has_recording: boolean;

  @Prop({ default: false })
  has_writing: boolean;

  @Prop({ required: false })
  passage_type: string; // CONVERSATION, TALK, SINGLE_PASSAGE, DOUBLE_PASSAGE, TRIPLE_PASSAGE

  @Prop({ default: 0 })
  listening_duration_seconds: number;

  @Prop({ default: 0 })
  speaking_duration_seconds: number;

  @Prop({ default: 0 })
  writing_duration_seconds: number;

  @Prop({ default: 1 })
  display_order: number;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicPartSchema = SchemaFactory.createForClass(ToeicPart);
ToeicPartSchema.plugin(softDeletePlugin);
ToeicPartSchema.index({ section: 1, display_order: 1 });
