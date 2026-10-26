/**
 * @file listening-part-attempt.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING PART ATTEMPT (PART 1, 2, 3, 4)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores the result of a user's attempt on Part 1, 2, 3, or 4.
 *   This is a summary record that aggregates all answers for a specific part
 *   within a practice session.
 *
 * VIETNAMESE:
 *   Lưu trữ kết quả lần làm bài của người dùng trên Part 1, 2, 3, hoặc 4.
 *   Đây là record tổng hợp ghi nhận tất cả câu trả lời cho một phần
 *   cụ thể trong phiên luyện tập.
 *
 * EXAMPLE / VÍ DỤ:
 *   User completes Part 3 with 39 questions:
 *   - total_questions: 39
 *   - correct_count: 32
 *   - score_percent: 82.05
 *   - question_type_breakdown: { MAIN_IDEA: { total: 13, correct: 12 }, ... }
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_sessions (qua session_id) - phiên luyện tập
 *   - listening_question_responses (qua item_id, Part 2)
 *   - listening_conversations (qua item_id, Part 3)
 *   - listening_talks (qua item_id, Part 4)
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningPartAttemptDocument = ListeningPartAttempt & Document;
export type ListeningPartAttemptModel = SoftDeleteModel<ListeningPartAttemptDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Item types for Part 1, 2, 3, 4
 */
export enum ListeningItemType {
  PICTURE_DESCRIPTION = 'PICTURE_DESCRIPTION', // Part 1
  QUESTION_RESPONSE = 'QUESTION_RESPONSE', // Part 2
  CONVERSATION = 'CONVERSATION', // Part 3
  TALK = 'TALK', // Part 4
}

/**
 * Single answer within a part attempt
 */
export interface PartAnswer {
  /** Question index within the part (0-based) */
  question_index: number;

  /** Item ID (QuestionResponse, Conversation, or Talk ID) */
  item_id: string;

  /** Type of the item */
  item_type: ListeningItemType;

  /**
   * Question ID within the item.
   * For Part 2: undefined (single question per item)
   * For Part 3/4: 0, 1, or 2 (question within conversation/talk)
   */
  question_id?: string;

  /** User's selected answer */
  user_answer: string;

  /** Correct answer */
  correct_answer: string;

  /** Whether the answer is correct */
  is_correct: boolean;

  /** Time spent on this question (seconds) */
  time_spent_seconds: number;

  /** Whether the question was skipped */
  was_skipped: boolean;

  /** Question type (for Part 3/4 analytics) */
  question_type?: string;

  /** Context ID (for analytics) */
  context_id?: string;
}

/**
 * Breakdown of attempts by question type
 */
export interface QuestionTypeBreakdown {
  total: number;
  correct: number;
  avg_time: number;
}

/**
 * Breakdown by context
 */
export interface ContextBreakdown {
  context_id: string;
  total: number;
  correct: number;
  avg_time: number;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'listening_part_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ListeningPartAttempt {
  // ==========================================================================
  // EN: User & Session / VI: Người dùng & Phiên
  // ==========================================================================
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession', index: true })
  session_id: string;

  @Prop({ required: true, enum: [1, 2, 3, 4] })
  part_number: number;

  // ==========================================================================
  // EN: Answers / VI: Câu trả lời
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  answers: PartAnswer[];

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  incorrect_count: number;

  @Prop({ default: 0 })
  skipped_count: number;

  @Prop({ default: 0 })
  score_percent: number;

  // ==========================================================================
  // EN: Time / VI: Thời gian
  // ==========================================================================
  @Prop({ default: 0 })
  total_time_seconds: number;

  @Prop({ default: 0 })
  avg_time_per_question: number;

  // ==========================================================================
  // EN: Breakdown Analytics / VI: Phân tích chi tiết
  // ==========================================================================
  /** Breakdown by question type for Part 3/4 */
  @Prop({ type: Object, default: {} })
  question_type_breakdown: Record<string, QuestionTypeBreakdown>;

  /** Breakdown by context */
  @Prop({ type: [Object], default: [] })
  context_breakdown: ContextBreakdown[];

  // ==========================================================================
  // EN: TOEIC Score / VI: Điểm TOEIC
  // ==========================================================================
  /** Scaled score for this part (Part 2, 3, or 4) */
  @Prop({ default: 0 })
  scaled_score: number;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'COMPLETED' })
  status: string; // IN_PROGRESS, COMPLETED, ABANDONED

  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ListeningPartAttemptSchema =
  SchemaFactory.createForClass(ListeningPartAttempt);
ListeningPartAttemptSchema.plugin(softDeletePlugin);

// =============================================================================
// INDEXES
// =============================================================================

// User + Part + Time (for history and analytics)
ListeningPartAttemptSchema.index({ user_id: 1, part_number: 1, created_at: -1 });

// Session reference
ListeningPartAttemptSchema.index({ session_id: 1 });

// For leaderboard and stats
ListeningPartAttemptSchema.index({ user_id: 1, score_percent: -1 });
ListeningPartAttemptSchema.index({ part_number: 1, score_percent: -1 });
