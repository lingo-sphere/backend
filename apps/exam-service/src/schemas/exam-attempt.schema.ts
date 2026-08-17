import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ExamAttemptDocument = ExamAttempt & Document;
export type ExamAttemptModel = SoftDeleteModel<ExamAttemptDocument>;

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  EXPIRED = 'EXPIRED',
}

@Schema({
  collection: 'exam_attempts',
  timestamps: { createdAt: false, updatedAt: false },
})
export class ExamAttempt {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicExam', index: true })
  exam_id: string;

  @Prop({ default: AttemptStatus.IN_PROGRESS, index: true })
  status: string;

  @Prop({ default: 0 })
  listening_raw_score: number;

  @Prop({ default: 0 })
  reading_raw_score: number;

  @Prop({ default: 5 })
  listening_scaled_score: number;

  @Prop({ default: 5 })
  reading_scaled_score: number;

  @Prop({ default: 10 })
  total_score: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  @Prop({ default: () => new Date() })
  started_at: Date;

  @Prop({ required: false })
  submitted_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ExamAttemptSchema = SchemaFactory.createForClass(ExamAttempt);
ExamAttemptSchema.plugin(softDeletePlugin);
