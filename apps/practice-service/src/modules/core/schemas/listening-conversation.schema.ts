/**
 * @file listening-conversation.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING CONVERSATION (PART 3)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores Part 3 Short Conversation exercises. Each record contains a conversation
 *   between 2 speakers (typically male and female) and 3 questions.
 *   Context_id is REQUIRED for weakness diagnosis.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập Part 3 Hội thoại ngắn. Mỗi record chứa một hội thoại
 *   giữa 2 người nói (thường là nam và nữ) và 3 câu hỏi.
 *   Context_id là BẮT BUỘC để chẩn đoán điểm yếu.
 *
 * EXAMPLE / VÍ DỤ:
 *   Conversation: "W: Hi Mark, have you seen the new product specs?
 *                 M: Yes, I reviewed them yesterday..."
 *   Questions:
 *     Q1: "What is the conversation mainly about?"
 *     Q2: "When will the report be submitted?"
 *     Q3: "What will the speakers probably do next?"
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_contexts (qua context_id) - ngữ cảnh BẮT BUỘC
 *   - practice_items (qua _id) - PracticeItems cho 3 câu hỏi
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { ConversationType, Part3QuestionType, SpeakerGender } from '../enums/listening.enums';

export type ListeningConversationDocument = ListeningConversation & Document;
export type ListeningConversationModel = SoftDeleteModel<ListeningConversationDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Question structure for Part 3 conversations
 */
export interface ConversationQuestion {
  /** Question index within the conversation (0, 1, or 2) */
  question_index: number;

  /** Question text in English */
  question_text: string;

  /** Question text in Vietnamese */
  question_text_vi?: string;

  /** Type of question */
  question_type: Part3QuestionType;

  /** Multiple choice options */
  options: Array<{
    key: string; // "A", "B", "C", "D"
    text: string;
    text_vi?: string;
    is_correct: boolean;
  }>;

  /** Correct answer key */
  correct_answer: string;

  /** Explanation for the answer */
  explanation?: string;

  /** Explanation in Vietnamese */
  explanation_vi?: string;

  /** Associated grammar knowledge ID for targeted remedial learning */
  grammar_knowledge_id?: string;

  /** English grammar point title */
  grammar_point_title?: string;

  /** Vietnamese grammar point title */
  grammar_point_title_vi?: string;
}

/**
 * Timestamped segment of the conversation
 */
export interface ConversationSegment {
  /** Speaker of this segment */
  speaker: SpeakerGender;

  /** Start time in seconds */
  start_time: number;

  /** End time in seconds */
  end_time: number;

  /** Text content of this segment */
  text: string;

  /** Vietnamese translation */
  text_vi?: string;
}

/**
 * Settings for Part 3 conversation
 */
export interface Part3Settings {
  /** Allow replay of conversation audio */
  allow_replay?: boolean;

  /** Maximum number of replays allowed */
  replay_limit?: number;

  /** Time allowed per question (seconds) */
  time_per_question?: number;

  /** Show questions before audio (for practice mode) */
  show_questions_before_audio?: boolean;
}

// =============================================================================
// SCHEMA
// =============================================================================

@Schema({
  collection: 'listening_conversations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningConversation {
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

  @Prop({ required: true, default: 'SHORT_CONVERSATION' })
  exercise_type: string;

  @Prop({ required: true, default: 3 })
  toeic_part: number;

  // ==========================================================================
  // EN: Conversation Type / VI: Loại hội thoại
  // ==========================================================================
  @Prop({ required: true, enum: ConversationType })
  conversation_type: ConversationType;

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true })
  audio_url: string;

  @Prop({ required: true })
  duration_seconds: number;

  // ==========================================================================
  // EN: Speakers / VI: Người nói
  // ==========================================================================
  @Prop({ required: true, enum: SpeakerGender })
  speaker_1: SpeakerGender; // Typically MALE

  @Prop({ required: true, enum: SpeakerGender })
  speaker_2: SpeakerGender; // Typically FEMALE

  @Prop({ required: false })
  speaker_1_name?: string; // Optional: "Mark", "John"

  @Prop({ required: false })
  speaker_2_name?: string; // Optional: "Sarah", "Emily"

  // ==========================================================================
  // EN: Transcript / VI: Bản ghi
  // ==========================================================================
  @Prop({ required: true })
  transcript: string;

  @Prop({ required: false })
  transcript_vi?: string;

  @Prop({ type: [Object], default: [] })
  segments: ConversationSegment[];

  // ==========================================================================
  // EN: Image / Graphic (Optional) / VI: Hình ảnh (Tùy chọn)
  // ==========================================================================
  /** Optional image for graphic questions (charts, schedules, etc.) */
  @Prop({ required: false })
  image_url?: string;

  @Prop({ required: false })
  image_media_id?: string;

  // ==========================================================================
  // EN: Context (REQUIRED) / VI: Ngữ cảnh (BẮT BUỘC)
  // ==========================================================================
  @Prop({ required: true, index: true })
  context_id: string;

  @Prop({ type: [String], default: [] })
  context_path: string[];

  // ==========================================================================
  // EN: Questions - 3 câu hỏi / VI: 3 câu hỏi
  // ==========================================================================
  @Prop({ type: [Object], required: true })
  questions: ConversationQuestion[];

  // ==========================================================================
  // EN: Grammar Targets / VI: Mục tiêu ngữ pháp
  // ==========================================================================
  @Prop({ type: [String], default: [], index: true })
  target_grammar_knowledge_ids: string[];

  // ==========================================================================
  // EN: Difficulty & Level / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level: string;

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level: string;

  // ==========================================================================
  // EN: Settings / VI: Cài đặt
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  settings: Part3Settings;

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score_percent: number;

  // ==========================================================================
  // EN: Metadata / VI: Metadata
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;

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

export const ListeningConversationSchema =
  SchemaFactory.createForClass(ListeningConversation);
ListeningConversationSchema.plugin(softDeletePlugin);

// =============================================================================
// INDEXES
// =============================================================================

// Primary filter: toeic_part + conversation_type + status
ListeningConversationSchema.index({
  toeic_part: 1,
  conversation_type: 1,
  status: 1,
});

// Context filter (REQUIRED for weakness diagnosis)
ListeningConversationSchema.index({ context_id: 1, status: 1 });

// Difficulty & Level filter
ListeningConversationSchema.index({
  cefr_level: 1,
  difficulty_level: 1,
  status: 1,
});

// Statistics indexes
ListeningConversationSchema.index({ total_attempts: -1 });
ListeningConversationSchema.index({ avg_score_percent: -1 });
