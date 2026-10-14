/**
 * @file practice.enums.ts
 * =============================================================================
 * ENUMS - CORE PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Core enums for practice service. QuestionType is shared across all domains.
 *   SpeakingExerciseType and WritingExerciseType are domain-specific.
 *
 * VIETNAMESE:
 *   Enum cốt lõi cho practice service. QuestionType dùng chung.
 *   SpeakingExerciseType và WritingExerciseType là đặc thù domain.
 *
 * NOTE:
 *   - SPEAKING và WRITING KHÔNG phải Question Type
 *   - Chúng là Exercise/Task types riêng
 *   - QuestionType CHỈ dùng cho: Grammar, Vocabulary, Reading, Listening
 *
 * =============================================================================
 */

/**
 * Question Types - Dùng CHUNG cho Grammar, Vocabulary, Reading, Listening
 * KHÔNG dùng cho Speaking/Writing (chúng là Task, không phải Question)
 */
export enum QuestionType {
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',  // Chọn 1 đáp án đúng
  TRUE_FALSE = 'TRUE_FALSE',              // Đúng/Sai
  FILL_BLANK = 'FILL_BLANK',            // Điền vào chỗ trống
  MATCHING = 'MATCHING',                 // Nối cột
  ORDERING = 'ORDERING',                  // Sắp xếp thứ tự
  SHORT_ANSWER = 'SHORT_ANSWER',         // Trả lời ngắn
}

/**
 * Practice Domains - 5 domains chính
 * VOCABULARY và PRONUNCIATION KHÔNG phải Practice Domain
 * Chúng là Knowledge targets (dùng trong grammar_knowledge, vocabulary_ids)
 */
export enum PracticeDomain {
  GRAMMAR = 'GRAMMAR',         // Ngữ pháp
  VOCABULARY = 'VOCABULARY',    // Từ vựng (Knowledge target)
  READING = 'READING',          // Đọc hiểu
  LISTENING = 'LISTENING',      // Nghe hiểu
  SPEAKING = 'SPEAKING',        // Nói (Task)
  WRITING = 'WRITING',          // Viết (Task)
}

/**
 * Practice Modes - Chế độ luyện tập
 */
export enum PracticeMode {
  RANDOM = 'RANDOM',              // Ngẫu nhiên
  CONTEXT = 'CONTEXT',            // Theo ngữ cảnh
  MISTAKE_REVIEW = 'MISTAKE_REVIEW',  // Ôn lại lỗi sai
  PATH = 'PATH',                  // Theo lộ trình
  COURSE = 'COURSE',              // Theo khóa học
}

/**
 * Session Status - Trạng thái phiên làm bài
 */
export enum SessionStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  ABANDONED = 'ABANDONED',
}

/**
 * Speaking Exercise Types - Duy nhất cho Speaking
 * KHÔNG phải QuestionType - Speaking là Task, không phải Question
 */
export enum SpeakingExerciseType {
  READ_ALOUD = 'READ_ALOUD',              // Đọc to
  REPEAT_AFTER_AUDIO = 'REPEAT_AFTER_AUDIO',  // Nghe và nhắc lại
  SHADOW_SPEAKING = 'SHADOW_SPEAKING',    // Shadow speaking
  DESCRIBE_PICTURE = 'DESCRIBE_PICTURE',    // Mô tả tranh
  ANSWER_QUESTION = 'ANSWER_QUESTION',      // Trả lời câu hỏi
  SHORT_DIALOGUE = 'SHORT_DIALOGUE',        // Hội thoại ngắn theo chủ đề / Role-play
  PERSONAL_RESPONSE = 'PERSONAL_RESPONSE',  // Phản hồi cá nhân
  ROLE_PLAY = 'ROLE_PLAY',                  // Đóng vai
  SITUATION_RESPONSE = 'SITUATION_RESPONSE',  // Phản hồi tình huống
  STORY_RETELLING = 'STORY_RETELLING',      // Kể lại câu chuyện
  SUMMARIZE = 'SUMMARIZE',                 // Tóm tắt
  OPINION_RESPONSE = 'OPINION_RESPONSE',     // Trình bày ý kiến
  DISCUSSION = 'DISCUSSION',                 // Thảo luận
}

/**
 * Difficulty Levels - Mức độ khó chung cho các bài tập
 */
export enum DifficultyLevel {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
}

/**
 * Writing Exercise Types - Duy nhất cho Writing
 * KHÔNG phải QuestionType - Writing là Task, không phải Question
 */
export enum WritingExerciseType {
  WORD_REORDERING = 'WORD_REORDERING',      // Sắp xếp từ
  SENTENCE_COMPLETION = 'SENTENCE_COMPLETION',  // Hoàn thành câu
  SENTENCE_REWRITING = 'SENTENCE_REWRITING',    // Viết lại câu
  SENTENCE_TRANSFORMATION = 'SENTENCE_TRANSFORMATION',  // Biến đổi câu
  PARAGRAPH_COMPLETION = 'PARAGRAPH_COMPLETION',  // Hoàn thành đoạn văn
  PARAGRAPH_WRITING = 'PARAGRAPH_WRITING',    // Viết đoạn văn
  DESCRIBE_PICTURE = 'DESCRIBE_PICTURE',      // Mô tả tranh
  WRITE_MESSAGE = 'WRITE_MESSAGE',            // Viết tin nhắn
  WRITE_EMAIL = 'WRITE_EMAIL',              // Viết email
  WRITE_REVIEW = 'WRITE_REVIEW',            // Viết đánh giá
  WRITE_STORY = 'WRITE_STORY',              // Viết truyện
  SUMMARIZE_TEXT = 'SUMMARIZE_TEXT',        // Tóm tắt văn bản
  EXPRESS_OPINION = 'EXPRESS_OPINION',      // Trình bày ý kiến
  GUIDED_WRITING = 'GUIDED_WRITING',        // Viết có hướng dẫn
}

/**
 * Writing Level - Cấp độ bài viết
 */
export enum WritingLevel {
  BEGINNER = 'BEGINNER',
  ELEMENTARY = 'ELEMENTARY',
  INTERMEDIATE = 'INTERMEDIATE',
  UPPER_INTERMEDIATE = 'UPPER_INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}
