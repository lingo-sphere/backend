/**
 * @file practice-attempt.schema.ts
 * =============================================================================
 * SCHEMA: KẾT QUẢ TRẢ LỜI (Practice Attempt)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores each answer from a user during a practice session. Tracks whether the
 *   answer was correct, time spent, hints used, and AI feedback. The
 *   classification_snapshot saves the question's classification at the time of
 *   answering (important for later analysis if questions change).
 *
 * VIETNAMESE:
 *   Lưu trữ mỗi câu trả lời của người dùng trong một phiên luyện tập. Theo dõi
 *   câu trả lời đúng hay sai, thời gian, gợi ý đã dùng, và phản hồi AI.
 *   classification_snapshot lưu phân loại câu hỏi tại thời điểm trả lời
 *   (quan trọng để phân tích sau này nếu câu hỏi thay đổi).
 *
 * EXAMPLE / VÍ DỤ:
 *   User answers question PQ001 with "go" → is_correct: true, time_spent: 15s
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_sessions (qua session_id) - phiên làm bài
 *   - practice_items (qua question_id) - câu hỏi đã trả lời (PracticeItem MỚI)
 *
 * NOTE:
 *   - CHỈ dùng cho Grammar, Vocabulary, Reading, Listening
 *   - Speaking: dùng SpeakingAttempt
 *   - Writing: dùng WritingSubmission
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeAttemptDocument = PracticeAttempt & Document;
export type PracticeAttemptModel = SoftDeleteModel<PracticeAttemptDocument>;

// Classification Snapshot - lưu phân loại tại thời điểm làm bài
export interface ClassificationSnapshot {
  domain: string;
  question_type?: string;
  exercise_type?: string;
  context_id?: string;
  grammar_knowledge_id?: string;
  cefr_level?: string;
  passage_id?: string;  // Reading
  listening_exercise_id?: string;  // Listening
}

@Schema({
  collection: 'practice_attempts',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class PracticeAttempt {
  // ==========================================================================
  // EN: Core references / VI: Liên kết cơ bản
  // ==========================================================================
  @Prop({ required: true, index: true }) user_id: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession', index: true }) session_id: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PracticeItem', index: true }) question_id: string;  // PracticeItem (UNIFIED)

  // Exercise reference (ListeningExercise, ReadingPassage, etc.)
  @Prop({ required: false, index: true }) exercise_id?: string;

  // ==========================================================================
  // EN: Answer details / VI: Chi tiết câu trả lời
  // ==========================================================================
  @Prop({ required: false, default: '' }) user_answer: string;  // Câu trả lời của user
  @Prop({ required: true }) correct_answer: string;  // Đáp án đúng
  @Prop({ required: true, index: true }) is_correct: boolean;  // Đúng hay sai

  // ==========================================================================
  // EN: Classification snapshot / VI: Ảnh chụp phân loại (quan trọng!)
  // ==========================================================================
  @Prop({ type: Object, default: null }) classification_snapshot: ClassificationSnapshot | null;

  // ==========================================================================
  // EN: Attempt metadata / VI: Metadata lần làm
  // ==========================================================================
  @Prop({ required: false, default: 0 }) question_index: number;  // Index của câu trong session (0-based)
  @Prop({ required: false, default: 1 }) question_order: number;  // Thứ tự câu trong session
  @Prop({ required: false, default: 0 }) time_spent_seconds: number;  // Thời gian làm (giây)
  @Prop({ default: 1 }) attempt_number: number;  // Lần thử thứ mấy
  @Prop({ default: 0 }) hints_used: number;  // Số gợi ý đã dùng
  @Prop({ default: false }) was_skipped: boolean;  // Có bỏ qua không
  @Prop({ required: false, default: 3 }) confidence_level?: number;  // Mức độ tự tin (1-5)

  // ==========================================================================
  // EN: AI Feedback / VI: Phản hồi từ AI
  // ==========================================================================
  @Prop({ type: Object, default: {} }) ai_feedback?: {
    explanation?: string;  // Giải thích đáp án
    why_wrong?: string;  // Tại sao sai
    why_correct?: string;  // Tại sao đúng
    recommended_topic?: string;  // Chủ đề nên học thêm
    study_focus?: string;  // Trọng tâm ôn tập
  };

  // ==========================================================================
  // EN: Source reference / VI: Nguồn gốc câu hỏi
  // ==========================================================================
  @Prop({ required: false }) source_type?: string;  // Loại nguồn (VD: COURSE, MISTAKE_REVIEW)
  @Prop({ required: false }) source_id?: string;  // ID nguồn
  @Prop({ required: false }) source_question_id?: string;  // ID câu hỏi gốc (nếu transform)
  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'UserMistake', index: true }) source_mistake_id?: string;  // Link đến mistake gốc (nếu từ remedial)

  // ==========================================================================
  // EN: Domain / VI: Domain
  // ==========================================================================
  @Prop({ required: true, default: 'GRAMMAR', index: true }) domain: string;  // GRAMMAR, VOCABULARY, etc.

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false }) isDeleted?: boolean;
}

export const PracticeAttemptSchema = SchemaFactory.createForClass(PracticeAttempt);
PracticeAttemptSchema.plugin(softDeletePlugin);

// Indexes
PracticeAttemptSchema.index({ user_id: 1, session_id: 1 });
PracticeAttemptSchema.index({ user_id: 1, is_correct: 1, created_at: -1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.domain': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.exercise_type': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.grammar_knowledge_id': 1 });
PracticeAttemptSchema.index({ user_id: 1, 'classification_snapshot.context_id': 1 });
