/**
 * @file practice-item.schema.ts
 * =============================================================================
 * SCHEMA: PRACTICE ITEM (ĐƠN VỊ LUYỆN TẬP)
 * =============================================================================
 *
 * ENGLISH:
 *   Unified practice item for Grammar, Vocabulary, Reading, and Listening.
 *   This replaces BOTH PracticeQuestion AND ReadingQuestion.
 *   Contains question_text, options, correct_answer in a generic format.
 *
 * VIETNAMESE:
 *   Schema thống nhất cho đơn vị luyện tập Grammar, Vocabulary, Reading, Listening.
 *   Thay thế PracticeQuestion VÀ ReadingQuestion.
 *   Chứa question_text, options, correct_answer theo format chung.
 *
 * WHAT THIS REPLACES:
 *   - practice_questions (Grammar, Vocabulary standalone)
 *   - reading_questions (Reading comprehension)
 *
 * WHAT THIS IS NOT:
 *   - Speaking exercises (use SpeakingExercise)
 *   - Writing exercises (use WritingExercise)
 *
 * EXAMPLE / VÍ DỤ:
 *   // Grammar Item
 *   { domain: "GRAMMAR", question_text: "She ___ to school.", correct_answer: "goes" }
 *
 *   // Reading Item (linked to ReadingPassage)
 *   { domain: "READING", passage_id: "xxx", question_text: "What is the main idea?" }
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_contexts (qua context_id) - ngữ cảnh
 *   - grammar_knowledge (qua grammar_knowledge_id) - ngữ pháp
 *   - reading_passages (qua passage_id) - bài đọc (READING domain)
 *   - listening_exercises (qua listening_exercise_id) - bài nghe (LISTENING domain)
 *   - practice_attempts (qua question_id) - kết quả trả lời
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { QuestionType } from '../../common/enums';

export type PracticeItemDocument = PracticeItem & Document;
export type PracticeItemModel = SoftDeleteModel<PracticeItemDocument>;

// Option cho multiple choice
export interface PracticeOption {
  key: string;      // "A", "B", "C", "D"
  text: string;     // Nội dung option
  is_correct: boolean;  // Có phải đáp án đúng không
}

// Matching pair cho dạng nối
export interface MatchingPair {
  left: string;    // "A. Success"
  right: string;    // "1. Successful"
}

// Target Vocabulary Reference cho các bài tập từ vựng, cụm từ, ngữ pháp
export interface TargetVocabularyRef {
  vocabulary_id: string;      // ID từ vựng bên vocabulary-service (vocabularies collection)
  word: string;               // Từ/cụm từ hiển thị (VD: "bank", "depend on", "in terms of")
  meaning_order?: number;     // Thứ tự nghĩa cụ thể đang kiểm tra (VD: 1, 2)
  meaning_vi: string;         // Nghĩa tiếng Việt CHÍNH XÁC trong ngữ cảnh này
  pos?: string;               // Từ loại (noun, verb, adjective, phrase...)
  ipa?: string;              // Phiên âm IPA
  us_audio?: string;          // Đường dẫn audio US nếu có
}

// Question data - format chung cho tất cả question types
export interface QuestionData {
  // MCQ, TRUE_FALSE, MATCHING
  options?: PracticeOption[];

  // FILL_BLANK, SHORT_ANSWER, ORDERING
  correct_answer?: string;
  alternative_answers?: string[];  // Các đáp án thay thế được chấp nhận

  // MATCHING
  matching_pairs?: MatchingPair[];

  // ORDERING
  ordering_items?: string[];       // Các mục cần sắp xếp
  correct_order?: number[];        // Thứ tự đúng (index)

  // Giải thích đáp án (dùng chung)
  explanation?: string;
  explanation_vi?: string;
}

@Schema({
  collection: 'practice_items',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class PracticeItem {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Domain / VI: Domain
  // ==========================================================================
  // GRAMMAR, VOCABULARY, READING, LISTENING
  // KHÔNG phải: SPEAKING, WRITING (chúng là Task, không phải Item)
  @Prop({ required: true, index: true })
  domain: string;

  // ==========================================================================
  // EN: Question Type / VI: Loại câu hỏi
  // ==========================================================================
  // MULTIPLE_CHOICE, TRUE_FALSE, FILL_BLANK, MATCHING, ORDERING, SHORT_ANSWER
  @Prop({ required: true, enum: QuestionType })
  question_type: string;

  // ==========================================================================
  // EN: Exercise Type / VI: Loại bài tập
  // ==========================================================================
  // Grammar: TENSES, CONDITIONALS, PASSIVE_VOICE, MODAL_VERBS...
  // Vocabulary: SYNONYMS, ANTONYMS, COLLOCATIONS, WORD_FORMATION...
  // Reading: MAIN_IDEA, INFERENCE, DETAIL_INFORMATION...
  // Listening: LISTEN_FOR_DETAIL, DICTATION, TRANSCRIPTION...
  @Prop({ required: true, index: true })
  exercise_type: string;

  // ==========================================================================
  // EN: Content / VI: Nội dung câu hỏi
  // ==========================================================================
  @Prop({ required: true })
  question_text_en: string;  // Câu hỏi tiếng Anh

  @Prop({ required: false })
  question_text_vi?: string;  // Câu hỏi tiếng Việt

  @Prop({ required: false })
  instruction_en?: string;  // Hướng dẫn tiếng Anh

  @Prop({ required: false })
  instruction_vi?: string;  // Hướng dẫn tiếng Việt

  // ==========================================================================
  // EN: Question Data / VI: Dữ liệu câu hỏi
  // ==========================================================================
  @Prop({ type: Object, default: {} })
  question_data: QuestionData;

  // ==========================================================================
  // EN: References / VI: Liên kết
  // ==========================================================================
  // Context - ngữ cảnh học liệu (VD: RESTAURANT_ORDERING)
  @Prop({ required: false, index: true })
  context_id?: string;

  // Grammar - kiến thức ngữ pháp (VD: TENSES_PRESENT_SIMPLE)
  @Prop({ required: false, index: true })
  grammar_knowledge_id?: string;

  // ==========================================================================
  // EN: Reading-specific / VI: Đặc thù Reading
  // ==========================================================================
  // Link đến ReadingPassage (CHỈ khi domain = READING)
  @Prop({ required: false, index: true })
  passage_id?: string;

  // Vị trí trong passage (CHỈ khi domain = READING)
  @Prop({ required: false })
  question_number?: number;  // Số thứ tự trong bài

  @Prop({ required: false })
  line_start?: number;  // Dòng bắt đầu

  @Prop({ required: false })
  line_end?: number;  // Dòng kết thúc

  @Prop({ required: false })
  paragraph_index?: number;  // Chỉ số đoạn văn

  // ==========================================================================
  // EN: Listening-specific / VI: Đặc thù Listening
  // ==========================================================================
  // Link đến ListeningExercise (CHỈ khi domain = LISTENING)
  @Prop({ required: false, index: true })
  listening_exercise_id?: string;

  // ==========================================================================
  // EN: Classification / VI: Phân loại
  // ==========================================================================
  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string;  // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1', index: true })
  cefr_level?: string;  // A1, A2, B1, B2, C1, C2

  // Target vocabulary IDs (cho Vocabulary domain)
  @Prop({ type: [String], default: [] })
  vocabulary_ids: string[];

  // Target vocabulary chi tiết kèm nghĩa chính xác theo ngữ cảnh
  @Prop({ type: [Object], default: [] })
  target_vocabularies: TargetVocabularyRef[];

  // ==========================================================================
  // EN: Media / VI: Media
  // ==========================================================================
  @Prop({ required: false })
  media_id?: string;  // Image/Audio file ID

  // ==========================================================================
  // EN: Statistics / VI: Thống kê
  // ==========================================================================
  // Nên aggregate từ PracticeAttempt, nhưng denormalize để query nhanh
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  correct_count: number;

  @Prop({ default: 0 })
  avg_time_seconds: number;

  // ==========================================================================
  // EN: Metadata / VI: Metadata
  // ==========================================================================
  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string;  // DRAFT, PUBLISHED, ARCHIVED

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

export const PracticeItemSchema = SchemaFactory.createForClass(PracticeItem);
PracticeItemSchema.plugin(softDeletePlugin);

// ==========================================================================
// INDEXES - Dựa trên query patterns
// ==========================================================================

// Primary filter: domain + exercise_type + status
PracticeItemSchema.index({ domain: 1, exercise_type: 1, status: 1 });

// Context filter
PracticeItemSchema.index({ context_id: 1, status: 1 });

// Grammar filter
PracticeItemSchema.index({ grammar_knowledge_id: 1, status: 1 });

// Reading: passage_id (unique với question_number)
PracticeItemSchema.index({ passage_id: 1, question_number: 1 });

// Listening: exercise_id
PracticeItemSchema.index({ listening_exercise_id: 1, status: 1 });

// Difficulty & Level filter
PracticeItemSchema.index({ cefr_level: 1, difficulty_level: 1, status: 1 });

// Statistics (optional - for leaderboard/popular questions)
PracticeItemSchema.index({ total_attempts: -1 });
PracticeItemSchema.index({ correct_count: -1 });
