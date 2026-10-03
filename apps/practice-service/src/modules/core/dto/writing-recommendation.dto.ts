/**
 * @file writing-recommendation.dto.ts
 * =============================================================================
 * DTO - WRITING RECOMMENDATION
 * =============================================================================
 *
 * ENGLISH:
 *   Data transfer objects for writing exercise recommendations.
 *   Implements Option B: Weighted scoring algorithm.
 *
 * VIETNAMESE:
 *   DTO cho đề xuất bài viết. Triển khai Option B: thuật toán weighted scoring.
 *
 * =============================================================================
 */

import { IsOptional, IsNumber, IsString, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

// ============================================================================
// SUB-SCHEMA: SUB-SCORE ANALYSIS
// ============================================================================

/**
 * Analysis of user's writing sub-scores
 */
export class SubScoreAnalysis {
  /** Average task achievement score (0-100) */
  task_achievement: number = 0;

  /** Average coherence score (0-100) */
  coherence: number = 0;

  /** Average lexical resource score / vocabulary (0-100) */
  lexical_resource: number = 0;

  /** Average grammatical accuracy score (0-100) */
  grammatical_accuracy: number = 0;

  /** Average naturalness score (0-100) */
  naturalness: number = 0;

  /** Average register score (0-100) */
  register: number = 0;

  /** Overall average score (0-100) */
  overall: number = 0;

  /** Weakest skill - derived from above */
  weakest_skill: WritingSkillType = 'coherence';
}

// ============================================================================
// SUB-SCHEMA: CONTEXT ANALYSIS
// ============================================================================

/**
 * Analysis of user's performance by context
 */
export class ContextAnalysis {
  /** Context ID */
  context_id: string = '';

  /** Context name (from PracticeContext) */
  context_name?: string;

  /** Number of submissions in this context */
  submission_count: number = 0;

  /** Average score in this context */
  avg_score: number = 0;

  /** Breakdown by skill */
  skills: SubScoreAnalysis = new SubScoreAnalysis();
}

// ============================================================================
// ENUM: WRITING SKILL TYPES
// ============================================================================

export type WritingSkillType =
  | 'task_achievement'
  | 'coherence'
  | 'lexical_resource'
  | 'grammatical_accuracy'
  | 'naturalness'
  | 'register';

// ============================================================================
// ENUM: RECOMMENDATION REASON
// ============================================================================

export type RecommendationReason =
  | 'weakest_skill'        // Matches user's weakest skill
  | 'weakest_context'      // Matches user's weakest context
  | 'same_skill_context'    // Same weak skill + same weak context
  | 'diversify_skill'       // Practice different skill
  | 'diversify_context'    // New context exposure
  | 'skill_improvement'    // User improving in this area
  | 'new_user';            // No submissions yet

// ============================================================================
// MAIN: RECOMMENDATION ITEM
// ============================================================================

/**
 * A single writing exercise recommendation
 */
export class WritingRecommendationItem {
  /** Exercise ID */
  exercise_id: string = '';

  /** Exercise title (English) */
  title: string = '';

  /** Exercise title (Vietnamese) */
  title_vi?: string;

  /** Exercise type (WritingExerciseType) */
  exercise_type: string = '';

  /** Context ID */
  context_id?: string;

  /** Context name */
  context_name?: string;

  /** CEFR level */
  cefr_level: string = 'B1';

  /** Difficulty level */
  difficulty_level?: string;

  /** Prompt text (for quick preview) */
  prompt_text?: string;

  /** Min word count */
  min_words?: number;

  /** Max word count */
  max_words?: number;

  // ====== RECOMMENDATION METADATA ======

  /** Why this exercise is recommended */
  reason: RecommendationReason = 'new_user';

  /** Target skill user should focus on */
  target_skill?: WritingSkillType;

  /** Confidence score (0-100) - higher = more confident recommendation */
  confidence_score: number = 0;

  /** Score the user might expect based on their history */
  expected_score?: number;

  /** Number of attempts by this user (0 if not attempted) */
  user_attempts: number = 0;

  /** User's best score on this exercise (if attempted) */
  user_best_score?: number;
}

// ============================================================================
// MAIN: RECOMMENDATION RESPONSE
// ============================================================================

/**
 * Complete recommendation response with analysis
 */
export class WritingRecommendationResponse {
  /** List of recommended exercises */
  recommendations: WritingRecommendationItem[] = [];

  /** User's submission analysis */
  analysis: RecommendationAnalysis = new RecommendationAnalysis();

  /** Total exercises available */
  total_available: number = 0;
}

// ============================================================================
// SUB-SCHEMA: RECOMMENDATION ANALYSIS
// ============================================================================

/**
 * Analysis of user's writing performance
 */
export class RecommendationAnalysis {
  /** Sub-score analysis */
  sub_scores: SubScoreAnalysis = new SubScoreAnalysis();

  /** Context analysis sorted by weakest first */
  context_performance: ContextAnalysis[] = [];

  /** Total submissions analyzed */
  total_submissions: number = 0;

  /** User's estimated CEFR level based on scores */
  estimated_cefr?: string;

  /** Contexts the user has practiced */
  practiced_contexts: number = 0;

  /** Exercise types the user has practiced */
  practiced_types: string[] = [];

  /** User's overall writing level */
  writing_level?: string;
}

// ============================================================================
// QUERY: GET RECOMMENDATIONS
// ============================================================================

export class GetWritingRecommendationsDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(20)
  @Transform(({ value }) => parseInt(value, 10))
  limit?: number = 5;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  exercise_type?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;
}
