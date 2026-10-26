/**
 * @file speaking-exercise.schema.ts
 * =============================================================================
 * SCHEMA: BÀI TẬP NÓI (Speaking Exercise)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores speaking exercises where users record their voice. Types include:
 *   READ_ALOUD, REPEAT_AFTER_AUDIO, SHADOW_SPEAKING, DESCRIBE_PICTURE, ANSWER_QUESTION.
 *   AI evaluates pronunciation, fluency, grammar, vocabulary, and coherence.
 *
 * VIETNAMESE:
 *   Lưu trữ bài tập nói nơi user ghi âm giọng nói. Các loại gồm:
 *   READ_ALOUD, REPEAT_AFTER_AUDIO, SHADOW_SPEAKING, DESCRIBE_PICTURE, ANSWER_QUESTION.
 *   AI đánh giá phát âm, tính lưu loát, ngữ pháp, từ vựng, và liên kết.
 *
 * EXAMPLE / VÍ DỤ:
 *   Exercise: "Describe your daily routine" (DESCRIBE_PICTURE)
 *   User records 1-minute description
 *   AI scores: pronunciation=7.5, fluency=8.0, vocabulary=7.0
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - speaking_attempts (qua exercise_id) - lượt làm của user
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { SpeakingExerciseType } from '../../common/enums';

export type SpeakingExerciseDocument = SpeakingExercise & Document;
export type SpeakingExerciseModel = SoftDeleteModel<SpeakingExerciseDocument>;

// ============================================================================
// EN: Dialogue Turn & Scenario Interfaces / VI: Cấu trúc hội thoại theo chủ đề
// ============================================================================
export interface DialogueTurn {
  turn_id?: string;
  tts_voice?: string;
  tts_text_hash?: string;
  turn_number: number;
  speaker: 'AI' | 'USER';
  speaker_name: string;             // VD: "Receptionist", "Interviewer", "Customer"
  prompt_audio_id?: string;         // Audio mẫu lời thoại của Bot (hoặc TTS)
  text_en: string;                  // Nội dung câu thoại (của Bot) hoặc câu mẫu (của User)
  text_vi?: string;                 // Bản dịch nghĩa tiếng Việt
  user_guidance?: {                 // Hướng dẫn nếu là lượt của USER
    goal_vi: string;                // Nhiệm vụ cần phản hồi
    turn_goal_vi?: string;          // Nhiệm vụ cụ thể của lượt thoại (Goal-based source of truth)
    suggested_phrases?: string[];   // Cụm từ gợi ý
    expected_keywords?: string[];   // Từ khóa bắt buộc hoặc khuyến khích (supporting evidence)
  };
}

export interface DialogueScenario {
  setting: string;                  // Bối cảnh: "Grand Hotel Front Desk"
  setting_vi?: string;              // Bối cảnh tiếng Việt: "Quầy lễ tân khách sạn Grand"
  user_role: string;                // Vai trò học viên: "Hotel Guest"
  ai_role: string;                  // Vai trò AI: "Receptionist"
  overall_goals_vi?: string[];      // Danh sách mục tiêu giao tiếp cốt lõi toàn bài
  turns: DialogueTurn[];            // Danh sách các lượt thoại
}

// ============================================================================
// EN: Tiered Time Limit / VI: Phân cấp mốc thời gian theo độ khó thích ứng
// ============================================================================
export interface TieredTimeLimit {
  preparation_time_seconds: number; // Thời gian chuẩn bị (giây)
  response_time_seconds: number;    // Thời gian nói (giây)
  show_hints?: boolean;             // Có hiển thị gợi ý / transcript không
  max_record_attempts?: number;     // Số lần cho phép thu lại (EASY: 3, MEDIUM: 2, HARD: 1)
}

export interface SpeakingTimeConfiguration {
  easy?: TieredTimeLimit;
  medium?: TieredTimeLimit;
  hard?: TieredTimeLimit;
}

@Schema({ collection: 'speaking_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class SpeakingExercise {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Basic info / VI: Thông tin cơ bản
  // ==========================================================================
  @Prop({ required: true })
  title: string; // Tiêu đề bài tập

  @Prop({ required: false })
  title_vi?: string; // Tiêu đề tiếng Việt

  @Prop({ required: false })
  description?: string; // Mô tả

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  @Prop({ required: true, default: 'SPEAKING', index: true })
  domain: string; // Domain (SPEAKING)

  // ==========================================================================
  // EN: Exercise type / VI: Loại bài tập
  // ==========================================================================
  @Prop({ required: true, enum: SpeakingExerciseType, default: SpeakingExerciseType.READ_ALOUD, index: true })
  exercise_type: string; // READ_ALOUD, REPEAT_AFTER_AUDIO, SHADOW_SPEAKING, DESCRIBE_PICTURE, ANSWER_QUESTION, SHORT_DIALOGUE,...

  // ==========================================================================
  // EN: Content & Taxonomy / VI: Nội dung & Phân loại ngữ cảnh
  // ==========================================================================
  @Prop({ required: false, index: true })
  context_id?: string; // Link to practice_contexts

  @Prop({ type: [String], default: [] })
  context_path: string[]; // Cây phân cấp ngữ cảnh (VD: ["Food & Dining", "Restaurant", "Ordering"])

  @Prop({ required: false })
  prompt_text_en?: string; // Câu hỏi/nội dung tiếng Anh

  @Prop({ required: false })
  prompt_text_vi?: string; // Câu hỏi/nội dung tiếng Việt

  @Prop({ required: false })
  prompt_media_id?: string; // Hình ảnh/video prompt

  @Prop({ required: false })
  reference_media_id?: string; // Audio mẫu

  @Prop({ required: false })
  source_text?: string; // Văn bản nguồn (cho READ_ALOUD)

  @Prop({ required: false })
  source_text_vi?: string; // Bản dịch tiếng Việt

  // ==========================================================================
  // EN: Dialogue Scenario / VI: Kịch bản hội thoại ngắn theo chủ đề
  // ==========================================================================
  @Prop({ type: Object, default: null })
  dialogue_scenario?: DialogueScenario | null;

  // ==========================================================================
  // EN: Tiered Time Configuration / VI: Cấu hình thời gian theo độ khó thích ứng
  // ==========================================================================
  @Prop({ type: Object, default: null })
  tiered_time_limits?: SpeakingTimeConfiguration | null;

  // ==========================================================================
  // EN: Targets / VI: Mục tiêu
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[]; // Từ vựng cần sử dụng

  @Prop({ type: [String], default: [] })
  target_phonetics_knowledge_ids: string[]; // Kiến thức phát âm

  @Prop({ type: [String], default: [] })
  target_grammar_knowledge_ids: string[]; // Ngữ pháp cần thể hiện

  @Prop({ type: [String], default: [] })
  expected_keywords: string[]; // Từ khóa mong đợi

  @Prop({ type: [String], default: [] })
  expected_structure: string[]; // Cấu trúc mong đợi

  // ==========================================================================
  // EN: Rubric & Scoring / VI: Rubric & Chấm điểm
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  rubric: { pronunciation?: number; fluency?: number; vocabulary?: number; grammar?: number; coherence?: number; content?: number };

  @Prop({ default: 5 })
  max_score: number; // Điểm tối đa

  @Prop({ default: 30 })
  preparation_time_seconds: number; // Thời gian chuẩn bị (giây)

  @Prop({ default: 45 })
  response_time_seconds: number; // Thời gian trả lời (giây)

  // ==========================================================================
  // EN: Difficulty / VI: Độ khó
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  @Prop({ default: 5 })
  estimated_minutes?: number; // Thời gian ước tính (phút)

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

export const SpeakingExerciseSchema = SchemaFactory.createForClass(SpeakingExercise);
SpeakingExerciseSchema.plugin(softDeletePlugin);

// Indexes
SpeakingExerciseSchema.index({ exercise_type: 1, status: 1 });
SpeakingExerciseSchema.index({ context_id: 1, status: 1 });
SpeakingExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
