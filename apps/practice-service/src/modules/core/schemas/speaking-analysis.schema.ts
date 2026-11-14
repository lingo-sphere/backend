/**
 * @file speaking-analysis.schema.ts
 * =============================================================================
 * SCHEMA: ĐÁNH GIÁ CHUYÊN SÂU BÀI NÓI (Speaking AI Deep Analysis)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores deep, normalized AI analytics for a speaking attempt.
 *   Decoupled from specific AI models (Whisper, Gemini, GPT, GOPT).
 *   Analyzes 6 linguistic aspects: Pronunciation (phoneme-level), Fluency (WPM, pauses),
 *   Grammar, Vocabulary (CEFR distribution), Task Achievement, and Naturalness.
 *
 * VIETNAMESE:
 *   Lưu kết quả phân tích chuyên sâu chuẩn hóa của AI cho một lượt làm bài nói.
 *   Độc lập với model AI cụ thể.
 *   Phân tích 6 khía cạnh: Phát âm (chi tiết âm vị/IPA), Độ lưu loát (WPM, khoảng dừng),
 *   Ngữ pháp, Từ vựng (phân bố CEFR), Mức độ hoàn thành đề bài và Độ tự nhiên.
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type SpeakingAnalysisDocument = SpeakingAnalysis & Document;
export type SpeakingAnalysisModel = SoftDeleteModel<SpeakingAnalysisDocument>;

// ============================================================================
// 1. PRONUNCIATION INTERFACES
// ============================================================================
export interface PhonemeErrorItem {
  expected_phoneme: string;         // VD: "/θ/"
  actual_phoneme: string;           // VD: "/t/"
  error_type: 'SUBSTITUTION' | 'OMISSION' | 'INSERTION';
  word: string;                     // "think"
  position_in_word?: 'INITIAL' | 'MEDIAL' | 'FINAL';
}

export interface StressErrorItem {
  word: string;
  expected_pattern: string;         // "010"
  actual_pattern: string;           // "100"
}

export interface PronunciationDeepAnalysis {
  score: number;                    // 0 - 100
  word_accuracy_rate: number;       // % số từ đọc chuẩn
  phoneme_accuracy_rate: number;    // % số âm vị chuẩn
  phoneme_errors: PhonemeErrorItem[];
  stress_errors: StressErrorItem[];
  mispronounced_words: string[];
}

// ============================================================================
// 2. FLUENCY INTERFACES
// ============================================================================
export interface FluencyDeepAnalysis {
  score: number;                    // 0 - 100
  words_per_minute: number;         // WPM (Tốc độ nói)
  total_pauses_count: number;       // Tổng số lần ngắt nghỉ
  long_pauses_count: number;        // Số khoảng lặng chết > 2.0 giây
  average_pause_duration_ms: number;
  hesitation_filler_words: string[]; // ["um", "uh", "you know"]
  hesitation_count: number;
  repetition_count: number;
}

// ============================================================================
// 3. GRAMMAR INTERFACES
// ============================================================================
export interface GrammarErrorItem {
  error_category: 'TENSE' | 'SUBJECT_VERB_AGREEMENT' | 'ARTICLE' | 'PREPOSITION' | 'WORD_ORDER' | 'PLURAL_SINGULAR' | 'OTHER';
  original_phrase: string;          // "She don't know"
  corrected_phrase: string;         // "She doesn't know"
  rule_violated_vi: string;         // Giải thích quy tắc vi phạm
}

export interface GrammarDeepAnalysis {
  score: number;                    // 0 - 100
  total_grammatical_errors: number;
  error_breakdown: GrammarErrorItem[];
}

// ============================================================================
// 4. VOCABULARY INTERFACES
// ============================================================================
export interface VocabularyDeepAnalysis {
  error_breakdown?: any[];
  score: number;                    // 0 - 100
  type_token_ratio: number;         // Độ phong phú từ vựng (Unique words / Total words)
  cefr_distribution: {
    A1_A2_percent: number;
    B1_B2_percent: number;
    C1_C2_percent: number;
  };
  target_keywords_used: string[];
  advanced_words_used: string[];
}

// ============================================================================
// 5. TASK ACHIEVEMENT INTERFACES
// ============================================================================
export interface TaskAchievementDeepAnalysis {
  score: number;                    // 0 - 100
  completion_ratio: number;         // 0.0 - 1.0
  required_ideas_total: number;
  covered_ideas: string[];
  missing_ideas: string[];
}

// ============================================================================
// 6. NATURALNESS INTERFACES
// ============================================================================
export interface NaturalnessDeepAnalysis {
  score: number;                    // 0 - 100
  vietnamese_english_translatisms: Array<{
    phrase: string;                 // "open the air conditioner"
    natural_alternative: string;    // "turn on the air conditioner"
  }>;
  coherence_connectors_used: string[]; // ["Furthermore", "In addition"]
}

// ============================================================================
// MAIN SCHEMA
// ============================================================================
export interface ContextEvaluationItem {
  context_id?: string;
  context_name?: string;
  appropriateness_score: number;
  is_appropriate: boolean;
  feedback_vi: string;
}

export interface GrammarTargetEvaluationItem {
  grammar_id?: string;
  grammar_name?: string;
  is_applied: boolean;
  is_correct: boolean;
  evidence_sentence?: string;
  score: number;
  feedback_vi?: string;
}

export interface TurnEvaluationItem {
  turn_number: number;
  user_transcript?: string;
  pronunciation_score?: number;
  response_quality_score?: number;
  feedback?: string;
}

@Schema({
  collection: 'speaking_analyses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SpeakingAnalysis {
  @Prop({ type: Array, default: [] }) learning_issues?: any[];
  @Prop({ type: Array, default: [] }) azure_assessments?: any[];
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingAttempt', index: true, unique: true })
  attempt_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'SpeakingExercise', index: true })
  exercise_id: string;

  @Prop({ required: true, index: true })
  exercise_type: string;

  @Prop({ required: false, index: true })
  context_id?: string;

  @Prop({ required: false, default: 'MEDIUM' })
  difficulty_chosen: string;

  // --------------------------------------------------------------------------
  // Transcripts
  // --------------------------------------------------------------------------
  @Prop({ type: String, default: '' })
  transcript_clean: string;

  @Prop({ required: false })
  transcript_raw?: string;

  // --------------------------------------------------------------------------
  // Deep Analytics Components (6 Khía cạnh ngôn ngữ)
  // --------------------------------------------------------------------------
  @Prop({ type: Object, default: {} })
  pronunciation_analysis: PronunciationDeepAnalysis;

  @Prop({ type: Object, default: {} })
  fluency_analysis: FluencyDeepAnalysis;

  @Prop({ type: Object, default: {} })
  grammar_analysis: GrammarDeepAnalysis;

  @Prop({ type: Object, default: {} })
  vocabulary_analysis: VocabularyDeepAnalysis;

  @Prop({ type: Object, default: {} })
  task_achievement_analysis: TaskAchievementDeepAnalysis;

  @Prop({ type: Object, default: {} })
  naturalness_analysis: NaturalnessDeepAnalysis;

  // --------------------------------------------------------------------------
  // Pedagogical Feedback (Nhận xét sư phạm có định hướng)
  // --------------------------------------------------------------------------
  @Prop({
    type: Object,
    default: { strengths: [], priority_improvements: [], actionable_tips: [] },
  })
  pedagogical_feedback: {
    strengths: string[];
    priority_improvements: string[];
    actionable_tips: string[];
  };

  @Prop({ type: Object, required: false })
  context_evaluation?: ContextEvaluationItem;

  @Prop({ type: Array, required: false, default: [] })
  grammar_target_evaluation?: GrammarTargetEvaluationItem[];

  @Prop({ type: Array, required: false, default: [] })
  turn_evaluations?: TurnEvaluationItem[];

  @Prop({
    type: Object,
    default: {},
  })
  ai_metadata: {
    stt_engine?: string;
    evaluation_engine?: string;
    processing_time_ms?: number;
    model_version?: string;
  };

  @Prop({ type: Object, required: false })
  raw_model_response?: Record<string, unknown>;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const SpeakingAnalysisSchema = SchemaFactory.createForClass(SpeakingAnalysis);
SpeakingAnalysisSchema.plugin(softDeletePlugin);

// Indexes phục vụ báo cáo và lọc
SpeakingAnalysisSchema.index({ user_id: 1, created_at: -1 });
SpeakingAnalysisSchema.index({ user_id: 1, exercise_type: 1 });
SpeakingAnalysisSchema.index({ user_id: 1, context_id: 1 });
SpeakingAnalysisSchema.index({ 'pronunciation_analysis.phoneme_errors.expected_phoneme': 1 });
SpeakingAnalysisSchema.index({ 'grammar_analysis.error_breakdown.error_category': 1 });
