/**
 * @file listening-talk.schema.ts
 * =============================================================================
 * SCHEMA: LISTENING TALK (PART 4)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores Part 4 Short Talk exercises. Each record contains a single speaker
 *   delivering a talk (announcement, news, speech, advertisement, instruction)
 *   with 3 questions. Context_id is REQUIRED for skill analysis.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập Part 4 Bài nói ngắn. Mỗi record chứa một người nói duy nhất
 *   với một bài nói (thông báo, tin tức, bài phát biểu, quảng cáo, hướng dẫn)
 *   và 3 câu hỏi. Context_id là BẮT BUỘC cho phân tích năng lực.
 *
 * EXAMPLE / VÍ DỤ:
 *   Talk: "Attention all employees. As part of our quarterly review..."
 *   Questions:
 *     Q1: "Who is the announcement intended for?"
 *     Q2: "When will the event begin?"
 *     Q3: "What should employees do?"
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
import { TalkType, Part4QuestionType, SpeakerGender } from '../enums/listening.enums';

export type ListeningTalkDocument = ListeningTalk & Document;
export type ListeningTalkModel = SoftDeleteModel<ListeningTalkDocument>;

// =============================================================================
// INTERFACES
// =============================================================================

/**
 * Question structure for Part 4 talks
 */
export interface TalkQuestion {
  /** Question index within the talk (0, 1, or 2) */
  question_index: number;

  /** Question text in English */
  question_text: string;

  /** Question text in Vietnamese */
  question_text_vi?: string;

  /** Type of question */
  question_type: Part4QuestionType;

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
 * Settings for Part 4 talk
 */
export interface Part4Settings {
  /** Allow replay of talk audio */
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
  collection: 'listening_talks',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningTalk {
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

  @Prop({ required: true, default: 'SHORT_TALK' })
  exercise_type: string;

  @Prop({ required: true, default: 4 })
  toeic_part: number;

  // ==========================================================================
  // EN: Talk Type / VI: Loại bài nói
  // ==========================================================================
  @Prop({ required: true, enum: TalkType })
  talk_type: TalkType;

  // ==========================================================================
  // EN: Audio / VI: Audio
  // ==========================================================================
  @Prop({ required: true })
  audio_url: string;

  @Prop({ required: true })
  duration_seconds: number;

  // ==========================================================================
  // EN: Speaker / VI: Người nói
  // ==========================================================================
  @Prop({ required: true, enum: SpeakerGender })
  speaker_gender: SpeakerGender;

  @Prop({ required: false })
  speaker_name?: string; // e.g., "John Smith, HR Manager"

  @Prop({ required: false })
  speaker_role?: string; // e.g., "HR Manager", "News Anchor"

  // ==========================================================================
  // EN: Transcript / VI: Bản ghi
  // ==========================================================================
  @Prop({ required: true })
  transcript: string;

  @Prop({ required: false })
  transcript_vi?: string;

  // ==========================================================================
  // EN: Image / Graphic (Optional) / VI: Hình ảnh (Tùy chọn)
  // ==========================================================================
  /** Optional image for talks with graphics (ads, schedules, charts) */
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
  questions: TalkQuestion[];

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
  settings: Part4Settings;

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

export const ListeningTalkSchema = SchemaFactory.createForClass(ListeningTalk);
ListeningTalkSchema.plugin(softDeletePlugin);

// =============================================================================
// INDEXES
// =============================================================================

// Primary filter: toeic_part + talk_type + status
ListeningTalkSchema.index({ toeic_part: 1, talk_type: 1, status: 1 });

// Context filter (REQUIRED for skill analysis)
ListeningTalkSchema.index({ context_id: 1, status: 1 });

// Difficulty & Level filter
ListeningTalkSchema.index({
  cefr_level: 1,
  difficulty_level: 1,
  status: 1,
});

// Statistics indexes
ListeningTalkSchema.index({ total_attempts: -1 });
ListeningTalkSchema.index({ avg_score_percent: -1 });
