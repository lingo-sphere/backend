import { BadRequestException } from '@nestjs/common';

export const WRITING_GRAMMAR_RULES = {
  PARALLEL_STRUCTURE: ['Cấu trúc song song', 'Parallel structure'],
  WORD_FORM: ['Dạng từ trong ngữ cảnh', 'Contextual word form'],
  ADJECTIVE_MEANING: ['Ý nghĩa tính từ', 'Adjective meaning'],
  WORD_CHOICE: ['Lựa chọn từ', 'Word choice'],
  COLLOCATION: ['Kết hợp từ', 'Collocation'],
  LEXICAL_APPROPRIATENESS: ['Từ vựng phù hợp ngữ cảnh', 'Lexical appropriateness'],
  REPETITION: ['Lặp từ', 'Repetition'],
  LEXICAL_REGISTER: ['Sắc thái từ vựng', 'Lexical register'],
  SPELLING: ['Chính tả', 'Spelling'],
  CAPITALIZATION: ['Viết hoa', 'Capitalization'],
  PUNCTUATION: ['Dấu câu', 'Punctuation'],
  SUBJECT_VERB_AGREEMENT: [
    'Hòa hợp chủ ngữ và động từ',
    'Subject–verb agreement',
  ],
  TENSES_PRESENT_SIMPLE: ['Thì hiện tại đơn', 'Present simple'],
  TENSES_PAST_SIMPLE: ['Thì quá khứ đơn', 'Past simple'],
  TENSES_PRESENT_PERFECT: ['Thì hiện tại hoàn thành', 'Present perfect'],
  TENSES_PAST_PERFECT: ['Thì quá khứ hoàn thành', 'Past perfect'],
  TENSES_FUTURE_SIMPLE: ['Thì tương lai đơn', 'Future simple'],
  TENSES_PRESENT_CONTINUOUS: ['Thì hiện tại tiếp diễn', 'Present continuous'],
  TENSES_PAST_CONTINUOUS: ['Thì quá khứ tiếp diễn', 'Past continuous'],
  VERB_FORM: ['Dạng động từ', 'Verb forms'],
  ARTICLE: ['Mạo từ', 'Articles'],
  PREPOSITION: ['Giới từ', 'Prepositions'],
  WORD_ORDER: ['Trật tự từ', 'Word order'],
  SENTENCE_STRUCTURE: ['Cấu trúc câu', 'Sentence structure'],
  PRONOUN: ['Đại từ', 'Pronouns'],
  PLURAL_COUNTABILITY: [
    'Số nhiều và danh từ đếm được',
    'Plurals and countability',
  ],
  CONDITIONAL: ['Câu điều kiện', 'Conditionals'],
  COMPARISON: ['Cấu trúc so sánh', 'Comparisons'],
  MODAL: ['Động từ khuyết thiếu', 'Modal verbs'],
  PASSIVE: ['Câu bị động', 'Passive voice'],
  RELATIVE_CLAUSE: ['Mệnh đề quan hệ', 'Relative clauses'],
} as const;
export interface WritingLearningTarget {
  key: string;
  kind: 'GRAMMAR' | 'VOCABULARY' | 'COMMUNICATION';
  label: string;
  label_en: string;
  guidance?: string;
  example?: string;
}
export interface WritingObservation {
  key: string;
  outcome: 'APPLIED' | 'ERROR' | 'NOT_OBSERVED';
  evidence: string[];
  explanation: string;
}
export function validateWritingObservations(
  value: unknown,
  targets: WritingLearningTarget[],
  content: string,
): WritingObservation[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 6)
    throw new BadRequestException('Dữ liệu theo dõi Writing không hợp lệ');
  const seen = new Set<string>();
  return value.map((row) => {
    if (
      !row ||
      !targets.some((target) => target.key === row.key) ||
      seen.has(row.key) ||
      !['APPLIED', 'ERROR', 'NOT_OBSERVED'].includes(row.outcome) ||
      typeof row.explanation !== 'string' ||
      !row.explanation.trim() ||
      row.explanation.length > 2000 ||
      !Array.isArray(row.evidence) ||
      row.evidence.length > 3 ||
      (row.outcome !== 'NOT_OBSERVED' && !row.evidence.length) ||
      row.evidence.some(
        (quote) =>
          typeof quote !== 'string' ||
          !quote.trim() ||
          quote.length > 1000 ||
          !content.includes(quote),
      )
    )
      throw new BadRequestException('Bằng chứng vận dụng Writing không hợp lệ');
    seen.add(row.key);
    return {
      key: row.key,
      outcome: row.outcome,
      evidence: row.evidence,
      explanation: row.explanation,
    };
  });
}

/** Specific rule codes define the primary phenomenon; optional style stays optional. */
export function writingPrimaryCategory(category: string, rule: unknown): string {
  if (category === 'STYLE' || category === 'FORMAT') return category;
  if (['WORD_FORM', 'ADJECTIVE_MEANING', 'WORD_CHOICE', 'COLLOCATION', 'LEXICAL_APPROPRIATENESS', 'REPETITION', 'LEXICAL_REGISTER'].includes(String(rule))) return 'VOCABULARY';
  if (['SPELLING', 'CAPITALIZATION'].includes(String(rule))) return 'SPELLING';
  if (rule === 'PUNCTUATION') return 'PUNCTUATION';
  return category;
}
