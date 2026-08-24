import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeQuestionDocument = PracticeQuestion & Document;
export type PracticeQuestionModel = SoftDeleteModel<PracticeQuestionDocument>;

export enum PracticeQuestionType {
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  TRUE_FALSE = 'TRUE_FALSE',
  FILL_BLANK = 'FILL_BLANK',
  MATCHING = 'MATCHING',
  ORDERING = 'ORDERING',
}

@Schema({
  collection: 'practice_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeQuestion {
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSet', index: true })
  set_id?: string;

  @Prop({ required: true, enum: PracticeQuestionType, default: PracticeQuestionType.MULTIPLE_CHOICE })
  question_type: string;

  @Prop({ required: true, default: 'GRAMMAR', index: true })
  domain: string; // LISTENING, READING, SPEAKING, WRITING, GRAMMAR, VOCABULARY

  @Prop({ required: true })
  question_text_en: string;

  @Prop({ required: false })
  question_text_vi?: string;

  @Prop({ required: false })
  instruction_en?: string;

  @Prop({ required: false })
  instruction_vi?: string;

  @Prop({ required: false })
  media_id?: string; // Tham chiếu sang Media Service

  @Prop({ required: false })
  media_type?: string; // AUDIO, IMAGE, VIDEO

  @Prop({ type: Object, default: {} })
  question_data: Record<string, any>; // { options: [{ text: string, is_correct: boolean, explanation: string }], correct_answer: string }

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_level?: string;

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  // Cross-service references
  @Prop({ required: false, index: true })
  lexical_item_id?: string;

  @Prop({ required: false, index: true })
  grammar_point_id?: string;

  @Prop({ required: false, index: true })
  topic_id?: string;

  @Prop({ required: false, index: true })
  ipa_symbol_id?: string;

  @Prop({ required: false })
  toeic_skill?: string;

  @Prop({ required: false })
  toeic_part?: number;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise' })
  listening_exercise_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingExercise' })
  speaking_exercise_id?: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'WritingExercise' })
  writing_exercise_id?: string;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  avg_time_seconds: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, PUBLISHED, ARCHIVED

  @Prop({ required: false })
  creator_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeQuestionSchema = SchemaFactory.createForClass(PracticeQuestion);
PracticeQuestionSchema.plugin(softDeletePlugin);
PracticeQuestionSchema.index({ set_id: 1, status: 1 });
PracticeQuestionSchema.index({ domain: 1, difficulty_level: 1 });
