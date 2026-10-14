/**
 * @file pronunciation-attempt.schema.ts
 * =============================================================================
 * SCHEMA: KẾT QUẢ BÀI PHÁT ÂM (Pronunciation Attempt)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores user's pronunciation attempt results. Contains AI evaluation of
 *   pronunciation, rhythm, intonation, clarity, and overall score.
 *
 * VIETNAMESE:
 *   Lưu kết quả bài tập phát âm của người dùng. Chứa đánh giá AI về
 *   phát âm, nhịp điệu, ngữ điệu, rõ ràng, và điểm tổng thể.
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - pronunciation_exercises (qua exercise_id) - bài tập đã làm
 *   - practice_sessions (qua session_id) - phiên làm bài (tùy chọn)
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PronunciationAttemptStatus } from '../../common/enums';

export type PronunciationAttemptDocument = PronunciationAttempt & Document;
export type PronunciationAttemptModel = SoftDeleteModel<PronunciationAttemptDocument>;

// Độ chính xác từng âm vị
export interface PhonemeAccuracy {
  phoneme: string; // Âm vị: '/ɪ/'
  expected: string; // Kỳ vọng: '/ɪ/'
  actual: string; // Thực tế: '/iː/'
  is_correct: boolean; // Đúng hay sai
}

// Đánh giá AI phát âm
export interface PronunciationAiEvaluation {
  pronunciation_score: number; // Điểm phát âm
  rhythm_score: number; // Điểm nhịp điệu
  intonation_score: number; // Điểm ngữ điệu
  clarity_score: number; // Điểm rõ ràng
  overall_score: number; // Điểm tổng thể
  feedback: string; // Phản hồi AI
  phoneme_accuracy?: PhonemeAccuracy[]; // Độ chính xác từng âm
  issues_detected?: string[]; // Vấn đề phát hiện
  improvement_tips?: string[]; // Mẹo cải thiện
}

// Snapshot phân loại
export interface PronunciationClassificationSnapshot {
  exercise_type: string;
  phonetics_knowledge_id?: string;
  target_phonemes: string[];
  context_id?: string;
  cefr_level?: string;
}

@Schema({ collection: 'pronunciation_attempts', timestamps: { createdAt: 'created_at', updatedAt: false } })
export class PronunciationAttempt {
  // ==========================================================================
  // EN: Core references / VI: Liên kết cơ bản
  // ==========================================================================
  @Prop({ required: true, index: true })
  user_id: string; // Người dùng

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PronunciationExercise', index: true })
  exercise_id: string; // Bài tập

  @Prop({ required: false, type: MongooseSchema.Types.ObjectId, ref: 'PracticeSession' })
  session_id?: string; // Phiên làm bài (tùy chọn)

  @Prop({ required: true, default: 'PRONUNCIATION' })
  domain: string; // Domain

  // ==========================================================================
  // EN: Recording / VI: Ghi âm
  // ==========================================================================
  @Prop({ required: false })
  recording_media_id?: string; // ID file ghi âm

  @Prop({ default: 0 })
  recording_duration_seconds: number; // Thời lượng ghi âm

  @Prop({ required: false })
  user_transcription?: string; // Transcription của user

  @Prop({ default: 0 })
  transcription_confidence?: number; // Độ tin cậy transcription

  // ==========================================================================
  // EN: AI Evaluation / VI: Đánh giá AI
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  ai_evaluation?: PronunciationAiEvaluation; // Kết quả đánh giá AI

  @Prop({ default: 0 })
  pronunciation_score: number; // Điểm phát âm

  @Prop({ default: 0 })
  rhythm_score: number; // Điểm nhịp điệu

  @Prop({ default: 0 })
  intonation_score: number; // Điểm ngữ điệu

  @Prop({ default: 0 })
  clarity_score: number; // Điểm rõ ràng

  @Prop({ default: 0 })
  overall_score: number; // Điểm tổng thể

  // ==========================================================================
  // EN: IPA & Stress / VI: IPA & Trọng âm
  // ==========================================================================
  @Prop({ required: false })
  target_ipa?: string; // IPA mục tiêu

  @Prop({ default: 0 })
  ipa_accuracy_percentage?: number; // % chính xác IPA

  @Prop({ required: false })
  target_stress?: string; // Trọng âm mục tiêu

  @Prop({ default: 0 })
  stress_accuracy_percentage?: number; // % chính xác trọng âm

  // ==========================================================================
  // EN: Answer details / VI: Chi tiết câu trả lời
  // ==========================================================================
  @Prop({ required: false })
  user_guess?: string; // Câu trả lời của user

  @Prop({ default: false })
  is_transcription_correct?: boolean; // Transcription đúng không

  @Prop({ required: false })
  user_selected_option?: string; // Option đã chọn

  @Prop({ default: false })
  is_minimal_pair_correct?: boolean; // Minimal pair đúng không

  @Prop({ default: 1 })
  audio_replays_count: number; // Số lần nghe audio cho câu hỏi này

  @Prop({ default: 0 })
  time_spent_seconds: number; // Thời gian làm câu hỏi

  @Prop({ required: false })
  actual_phoneme?: string; // Âm vị người dùng đã chọn nhầm (nếu sai)

  // ==========================================================================
  // EN: Timing / VI: Thời gian
  // ==========================================================================
  @Prop({ default: 0 })
  preparation_time_seconds: number; // Thời gian chuẩn bị

  @Prop({ default: 0 })
  recording_time_seconds: number; // Thời gian ghi âm

  @Prop({ default: 1 })
  attempt_number: number; // Lần thử

  @Prop({ default: true, index: true })
  is_best_attempt: boolean; // Có phải lần tốt nhất không

  // ==========================================================================
  // EN: Classification / VI: Phân loại
  // ==========================================================================
  @Prop({ type: Object, default: null })
  classification_snapshot?: PronunciationClassificationSnapshot | null;

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: PronunciationAttemptStatus.IN_PROGRESS, index: true })
  status: string; // IN_PROGRESS, COMPLETED, SKIPPED

  @Prop({ required: false })
  started_at?: Date; // Thời điểm bắt đầu

  @Prop({ required: false })
  completed_at?: Date; // Thời điểm hoàn thành

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;
}

export const PronunciationAttemptSchema = SchemaFactory.createForClass(PronunciationAttempt);
PronunciationAttemptSchema.plugin(softDeletePlugin);

// Indexes
PronunciationAttemptSchema.index({ user_id: 1, exercise_id: 1 });
PronunciationAttemptSchema.index({ user_id: 1, completed_at: -1 });
PronunciationAttemptSchema.index({ 'classification_snapshot.phonetics_knowledge_id': 1 });
PronunciationAttemptSchema.index({ exercise_id: 1, status: 1 });
