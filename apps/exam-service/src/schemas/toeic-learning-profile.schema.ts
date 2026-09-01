/**
 * @file toeic-learning-profile.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-learning-profile
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicLearningProfileDocument = ToeicLearningProfile & Document;
export type ToeicLearningProfileModel = SoftDeleteModel<ToeicLearningProfileDocument>;
export type ToeicProfilePartDocument = ToeicProfilePart & Document;
export type ToeicProfilePartModel = SoftDeleteModel<ToeicProfilePartDocument>;
export type ToeicProfileSkillDocument = ToeicProfileSkill & Document;
export type ToeicProfileSkillModel = SoftDeleteModel<ToeicProfileSkillDocument>;

@Schema({
  collection: 'toeic_learning_profile',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicLearningProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ default: 0 })
  total_tests_taken: number;

  @Prop({ default: 0 })
  best_score: number;

  @Prop({ default: 0 })
  best_listening_score: number;

  @Prop({ default: 0 })
  best_reading_score: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ default: 0 })
  avg_listening_score: number;

  @Prop({ default: 0 })
  avg_reading_score: number;

  @Prop({ required: false, default: 'IMPROVING' })
  recent_trend: string;

  @Prop({ required: false })
  last_test_date: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicLearningProfileSchema = SchemaFactory.createForClass(ToeicLearningProfile);
ToeicLearningProfileSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_profile_parts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicProfilePart {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicLearningProfile', index: true })
  profile_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  part_number: number;

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  best_score: number;

  @Prop({ default: 0 })
  avg_accuracy_percent: number;

  @Prop({ type: [String], default: [] })
  weak_areas: string[];

  @Prop({ type: [String], default: [] })
  strong_areas: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicProfilePartSchema = SchemaFactory.createForClass(ToeicProfilePart);
ToeicProfilePartSchema.plugin(softDeletePlugin);
ToeicProfilePartSchema.index({ user_id: 1, part_number: 1 }, { unique: true });

@Schema({
  collection: 'toeic_profile_skills',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicProfileSkill {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicLearningProfile', index: true })
  profile_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  skill_type: string;

  @Prop({ default: 0 })
  accuracy_percent: number;

  @Prop({ default: 0 })
  attempts_count: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ type: [String], default: [] })
  weak_keywords: string[];

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicProfileSkillSchema = SchemaFactory.createForClass(ToeicProfileSkill);
ToeicProfileSkillSchema.plugin(softDeletePlugin);
ToeicProfileSkillSchema.index({ user_id: 1, skill_type: 1 }, { unique: true });
