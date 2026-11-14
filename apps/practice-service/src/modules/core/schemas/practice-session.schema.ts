/**
 * @file practice-session.schema.ts
 * =============================================================================
 * SCHEMA: PHIÊN LÀM BÀI (Practice Session)
 * =============================================================================
 *
 * ENGLISH:
 *   Represents a user's practice session. A session contains multiple questions
 *   that the user practices in one go. Tracks overall progress, score, time,
 *   and XP earned. A session can be IN_PROGRESS, COMPLETED, or ABANDONED.
 *
 * VIETNAMESE:
 *   Đại diện cho một phiên luyện tập của người dùng. Một phiên chứa nhiều câu hỏi
 *   mà người dùng luyện tập trong một lần. Theo dõi tiến độ, điểm số, thời gian,
 *   và XP kiếm được. Phiên có thể là IN_PROGRESS, COMPLETED, hoặc ABANDONED.
 *
 * EXAMPLE / VÍ DỤ:
 *   User practice 10 grammar questions in "Random" mode
 *   → Creates a session with: practice_mode="RANDOM", domain="GRAMMAR",
 *     total_questions=10, question_ids=["PI001", "PI002", ...]
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_items (qua question_ids) - câu hỏi trong phiên (PracticeItem MỚI)
 *   - practice_attempts (qua session_id) - kết quả từng câu
 *   - practice_contexts (qua context_id) - ngữ cảnh luyện tập
 *
 * NOTE:
 *   - CHỈ dùng cho Grammar, Vocabulary, Reading, Listening
 *   - Speaking: dùng SpeakingAttempt riêng (không có Session)
 *   - Writing: dùng WritingSubmission riêng (không có Session)
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PracticeMode, SessionStatus } from '../../common/enums';

export type PracticeSessionDocument = PracticeSession & Document;
export type PracticeSessionModel = SoftDeleteModel<PracticeSessionDocument>;

@Schema({ collection: 'practice_sessions', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PracticeSession {
  @Prop({ type: Object }) grammar_snapshot?: Record<string, any>;
  @Prop({ type: Object }) grammar_result?: Record<string, any>;
  @Prop({ type: Object, default: {} }) grammar_checked?: Record<string, any>;
  @Prop({ default: 0 }) grammar_revision?: number;
  @Prop() grammar_session_key?: string;
  @Prop({ default: 0 }) grammar_current_index?: number;
  // ==========================================================================
  // EN: User & Mode / VI: Người dùng & Chế độ
  // ==========================================================================
  @Prop({ required: true, index: true })
  user_id: string; // Người dùng

  @Prop({ required: true, default: PracticeMode.RANDOM, index: true })
  practice_mode: string; // RANDOM, CONTEXT, MISTAKE_REVIEW, PATH, COURSE

  @Prop({ required: true, default: 'GRAMMAR', index: true })
  domain: string; // GRAMMAR, VOCABULARY, PRONUNCIATION, etc.

  // ==========================================================================
  // EN: Content filters / VI: Bộ lọc nội dung
  // ==========================================================================
  @Prop({ required: false, index: true })
  exercise_type?: string; // Loại bài tập

  @Prop({ required: false, index: true })
  context_id?: string; // Ngữ cảnh luyện tập

  @Prop({ type: [String], default: [] })
  context_path: string[]; // Đường dẫn ngữ cảnh

  @Prop({ required: false, index: true })
  grammar_knowledge_id?: string; // ID ngữ pháp cụ thể

  @Prop({ required: false, index: true })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  @Prop({ required: false })
  deck_id?: string; // Bộ thẻ (nếu dùng SRS)

  // ==========================================================================
  // EN: Questions in session / VI: Câu hỏi trong phiên
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  exercise_ids: string[]; // Danh sách exercise IDs (ListeningExercise, ReadingPassage, etc.)

  @Prop({ type: [String], default: [] })
  question_ids: string[];

  @Prop({ type: Object, default: {} })
  answers: Record<string, string>; // Danh sách câu hỏi (PracticeItem IDs)

  @Prop({ default: 0 })
  total_questions: number; // Tổng số câu hỏi

  @Prop({ default: 0 })
  answered_questions: number; // Số câu đã trả lời

  @Prop({ default: 0 })
  correct_answers: number; // Số câu đúng

  // ==========================================================================
  // EN: Results / VI: Kết quả
  // ==========================================================================
  @Prop({ default: 0 })
  score_percent: number; // Phần trăm điểm

  @Prop({ default: 0 })
  time_spent_seconds: number; // Thời gian làm (giây)

  @Prop({ default: 0 })
  xp_earned: number; // XP kiếm được

  // ==========================================================================
  // EN: Timing / VI: Thời gian
  // ==========================================================================
  @Prop({ required: false })
  started_at?: Date; // Thời điểm bắt đầu

  @Prop({ required: false })
  completed_at?: Date; // Thời điểm hoàn thành

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: SessionStatus.IN_PROGRESS, index: true })
  status: string; // IN_PROGRESS, COMPLETED, ABANDONED

  // ==========================================================================
  // EN: Session Metadata / VI: Metadata phiên
  // ==========================================================================
  // Dùng cho MISTAKE_REVIEW mode để track nguồn gốc
  @Prop({ type: Object, default: null })
  metadata?: {
    // Nguồn gốc của session
    source_type?: string;      // COURSE_LESSON_QUIZ, COURSE_CHAPTER_TEST, PRACTICE_SET
    source_id?: string;       // lessonId, chapterId, etc.
    source_title?: string;    // lessonTitle, chapterTitle

    // Mistakes được chọn cho remedial
    mistake_ids?: string[];    // Array of mistake IDs

    // Target summary - tóm tắt targets đã chọn
    targets?: Array<{
      domain: string;
      exercise_type?: string;
      grammar_knowledge_id?: string;
      context_id?: string;
    }>;
  };

  @Prop({ type: Object, default: null })
  // Backward compatible source envelope; source_kind identifies Writing or Speaking.
  speaking_grammar_source?: import('@libs/common/src/utils/speaking-grammar.util').SpeakingGrammarSource;

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PracticeSessionSchema = SchemaFactory.createForClass(PracticeSession);
PracticeSessionSchema.index({ user_id: 1, grammar_session_key: 1 }, { unique: true, partialFilterExpression: { domain: 'GRAMMAR', grammar_session_key: { $type: 'string' } } });
PracticeSessionSchema.plugin(softDeletePlugin);

// Indexes
PracticeSessionSchema.index({ user_id: 1, status: 1 });
PracticeSessionSchema.index({ user_id: 1, domain: 1, created_at: -1 });
PracticeSessionSchema.index({ practice_mode: 1, status: 1 });
PracticeSessionSchema.index({ context_id: 1, status: 1 });
