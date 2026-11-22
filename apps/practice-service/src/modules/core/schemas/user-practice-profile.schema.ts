/**
 * @file user-practice-profile.schema.ts
 * =============================================================================
 * SCHEMA: HỒ SƠ NĂNG LỰC PRACTICE (RESTRUCTURED)
 * =============================================================================
 *
 * ENGLISH:
 *   User's overall practice profile containing skill summaries.
 *   Daily stats moved to `user_skill_daily` collection.
 *   Weaknesses moved to `user_weaknesses` collection.
 *
 * VIETNAMESE:
 *   Hồ sơ practice tổng hợp của user, chứa skill summaries.
 *   Daily stats chuyển sang collection `user_skill_daily`.
 *   Weaknesses chuyển sang collection `user_weaknesses`.
 *
 * DATA FLOW:
 *   - user_skill_daily: stores daily aggregated stats per skill
 *   - user_weaknesses: stores per-topic weakness tracking
 *   - user_practice_profiles: only stores aggregate summaries & weekly comparison
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserPracticeProfileDocument = UserPracticeProfile & Document;
export type UserPracticeProfileModel = SoftDeleteModel<UserPracticeProfileDocument>;

// ============================================================================
// SUB-SCHEMAS: SKILL SUMMARIES
// These are aggregate summaries stored in the profile document.
// Detailed daily breakdown is in user_skill_daily collection.
// ============================================================================

/**
 * Grammar skill summary
 */
@Schema({ _id: false })
export class GrammarSkillSummary {
  @Prop({ type: [String], default: ['A1'] }) unlocked_levels?: string[];
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  // By CEFR Level
  @Prop({ type: Object, default: {} }) by_level: Record<string, { total: number; correct: number }>;

  // By Exercise Type
  @Prop({ type: Object, default: {} }) by_type: Record<string, { total: number; correct: number }>;

  // By Grammar Topic (grammar_knowledge_id)
  @Prop({ type: Object, default: {} }) by_topic: Record<string, {
    total: number;
    correct: number;
    topic_name: string;
  }>;

  // Trend - last 7 days accuracy
  @Prop({ type: [Number], default: [] }) weekly_accuracy: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Reading skill summary
 */
@Schema({ _id: false })
export class ReadingSkillSummary {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: 0 }) avg_score_percent: number;

  // Breakdown by passage type
  @Prop({ type: Object, default: {} }) by_passage_type: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // Breakdown by CEFR level
  @Prop({ type: Object, default: {} }) by_level: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // Breakdown by reading skill type
  @Prop({ type: Object, default: {} }) by_skill: Record<string, {
    correct: number;
    total: number;
  }>;

  // Trend
  @Prop({ type: [Number], default: [] }) weekly_accuracy: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Listening skill summary
 */
@Schema({ _id: false })
export class ListeningSkillSummary {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: 0 }) avg_score_percent: number;

  // Breakdown by listening part
  @Prop({ type: Object, default: {} }) by_part: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // Breakdown by CEFR level
  @Prop({ type: Object, default: {} }) by_level: Record<string, {
    total: number;
    correct: number;
    accuracy: number;
  }>;

  // Total time spent (in seconds)
  @Prop({ default: 0 }) total_time_spent_seconds: number;
  @Prop({ default: 0 }) avg_time_per_exercise_seconds: number;

  // Trend
  @Prop({ type: [Number], default: [] }) weekly_accuracy: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Speaking skill summary (AI scores, 0-100 scale)
 */
@Schema({ _id: false })
export class SpeakingSkillSummary {
  @Prop({ default: 0 }) total_submissions: number;

  // AI Scores Average (0-100 scale)
  @Prop({ default: 0 }) avg_overall_score: number;
  @Prop({ default: 0 }) avg_pronunciation_score: number;
  @Prop({ default: 0 }) avg_fluency_score: number;
  @Prop({ default: 0 }) avg_grammar_score: number;
  @Prop({ default: 0 }) avg_vocabulary_score: number;
  @Prop({ default: 0 }) avg_coherence_score: number;
  @Prop({ default: 0 }) avg_content_score: number;

  // Score history (last 10 submissions)
  @Prop({ type: [Number], default: [] }) recent_overall_scores: number[];

  // CEFR estimation
  @Prop({ default: 'B1' }) estimated_cefr: string;

  // Trend
  @Prop({ type: [Number], default: [] }) weekly_overall_score: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Writing skill summary (AI scores, 0-100 scale)
 */
@Schema({ _id: false })
export class WritingSkillSummary {
  @Prop({ default: 0 }) total_submissions: number;
  @Prop({ required: false }) graded_submissions?: number;

  // AI Scores Average (0-100 scale)
  @Prop({ default: 0 }) avg_overall_score: number;
  @Prop({ default: 0 }) avg_task_achievement_score: number;
  @Prop({ default: 0 }) avg_coherence_score: number;
  @Prop({ default: 0 }) avg_lexical_resource_score: number;
  @Prop({ default: 0 }) avg_grammatical_accuracy_score: number;
  @Prop({ default: 0 }) avg_naturalness_score: number;
  @Prop({ default: 0 }) avg_register_score: number;

