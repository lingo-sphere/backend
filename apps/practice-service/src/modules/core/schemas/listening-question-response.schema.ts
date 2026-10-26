/**
 * @file listening-question-response.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING QUESTION-RESPONSE (PART 2)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores Part 2 Question-Response exercises. Each record contains a question
 *   and 3 response options (A, B, C). User hears the audio and selects
 *   the best response.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập Part 2 Question-Response. Mỗi record chứa một câu hỏi
 *   và 3 đáp án phản hồi (A, B, C). Người nghe nghe audio và chọn
 *   phản hồi đúng nhất.
 *
 * EXAMPLE / VÍ DỤ:
 *   Question: "Where is the conference room?"
 *   Options:
 *     A. "It's on the third floor." (correct)
 *     B. "At two o'clock."
 *     C. "Yes, I know where it is."
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *   - practice_items (qua _id) - PracticeItem liên kết
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { Part2QuestionType, DistractorType, Part2AudioMode } from '../enums/listening.enums';

export type ListeningQuestionResponseDocument = ListeningQuestionResponse & Document;
export type ListeningQuestionResponseModel = SoftDeleteModel<ListeningQuestionResponseDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Option structure for Part 2 question responses
 */
export interface QuestionResponseOption {
  /** Option key: A, B, or C */
  key: string;

  /** Text content of the option */
  text: string;

  /** Vietnamese translation */
  text_vi?: string;

  /** Individual audio URL for this option (segmented mode) */
  audio_url?: string;

  /** Whether this is the correct answer */
  is_correct: boolean;
}

/**
 * Distractor analysis - explains why a wrong answer is wrong
 */
export interface DistractorInfo {
  /** Option key that is wrong (B or C) */
  option_key: string;

  /** Type of distractor */
  type: DistractorType;

  /** Explanation of why this is wrong */
  reason: string;

  /** Vietnamese explanation */
  reason_vi?: string;
}

/**
 * Settings for Part 2 question
 */
export interface Part2Settings {
  /** Audio mode: FULL_AUDIO or SEGMENTED */
  audio_mode?: Part2AudioMode;

  /** Allow replay in practice mode */
  allow_replay?: boolean;

  /** Auto-advance to next question after answering */
  auto_advance?: boolean;

  /** Time allowed per question (seconds) */
  time_per_question?: number;

  /** Number of replays allowed in practice mode */
  replay_limit?: number;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'listening_question_responses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningQuestionResponse {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic Info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: true, default: 'LISTENING' })
  domain: string;

  @Prop({ required: true, default: 'QUESTION_RESPONSE' })
  exercise_type: string;

  @Prop({ required: true, default: 2 })
  toeic_part: number;

  // ==========================================================================
  // EN: Question Type / VI: Loại câu hỏi
  // ==========================================================================
  @Prop({ required: true, enum: Part2QuestionType })
  question_type: Part2QuestionType;

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true })
  audio_url: string;

  @Prop({ required: true })
  audio_duration_seconds: number;

  /** Segmented audio URLs (for SEGMENTED mode) */
  @Prop({ type: Object, default: null })
  segmented_audio?: {
    question: string;
    option_a?: string;
    option_b?: string;
    option_c?: string;
  };

  // ==========================================================================
  // EN: Transcript / VI: Bản ghi
  // ==========================================================================
  @Prop({ required: true })
  transcript: string;

  @Prop({ required: false })
  transcript_vi?: string;

  // ==========================================================================
  // EN: Context / VI: Ngữ cảnh
  // ==========================================================================
  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ type: [String], default: [] })
  context_path: string[];

  // ==========================================================================
  // EN: Options - 3 đáp án / VI: 3 đáp án
  // ==========================================================================
  @Prop({ type: [Object], required: true })
  options: QuestionResponseOption[];

  @Prop({ required: true })
  correct_answer: string; // "A", "B", or "C"

  // ==========================================================================
  // EN: Distractors Analysis / VI: Phân tích đáp án nhiễu
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  distractors: DistractorInfo[];

  // ==========================================================================
  // EN: Explanation / VI: Giải thích
  // ==========================================================================
  @Prop({ required: false })
  explanation?: string;

  @Prop({ required: false })
  explanation_vi?: string;

  // ==========================================================================
  // EN: Grammar Targets / VI: Mục tiêu ngữ pháp
  // ==========================================================================
  @Prop({ type: [String], default: [], index: true })
  target_grammar_knowledge_ids: string[];

  @Prop({ required: false })
  grammar_point_title?: string;

  @Prop({ required: false })
  grammar_point_title_vi?: string;

  // ==========================================================================
  // EN: Difficulty & Level / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level: string; // A1-C2

  // ==========================================================================
  // EN: Settings / VI: Cài đặt
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  settings: Part2Settings;

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  avg_time_seconds: number;

  // ==========================================================================
  // EN: Metadata / VI: Metadata
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, PUBLISHED, ARCHIVED

  @Prop({ required: false })
  creator_id?: string;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ListeningQuestionResponseSchema =
  SchemaFactory.createForClass(ListeningQuestionResponse);
ListeningQuestionResponseSchema.plugin(softDeletePlugin);

// =============================================================================
// INDEXES
// =============================================================================

// Primary filter: toeic_part + question_type + status
ListeningQuestionResponseSchema.index({
  toeic_part: 1,
  question_type: 1,
  status: 1,
});

// Context filter
ListeningQuestionResponseSchema.index({ context_id: 1, status: 1 });

// Difficulty & Level filter
ListeningQuestionResponseSchema.index({
  cefr_level: 1,
  difficulty_level: 1,
  status: 1,
});

// Statistics indexes
ListeningQuestionResponseSchema.index({ total_attempts: -1 });
ListeningQuestionResponseSchema.index({ correct_count: -1 });
