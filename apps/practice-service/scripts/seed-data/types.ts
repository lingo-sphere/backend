export interface SeedQuestion {
  question_type: 'MULTIPLE_CHOICE' | 'FILL_BLANK' | 'ORDERING';
  exercise_type: string;
  question_text_en: string;
  question_text_vi?: string;
  instruction_en?: string;
  instruction_vi?: string;
  difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';
  target_vocabularies?: Array<{
    vocabulary_id?: string;
    word: string;
    meaning_order?: number;
    meaning_vi: string;
    pos?: string;
    ipa?: string;
  }>;
  question_data: {
    options?: Array<{ key: string; text: string; is_correct: boolean }>;
    correct_answer?: string;
    alternative_answers?: string[];
    ordering_items?: string[];
    explanation?: string;
    explanation_vi?: string;
  };
}

export interface SeedTopic {
  code: string;
  name_en: string;
  name_vi: string;
  category: string;
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  structure_pattern?: string;
  description_vi?: string;
  items: SeedQuestion[];
}
