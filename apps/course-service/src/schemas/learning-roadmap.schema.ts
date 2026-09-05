/**
 * @file learning-roadmap.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu Lộ trình học tập (Learning Roadmap)
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type LearningRoadmapDocument = LearningRoadmap & Document;
export type LearningRoadmapModel = SoftDeleteModel<LearningRoadmapDocument>;

@Schema({ _id: false })
export class RoadmapStage {
  @Prop({ required: true, default: 1 })
  stage_order: number;

  @Prop({ required: true })
  stage_title: string;

  @Prop({ required: false })
  stage_description?: string;

  @Prop({ required: true, index: true })
  course_id: string;

  @Prop({ required: false })
  target_band?: string; // Ví dụ: "450+", "650+", "800+"

  @Prop({ required: false })
  checkpoint_exam_id?: string; // Bài test đánh giá kết thúc chặng

  @Prop({ required: false, default: 70 })
  passing_score?: number; // Điểm phần trăm tối thiểu để qua chặng

  @Prop({ default: false })
  is_optional?: boolean; // Khóa học bổ sung / tự chọn
}
export const RoadmapStageSchema = SchemaFactory.createForClass(RoadmapStage);

@Schema({
  collection: 'learning_roadmaps',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class LearningRoadmap {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true, unique: true, index: true })
  slug: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  thumbnail_url?: string;

  @Prop({ required: true, default: '2SKILLS', index: true })
  skills_focus: string; // '2SKILLS' | '4SKILLS'

  @Prop({ required: true, default: 650, index: true })
  target_score: number; // Điểm đầu ra cam kết (VD: 650, 750, 850)

  @Prop({ required: true, default: 0 })
  min_entry_score: number; // Mức điểm đầu vào tối thiểu phù hợp

  @Prop({ required: true, default: 500 })
  max_entry_score: number; // Mức điểm đầu vào tối đa phù hợp

  @Prop({ type: [RoadmapStageSchema], default: [] })
  stages: RoadmapStage[];

  @Prop({ default: 0 })
  bundle_price: number; // Giá trọn gói lộ trình

  @Prop({ default: 0 })
  original_price?: number; // Giá gốc nếu mua lẻ từng khóa

  @Prop({ default: true, index: true })
  is_published: boolean;

  @Prop({ default: 1 })
  version: number;

  @Prop({ default: 0 })
  students_count: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const LearningRoadmapSchema = SchemaFactory.createForClass(LearningRoadmap);
LearningRoadmapSchema.plugin(softDeletePlugin);
LearningRoadmapSchema.index({ target_score: 1, is_published: 1 });
LearningRoadmapSchema.index({ skills_focus: 1, min_entry_score: 1, max_entry_score: 1 });
