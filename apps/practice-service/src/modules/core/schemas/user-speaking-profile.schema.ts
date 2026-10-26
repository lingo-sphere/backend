/**
 * @file user-speaking-profile.schema.ts
 * =============================================================================
 * SCHEMA: HỒ SƠ NĂNG LỰC NÓI CỦA NGƯỜI DÙNG (User Speaking Profile)
 * =============================================================================
 *
 * ENGLISH:
 *   Materialized profile tracking a user's speaking skills over time.
 *   Contains 6-axis skill radar (Pronunciation, Fluency, Grammar, Vocabulary,
 *   Task Achievement, Naturalness), chronic weaknesses (recurring phoneme/grammar errors),
 *   and performance by exercise type (Read Aloud, Describe Picture, Short Dialogue).
 *
 * VIETNAMESE:
 *   Hồ sơ tổng hợp theo dõi năng lực Speaking của người học theo thời gian.
 *   Chứa biểu đồ Radar 6 cạnh, theo dõi các lỗi cố hữu lặp lại (âm vị / ngữ pháp),
 *   và thống kê theo từng dạng bài tập nói.
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserSpeakingProfileDocument = UserSpeakingProfile & Document;
export type UserSpeakingProfileModel = SoftDeleteModel<UserSpeakingProfileDocument>;

// Radar 6 kỹ năng cốt lõi (0 - 100)
export interface SpeakingSkillRadar {
  pronunciation: number;
  fluency: number;
  grammar: number;
  vocabulary: number;
  task_achievement: number;
  naturalness: number;
}

// Thống kê lỗi âm vị lặp lại (Chronic Phoneme Error)
export interface ChronicPhonemeError {
  expected_phoneme: string;         // VD: "/θ/"
  actual_phoneme: string;           // VD: "/t/"
  frequency: number;                // Số lần mắc lỗi
  last_occurred_at: Date;
}

// Thống kê lỗi ngữ pháp lặp lại
export interface ChronicGrammarError {
  error_category: string;           // VD: "SUBJECT_VERB_AGREEMENT", "TENSE"
  frequency: number;
}

// Thống kê theo dạng bài

// Thống kê theo ngữ cảnh giao tiếp (Context Performance)
export interface SpeakingContextPerformance {
  context_id: string;
  context_name?: string;
  attempts: number;
  avg_score: number;
  last_practiced_at?: Date;
}

// Thống kê theo ngữ pháp mục tiêu (Target Grammar Performance)
export interface SpeakingGrammarTargetPerformance {
  grammar_id: string;
  grammar_name?: string;
  attempts: number;
  avg_score: number;
  last_practiced_at?: Date;
}
export interface ExerciseTypePerformance {
  attempts: number;
  avg_score: number;
  last_attempt_at?: Date;
}

// Lịch sử biến động năng lực âm vị (Gần nhất 10 events)
export interface PhonemeRecentEvent {
  date: Date;
  source: 'IPA_LISTEN' | 'IPA_MINIMAL_PAIR' | 'IPA_RECOGNIZE' | 'IPA_RECORD' | 'SPEAKING';
  result: 'CORRECT' | 'INCORRECT';
  delta: number;          // Biến thiên điểm: +4, -5
  context_word?: string;  // Từ trong câu: "think"
}

// Chi tiết năng lực của từng âm vị IPA
export interface PhonemeSkillItem {
  phoneme: string;                 // VD: "/θ/"
  mastery_score: number;           // 0 - 100
  perception_score: number;        // Điểm nghe (Listen / Minimal Pair)
  recognition_score: number;       // Điểm nhận diện mặt chữ (Word -> IPA)
  production_score: number;        // Điểm thu âm bài tập (Record Word)
  speaking_score: number;          // Điểm trong bài Speaking tự do
  status: 'NOT_STARTED' | 'CRITICAL' | 'WEAK' | 'DEVELOPING' | 'STRONG' | 'MASTERED';
  top_substitution?: string;       // Hay nhầm thành: "/t/"
  speaking_error_count: number;
  speaking_success_count: number;
  last_practiced_at?: Date;
  recent_events: PhonemeRecentEvent[]; // Giới hạn 10 sự kiện gần nhất
  evidence_stats?: Record<string, any>; // Lưu vết bằng chứng tích lũy (PhonemeEvidenceStats)
}

@Schema({
  collection: 'user_speaking_profiles',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserSpeakingProfile {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  // Tổng quan hoạt động
  @Prop({ default: 0 })
  total_practice_sessions: number;

  @Prop({ default: 0 })
  total_speaking_seconds: number;

  @Prop({ default: 0 })
  overall_speaking_score: number;   // Điểm trung bình tổng thể (0 - 100)

  // Radar 6 kỹ năng
  @Prop({
    type: Object,
    default: {
      pronunciation: 0,
      fluency: 0,
      grammar: 0,
      vocabulary: 0,
      task_achievement: 0,
      naturalness: 0,
    },
  })
  radar_skills: SpeakingSkillRadar;

  // Thống kê theo từng dạng bài
  @Prop({
    type: Object,
    default: {},
  })
  exercise_type_stats: Record<string, ExerciseTypePerformance>;

  // Thống kê theo ngữ cảnh
  @Prop({
    type: Object,
    default: {},
  })
  context_stats: Record<string, SpeakingContextPerformance>;

  // Thống kê theo ngữ pháp mục tiêu
  @Prop({
    type: Object,
    default: {},
  })
  grammar_target_stats: Record<string, SpeakingGrammarTargetPerformance>;



  // Hồ sơ năng lực 44 âm vị IPA
  @Prop({
    type: Object,
    default: {},
  })
  phoneme_skills: Record<string, PhonemeSkillItem>;

  // Điểm yếu cố hữu (Chronic Weaknesses)
  @Prop({
    type: Object,
    default: {
      top_phoneme_errors: [],
      top_grammar_errors: [],
      average_wpm: 0,
      is_frequent_pauser: false,
    },
  })
  chronic_weaknesses: {
    top_phoneme_errors: ChronicPhonemeError[];
    top_grammar_errors: ChronicGrammarError[];
    average_wpm: number;
    is_frequent_pauser: boolean;
  };

  // Đánh giá sư phạm & Định hướng học tập từ AI
  @Prop({
    type: Object,
    default: {
      strongest_area: 'Chưa đủ dữ liệu',
      weakest_area: 'Chưa đủ dữ liệu',
      recommended_focus_vi: 'Hãy bắt đầu làm các bài tập Read Aloud hoặc Short Dialogue',
    },
  })
  insights: {
    strongest_area: string;
    weakest_area: string;
    recommended_focus_vi: string;
  };

  // Best Sample Showcase (Đồng bộ link audio bài nộp xuất sắc nhất trên R2)
  @Prop({ required: false })
  best_sample_audio_url?: string;

  @Prop({ required: false, default: 0 })
  best_sample_score?: number;

  @Prop({ required: false })
  best_sample_exercise_title?: string;

  @Prop({ default: () => new Date() })
  last_calculated_at: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserSpeakingProfileSchema = SchemaFactory.createForClass(UserSpeakingProfile);
UserSpeakingProfileSchema.plugin(softDeletePlugin);

// Indexes
UserSpeakingProfileSchema.index({ overall_speaking_score: -1 });
UserSpeakingProfileSchema.index({ 'radar_skills.pronunciation': 1 });
UserSpeakingProfileSchema.index({ 'chronic_weaknesses.top_phoneme_errors.expected_phoneme': 1 });
