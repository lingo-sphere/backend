/**
 * @file reading-attempt.schema.ts
 * =============================================================================
 * SCHEMA: KẾT QUẢ BÀI ĐỌC (Reading Attempt)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores user's reading attempt for a passage. Contains answers to questions
 *   linked to PracticeItem (unified question). AI evaluates and provides feedback.
 *
 * VIETNAMESE:
 *   Lưu kết quả bài đọc của user cho một passage. Chứa câu trả lời cho các câu hỏi
 *   liên kết đến PracticeItem (câu hỏi thống nhất). AI đánh giá và phản hồi.
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - reading_passages (qua passage_id) - bài đọc
 *   - practice_items (qua answers[].question_id) - câu hỏi (PracticeItem MỚI)
 *   - practice_sessions (qua session_id) - phiên làm bài (tùy chọn)
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ReadingAttemptDocument = ReadingAttempt & Document;
export type ReadingAttemptModel = SoftDeleteModel<ReadingAttemptDocument>;

// Answer cho từng câu hỏi - link đến PracticeItem
export interface ReadingAnswer {
  question_id: string;  // PracticeItem ID (MỚI - trước đây là ReadingQuestion ID)
  question_number?: number;  // Thứ tự câu hỏi trong passage
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  time_spent_seconds: number;
}

// Điểm theo kỹ năng đọc
export interface ReadingSkillScores {
  main_idea?: { correct: number; total: number };
  detail?: { correct: number; total: number };
  inference?: { correct: number; total: number };
  vocabulary?: { correct: number; total: number };
  reference?: { correct: number; total: number };
  paraphrase?: { correct: number; total: number };
  cause_effect?: { correct: number; total: number };
  attitude?: { correct: number; total: number };
}

// Phản hồi AI
export interface ReadingAiFeedback {
  strengths: string[];
  weaknesses: string[];
  tips: string[];
  recommended_practice: string[];
  overall_feedback?: string;
}

// Snapshot phân loại
export interface ReadingClassificationSnapshot {
  context_id?: string;
  cefr_level?: string;
  passage_difficulty?: string;
}

@Schema({
  collection: 'reading_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class ReadingAttempt {
  @Prop() reading_session_id?: string;
  @Prop({ type: Object }) passage_snapshot?: Record<string, any>;
  // ==========================================================================
  // EN: Core references / VI: Liên kết cơ bản
  // ==========================================================================
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ReadingPassage', index: true })
  passage_id: string;

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string;

  @Prop({ required: true, default: 'READING' })
  domain: string;

  // ==========================================================================
  // EN: Answers / VI: Câu trả lời
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  answers: ReadingAnswer[];

  // ==========================================================================
  // EN: Skill scores / VI: Điểm theo kỹ năng
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  skill_scores: ReadingSkillScores;

  // ==========================================================================
  // EN: Results / VI: Kết quả
  // ==========================================================================
  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  score_percent: number;

  @Prop({ default: 0 })
  time_spent_seconds: number;

  // ==========================================================================
  // EN: AI Feedback / VI: Phản hồi AI
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  ai_feedback: ReadingAiFeedback;

  // ==========================================================================
  // EN: Classification / VI: Phân loại
  // ==========================================================================
  @Prop({ type: Object, default: null })
  classification_snapshot: ReadingClassificationSnapshot | null;

  // ==========================================================================
  // EN: Timing / VI: Thời gian
  // ==========================================================================
  @Prop({ required: false })
  started_at?: Date;

  @Prop({ required: false })
  completed_at?: Date;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'COMPLETED', index: true })
  status: string;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;
}

export const ReadingAttemptSchema = SchemaFactory.createForClass(ReadingAttempt);
ReadingAttemptSchema.plugin(softDeletePlugin);

// Indexes
ReadingAttemptSchema.index({ user_id: 1, passage_id: 1 });
ReadingAttemptSchema.index({ user_id: 1, completed_at: -1 });
ReadingAttemptSchema.index({ passage_id: 1, status: 1 });
ReadingAttemptSchema.index({ session_id: 1 });
