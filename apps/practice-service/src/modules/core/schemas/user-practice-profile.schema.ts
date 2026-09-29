/**
 * @file user-practice-profile.schema.ts
 * =============================================================================
 * SCHEMA: HỒ SƠ NĂNG LỰC PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Tracks user's overall practice profile including 5 skills tracking and weaknesses.
 *
 * VIETNAMESE:
 *   Theo dõi hồ sơ practice của user bao gồm theo dõi 5 kĩ năng và điểm yếu.
 *
 * DATA FLOW:
 *   - Course → MistakeService → UserPracticeProfileService
 *   - Remedial → MistakeService → UserPracticeProfileService
 *   - Practice → MistakeService → UserPracticeProfileService
 *   - Writing/Speaking AI → UserPracticeProfileService
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserPracticeProfileDocument = UserPracticeProfile & Document;
export type UserPracticeProfileModel = SoftDeleteModel<UserPracticeProfileDocument>;

// ============================================================================
// SUB-SCHEMAS
// ============================================================================

/**
 * Tiến độ hoàn thành và mở khóa cấp độ ngữ pháp (Hỗ trợ mở khóa 80% topics & 80% accuracy)
 */
@Schema({ _id: false })
export class LevelMasteryProgress {
  @Prop({ default: false }) is_unlocked: boolean;
  @Prop({ default: 0 }) total_topics_in_level: number;
  @Prop({ default: 0 }) completed_topics_count: number;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) correct_attempts: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: 0 }) completion_rate: number;
}

/**
 * Grammar skill statistics
 */
@Schema({ _id: false })
export class GrammarSkillStats {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  // Level Mastery Progress (Dùng cho lộ trình mở khóa cấp độ)
  @Prop({ type: Object, default: {} }) level_progress: {
    A1?: LevelMasteryProgress;
    A2?: LevelMasteryProgress;
    B1?: LevelMasteryProgress;
    B2?: LevelMasteryProgress;
    C1?: LevelMasteryProgress;
  };

  // By CEFR Level
  @Prop({ type: Object, default: {} }) by_level: {
    A1?: { total: number; correct: number };
    A2?: { total: number; correct: number };
    B1?: { total: number; correct: number };
    B2?: { total: number; correct: number };
    C1?: { total: number; correct: number };
    C2?: { total: number; correct: number };
  };

  // By Exercise Type
  @Prop({ type: Object, default: {} }) by_type: {
    FILL_BLANK?: { total: number; correct: number };
    MULTIPLE_CHOICE?: { total: number; correct: number };
    ERROR_IDENTIFICATION?: { total: number; correct: number };
    REORDER?: { total: number; correct: number };
    TRANSFORMATION?: { total: number; correct: number };
  };

  // By Grammar Topic (grammar_knowledge_id)
  @Prop({ type: Object, default: {} }) by_topic: Record<string, {
    total: number;
    correct: number;
    topic_name: string;
  }>;

  // Trend - 7 ngày gần nhất
  @Prop({ type: [Number], default: [] }) daily_accuracy: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Reading skill statistics
 */
@Schema({ _id: false })
export class ReadingSkillStats {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  @Prop({ type: Object, default: {} }) by_level: Record<string, { total: number; correct: number }>;
  @Prop({ type: Object, default: {} }) by_passage_type: Record<string, { total: number; correct: number }>;
  @Prop({ type: [Number], default: [] }) daily_accuracy: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Listening skill statistics
 */
@Schema({ _id: false })
export class ListeningSkillStats {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  @Prop({ type: Object, default: {} }) by_level: Record<string, { total: number; correct: number }>;
  @Prop({ type: Object, default: {} }) by_part: Record<string, { total: number; correct: number }>;
  @Prop({ type: [Number], default: [] }) daily_accuracy: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Speaking skill statistics (AI scores)
 */
@Schema({ _id: false })
export class SpeakingSkillStats {
  @Prop({ default: 0 }) total_submissions: number;

  // AI Scores Average
  @Prop({ default: 0 }) avg_pronunciation_score: number;
  @Prop({ default: 0 }) avg_fluency_score: number;
  @Prop({ default: 0 }) avg_grammar_score: number;
  @Prop({ default: 0 }) avg_overall_score: number;

  // Score history (last 10 submissions)
  @Prop({ type: [Number], default: [] }) recent_scores: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Writing skill statistics (AI scores)
 */
@Schema({ _id: false })
export class WritingSkillStats {
  @Prop({ default: 0 }) total_submissions: number;

  // AI Scores Average
  @Prop({ default: 0 }) avg_grammar_score: number;
  @Prop({ default: 0 }) avg_vocabulary_score: number;
  @Prop({ default: 0 }) avg_coherence_score: number;
  @Prop({ default: 0 }) avg_overall_score: number;

  // Score history (last 10 submissions)
  @Prop({ type: [Number], default: [] }) recent_scores: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Vocabulary skill statistics
 */
@Schema({ _id: false })
export class VocabularySkillStats {
  @Prop({ default: 0 }) total_reviewed: number;
  @Prop({ default: 0 }) total_mastered: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  @Prop({ type: [Number], default: [] }) daily_reviewed: number[];

