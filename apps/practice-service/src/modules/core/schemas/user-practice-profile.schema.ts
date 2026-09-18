/**
 * @file user-practice-profile.schema.ts
 * @description Schema Mongoose định nghĩa profile luyện tập của user
 * Practice Service V2 - Context-Based Learning
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserPracticeProfileDocument = UserPracticeProfile & Document;
export type UserPracticeProfileModel = SoftDeleteModel<UserPracticeProfileDocument>;

// Domain Skill Performance
export interface DomainSkillStats {
  total_exercises: number;
  correct_answers: number;
  accuracy: number;
  avg_time_seconds: number;
  total_time_minutes: number;
  last_practiced_at?: Date;
}

// Grammar Weakness
export interface GrammarWeakness {
  grammar_knowledge_id: string;
  grammar_code: string;
  grammar_name: string;
  mistake_count: number;
  accuracy: number;
  last_mistake_at?: Date;
  cefr_level?: string;
}

// Context Weakness
export interface ContextWeakness {
  context_id: string;
  context_code: string;
  context_name: string;
  mistake_count: number;
  accuracy: number;
  last_mistake_at?: Date;
  cefr_level?: string;
}

// Vocabulary Stats
export interface VocabularyStats {
  total_words_learned: number;
  total_reviews: number;
  mastered_words: number;
  learning_words: number;
  new_words: number;
  streak_days: number;
}

// Streak Info
export interface StreakInfo {
  current_streak: number;
  longest_streak: number;
  last_practice_date?: string;
}

// Practice by Context
export interface ContextPracticeSummary {
  context_id: string;
  context_code: string;
  context_path: string[];
  total_sessions: number;
  total_exercises: number;
  accuracy: number;
  cefr_level?: string;
}

@Schema({
  collection: 'user_practice_profile',
  timestamps: { createdAt: 'created_at', updatedAt: 'last_updated' },
})
export class UserPracticeProfile {
  // Core
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  // Overview Stats
  @Prop({ default: 0 })
  total_sessions: number;

  @Prop({ default: 0 })
  total_time_minutes: number;

  @Prop({ default: 0 })
  total_questions_attempted: number;

  @Prop({ default: 0 })
  overall_accuracy: number;

  // Domain Skills (NEW - enhanced)
  @Prop({ type: Object, default: {} })
  domain_skills: {
    READING?: DomainSkillStats;
    LISTENING?: DomainSkillStats;
    SPEAKING?: DomainSkillStats;
    WRITING?: DomainSkillStats;
    GRAMMAR?: DomainSkillStats;
    PRONUNCIATION?: DomainSkillStats;
  };

  // CEFR Levels
  @Prop({ required: false, default: 'B1' })
  estimated_cefr?: string;

  @Prop({ type: Object, default: {} })
  cefr_by_domain: Record<string, string>;

  // Strengths & Weaknesses (enhanced)
  @Prop({ type: [String], default: [] })
  strengths: string[];

  @Prop({ type: [String], default: [] })
  weaknesses: string[];

  // Grammar Weaknesses (NEW)
  @Prop({ type: [Object], default: [] })
  grammar_weaknesses: GrammarWeakness[];

  // Context Weaknesses (NEW)
  @Prop({ type: [Object], default: [] })
  context_weaknesses: ContextWeakness[];

  // Topic/Exercise Type Performance
  @Prop({ type: Object, default: {} })
  topic_performance: Record<string, any>;

  @Prop({ type: Object, default: {} })
  exercise_type_performance: Record<string, any>;

  // Vocabulary Stats (enhanced)
  @Prop({ type: Object, default: {} })
  vocabulary_stats: VocabularyStats;

  // Streak Info (NEW)
  @Prop({ type: Object, default: {} })
  streak_info: StreakInfo;

  // Practice by Context (NEW)
  @Prop({ type: [Object], default: [] })
  context_practice_summary: ContextPracticeSummary[];

  // Recent Activity
  @Prop({ type: [Object], default: [] })
  recent_activities: Array<{
    domain: string;
    exercise_id?: string;
    action: string;
    score?: number;
    practiced_at: Date;
  }>;

  // Timestamps
  @Prop({ required: false })
  last_activity_date?: string;

  @Prop({ required: false })
  last_practice_date?: string;

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserPracticeProfileSchema = SchemaFactory.createForClass(UserPracticeProfile);
UserPracticeProfileSchema.plugin(softDeletePlugin);

// Indexes
UserPracticeProfileSchema.index({ user_id: 1 }, { unique: true });
UserPracticeProfileSchema.index({ 'grammar_weaknesses.grammar_knowledge_id': 1 });
UserPracticeProfileSchema.index({ 'context_weaknesses.context_id': 1 });
UserPracticeProfileSchema.index({ estimated_cefr: 1 });
