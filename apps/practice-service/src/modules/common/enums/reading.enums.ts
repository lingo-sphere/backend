/**
 * @file reading.enums.ts
 * =============================================================================
 * ENUMS - READING EXERCISE TYPES
 * =============================================================================
 *
 * ENGLISH:
 *   Exercise types specific to Reading comprehension.
 *   Question types are unified in practice.enums.ts (QuestionType enum).
 *
 * VIETNAMESE:
 *   Các loại bài tập đặc thù cho đọc hiểu.
 *   Question types được thống nhất trong practice.enums.ts (QuestionType enum).
 *
 * NOTE:
 *   - ReadingQuestionType ĐÃ ĐƯỢC THAY THẾ bởi QuestionType
 *   - ReadingExerciseType vẫn giữ riêng vì là domain-specific
 *
 * =============================================================================
 */

/**
 * Reading Exercise Types - Đặc thù cho Reading
 * Dùng làm exercise_type trong PracticeItem (domain = 'READING')
 */
export enum ReadingExerciseType {
  // Comprehension - Đọc hiểu
  MAIN_IDEA = 'MAIN_IDEA',              // Ý chính
  PURPOSE = 'PURPOSE',                  // Mục đích đoạn văn
  DETAIL_INFORMATION = 'DETAIL_INFORMATION',  // Thông tin chi tiết
  SPECIFIC_INFORMATION = 'SPECIFIC_INFORMATION',  // Thông tin cụ thể
  SUMMARY = 'SUMMARY',                  // Tóm tắt
  TITLE_SELECTION = 'TITLE_SELECTION',  // Chọn tiêu đề

  // Inference - Suy luận
  INFERENCE = 'INFERENCE',             // Suy luận
  IMPLIED_INFORMATION = 'IMPLIED_INFORMATION',  // Thông tin ngụy ý

  // Reference - Tham chiếu
  REFERENCE = 'REFERENCE',             // Tham chiếu
  VOCABULARY_IN_CONTEXT = 'VOCABULARY_IN_CONTEXT',  // Từ vựng trong ngữ cảnh
  PARAPHRASE = 'PARAPHRASE',           // Diễn giải lại

  // Attitude/Tone - Thái độ/Tone
  AUTHOR_ATTITUDE = 'AUTHOR_ATTITUDE',  // Thái độ tác giả

  // Structure - Cấu trúc
  CAUSE_AND_EFFECT = 'CAUSE_AND_EFFECT',  // Nguyên nhân và kết quả
  SENTENCE_INSERTION = 'SENTENCE_INSERTION',  // Chèn câu
  SENTENCE_COMPLETION = 'SENTENCE_COMPLETION',  // Hoàn thành câu
  SENTENCE_ORDERING = 'SENTENCE_ORDERING',  // Sắp xếp câu
  PARAGRAPH_ORDERING = 'PARAGRAPH_ORDERING',  // Sắp xếp đoạn văn
  TEXT_COMPLETION = 'TEXT_COMPLETION',  // Hoàn thành văn bản

  // Matching/True-False
  TRUE_FALSE_NOT_GIVEN = 'TRUE_FALSE_NOT_GIVEN',  // Đúng/Sai/Không có
  MATCHING_INFORMATION = 'MATCHING_INFORMATION',  // Nối thông tin
  MATCHING_HEADINGS = 'MATCHING_HEADINGS',  // Nối tiêu đề
  MATCHING_PEOPLE = 'MATCHING_PEOPLE',    // Nối người
}

// NOTE: ReadingQuestionType đã được xóa vì trùng với QuestionType
// Sử dụng QuestionType từ practice.enums.ts cho question_type field