  @Prop({ required: false }) last_practiced_at?: Date;
}

/**
 * Grammar weakness detail
 */
@Schema({ _id: false })
export class GrammarWeakness {
  @Prop({ required: true }) grammar_knowledge_id: string;
  @Prop() topic_name?: string;

  @Prop({ default: 0 }) total_mistakes: number;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  // Priority: cao hơn = ưu tiên hơn
  @Prop({ default: 0 }) priority: number;

  @Prop({ default: 'STABLE' }) trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
  @Prop({ type: [Boolean], default: [] }) last_5_attempts: boolean[];

  @Prop() first_mistake_at?: Date;
  @Prop() last_mistake_at?: Date;
}

/**
 * Context weakness detail
 */
@Schema({ _id: false })
export class ContextWeakness {
  @Prop({ required: true }) context_id: string;
  @Prop() context_name?: string;

  @Prop({ default: 0 }) total_mistakes: number;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: 0 }) priority: number;

  @Prop({ default: 'STABLE' }) trend: 'IMPROVING' | 'STABLE' | 'DECLINING';
  @Prop({ type: [Boolean], default: [] }) last_5_attempts: boolean[];

  @Prop() first_mistake_at?: Date;
  @Prop() last_mistake_at?: Date;
}

/**
 * Daily skill statistics
 */
@Schema({ _id: false })
export class DailySkillStats {
  @Prop({ default: 0 }) grammar_attempts: number;
  @Prop({ default: 0 }) grammar_correct: number;
  @Prop({ default: 0 }) grammar_time_spent: number;

  @Prop({ default: 0 }) reading_attempts: number;
  @Prop({ default: 0 }) reading_correct: number;
  @Prop({ default: 0 }) reading_time_spent: number;

  @Prop({ default: 0 }) listening_attempts: number;
  @Prop({ default: 0 }) listening_correct: number;
  @Prop({ default: 0 }) listening_time_spent: number;

  @Prop({ default: 0 }) speaking_submissions: number;
  @Prop({ default: 0 }) writing_submissions: number;

  @Prop({ default: 0 }) vocabulary_reviewed: number;
  @Prop({ default: 0 }) xp_earned: number;
}

/**
 * Weekly comparison
 */
@Schema({ _id: false })
export class WeeklyComparison {
  @Prop({ type: Object, default: {} }) this_week: {
    grammar: { attempts: number; correct: number; accuracy: number };
    reading: { attempts: number; correct: number; accuracy: number };
    listening: { attempts: number; correct: number; accuracy: number };
    writing: { submissions: number; avg_score: number };
    speaking: { submissions: number; avg_score: number };
  };

  @Prop({ type: Object, default: {} }) last_week: {
    grammar: { attempts: number; correct: number; accuracy: number };
    reading: { attempts: number; correct: number; accuracy: number };
    listening: { attempts: number; correct: number; accuracy: number };
    writing: { submissions: number; avg_score: number };
    speaking: { submissions: number; avg_score: number };
  };

  // % improvement
  @Prop({ default: 0 }) grammar_improvement: number;
  @Prop({ default: 0 }) reading_improvement: number;
  @Prop({ default: 0 }) listening_improvement: number;
  @Prop({ default: 0 }) writing_improvement: number;
  @Prop({ default: 0 }) speaking_improvement: number;
}

// ============================================================================
// MAIN SCHEMA
// ============================================================================

@Schema({ collection: 'user_practice_profiles', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class UserPracticeProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  // ====== 5 KĨ NĂNG ======
  @Prop({ type: Object, default: {} })
  skills: {
    grammar?: GrammarSkillStats;
    reading?: ReadingSkillStats;
    listening?: ListeningSkillStats;
    speaking?: SpeakingSkillStats;
    writing?: WritingSkillStats;
    vocabulary?: VocabularySkillStats;
  };

  // ====== WEAKNESSES ======
  @Prop({ type: [GrammarWeakness], default: [] })
  grammar_weaknesses: GrammarWeakness[];

  @Prop({ type: [ContextWeakness], default: [] })
  context_weaknesses: ContextWeakness[];

  // ====== DAILY TRACKING ======
  @Prop({ type: Object, default: {} })
  daily_stats: Record<string, DailySkillStats>;

  // ====== WEEKLY COMPARISON ======
  @Prop({ type: Object, default: null })
  weekly_comparison: WeeklyComparison;

  // ====== TIMESTAMPS ======
  @Prop({ required: false })
  last_practice_at?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserPracticeProfileSchema = SchemaFactory.createForClass(UserPracticeProfile);
UserPracticeProfileSchema.plugin(softDeletePlugin);

// Indexes
UserPracticeProfileSchema.index({ user_id: 1 }, { unique: true });
UserPracticeProfileSchema.index({ 'grammar_weaknesses.grammar_knowledge_id': 1 });
UserPracticeProfileSchema.index({ 'context_weaknesses.context_id': 1 });
UserPracticeProfileSchema.index({ last_practice_at: -1 });
