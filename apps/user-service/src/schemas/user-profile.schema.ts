// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-profile.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserProfileDocument = UserProfile & Document;
export type UserProfileModel = SoftDeleteModel<UserProfileDocument>;

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

@Schema({
  collection: 'user_profiles',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true })
  full_name: string;

  @Prop({ required: false })
  avatar_url?: string;

  @Prop({ required: false })
  phone_number?: string;

  @Prop({ required: false, enum: Gender })
  gender?: string;

  @Prop({ required: false })
  date_of_birth?: Date;

  @Prop({ required: false, default: null })
  target_toeic_score?: number;

  @Prop({ default: 0 })
  current_estimated_score: number;

  @Prop({ required: false, default: 0 })
  placement_test_score?: number;

  @Prop({ required: false, default: 0 })
  placement_listening_score?: number;

  @Prop({ required: false, default: 0 })
  placement_reading_score?: number;

  @Prop({ required: false, default: 0 })
  placement_speaking_score?: number;

  @Prop({ required: false, default: 0 })
  placement_writing_score?: number;

  @Prop({ required: false, default: '2SKILLS' })
  placement_skills_type?: string;

  @Prop({ required: false, default: 0 })
  placement_2skills_test_score?: number;

  @Prop({ required: false, default: 0 })
  placement_2skills_listening_score?: number;

  @Prop({ required: false, default: 0 })
  placement_2skills_reading_score?: number;

  @Prop({ required: false, default: null })
  target_toeic_2skills_score?: number;

  @Prop({ required: false, default: 0 })
  placement_4skills_test_score?: number;

  @Prop({ required: false, default: 0 })
  placement_4skills_listening_score?: number;

  @Prop({ required: false, default: 0 })
  placement_4skills_reading_score?: number;

  @Prop({ required: false, default: 0 })
  placement_4skills_speaking_score?: number;

  @Prop({ required: false, default: 0 })
  placement_4skills_writing_score?: number;

  @Prop({ required: false, default: null })
  target_toeic_4skills_score?: number;

  // Mục tiêu Nói & Viết của thang 4 kỹ năng (0 - 400), tách riêng với mục tiêu L&R ở trên
  @Prop({ required: false, default: null })
  target_toeic_4skills_sw_score?: number;

  @Prop({ required: false })
  placement_tested_at?: Date;

  @Prop({ default: false })
  is_score_manually_edited: boolean;

  @Prop({ required: false, default: 'BEGINNER' })
  estimated_level?: string;

  @Prop({ default: 20 })
  learning_goal_minutes_per_day: number;

  @Prop({ required: false, trim: true })
  academic_title?: string;

  @Prop({ required: false })
  bio?: string;

  @Prop({ default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: 'STUDENT', index: true })
  role: string;

  @Prop({ default: false, index: true })
  is_premium: boolean;

  @Prop({ required: false, index: true })
  current_subscription_id?: string;

  @Prop({ required: false, default: 'free', index: true })
  current_plan_slug: string;

  @Prop({ required: false, index: true })
  subscription_expires_at?: Date;

  @Prop({ required: false })
  subscription_plan?: string;

  @Prop({ default: 0 })
  streak_count?: number;

  @Prop({ required: false })
  created_at?: Date;

  @Prop({ required: false })
  updated_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserProfileSchema = SchemaFactory.createForClass(UserProfile);
UserProfileSchema.plugin(softDeletePlugin);
