/**
 * @file user-skill-daily.schema.ts
 * =============================================================================
 * SCHEMA: USER SKILL DAILY STATS
 * =============================================================================
 *
 * ENGLISH:
 *   Stores daily practice statistics per skill per user. One document per
 *   (user_id, skill, date) tuple. This replaces the embedded `daily_stats`
 *   object inside user_practice_profiles to avoid unbounded document growth.
 *
 * VIETNAMESE:
 *   Lưu thống kê luyện tập hàng ngày theo kỹ năng và user.
 *   Mỗi document = (user_id, skill, date).
 *   Thay thế embedded `daily_stats` trong user_practice_profiles.
 *
 * DATA FLOW:
 *   - Practice → updateDailyStats() → UserSkillDailyService.createOrUpdate()
 *   - Aggregated via TTL index: auto-delete after 90 days
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserSkillDailyDocument = UserSkillDaily & Document;
export type UserSkillDailyModel = SoftDeleteModel<UserSkillDailyDocument>;

export type SkillType = 'grammar' | 'reading' | 'listening' | 'speaking' | 'writing' | 'vocabulary' | 'pronunciation';

@Schema({
  collection: 'user_skill_daily',
  timestamps: { createdAt: false, updatedAt: 'updated_at' },
})
export class UserSkillDaily {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, enum: ['grammar', 'reading', 'listening', 'speaking', 'writing', 'vocabulary', 'pronunciation'], index: true })
  skill: SkillType;

  @Prop({ required: true, index: true })
  date: string; // Format: "YYYY-MM-DD"

  // Grammar / Vocabulary
  @Prop({ default: 0 })
  attempts: number;

  @Prop({ default: 0 })
  correct: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  // Vocabulary specific time & session breakdown
  @Prop({ default: 0 })
  learning_time_seconds: number; // Thời gian học từ mới trong ngày (giây)

  @Prop({ default: 0 })
  review_time_seconds: number;   // Thời gian ôn tập từ vựng trong ngày (giây)

  @Prop({ default: 0 })
  learning_sessions_count: number;

  @Prop({ default: 0 })
  review_sessions_count: number;

  @Prop({ default: 0 })
  words_learned: number;

  @Prop({ default: 0 })
  words_reviewed: number;

  // Reading / Listening (accuracy-based)
  @Prop({ default: 0 })
  passages_completed: number;

  @Prop({ default: 0 })
  questions_attempted: number;

  @Prop({ default: 0 })
  questions_correct: number;

  @Prop({ default: 0 })
  avg_score_percent: number;

  // Speaking / Writing (AI-score-based)
  @Prop({ default: 0 })
  submissions: number;

  @Prop({ default: 0 })
  avg_overall_score: number;

  // Speaking sub-scores
  @Prop({ default: 0 })
  avg_pronunciation_score: number;

  @Prop({ default: 0 })
  avg_fluency_score: number;

  @Prop({ default: 0 })
  avg_grammar_score: number;

  @Prop({ default: 0 })
  avg_vocabulary_score: number;

  @Prop({ default: 0 })
  avg_coherence_score: number;

  @Prop({ default: 0 })
  avg_content_score: number;

  // Writing sub-scores
  @Prop({ default: 0 })
  avg_task_achievement_score: number;

  @Prop({ default: 0 })
  avg_lexical_resource_score: number;

  @Prop({ default: 0 })
  avg_grammatical_accuracy_score: number;

  @Prop({ default: 0 })
  avg_naturalness_score: number;

  @Prop({ default: 0 })
  avg_register_score: number;

  // XP & Streak
  @Prop({ default: 0 })
  xp_earned: number;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserSkillDailySchema = SchemaFactory.createForClass(UserSkillDaily);
UserSkillDailySchema.plugin(softDeletePlugin);

// Compound indexes for efficient queries
UserSkillDailySchema.index({ user_id: 1, skill: 1, date: 1 }, { unique: true });
UserSkillDailySchema.index({ user_id: 1, date: 1 });
UserSkillDailySchema.index({ date: 1 }); // For TTL cleanup monitoring

// TTL index: auto-delete documents older than 90 days
// Note: MongoDB TTL requires a field with Date type, we'll use a separate cleanup job as fallback
// UserSkillDailySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
