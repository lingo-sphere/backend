import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type ExamAnswerDocument = ExamAnswer & Document;

@Schema({
  collection: 'exam_answers',
  timestamps: { createdAt: false, updatedAt: false },
})
export class ExamAnswer {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamAttempt', index: true })
  attempt_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ExamQuestion' })
  question_id: string;

  @Prop({ required: true })
  question_number: number;

  @Prop({ required: false })
  user_choice: string;

  @Prop({ required: true })
  correct_option: string;

  @Prop({ default: false })
  is_correct: boolean;

  @Prop({ default: 0 })
  time_spent_seconds: number;
}

export const ExamAnswerSchema = SchemaFactory.createForClass(ExamAnswer);
ExamAnswerSchema.index({ attempt_id: 1, question_id: 1 }, { unique: true });
