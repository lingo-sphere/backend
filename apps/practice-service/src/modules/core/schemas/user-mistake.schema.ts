// Schema Mongoose định nghĩa cấu trúc dữ liệu sổ tay câu hỏi làm sai của học viên

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserMistakeDocument = UserMistake & Document;
export type UserMistakeModel = SoftDeleteModel<UserMistakeDocument>;

export enum MistakeSourceType {
  COURSE_LESSON_QUIZ = 'COURSE_LESSON_QUIZ',
  COURSE_CHAPTER_TEST = 'COURSE_CHAPTER_TEST',
  COURSE_FINAL_TEST = 'COURSE_FINAL_TEST',
  TOEIC_EXAM = 'TOEIC_EXAM',
  PLACEMENT_TEST = 'PLACEMENT_TEST',
  PRACTICE_SET = 'PRACTICE_SET',
}

export enum MistakeStatus {
  NEED_PRACTICE = 'NEED_PRACTICE',
  PRACTICING = 'PRACTICING',
  MASTERED = 'MASTERED',
}

@Schema({ _id: false })
export class MistakeOptionItem {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true })
  text: string;
}

export const MistakeOptionItemSchema = SchemaFactory.createForClass(MistakeOptionItem);

@Schema({
  collection: 'user_mistakes',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserMistake {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  question_id: string;

  @Prop({ required: true, enum: MistakeSourceType, default: MistakeSourceType.COURSE_LESSON_QUIZ, index: true })
  source_type: string;

  @Prop({ required: false, index: true })
  source_id?: string;

  @Prop({ required: false, default: 'Bài kiểm tra' })
  source_title: string;

  @Prop({ required: true })
  question_text: string;

  @Prop({ type: [MistakeOptionItemSchema], default: [] })
  options: MistakeOptionItem[];

  @Prop({ required: true })
  user_answer: string;

  @Prop({ required: true })
  correct_answer: string;

  @Prop({ required: false, default: '' })
  explanation: string;

  @Prop({ type: [String], default: [], index: true })
  topic_tags: string[];

  @Prop({ required: false, default: 'Ngữ pháp chung' })
  topic_name_vi: string;

  @Prop({ required: false, default: 'INTERMEDIATE' })
  difficulty_level: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'SpacedRepetitionSchedule', index: true })
  srs_schedule_id?: string;

  @Prop({ default: 0 })
  consecutive_correct: number;

  @Prop({ required: true, enum: MistakeStatus, default: MistakeStatus.NEED_PRACTICE, index: true })
  status: string;

  @Prop({ required: false })
  last_reviewed_at?: Date;

  @Prop({ required: true, default: Date.now, index: true })
  next_due_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserMistakeSchema = SchemaFactory.createForClass(UserMistake);
UserMistakeSchema.plugin(softDeletePlugin);
UserMistakeSchema.index({ user_id: 1, status: 1 });
UserMistakeSchema.index({ user_id: 1, next_due_at: 1 });
UserMistakeSchema.index({ user_id: 1, question_id: 1 }, { unique: true });
