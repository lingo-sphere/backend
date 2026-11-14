import { normalizeCourseQuestions, validateCourseQuestionPayload } from './course-question-normalizer';

describe('Course question writes', () => {
  it('persists an unambiguous part skill while preserving answers and media', () => {
    const q = { question_text: '[Part 1] Look at the picture.', options: ['A', 'B'], correct_answer: 'B', image_url: 'photo.jpg' };
    expect(normalizeCourseQuestions([q])[0]).toMatchObject({ ...q, skill_type: 'LISTENING' });
    expect(q).not.toHaveProperty('skill_type');
  });
  it('rejects unclassified questions and mismatched part labels before a curriculum is written', () => {
    expect(() => normalizeCourseQuestions([{ question_text: 'Generic question' }])).toThrow('chưa có kỹ năng');
    expect(() => normalizeCourseQuestions([{ question_text: '[Part 1] Photo', skill_type: 'READING' }])).toThrow('không khớp');
    expect(() => validateCourseQuestionPayload({ modules: [{ challenge_questions: [{ question_text: 'No skill' }] }] })).toThrow('chưa có kỹ năng');
    expect(() => normalizeCourseQuestions([{ question_text: 'Explicitly reviewed question', skill_type: 'READING' }])).not.toThrow();
  });
});
