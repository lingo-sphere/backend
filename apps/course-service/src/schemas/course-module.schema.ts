import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseModuleDocument = CourseModule & Document;
export type CourseModuleModel = SoftDeleteModel<CourseModuleDocument>;

@Schema({
  collection: 'course_modules',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class CourseModule {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'Course', index: true })
  course_id: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true })
  order_index: number;

  @Prop({ default: false })
  is_free_preview: boolean;

  @Prop({ required: false })
  challenge_test_exam_id?: string; // Đề thi Challenge Test đầu chương

  @Prop({ default: 80 })
  challenge_passing_score: number; // Điểm tối thiểu để pass chương

  @Prop({ required: false })
  post_mini_test_exam_id?: string; // Đề thi Post-mini Test cuối chương

  @Prop({ default: 60 })
  post_mini_passing_score: number; // Điểm tối thiểu hoàn thành Post-mini test

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseModuleSchema = SchemaFactory.createForClass(CourseModule);
CourseModuleSchema.plugin(softDeletePlugin);
