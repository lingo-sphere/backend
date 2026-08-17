import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CourseDocument = Course & Document;
export type CourseModel = SoftDeleteModel<CourseDocument>;

export enum CourseCategory {
  TOEIC_LISTENING = 'TOEIC_LISTENING',
  TOEIC_READING = 'TOEIC_READING',
  GRAMMAR = 'GRAMMAR',
  VOCABULARY = 'VOCABULARY',
}

export enum CourseLevel {
  BEGINNER = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

@Schema({
  collection: 'courses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Course {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  slug: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: false })
  thumbnail_url: string;

  @Prop({ required: false })
  target_score: number;

  @Prop({ required: true, enum: CourseCategory, index: true })
  category: string;

  @Prop({ required: false, enum: CourseLevel })
  level: string;

  @Prop({ default: 0 })
  total_modules: number;

  @Prop({ default: 0 })
  total_lessons: number;

  @Prop({ default: 0 })
  price: number;

  @Prop({ default: false })
  is_published: boolean;

  @Prop({ required: false })
  author_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const CourseSchema = SchemaFactory.createForClass(Course);
CourseSchema.plugin(softDeletePlugin);