  // Score history (last 10 submissions)
  @Prop({ type: [Number], default: [] }) recent_overall_scores: number[];

  // CEFR estimation
  @Prop({ default: 'B1' }) estimated_cefr: string;

  // Trend
  @Prop({ type: [Number], default: [] }) weekly_overall_score: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Vocabulary skill summary
 */
@Schema({ _id: false })
export class VocabularySkillSummary {
  @Prop({ default: 0 }) total_quiz_attempts: number;
  @Prop({ default: 0 }) total_quiz_correct: number;
  @Prop({ default: 0 }) total_self_ratings: number;
  @Prop({ default: 0 }) total_reviewed: number;
  @Prop({ default: 0 }) total_mastered: number;
  @Prop({ default: 0 }) accuracy_rate: number;

  // === Thời gian học tập tích lũy (Tách biệt học mới vs ôn tập) ===
  @Prop({ default: 0 }) total_learning_time_seconds: number;
  @Prop({ default: 0 }) total_review_time_seconds: number;
  @Prop({ default: 0 }) total_time_spent_seconds: number;

  // === Số phiên học tích lũy ===
  @Prop({ default: 0 }) total_learning_sessions: number;
  @Prop({ default: 0 }) total_review_sessions: number;

  // === Chỉ số thời gian trung bình (Averages) ===
  @Prop({ default: 0 }) avg_learning_time_per_session: number; // Giây/phiên
  @Prop({ default: 0 }) avg_review_time_per_session: number;   // Giây/phiên

  // By CEFR level
  @Prop({ type: Object, default: {} }) by_level: Record<string, {
    reviewed: number;
    mastered: number;
    accuracy: number;
  }>;

  // Trend
  @Prop({ type: [Number], default: [] }) weekly_accuracy: number[];

  @Prop() last_practiced_at?: Date;
}

/**
 * Pronunciation / IPA skill summary
 */
@Schema({ _id: false })
export class PronunciationSkillSummary {
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) total_correct: number;
  @Prop({ default: 0 }) accuracy_rate: number;
  @Prop({ default: 0 }) phonemes_practiced_count: number;
  @Prop({ default: 0 }) phonemes_mastered_count: number;
  @Prop({ default: 0 }) total_time_spent_seconds: number;
  @Prop({ type: [Number], default: [] }) weekly_accuracy: number[];
  @Prop() last_practiced_at?: Date;
}

// ============================================================================
// WEEKLY COMPARISON
// ============================================================================

@Schema({ _id: false })
export class WeeklyComparison {
  @Prop({ type: Object, default: {} }) this_week: {
    grammar: { attempts: number; correct: number; accuracy: number };
    reading: { attempts: number; correct: number; accuracy: number };
    listening: { attempts: number; correct: number; accuracy: number };
    writing: { submissions: number; avg_score: number };
    speaking: { submissions: number; avg_score: number };
    vocabulary: { reviewed: number; accuracy: number };
    pronunciation?: { attempts: number; correct: number; accuracy: number };
  };

  @Prop({ type: Object, default: {} }) last_week: {
    grammar: { attempts: number; correct: number; accuracy: number };
    reading: { attempts: number; correct: number; accuracy: number };
    listening: { attempts: number; correct: number; accuracy: number };
    writing: { submissions: number; avg_score: number };
    speaking: { submissions: number; avg_score: number };
    vocabulary: { reviewed: number; accuracy: number };
    pronunciation?: { attempts: number; correct: number; accuracy: number };
  };

  @Prop({ default: 0 }) grammar_improvement: number;
  @Prop({ default: 0 }) reading_improvement: number;
  @Prop({ default: 0 }) listening_improvement: number;
  @Prop({ default: 0 }) writing_improvement: number;
  @Prop({ default: 0 }) speaking_improvement: number;
  @Prop({ default: 0 }) vocabulary_improvement: number;
  @Prop({ default: 0 }) pronunciation_improvement: number;
}

// ============================================================================
// MAIN SCHEMA
// ============================================================================

@Schema({ collection: 'user_practice_profiles', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class UserPracticeProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  // ====== 7 SKILL SUMMARIES ======
  // Daily breakdown stored in user_skill_daily collection
  @Prop({ type: Object, default: {} })
  skills: {
    grammar?: GrammarSkillSummary;
    reading?: ReadingSkillSummary;
    listening?: ListeningSkillSummary;
    speaking?: SpeakingSkillSummary;
    writing?: WritingSkillSummary;
    vocabulary?: VocabularySkillSummary;
    pronunciation?: PronunciationSkillSummary;
  };

  // ====== WEEKLY COMPARISON ======
  @Prop({ type: Object, default: null })
  weekly_comparison: WeeklyComparison | null;

  // ====== TIMESTAMPS ======
  @Prop() last_practice_at?: Date;

  // ====== SOFT DELETE ======
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop() deletedAt?: Date;
}

export const UserPracticeProfileSchema = SchemaFactory.createForClass(UserPracticeProfile);
UserPracticeProfileSchema.plugin(softDeletePlugin);

// Indexes
UserPracticeProfileSchema.index({ user_id: 1 }, { unique: true });
UserPracticeProfileSchema.index({ last_practice_at: -1 });
