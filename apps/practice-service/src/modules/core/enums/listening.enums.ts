/**
 * @file listening.enums.ts
 * =============================================================================
 * ENUMS - LISTENING (PART 1, 2, 3, 4)
 * =============================================================================
 *
 * ENGLISH:
 *   Consolidated enums for all Listening parts:
 *   - Part 1: Picture Description
 *   - Part 2: Question-Response
 *   - Part 3: Short Conversations
 *   - Part 4: Short Talks
 *
 * VIETNAMESE:
 *   Enum hợp nhất cho tất cả các phần Listening:
 *   - Part 1: Mô tả tranh
 *   - Part 2: Question-Response
 *   - Part 3: Hội thoại ngắn
 *   - Part 4: Bài nói ngắn
 *
 * =============================================================================
 */

/**
 * =============================================================================
 * PART 1: PICTURE DESCRIPTION TYPES
 * =============================================================================
 */

/**
 * Part 1 Picture Types
 *
 * EN:
 *   Types of pictures in Part 1 (Picture Description).
 *
 * VI:
 *   Loại hình ảnh trong Part 1.
 */
export enum Part1PictureType {
  /** Single person in the picture */
  SINGLE_PERSON = 'SINGLE_PERSON',

  /** Multiple people in the picture */
  MULTIPLE_PEOPLE = 'MULTIPLE_PEOPLE',

  /** Object(s) in the picture */
  OBJECT = 'OBJECT',

  /** Scene or location */
  SCENE = 'SCENE',
}

/**
 * Part 1 Exercise Types
 */
export enum Part1ExerciseType {
  /** Picture Description - Mô tả tranh */
  PICTURE_DESCRIPTION = 'PICTURE_DESCRIPTION',

  /** Dictation - Điền từ */
  DICTATION = 'DICTATION',
}

/**
 * =============================================================================
 * PART 2: QUESTION-RESPONSE TYPES
 * =============================================================================
 */

/**
 * Part 2 Question Types
 *
 * EN:
 *   Types of questions in Part 2 (Question-Response).
 *   User hears a question/statement and selects the best response.
 *
 * VI:
 *   Loại câu hỏi trong Part 2. Người nghe nghe câu hỏi/câu nói
 *   và chọn phản hồi đúng nhất.
 *
 * Examples:
 *   - WH: "Where is the meeting room?" → "It's on the third floor."
 *   - YES_NO: "Did you finish the report?" → "Yes, I submitted it this morning."
 *   - CHOICE: "Would you like coffee or tea?" → "Tea, please."
 */
export enum Part2QuestionType {
  /** Wh-Questions: What, Where, When, Who, Why, How */
  WH = 'WH',

  /** Yes/No Questions: Did you...? / Is it...? / Can she...? */
  YES_NO = 'YES_NO',

  /** Choice Questions: Would you like A or B? */
  CHOICE = 'CHOICE',

  /** Tag Questions: Statement + tag (e.g., "It's raining, isn't it?") */
  TAG = 'TAG',

  /** Request/Invitational: Could you...? / Would you mind...? */
  REQUEST = 'REQUEST',

  /** Suggestions: Why don't we...? / Let's... */
  SUGGEST = 'SUGGEST',
}

/**
 * Part 2 Audio Mode
 *
 * EN:
 *   Audio playback modes for Part 2 practice.
 *
 * VI:
 *   Chế độ phát audio cho Part 2.
 */
export enum Part2AudioMode {
  /**
   * Full Audio (Chuẩn thi thật)
   * One audio file containing the entire question + all 3 options.
   * No replay allowed in exam mode.
   */
  FULL_AUDIO = 'FULL_AUDIO',

  /**
   * Segmented (Luyện tập linh hoạt)
   * Separate audio for question and each option.
   * Allows replay and more flexible practice.
   */
  SEGMENTED = 'SEGMENTED',
}

/**
 * Distractor Types - Phân tích đáp án nhiễu
 *
 * EN:
 *   Types of distractors (wrong answers) in Part 2.
 *   Understanding why distractors are wrong helps in learning.
 *
 * VI:
 *   Loại đáp án nhiễu trong Part 2.
 */
export enum DistractorType {
  /** Wrong because of grammatical structure */
  GRAMMATICAL = 'GRAMMATICAL',

  /** Correct topic but doesn't answer the question */
  TOPICAL = 'TOPICAL',

  /** Similar sounding but different meaning */
  PRONUNCIATION = 'PRONUNCIATION',

  /** Similar meaning but contextually wrong */
  SEMANTIC = 'SEMANTIC',
}

/**
 * =============================================================================
 * PART 3: SHORT CONVERSATION TYPES
 * =============================================================================
 */

/**
 * Part 3 Conversation Types
 *
 * EN:
 *   Types of conversations in Part 3.
 *
 * VI:
 *   Loại hội thoại trong Part 3.
 *
 * Examples:
 *   - BUSINESS: Meeting discussions, project updates, negotiations
 *   - SOCIAL: Casual conversations, office chit-chat
 *   - SERVICE: Hotel, restaurant, customer service
 *   - TECHNICAL: IT support, maintenance, specialized topics
 *   - GENERAL: Various everyday situations
 */
