import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicQuestionDocument = ToeicQuestion & Document;
export type ToeicQuestionModel = SoftDeleteModel<ToeicQuestionDocument>;

export class ToeicQuestionOption {
  @Prop({ required: true })
  key: string; // "A", "B", "C", "D"

  @Prop({ required: true })
  text_en: string;

  @Prop({ required: false })
  text_vi?: string;
}

@Schema({
  collection: 'toeic_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicPart', index: true })
  part_id: string;

  @Prop({ required: true, default: 1, index: true })
  part_number: number; // 1-7

  @Prop({ required: true, default: 'MULTIPLE_CHOICE' })
  question_type: string; // MULTIPLE_CHOICE, TRUE_FALSE, FILL_BLANK

  @Prop({ required: false })
  question_text_en: string;

  @Prop({ required: false })
  question_text_vi: string;

  @Prop({ required: false })
  instruction_en: string;

  @Prop({ required: false })
  instruction_vi: string;

  @Prop({ type: [ToeicQuestionOption], required: true, default: [] })
  options: ToeicQuestionOption[];

  @Prop({ required: true })
  correct_option: string; // "A", "B", "C", "D"

  @Prop({ required: false })
  explanation_en: string;

  @Prop({ required: false })
  explanation_vi: string;

  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, index: true })
  skill_type: string; // VOCABULARY, GRAMMAR, LISTENING, READING

  @Prop({ required: false })
  topic_id: string; // Vocabulary Service Topic

  @Prop({ required: false })
  grammar_point_id: string; // Vocabulary Service Grammar Point

  @Prop({ type: [String], default: [] })
  lexical_item_ids: string[];

  @Prop({ required: false })
  audio_media_id: string; // Media Service link

  @Prop({ required: false })
  image_media_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ToeicPassage', index: true })
  passage_id: string; // Grouping with passage

  @Prop({ required: false })
  source_info: string;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, APPROVED, PUBLISHED, ARCHIVED

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  accuracy_rate: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicQuestionSchema = SchemaFactory.createForClass(ToeicQuestion);
ToeicQuestionSchema.plugin(softDeletePlugin);
ToeicQuestionSchema.index({ part_id: 1, status: 1 });
ToeicQuestionSchema.index({ part_number: 1, difficulty_level: 1 });
