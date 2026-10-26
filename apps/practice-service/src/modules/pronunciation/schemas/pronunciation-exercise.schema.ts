/**
 * @file pronunciation-exercise.schema.ts
 * =============================================================================
 * SCHEMA: BÀI TẬP PHÁT ÂM (Pronunciation Exercise)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores pronunciation exercises focusing on phonemes, IPA, stress patterns, and
 *   minimal pairs. Users listen and identify/pronounce sounds correctly.
 *   Types: PHONEME_LISTEN, MINIMAL_PAIR_LISTEN, WORD_RECORD, SENTENCE_RECORD.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập phát âm tập trung vào âm vị, IPA, mẫu trọng âm, và cặp từ
 *   phát âm gần giống nhau (minimal pairs). Người dùng nghe và nhận diện/đọc
 *   âm đúng. Các loại: PHONEME_LISTEN, MINIMAL_PAIR_LISTEN, WORD_RECORD, SENTENCE_RECORD.
 *
 * EXAMPLE / VÍ DỤ:
 *   Exercise: "Distinguish /ɪ/ vs /i:/"
 *   Minimal pair: "sit" vs "seat"
 *   IPA: /sɪt/ vs /siːt/
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - pronunciation_attempts (qua exercise_id) - lượt làm của user
 *   - phonetics_knowledge (qua phonetics_knowledge_id) - kiến thức âm vị
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PronunciationExerciseType } from '../../common/enums';

export type PronunciationExerciseDocument = PronunciationExercise & Document;
export type PronunciationExerciseModel = SoftDeleteModel<PronunciationExerciseDocument>;

// Data cho cặp từ phát âm gần giống nhau
export interface MinimalPairData {
  word_a: string; // Từ A: "sit"
  word_b: string; // Từ B: "seat"
  ipa_a: string; // IPA A: "/sɪt/"
  ipa_b: string; // IPA B: "/siːt/"
  phoneme_contrast: string; // Âm khác nhau: "/ɪ/ vs /iː/"
  audio_a?: string; // Audio A
  audio_b?: string; // Audio B
}

// Rubric chấm điểm phát âm
export interface PronunciationRubric {
  pronunciation_score: number; // Điểm phát âm
  rhythm_score: number; // Điểm nhịp điệu
  intonation_score: number; // Điểm ngữ điệu
  clarity_score: number; // Điểm rõ ràng
  accuracy_score: number; // Điểm chính xác
}

@Schema({ collection: 'pronunciation_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PronunciationExercise {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string; // Tiêu đề bài tập

  @Prop({ required: false })
  title_vi?: string; // Tiêu đề tiếng Việt

  @Prop({ required: true, default: 'PRONUNCIATION', index: true })
  domain: string; // Domain (PRONUNCIATION)

  @Prop({ required: true, enum: PronunciationExerciseType })
  exercise_type: string; // PHONEME_LISTEN, MINIMAL_PAIR_LISTEN, WORD_RECORD, SENTENCE_RECORD

  // ==========================================================================
  // EN: Content / VI: Nội dung
  // ==========================================================================
  @Prop({ required: false })
  prompt_text?: string; // Câu hỏi/mẫu tiếng Anh

  @Prop({ required: false })
  prompt_text_vi?: string; // Câu hỏi/mẫu tiếng Việt

  @Prop({ required: false })
  instruction?: string; // Hướng dẫn tiếng Anh

  @Prop({ required: false })
  instruction_vi?: string; // Hướng dẫn tiếng Việt

  // ==========================================================================
  // EN: Pronunciation targets / VI: Mục tiêu phát âm
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  target_phonemes: string[]; // Âm vị cần luyện: ['/ɪ/', '/iː/']

  @Prop({ type: [String], default: [] })
  target_words: string[]; // Từ mục tiêu: ['sit', 'seat']

  @Prop({ required: false })
  target_ipa?: string; // IPA mục tiêu: '/sɪt/'

  @Prop({ required: false })
  target_ipa_uk?: string; // IPA UK: '/sɪt/'

  @Prop({ required: false })
  stress_pattern?: string; // Mẫu trọng âm: '01' (trọng âm ở âm tiết 2)

  @Prop({ required: false })
  word_with_stress?: string; // Từ với dấu trọng âm: 'inˈteresting'

  // ==========================================================================
  // EN: Audio & Options / VI: Audio & Lựa chọn
  // ==========================================================================
  @Prop({ required: false })
  audio_id?: string; // ID audio mẫu

  @Prop({ required: false })
  audio_type?: string; // Loại audio

  @Prop({ type: [String], default: [] })
  options: string[]; // Các lựa chọn (cho dạng nghe-chọn)

  @Prop({ required: false })
  correct_answer?: string; // Đáp án đúng

  @Prop({ type: Object, default: null })
  minimal_pair: MinimalPairData | null; // Cặp từ gần giống

  // ==========================================================================
  // EN: Taxonomy / VI: Phân loại
  // ==========================================================================
  @Prop({ required: false, index: true })
  lexical_item_id?: string; // Link to vocabulary

  @Prop({ required: false, index: true })
  phonetics_knowledge_id?: string; // Link to phonetics_knowledge

  @Prop({ required: false, index: true })
  context_id?: string; // Link to practice_contexts

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Rubric / VI: Rubric
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  rubric: PronunciationRubric;

  // ==========================================================================
  // EN: Target sentence / VI: Câu mục tiêu
  // ==========================================================================
  @Prop({ required: false })
  target_sentence?: string; // Câu mẫu cần đọc

  @Prop({ required: false })
  target_sentence_vi?: string; // Bản dịch tiếng Việt

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  @Prop({ default: 0 })
  total_attempts: number; // Tổng lượt làm

  @Prop({ default: 0 })
  avg_score: number; // Điểm trung bình

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, PUBLISHED, ARCHIVED

  @Prop({ required: false })
  creator_id?: string; // Người tạo

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PronunciationExerciseSchema = SchemaFactory.createForClass(PronunciationExercise);
PronunciationExerciseSchema.plugin(softDeletePlugin);

// Indexes
PronunciationExerciseSchema.index({ exercise_type: 1, status: 1 });
PronunciationExerciseSchema.index({ phonetics_knowledge_id: 1, status: 1 });
PronunciationExerciseSchema.index({ context_id: 1, status: 1 });
PronunciationExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
PronunciationExerciseSchema.index({ lexical_item_id: 1 });
