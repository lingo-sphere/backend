import {
  aggregateCourseScores,
  courseAssessmentSnapshot,
} from './course-assessment.util';

export const assessmentFixture = () =>
  courseAssessmentSnapshot(
    {
      category: 'TOEIC_4_SKILLS',
      final_test_passing_score: 70,
      final_test_speaking_prompt:
        'Do you prefer working alone or in a team? Explain.',
      final_test_writing_prompt: 'Explain your opinion about teamwork.',
      final_test_questions: [
        {
          question_text: 'Listen',
          skill_type: 'LISTENING',
          options: ['Yes', 'No'],
          correct_answer: 'A',
        },
        {
          question_text: 'Read',
          skill_type: 'READING',
          options: ['Yes', 'No'],
          correct_answer: 'A',
        },
      ],
    },
    'final',
    'final-test',
  );

describe('Course assessment rules', () => {
  it('does not turn missing AI grades into zero or a pass', () => {
    expect(
      aggregateCourseScores(assessmentFixture(), {
        LISTENING: 100,
        READING: 100,
      }),
    ).toEqual({
      score: null,
      is_passed: null,
      missing_skills: ['SPEAKING', 'WRITING'],
    });
  });
  it('aggregates all four skills with equal default weights', () => {
    expect(
      aggregateCourseScores(assessmentFixture(), {
        LISTENING: 100,
        READING: 80,
        SPEAKING: 60,
        WRITING: 40,
      }).score,
    ).toBe(70);
  });
  it('preserves zero and respects per-skill minimums', () => {
    const snapshot = assessmentFixture();
    snapshot.minimum_scores.SPEAKING = 50;
    expect(
      aggregateCourseScores(snapshot, {
        LISTENING: 100,
        READING: 100,
        SPEAKING: 0,
        WRITING: 100,
      }),
    ).toMatchObject({ score: 75, is_passed: false, missing_skills: [] });
  });
  it('rejects incomplete four-skill test authoring', () => {
    expect(() =>
      courseAssessmentSnapshot(
        { category: 'TOEIC_4_SKILLS' },
        'final',
        'final-test',
      ),
    ).toThrow('thiếu đề');
  });
});
