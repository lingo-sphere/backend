/**
 * @file phonetics-knowledge.schema.ts
 * =============================================================================
 * SCHEMA: KIẾN THỨC PHÁT ÂM (Phonetics Knowledge / Taxonomy)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores phonetics knowledge taxonomy - hierarchical structure of phonemes, IPA symbols,
 *   stress patterns, and pronunciation rules. Used to classify pronunciation exercises
 *   and track user's pronunciation weaknesses.
 *
 * VIETNAMESE:
 *   Lưu taxonomy kiến thức phát âm - cấu trúc phân cấp của âm vị, ký hiệu IPA,
 *   mẫu trọng âm, và quy tắc phát âm. Dùng để phân loại bài tập phát âm
 *   và theo dõi điểm yếu phát âm của user.
 *
 * EXAMPLE / VÍ DỤ:
 *   {
 *     code: "VOWEL_SHORT_I",
 *     name_en: "Short /ɪ/ Sound",
 *     name_vi: "Âm /ɪ/ ngắn",
 *     category: "VOWEL_SYMBOLS",
 *     ipa_symbol: "/ɪ/",
 *     examples: [{ word: "sit", ipa: "/sɪt/", meaning_vi: "ngồi" }],
 *     cefr_level: "A1"
 *   }
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - pronunciation_exercises (qua phonetics_knowledge_id) - bài tập phát âm
 *   - practice_questions (qua phonetics_knowledge_id) - câu hỏi phát âm
 *   - spaced_repetition_schedule (qua phonetics_knowledge_id) - lịch ôn tập
 *
 * USAGE / CÁCH SỬ DỤNG:
 *   - Filter pronunciation exercises by phonetics_knowledge_id
 *   - Track which phonemes user is weak at
 *   - Generate personalized pronunciation practice
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PhoneticsCategory } from '../../common/enums';

export type PhoneticsKnowledgeDocument = PhoneticsKnowledge & Document;
export type PhoneticsKnowledgeModel = SoftDeleteModel<PhoneticsKnowledgeDocument>;

@Schema({ collection: 'phonetics_knowledge', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PhoneticsKnowledge {
  // ==========================================================================
  // EN: Identification / VI: Thông tin định danh
  // ==========================================================================
  @Prop({ required: true, unique: true, index: true })
  code: string; // Mã duy nhất: "VOWEL_SHORT_I"

  @Prop({ required: true })
  name_en: string; // Tên tiếng Anh: "Short /ɪ/ Sound"

  @Prop({ required: false })
  name_vi?: string; // Tên tiếng Việt: "Âm /ɪ/ ngắn"

  // ==========================================================================
  // EN: Category / VI: Phân loại
  // ==========================================================================
  @Prop({ required: true, enum: PhoneticsCategory, index: true })
  category: string; // VOWEL_SYMBOLS, CONSONANT_SYMBOLS, STRESS_PATTERNS, MINIMAL_PAIRS, etc.

  @Prop({ required: false })
  sub_category?: string; // Sub-category: "SHORT_VOWELS", "LONG_VOWELS"

  // ==========================================================================
  // EN: Hierarchy / VI: Phân cấp
  // ==========================================================================
  @Prop({ index: true })
  parent_id?: string; // ID của phonetics cha (null = root)

  @Prop({ required: false })
  parent_code?: string; // Mã của phonetics cha

  @Prop({ default: 0 })
  level: number; // Cấp độ (0 = root, 1 = child, 2 = grandchild)

  // Computed path - auto-generated từ parent hierarchy
  @Prop({ type: [String], default: [] })
  path: string[]; // VD: ["Vowels", "Short Vowels", "/ɪ/"]

  @Prop({ required: true })
  path_string: string; // VD: "Vowels > Short Vowels > /ɪ/"

  // ==========================================================================
  // EN: Description / VI: Mô tả
  // ==========================================================================
  @Prop({ required: false })
  description?: string; // Mô tả tiếng Anh

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  // ==========================================================================
  // EN: IPA Symbol / VI: Ký hiệu IPA
  // ==========================================================================
  @Prop({ required: false })
  ipa_symbol?: string; // IPA US: "/ɪ/"

  @Prop({ required: false })
  ipa_symbol_uk?: string; // IPA UK: "/ɪ/"

  @Prop({ required: false })
  phoneme_type?: string; // Loại: "VOWEL", "CONSONANT", "DIPHTHONG"

  // ==========================================================================
  // EN: Examples / VI: Ví dụ
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  examples: Array<{
    word: string; // VD: "sit"
    ipa: string; // VD: "/sɪt/"
    meaning_vi?: string; // VD: "ngồi"
  }>;

  // ==========================================================================
  // EN: Minimal Pairs / VI: Cặp từ gần giống
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  minimal_pairs: Array<{
    word_a: string; // VD: "sit"
    word_b: string; // VD: "seat"
    ipa_a: string; // VD: "/sɪt/"
    ipa_b: string; // VD: "/siːt/"
    contrast_with: string; // VD: "/ɪ/ vs /iː/"
  }>;

  // ==========================================================================
  // EN: Common Mistakes / VI: Lỗi thường gặp
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  common_mistakes: Array<{
    wrong: string; // Sai: "ship" đọc thành "/ʃiːp/"
    correct: string; // Đúng: "/ʃɪp/"
    explanation: string; // Giải thích
    learner_nationality?: string; // Học sinh quốc gia nào hay mắc lỗi này
  }>;

  // ==========================================================================
  // EN: Spelling Patterns / VI: Mẫu chính tả
  // ==========================================================================
  @Prop({ type: [String], default: [] })
  spelling_patterns: string[]; // VD: ["i", "y"] (các mẫu chính tả cho âm /ɪ/)

  // ==========================================================================
  // EN: Stress & Linking / VI: Trọng âm & Liên kết
  // ==========================================================================
  @Prop({ required: false })
  stress_type?: string; // Loại trọng âm: "STRESSED", "UNSTRESSED", "SECONDARY"

  @Prop({ required: false })
  stress_example?: string; // VD: "'difficult" (trọng âm ở âm tiết 1)

  @Prop({ required: false })
  linking_rule?: string; // Quy tắc liên kết: "Consonant + Vowel linking"

  @Prop({ required: false })
  linking_example?: string; // VD: "turn on" → /tɜːn ɒn/

  // ==========================================================================
  // EN: CEFR Level / VI: Cấp độ CEFR
  // ==========================================================================
  @Prop({ required: false })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Usage / VI: Mức độ sử dụng
  // ==========================================================================
  @Prop({ default: 0 })
  usage_count: number; // Số lần được sử dụng trong bài tập

  // ==========================================================================
  // EN: Status / VI: Trạng thái
  // ==========================================================================
  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string; // ACTIVE, INACTIVE

  // ==========================================================================
  // EN: Soft delete / VI: Xóa mềm
  // ==========================================================================
  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PhoneticsKnowledgeSchema = SchemaFactory.createForClass(PhoneticsKnowledge);
PhoneticsKnowledgeSchema.plugin(softDeletePlugin);

// Indexes
PhoneticsKnowledgeSchema.index({ category: 1, sub_category: 1 });
PhoneticsKnowledgeSchema.index({ parent_code: 1 });
PhoneticsKnowledgeSchema.index({ path: 1 });
PhoneticsKnowledgeSchema.index({ ipa_symbol: 1 });
