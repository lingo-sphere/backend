import { BadRequestException } from '@nestjs/common';

export function readingAnswers(questions: any[], answers: Record<string, string>) {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new BadRequestException('Đáp án không hợp lệ');
  const ids = new Map(questions.map(q => [String(q._id), q]));
  for (const [id, answer] of Object.entries(answers)) {
    const q = ids.get(id);
    if (!q || typeof answer !== 'string' || (answer && !q.question_data?.options?.some(o => o.key === answer))) throw new BadRequestException('Câu hỏi hoặc lựa chọn không thuộc đề');
  }
  return Object.fromEntries(questions.map(q => [String(q._id), answers[String(q._id)] || '']));
}

export function learnerReadingPassage(snapshot: any, completed = false) {
  return { ...snapshot, questions: (snapshot.questions || []).map(q => ({
    ...q, correct_answer: completed ? q.question_data?.correct_answer : undefined, alternative_answers: undefined, explanation: undefined, explanation_vi: undefined,
    question_data: {
      options: (q.question_data?.options || []).map(o => ({ key: o.key, text: o.text })),
      ...(completed ? { correct_answer: q.question_data?.correct_answer, explanation: q.question_data?.explanation, explanation_vi: q.question_data?.explanation_vi } : {}),
    },
  })) };
}

export function normalizeReadingSkillType(exerciseType?: string | null): string {
  const raw = String(exerciseType || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (!raw) return 'READING_COMPREHENSION';
  if (raw === 'PARAGRAPH_MATCHING') return 'INFO_MATCHING';
  return raw;
}

export const readingSkillLabels: Record<string, string> = {
  MAIN_IDEA: 'Ý chính',
  PURPOSE: 'Mục đích đoạn văn',
  DETAIL_INFORMATION: 'Thông tin chi tiết',
  SPECIFIC_INFORMATION: 'Thông tin cụ thể',
  SPECIFIC_DETAIL: 'Chi tiết cụ thể',
  SUMMARY: 'Tóm tắt',
  TITLE_SELECTION: 'Chọn tiêu đề',
  VOCABULARY_IN_CONTEXT: 'Từ vựng theo ngữ cảnh',
  INFERENCE: 'Suy luận',
  IMPLIED_INFORMATION: 'Thông tin hàm ý',
  REFERENCE: 'Tham chiếu',
  PARAPHRASE: 'Diễn giải lại',
  AUTHOR_ATTITUDE: 'Thái độ tác giả',
  CAUSE_AND_EFFECT: 'Nguyên nhân & Kết quả',
  SENTENCE_INSERTION: 'Chèn câu',
  SENTENCE_COMPLETION: 'Hoàn thành câu',
  SENTENCE_ORDERING: 'Sắp xếp câu',
  PARAGRAPH_ORDERING: 'Sắp xếp đoạn văn',
  PARTS_OF_SPEECH: 'Từ loại',
  VERB_TENSE: 'Thì động từ',
  TASK_CONSTRAINTS: 'Ràng buộc nhiệm vụ',
  READING_COMPREHENSION: 'Đọc hiểu',
  TEXT_COMPLETION: 'Hoàn thành đoạn văn',
  TRUE_FALSE_NOT_GIVEN: 'Đúng / Sai / Không đề cập',
  MATCHING_INFORMATION: 'Nối thông tin',
  MATCHING_HEADINGS: 'Nối tiêu đề',
  MATCHING_PEOPLE: 'Nối nhân vật',
  INFO_MATCHING: 'Nối thông tin',
  PARAGRAPH_MATCHING: 'Nối thông tin',
};

export function gradeReading(snapshot: any, answers: Record<string, string>, seconds: number) {
  const values = readingAnswers(snapshot.questions, answers);
  const skills: Record<string, { correct: number; total: number }> = {};
  const processed = snapshot.questions.map((q, index) => {
    const id = String(q._id), user = values[id], correct = q.question_data?.correct_answer || '';
    const normalized = user.trim().toLowerCase();
    const isCorrect = Boolean(normalized && [correct, ...(q.question_data?.alternative_answers || [])].some(key => key?.trim().toLowerCase() === normalized));
    const skill = normalizeReadingSkillType(q.exercise_type);
    skills[skill] ??= { correct: 0, total: 0 }; skills[skill].total++; if (isCorrect) skills[skill].correct++;
    return { question_id: id, question_number: q.question_number || index + 1, user_answer: user, correct_answer: correct, is_correct: isCorrect, time_spent_seconds: Math.floor(seconds / snapshot.questions.length) + (index < seconds % snapshot.questions.length ? 1 : 0), exercise_type: skill };
  });
  const correct = processed.filter(row => row.is_correct).length;
  const wrong = processed.filter(row => !row.is_correct).map(row => {
    const q = snapshot.questions.find(q => String(q._id) === row.question_id);
    return { ...row, question_text: q.question_text_en, options: q.question_data?.options?.map(o => ({ key: o.key, text: o.text })), explanation: q.question_data?.explanation, explanation_vi: q.question_data?.explanation_vi };
  });
  const breakdown = Object.entries(skills).map(([exercise_type, value]) => {
    const percent = Math.round(value.correct / value.total * 100);
    return { exercise_type, ...value, percent, label_vi: readingSkillLabels[exercise_type] || exercise_type, status: percent >= 80 ? 'excellent' : percent >= 60 ? 'good' : 'needs_improvement' };
  });
  const weakest = [...breakdown].sort((a, b) => a.percent - b.percent)[0];
  return {
    answers: processed, skill_scores: skills, correct_count: correct, total_questions: processed.length,
    score_percent: processed.length ? Math.round(correct / processed.length * 100) : 0,
    time_spent_seconds: seconds, passage_id: String(snapshot._id), passage_title: snapshot.title, passage_title_vi: snapshot.title_vi,
    reading_type: snapshot.reading_type ?? null, cefr_level: snapshot.cefr_level ?? null, difficulty_level: snapshot.difficulty_level ?? null,
    context: snapshot.context_info || null,
    skill_breakdown: breakdown, wrong_answers: wrong, wrong_count: wrong.length,
    weakest_skill: weakest?.exercise_type, weakest_skill_vi: weakest?.label_vi,
    ai_explanation_status: wrong.length ? 'PENDING' : null,
  };
}