export enum ConversationType {
  /** Business transactions and professional discussions */
  BUSINESS = 'BUSINESS',

  /** Casual social interactions */
  SOCIAL = 'SOCIAL',

  /** Customer service (hotels, restaurants, shops) */
  SERVICE = 'SERVICE',

  /** Technical or specialized discussions */
  TECHNICAL = 'TECHNICAL',

  /** General everyday conversations */
  GENERAL = 'GENERAL',
}

/**
 * Part 3 Question Types
 *
 * EN:
 *   Types of questions for Part 3 conversations.
 *
 * VI:
 *   Loại câu hỏi cho hội thoại Part 3.
 */
export enum Part3QuestionType {
  /** Main idea or topic of the conversation */
  MAIN_IDEA = 'MAIN_IDEA',

  /** Direct/detail question about specific information */
  DETAIL = 'DETAIL',

  /** Inference - what can be implied from the conversation */
  INFERENCE = 'INFERENCE',

  /** Tone, manner, or feeling of the speakers */
  TONE = 'TONE',

  /** Pronoun or reference question */
  PRONOUN = 'PRONOUN',

  /** What will happen next */
  NEXT_ACTION = 'NEXT_ACTION',
}

/**
 * =============================================================================
 * PART 4: SHORT TALK TYPES
 * =============================================================================
 */

/**
 * Part 4 Talk Types
 *
 * EN:
 *   Types of short talks in Part 4.
 *
 * VI:
 *   Loại bài nói ngắn trong Part 4.
 *
 * Examples:
 *   - ANNOUNCEMENT: Company-wide emails, voicemails
 *   - NEWS_REPORT: Short news items
 *   - TALK_SPEECH: Presentations, briefings
 *   - ADVERTISEMENT: Product/service promotions
 *   - INSTRUCTION: How to use, directions
 */
export enum TalkType {
  /** Company announcements, voicemails, memos */
  ANNOUNCEMENT = 'ANNOUNCEMENT',

  /** Short news items or reports */
  NEWS_REPORT = 'NEWS_REPORT',

  /** Presentations, briefings, talks */
  TALK_SPEECH = 'TALK_SPEECH',

  /** Product or service advertisements */
  ADVERTISEMENT = 'ADVERTISEMENT',

  /** Instructions, directions, how-to guides */
  INSTRUCTION = 'INSTRUCTION',
}

/**
 * Part 4 Question Types
 *
 * EN:
 *   Types of questions for Part 4 talks.
 *
 * VI:
 *   Loại câu hỏi cho bài nói Part 4.
 */
export enum Part4QuestionType {
  /** Main idea or purpose of the talk */
  MAIN_IDEA = 'MAIN_IDEA',

  /** Direct question about specific information */
  DETAIL = 'DETAIL',

  /** Inference - what can be implied from the talk */
  INFERENCE = 'INFERENCE',

  /** Purpose of the announcement/message */
  PURPOSE = 'PURPOSE',

  /** Tone or attitude of the speaker */
  TONE = 'TONE',

  /** Vocabulary meaning in context */
  VOCABULARY = 'VOCABULARY',

  /** Pronoun or reference question */
  PRONOUN = 'PRONOUN',

  /** Target audience of the message */
  AUDIENCE = 'AUDIENCE',
}

/**
 * =============================================================================
 * SPEAKER ENUMS
 * =============================================================================
 */

/**
 * Speaker Gender
 *
 * EN:
 *   Gender of speakers in Part 3 (2 speakers) and Part 4 (1 speaker).
 *
 * VI:
 *   Giới tính của người nói trong Part 3 (2 người) và Part 4 (1 người).
 */
export enum SpeakerGender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
}

/**
 * Speaker Role
 *
 * EN:
 *   Role of each speaker in a conversation (Part 3).
 *
 * VI:
 *   Vai trò của mỗi người nói trong hội thoại (Part 3).
 */
export enum SpeakerRole {
  /** First speaker - typically initiates the conversation */
  SPEAKER_1 = 'SPEAKER_1',

  /** Second speaker - typically responds */
  SPEAKER_2 = 'SPEAKER_2',

  /** Third speaker (if applicable - rare) */
  SPEAKER_3 = 'SPEAKER_3',
}

/**
 * =============================================================================
 * SCORING ENUMS
 * =============================================================================
 */

/**
 * TOEIC Listening Raw Score Ranges
 *
 * EN:
 *   Raw score (number of correct answers) to scaled score mapping.
 *   Based on ETS TOEIC Listening conversion table.
 *
 * VI:
 *   Bảng quy đổi từ số câu đúng sang điểm scaled.
 *   Dựa trên bảng ETS TOEIC Listening.
 *
 * Reference:
 *   - 0-6 correct: 5 points
 *   - 20 correct: 110 points
 *   - 40 correct: 195 points
 *   - 50 correct: 245 points
 *   - 60 correct: 300 points
 *   - 70 correct: 360 points
 *   - 80 correct: 410 points
 *   - 90 correct: 465 points
 *   - 95-100 correct: 495 points (max)
 */
