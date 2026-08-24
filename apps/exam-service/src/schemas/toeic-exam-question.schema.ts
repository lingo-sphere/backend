import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicExamQuestionDocument = ToeicExamQuestion & Document;
export type ToeicExamQuestionModel = SoftDeleteModel<ToeicExamQuestionDocument>;

@Schema({
  collection: 'toeic_exam_questions',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ToeicExamQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicExam', index: true })
  exam_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicQuestion', index: true })
  question_id: string;

  @Prop({ required: true })
  order_index: number; // Thứ tự câu trong đề

  @Prop({ required: true })
  question_number: number; // Câu số 1 đến 200

  @Prop({ required: true, index: true })
  part_number: number; // Part 1 - 7

  @Prop({ required: false })
  group_index: number; // Nhóm hội thoại/đoạn văn

  @Prop({ default: true })
  is_required: boolean;

  @Prop({ default: 5 })
  point_value: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ToeicExamQuestionSchema = SchemaFactory.createForClass(ToeicExamQuestion);
ToeicExamQuestionSchema.plugin(softDeletePlugin);
ToeicExamQuestionSchema.index({ exam_id: 1, order_index: 1 }, { unique: true });
ToeicExamQuestionSchema.index({ exam_id: 1, question_number: 1 }, { unique: true });
ToeicExamQuestionSchema.index({ exam_id: 1, part_number: 1 });
