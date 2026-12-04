import { gradingComparison as previewComparison } from '../../../../../frontend-admin/src/features/submissions/helpers/grading.comparison';
import { gradingComparison } from './grading-comparison.util';
import { gradeByTeacher, teacherRubric } from './teacher-grading.util';
import { teacherDraftFromAi } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.ai.draft';
import { composeTeacherFeedback } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.quick.feedback';
import { teacherDraftInput } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.grading';

describe('AI teacher moderation', () => {
  const task = { task_prompt: 'Explain teamwork.', student_submission: 'Teamwork helps us. We share ideas.', exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', grading_version: 'writing-v4' };
  const rubric = teacherRubric('WRITING', task);
  const ai = {
    criteria_scores: Object.fromEntries(rubric.criteria.map(c => [c.key, c.applicable ? 80 : null])),
    criteria_feedback: { grammatical_accuracy: { comment: 'Cần sửa cấu trúc câu.', evidence: ['Teamwork helps us.'] } },
    raw_score: 80,
    task_assessment: { outcome: 'ON_TASK', reason: 'The answer explains the benefit of teamwork.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: ['Teamwork helps us.', 'We share ideas.'] }] },
    grammar_errors: [{ category: 'GRAMMAR', rule_code: 'SENTENCE_STRUCTURE' }, { category: 'STYLE', rule_code: 'TENSES_PAST_SIMPLE' }],
  };
  it('accepts a short nonempty teacher conclusion while preserving the other grading requirements', () => {
    const draft = teacherDraftFromAi(rubric, ai);
    draft.reason = 'Đủ';
    const input = teacherDraftInput(rubric, draft)!;
    expect(input).not.toBeNull();
    expect(gradeByTeacher('WRITING', task, input).task_assessment!.reason).toBe('Đủ');
    draft.reason = '   ';
    expect(teacherDraftInput(rubric, draft)).toBeNull();
    draft.reason = 'Đủ';
    draft.scores.task_achievement = '0';
    expect(teacherDraftInput(rubric, draft)).toBeNull();
  });
  it('prefills actual AI scores, findings, comments and literal evidence without losing separate quotes', () => {
    const draft = teacherDraftFromAi(rubric, ai);
    expect(draft.feedbackTags).toEqual(['sentence_structure']);
    expect(draft.selectedAiFeedback).toEqual(['grammatical_accuracy']);
    expect(draft.scores.task_achievement).toBe('80');
    const input = teacherDraftInput(rubric, draft)!;
    expect(input.task_assessment!.requirements[0].evidence).toHaveLength(2);
    expect(gradeByTeacher('WRITING', task, input).overall_score).toBe(80);
    expect(ai.task_assessment.requirements[0].evidence).toHaveLength(2);
  });
  it('lets a teacher deselect an AI finding, edit the comment, then save the corrected judgment', () => {
    const draft = teacherDraftFromAi(rubric, ai);
    draft.feedbackTags = [];
    draft.aiFeedback!.grammatical_accuracy = 'Cấu trúc câu đúng, giữ nguyên cách diễn đạt.';
    draft.scores.grammatical_accuracy = '90';
    const input = teacherDraftInput(rubric, draft)!;
    expect(input.reviewed_ai_feedback!.grammatical_accuracy).toBe(draft.aiFeedback!.grammatical_accuracy);
    expect(input.criteria_scores.grammatical_accuracy).toBe(90);
    expect(composeTeacherFeedback(rubric, draft, '')).not.toContain('Cần sửa cấu trúc');
    draft.selectedAiFeedback = [];
    expect(teacherDraftInput(rubric, draft)!.reviewed_ai_feedback).toEqual({});
    expect(composeTeacherFeedback(rubric, draft, '')).not.toContain('Cấu trúc câu đúng');
  });
  it('restores saved teacher choices without rechecking removed AI findings', () => {
    const draft = teacherDraftFromAi(rubric, ai, { criteria_scores: ai.criteria_scores, task_assessment: ai.task_assessment, feedback_tags: [], reviewed_ai_feedback: {} });
    expect(draft.feedbackTags).toEqual([]);
    expect(draft.selectedAiFeedback).toEqual([]);
  });
  it('does not invent AI judgments for missing/uncertain results or infer errors from low scores', () => {
    expect(teacherDraftFromAi(rubric, undefined).scores).toEqual({});
    const draft = teacherDraftFromAi(rubric, { criteria_scores: { grammatical_accuracy: 10 }, task_assessment: { outcome: 'UNCERTAIN', requirements: [] } });
    expect(draft.feedbackTags).toEqual([]);
    expect(draft.outcome).toBe('UNCERTAIN');
    expect(teacherDraftInput(rubric, draft)).toBeNull();
  });
  it('rejects feedback attributed to non-applicable criteria on the server', () => {
    expect(() => gradeByTeacher('WRITING', task, { ...teacherDraftInput(rubric, teacherDraftFromAi(rubric, ai))!, reviewed_ai_feedback: { pronunciation: 'Invalid criterion' } })).toThrow();
  });
  it.each([{ teacher: 80, status: 'WITHIN_TOLERANCE' }, { teacher: 84, status: 'WITHIN_TOLERANCE' }, { teacher: 85, status: 'WITHIN_TOLERANCE' }, { teacher: 75, status: 'WITHIN_TOLERANCE' }, { teacher: 85.000001, status: 'REVIEW_REQUIRED' }, { teacher: 74.999999, status: 'REVIEW_REQUIRED' }, { teacher: 86, status: 'REVIEW_REQUIRED' }, { teacher: 74, status: 'REVIEW_REQUIRED' }])('compares teacher score $teacher with original AI=80', ({ teacher, status }) => {
    const comparison = gradingComparison(80, teacher);
    expect(comparison).toMatchObject({ status, threshold_points: 5, version: 'ai-teacher-delta-v2' });
    expect(previewComparison(80, teacher)).toEqual(comparison);
  });
  it('compares zero scores and treats missing baselines as unavailable', () => {
    expect(gradingComparison(0, 5).status).toBe('WITHIN_TOLERANCE');
    expect(gradingComparison(0, 6).status).toBe('REVIEW_REQUIRED');
    expect(gradingComparison(null, 80).status).toBe('UNAVAILABLE');
    expect(gradingComparison(undefined, 80).ai_score).toBeNull();
    expect(gradingComparison(NaN, 80).status).toBe('UNAVAILABLE');
    expect(gradingComparison(80, 101).status).toBe('UNAVAILABLE');
  });
});
