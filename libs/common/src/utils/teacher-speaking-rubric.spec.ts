import { availableTeacherRubric, gradeByTeacher, teacherRubric } from './teacher-grading.util';
import { teacherDraftFromAi } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.ai.draft';
import { teacherDraftInput, teacherDraftIssues } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.grading';
import { validateSpeakingTaskAssessment } from './speaking-score-policy.util';

describe('teacher Speaking forms for frozen practice and course tasks', () => {
  const dialogue = {
    title: 'Report lost property on a bus', exercise_type: 'SHORT_DIALOGUE',
    grading_standard: 'PRACTICAL',
    dialogue_scenario: { turns: [
      { turn_number: 1, speaker: 'AI', text_en: 'How can I help?' },
      { turn_number: 2, speaker: 'USER', user_guidance: { turn_goal_vi: 'Report a lost umbrella on Bus 45.' } },
      { turn_number: 3, speaker: 'AI', text_en: 'What does it look like?' },
      { turn_number: 4, speaker: 'USER', user_guidance: { turn_goal_vi: 'Describe the black umbrella.' } },
    ] },
  };

  it.each(['PRACTICE', 'COURSE'])('builds the complete %s dialogue form without a redundant task_prompt', source => {
    const rubric = availableTeacherRubric('SPEAKING', { ...dialogue, source });
    expect(rubric).not.toBeNull();
    expect(rubric!.task_policy!.requirements.map(r => r.id)).toEqual(['R0', 'R1', 'R2']);
    expect(rubric!.criteria.filter(c => c.applicable)).toHaveLength(6);
    expect(rubric!.quick_feedback.map(r => r.code)).toEqual(expect.arrayContaining(['pronunciation', 'fluency', 'sentence_structure']));
  });

  it('round trips teacher edits, reviewed AI comments and quick findings through the actual grading validator', () => {
    const rubric = teacherRubric('SPEAKING', dialogue);
    const utterance = 'I left my black umbrella on Bus 45.';
    const draft = teacherDraftFromAi(rubric, {
      criteria_scores: Object.fromEntries(rubric.criteria.map(c => [c.key, 85])),
      criteria_feedback: { pronunciation: { comment: 'Check final consonants in the original recording.' } },
      task_assessment: { outcome: 'ON_TASK', reason: 'The learner reports the lost umbrella and describes it.',
        requirements: rubric.task_policy!.requirements.map(r => ({ requirement_id: r.id, status: 'MET', evidence: [utterance] })) },
    });
    draft.scores.fluency = '75';
    draft.feedbackTags = ['fluency'];
    const input = teacherDraftInput(rubric, draft);
    expect(input).not.toBeNull();
    const grade = gradeByTeacher('SPEAKING', dialogue, input!);
    expect(grade.criteria_scores.fluency).toBe(75);
    expect(grade.reviewed_ai_feedback.pronunciation).toContain('original recording');
    expect(grade.feedback_tags).toEqual(['fluency']);
    expect(grade.task_assessment).toMatchObject({ evidence_source: 'TEACHER_AUDIO_REVIEW' });
    expect(grade.rubric_snapshot.criteria.filter(c => c.applicable)).toHaveLength(6);
    draft.reason = 'Đủ';
    expect(teacherDraftIssues(rubric, draft)).toEqual([]);
    const short = teacherDraftInput(rubric, draft)!;
    expect(gradeByTeacher('SPEAKING', dialogue, short).task_assessment!.reason).toBe('Đủ');
    // Automated graders retain the existing evidence requirement.
    expect(() => validateSpeakingTaskAssessment(short.task_assessment, dialogue, 85)).toThrow();
    draft.requirements.R1.evidence = '';
    expect(teacherDraftIssues(rubric, draft)).toContain('Chưa ghi dẫn chứng: R1.');
    expect(teacherDraftInput(rubric, draft)).toBeNull();
  });

  it('still refuses a missing snapshot or incomplete dialogue and keeps controlled-task criteria distinct', () => {
    expect(availableTeacherRubric('SPEAKING', undefined)).toBeNull();
    expect(availableTeacherRubric('SPEAKING', { ...dialogue, dialogue_scenario: {} })).toBeNull();
    expect(availableTeacherRubric('WRITING', { exercise_type: 'EXPRESS_OPINION', title: 'Title alone is not a writing prompt' })).toBeNull();
    const reading = teacherRubric('SPEAKING', { exercise_type: 'READ_ALOUD', task_prompt: 'Please read this sentence.' });
    expect(reading.criteria.find(c => c.key === 'grammatical_accuracy')!.applicable).toBe(false);
    expect(reading.quick_feedback.some(c => c.code === 'pronunciation')).toBe(true);
  });

  it('grades a low-scoring reading from its frozen source without requiring full task completion', () => {
    const task = { title: 'Supermarket Weekend Seasonal Produce Discount', exercise_type: 'READ_ALOUD',
      source_text: 'Attention shoppers! For this weekend only, fresh organic vegetables are twenty percent off.',
      prompt_text_en: null, grading_standard: 'PRACTICAL',
      rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 } };
    const rubric = teacherRubric('SPEAKING', task);
    const draft = teacherDraftFromAi(rubric, { criteria_scores: {
      pronunciation: 40, fluency: 20, grammatical_accuracy: null, lexical_resource: null, task_achievement: 2.5, naturalness: 20,
    }, task_assessment: { outcome: 'PARTIAL', reason: 'Chỉ đọc được một phần rất nhỏ.',
      requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: ['only'] }] } });
    expect(teacherDraftIssues(rubric, draft)).toEqual([]);
    const grade = gradeByTeacher('SPEAKING', task, teacherDraftInput(rubric, draft)!);
    expect(grade.task_assessment!.outcome).toBe('PARTIAL');
    expect(grade.overall_score).toBeLessThanOrEqual(2.5);
  });
});
