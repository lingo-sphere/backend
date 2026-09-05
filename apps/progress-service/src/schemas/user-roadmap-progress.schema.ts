/**
 * @file user-roadmap-progress.schema.ts
 * @description Schema Mongoose ghi nhận tiến độ & sự tăng trưởng điểm số của học viên theo Lộ trình
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserRoadmapProgressDocument = UserRoadmapProgress & Document;
export type UserRoadmapProgressModel = SoftDeleteModel<UserRoadmapProgressDocument>;

@Schema({ _id: false })
export class RoadmapStageMilestone {
  @Prop({ required: true })
  stage_order: number;

  @Prop({ required: true })
  course_id: string;

  @Prop({ default: 0 })
  pre_stage_score?: number;

  @Prop({ default: 0 })
  checkpoint_score?: number;

  @Prop({ default: 0 })
  score_growth?: number;

  @Prop({ type: Object, default: {} })
  skills_improvement?: Record<string, string>;

  @Prop({ default: false })
  is_completed: boolean;

  @Prop({ required: false })
  completed_at?: Date;
}
export const RoadmapStageMilestoneSchema = SchemaFactory.createForClass(RoadmapStageMilestone);

@Schema({ _id: false })
export class RoadmapGrowthPoint {
  @Prop({ required: true })
  label: string; // VD: "Đầu vào", "Hết Chặng 1", "Mục tiêu 750+"

  @Prop({ required: true })
  score: number;

  @Prop({ required: false })
  date?: string;

  @Prop({ default: false })
  is_target?: boolean;
}
export const RoadmapGrowthPointSchema = SchemaFactory.createForClass(RoadmapGrowthPoint);

@Schema({
  collection: 'user_roadmap_progress',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserRoadmapProgress {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  roadmap_id: string;

  @Prop({ required: false })
  roadmap_title?: string;

  @Prop({ default: 'IN_PROGRESS', index: true })
  status: string; // 'IN_PROGRESS' | 'COMPLETED'

  @Prop({ default: 1 })
  current_stage_order: number;

  @Prop({ type: Object, default: {} })
  baseline_score: Record<string, any>; // Điểm từ Placement Test

  @Prop({ type: Object, default: {} })
  current_estimated_score: Record<string, any>; // Điểm hiện tại

  @Prop({ type: [RoadmapStageMilestoneSchema], default: [] })
  stage_milestones: RoadmapStageMilestone[];

  @Prop({ type: [RoadmapGrowthPointSchema], default: [] })
  growth_chart_data: RoadmapGrowthPoint[];

  @Prop({ default: () => new Date() })
  enrolled_at: Date;

  @Prop({ default: () => new Date() })
  last_activity_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserRoadmapProgressSchema = SchemaFactory.createForClass(UserRoadmapProgress);
UserRoadmapProgressSchema.plugin(softDeletePlugin);
UserRoadmapProgressSchema.index({ user_id: 1, roadmap_id: 1 }, { unique: true });