export enum ToeicRawScore {
  MIN = 0,
  MAX = 100,
}

/**
 * TOEIC Listening Part Weights
 *
 * EN:
 *   Number of questions per part in TOEIC Listening test.
 *
 * VI:
 *   Số câu hỏi mỗi part trong bài thi TOEIC Listening.
 */
export enum ToeicListeningPartQuestions {
  PART_1 = 6,
  PART_2 = 25,
  PART_3 = 39, // 13 conversations × 3 questions
  PART_4 = 30, // 10 talks × 3 questions
  TOTAL = 100,
}

/**
 * =============================================================================
 * UTILITY FUNCTIONS
 * =============================================================================
 */

/**
 * Get all Part 2 question types as array
 */
export const PART2_QUESTION_TYPES = Object.values(Part2QuestionType);

/**
 * Get all Part 3 question types as array
 */
export const PART3_QUESTION_TYPES = Object.values(Part3QuestionType);

/**
 * Get all Part 4 question types as array
 */
export const PART4_QUESTION_TYPES = Object.values(Part4QuestionType);

/**
 * Get all conversation types as array
 */
export const CONVERSATION_TYPES = Object.values(ConversationType);

/**
 * Get all talk types as array
 */
export const TALK_TYPES = Object.values(TalkType);

/**
 * Check if a string is a valid Part2QuestionType
 */
export function isPart2QuestionType(value: string): value is Part2QuestionType {
  return Object.values(Part2QuestionType).includes(value as Part2QuestionType);
}

/**
 * Check if a string is a valid Part3QuestionType
 */
export function isPart3QuestionType(value: string): value is Part3QuestionType {
  return Object.values(Part3QuestionType).includes(value as Part3QuestionType);
}

/**
 * Check if a string is a valid Part4QuestionType
 */
export function isPart4QuestionType(value: string): value is Part4QuestionType {
  return Object.values(Part4QuestionType).includes(value as Part4QuestionType);
}

/**
 * Get question type label (for display)
 */
export function getPart2QuestionTypeLabel(type: Part2QuestionType): string {
  const labels: Record<Part2QuestionType, { en: string; vi: string }> = {
    [Part2QuestionType.WH]: { en: 'Wh-Question', vi: 'Câu hỏi Wh' },
    [Part2QuestionType.YES_NO]: { en: 'Yes/No Question', vi: 'Câu hỏi Có/Không' },
    [Part2QuestionType.CHOICE]: { en: 'Choice Question', vi: 'Câu hỏi lựa chọn' },
    [Part2QuestionType.TAG]: { en: 'Tag Question', vi: 'Câu hỏi đuôi' },
    [Part2QuestionType.REQUEST]: { en: 'Request/Invitational', vi: 'Câu mời/yêu cầu' },
    [Part2QuestionType.SUGGEST]: { en: 'Suggestion', vi: 'Câu gợi ý' },
  };
  return labels[type]?.en || type;
}

export function getPart3QuestionTypeLabel(type: Part3QuestionType): string {
  const labels: Record<Part3QuestionType, { en: string; vi: string }> = {
    [Part3QuestionType.MAIN_IDEA]: { en: 'Main Idea', vi: 'Ý chính' },
    [Part3QuestionType.DETAIL]: { en: 'Detail', vi: 'Chi tiết' },
    [Part3QuestionType.INFERENCE]: { en: 'Inference', vi: 'Suy luận' },
    [Part3QuestionType.TONE]: { en: 'Tone/Manner', vi: 'Giọng điệu' },
    [Part3QuestionType.PRONOUN]: { en: 'Pronoun Reference', vi: 'Đại từ tham chiếu' },
    [Part3QuestionType.NEXT_ACTION]: { en: 'Next Action', vi: 'Hành động tiếp' },
  };
  return labels[type]?.en || type;
}

export function getPart4QuestionTypeLabel(type: Part4QuestionType): string {
  const labels: Record<Part4QuestionType, { en: string; vi: string }> = {
    [Part4QuestionType.MAIN_IDEA]: { en: 'Main Idea', vi: 'Ý chính' },
    [Part4QuestionType.DETAIL]: { en: 'Detail', vi: 'Chi tiết' },
    [Part4QuestionType.INFERENCE]: { en: 'Inference', vi: 'Suy luận' },
    [Part4QuestionType.PURPOSE]: { en: 'Purpose', vi: 'Mục đích' },
    [Part4QuestionType.TONE]: { en: 'Tone', vi: 'Giọng điệu' },
    [Part4QuestionType.VOCABULARY]: { en: 'Vocabulary', vi: 'Từ vựng' },
    [Part4QuestionType.PRONOUN]: { en: 'Pronoun Reference', vi: 'Đại từ tham chiếu' },
    [Part4QuestionType.AUDIENCE]: { en: 'Audience', vi: 'Đối tượng' },
  };
  return labels[type]?.en || type;
}
