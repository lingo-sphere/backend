/**
 * @file grammar-knowledge.schema.ts
 * =============================================================================
 * SCHEMA: KIẾN THỨC NGỮ PHÁP (Grammar Knowledge / Taxonomy)
 * =============================================================================
 *
 * ENGLISH:
 *   Stores grammar knowledge taxonomy - hierarchical structure of grammar topics.
 *   Used to classify questions and track user's grammar weaknesses.
 *   Example hierarchy: Grammar > Tenses > Present Simple > Present Continuous.
 *
 * VIETNAMESE:
 *   Lưu taxonomy kiến thức ngữ pháp - cấu trúc phân cấp các chủ đề ngữ pháp.
 *   Dùng để phân loại câu hỏi và theo dõi điểm yếu ngữ pháp của user.
 *   Ví dụ hierarchy: Ngữ pháp > Thì > Hiện tại đơn > Hiện tại tiếp diễn.
 *
 * EXAMPLE / VÍ DỤ:
 *   {
 *     code: "TENSES_PRESENT_SIMPLE",
 *     name_en: "Present Simple Tense",
 *     name_vi: "Thì Hiện tại đơn",
 *     category: "TENSES",
 *     path: ["Grammar", "Tenses", "Present Simple"],
 *     structure_pattern: "S + V(s/es) + O",
 *     cefr_level: "A1"
 *   }
 *
 * LINKED TABLES / BẢNG LIÊN KẾT:
 *   - practice_questions (qua grammar_knowledge_id) - câu hỏi thuộc ngữ pháp này
 *   - user_practice_profile (qua grammar_weaknesses) - điểm yếu ngữ pháp của user
 *
 * USAGE / CÁCH SỬ DỤNG:
 *   - Filter questions by grammar_knowledge_id
 *   - Track which grammar topics user is weak at
 *   - Generate personalized practice based on grammar gaps
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { GrammarCategory } from '../../common/enums';

export type GrammarKnowledgeDocument = GrammarKnowledge & Document;
export type GrammarKnowledgeModel = SoftDeleteModel<GrammarKnowledgeDocument>;

@Schema({ collection: 'grammar_knowledge', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class GrammarKnowledge {
  @Prop({ default: 0 })
  revision: number;
  // ==========================================================================
  // EN: Identification / VI: Thông tin định danh
  // ==========================================================================
  @Prop({ required: true, unique: true, index: true })
  code: string; // Mã duy nhất: "TENSES_PRESENT_SIMPLE"

  @Prop({ required: true })
  name_en: string; // Tên tiếng Anh: "Present Simple Tense"

  @Prop({ required: false })
  name_vi?: string; // Tên tiếng Việt: "Thì Hiện tại đơn"

  // ==========================================================================
  // EN: Category / VI: Phân loại
  // ==========================================================================
  @Prop({ required: true, enum: GrammarCategory, index: true })
  category: string; // WORD_CLASSES, SENTENCE_STRUCTURE, TENSES, VERB_FORMS, MODAL_VERBS, CONDITIONALS, etc.

  // ==========================================================================
  // EN: Hierarchy / VI: Phân cấp
  // ==========================================================================
  @Prop({ index: true })
  parent_id?: string; // ID của grammar cha (null = root)

  @Prop({ required: false })
  parent_code?: string; // Mã của grammar cha: "TENSES"

  @Prop({ default: 0 })
  level: number; // Cấp độ (0 = root, 1 = child, 2 = grandchild)

  // Computed path - auto-generated từ parent hierarchy
  @Prop({ type: [String], default: [] })
  path: string[]; // VD: ["Grammar", "Tenses", "Present Simple"]

  @Prop({ required: true })
  path_string: string; // VD: "Grammar > Tenses > Present Simple"

  // ==========================================================================
  // EN: Description / VI: Mô tả
  // ==========================================================================
  @Prop({ required: false })
  description?: string; // Mô tả tiếng Anh

  @Prop({ required: false })
  description_vi?: string; // Mô tả tiếng Việt

  // ==========================================================================
  // EN: Grammar structure / VI: Cấu trúc ngữ pháp
  // ==========================================================================
  @Prop({ required: false })
  structure_pattern?: string; // VD: "S + V(s/es) + O" hoặc "If + S + V, S + will + V"

  // ==========================================================================
  // EN: Examples & Mistakes / VI: Ví dụ & Lỗi thường gặp
  // ==========================================================================
  @Prop({ type: [Object], default: [] })
  example_sentences: Array<{
    en: string; // VD: "She goes to school every day."
    vi?: string; // Bản dịch tiếng Việt
    is_correct: boolean; // Câu đúng hay sai
  }>;

  @Prop({ type: [Object], default: [] })
  common_mistakes: Array<{
    wrong: string; // Sai: "She go to school"
    correct: string; // Đúng: "She goes to school"
    explanation: string; // Giải thích: "Present Simple với third person cần thêm 's/es'"
  }>;

  // ==========================================================================
  // EN: CEFR Level / VI: Cấp độ CEFR
  // ==========================================================================
  @Prop({ required: false })
  cefr_level?: string; // A1, A2, B1, B2, C1, C2

  // ==========================================================================
  // EN: Usage / VI: Mức độ sử dụng
  // ==========================================================================
  @Prop({ default: 0 })
  usage_count: number; // Số lần được sử dụng trong câu hỏi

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

export const GrammarKnowledgeSchema = SchemaFactory.createForClass(GrammarKnowledge);
GrammarKnowledgeSchema.plugin(softDeletePlugin);

// Indexes
GrammarKnowledgeSchema.index({ category: 1, parent_id: 1 });
GrammarKnowledgeSchema.index({ parent_code: 1 });
GrammarKnowledgeSchema.index({ path: 1 });
GrammarKnowledgeSchema.index({ cefr_level: 1 });
