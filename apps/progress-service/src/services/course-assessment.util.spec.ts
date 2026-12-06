import { aggregateCourseScores, courseAssessmentSnapshot } from './course-assessment.util';

describe('courseAssessmentSnapshot & aggregateCourseScores', () => {
  const baseQuestions = [
    { _id: 'q1', question_text: 'Listen q1', options: ['A', 'B'], correct_answer: 'A', skill_type: 'LISTENING' },
    { _id: 'q2', question_text: 'Read q2', options: ['A', 'B'], correct_answer: 'B', skill_type: 'READING' },
  ];

  it('uses per-test-type passing_score defaults: 80 challenge, 60 post-mini, 70 final-test', () => {
    const curriculum = {
      course: {
        category: 'TOEIC_LR',
        skills: ['LISTENING', 'READING'],
        final_test_questions: baseQuestions,
      },
      curriculum: [
        {
          _id: 'mod1',
          order_index: 1,
          challenge_questions: baseQuestions,
          post_mini_questions: baseQuestions,
        },
      ],
    };

    expect(courseAssessmentSnapshot(curriculum, 'mod1', 'challenge').passing_score).toBe(80);
    expect(courseAssessmentSnapshot(curriculum, 'mod1', 'post-mini').passing_score).toBe(60);
    expect(courseAssessmentSnapshot(curriculum, 'final', 'final-test').passing_score).toBe(70);
  });

  it('honors custom passing scores, assessment_config.duration_minutes, and final_test_duration_minutes', () => {
    const curriculum = {
      course: {
        category: 'TOEIC_4_SKILLS',
        skills: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
        final_test_questions: baseQuestions,
        final_test_passing_score: 75,
        final_test_duration_minutes: 90,
        final_test_speaking_prompt: 'Speak about your job.',
        final_test_writing_prompt: 'Write an email to a client.',
        assessment_config: {
          weights: { LISTENING: 1, READING: 1, SPEAKING: 2, WRITING: 2 },
          minimum_scores: { SPEAKING: 60, WRITING: 60 },
        },
      },
      curriculum: [
        {
          _id: 'mod1',
          order_index: 1,
          challenge_questions: baseQuestions,
          post_mini_questions: baseQuestions,
          challenge_passing_score: 85,
          post_mini_passing_score: 65,
          challenge_duration_minutes: 20,
          speaking_prompt: 'Speak prompt',
          writing_prompt: 'Write prompt',
          assessment_config: { duration_minutes: 35 },
        },
      ],
    };

    const modChallenge = courseAssessmentSnapshot(curriculum, 'mod1', 'challenge');
    expect(modChallenge.passing_score).toBe(85);
    expect(modChallenge.duration_minutes).toBe(35);

    const modPostMini = courseAssessmentSnapshot(curriculum, 'mod1', 'post-mini');
    expect(modPostMini.passing_score).toBe(65);
    expect(modPostMini.duration_minutes).toBe(35);

    const finalTest = courseAssessmentSnapshot(curriculum, 'final', 'final-test');
    expect(finalTest.passing_score).toBe(75);
    expect(finalTest.duration_minutes).toBe(90);
    expect(finalTest.required).toEqual(['LISTENING', 'READING', 'SPEAKING', 'WRITING']);

    // Weighted: (80*1 + 80*1 + 50*2 + 90*2) / 6 = 440 / 6 = 73.33 -> 73,
    // fails because SPEAKING=50 < minimum_scores.SPEAKING=60
    const failedFloor = aggregateCourseScores(finalTest, {
      LISTENING: 80,
      READING: 80,
      SPEAKING: 50,
      WRITING: 90,
    });
    expect(failedFloor.score).toBe(73);
    expect(failedFloor.is_passed).toBe(false);

    // Wait on missing AI grading for SPEAKING
    const awaitingAi = aggregateCourseScores(finalTest, {
      LISTENING: 80,
      READING: 80,
      WRITING: 80,
    });
    expect(awaitingAi.score).toBeNull();
    expect(awaitingAi.is_passed).toBeNull();
    expect(awaitingAi.missing_skills).toEqual(['SPEAKING']);
  });
});
