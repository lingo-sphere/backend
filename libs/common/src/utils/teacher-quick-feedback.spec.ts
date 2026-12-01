import { gradeByTeacher, teacherRubric } from './teacher-grading.util';
import { composeTeacherFeedback, selectQuickOutcome } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.quick.feedback';
import { emptyTeacherDraft, teacherDraftInput } from '../../../../../frontend-admin/src/features/submissions/helpers/teacher.grading';

describe('teacher quick feedback', () => {
  const task = { task_prompt: 'Explain teamwork.', exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', grading_version: 'writing-v2' };
  const rubric = teacherRubric('WRITING', task);
  const scores = Object.fromEntries(rubric.criteria.map(c => [c.key, c.applicable ? 80 : null]));
  it('offers only findings applicable to the task and skill', () => {
    expect(rubric.quick_feedback.some(item => item.code === 'sentence_structure')).toBe(true);
    expect(rubric.quick_feedback.some(item => item.code === 'pronunciation')).toBe(false);
    const read = teacherRubric('SPEAKING', { ...task, exercise_type: 'READ_ALOUD' });
    expect(read.quick_feedback.some(item => item.code === 'pronunciation')).toBe(true);
    expect(read.quick_feedback.some(item => item.code === 'sentence_structure')).toBe(false);
  });
  it('persists selected findings without changing criterion or overall scores', () => {
    const original = gradeByTeacher('WRITING', task, { criteria_scores: scores });
    const tagged = gradeByTeacher('WRITING', task, { criteria_scores: scores, feedback_tags: ['sentence_structure'] });
    expect(tagged.feedback_tags).toEqual(['sentence_structure']);
    expect(tagged.overall_score).toBe(original.overall_score);
    expect(tagged.criteria_scores).toEqual(original.criteria_scores);
  });
  it.each([{ tags: ['unknown'] }, { tags: ['pronunciation'] }, { tags: ['sentence_structure', 'sentence_structure'] }, { tags: null }, { tags: 'sentence_structure' }])(
    'rejects invalid, duplicate or inapplicable feedback tags %j', ({ tags }) => {
      expect(() => gradeByTeacher('WRITING', task, { criteria_scores: scores, feedback_tags: tags as any })).toThrow();
    },
  );
  const gated = { ...rubric, task_policy: { version: 'writing-task-gate-v1', partial_caps_enabled: true, requirements: [{ id: 'R0', text: 'Explain teamwork.' }] } };
  it('generates feedback without overwriting the teacher note or inventing evidence', () => {
    const draft = selectQuickOutcome(gated, { ...emptyTeacherDraft(), feedbackTags: ['sentence_structure'] }, 'ON_TASK');
    expect(draft.requirements).toEqual({});
    expect(teacherDraftInput(gated, draft)).toBeNull();
    const note = 'Specific correction: use a complete main clause.';
    const feedback = composeTeacherFeedback(gated, draft, note);
    expect(feedback).toContain(note);
    expect(feedback).toContain(rubric.quick_feedback.find(item => item.code === 'sentence_structure')!.comment);
    expect(composeTeacherFeedback(gated, { ...draft, feedbackTags: [] }, note)).not.toContain('Cần sửa cấu trúc');
  });
  it('preserves a custom reason when changing the quick outcome', () => {
    const draft = { ...emptyTeacherDraft(), reason: 'The response discusses a different question.' };
    expect(selectQuickOutcome(gated, draft, 'PARTIAL').reason).toBe(draft.reason);
  });
  it('applies the existing off-topic task gate without inventing fulfilled requirements', () => {
    const draft = selectQuickOutcome(gated, emptyTeacherDraft(), 'OFF_TOPIC');
    expect(draft.scores.task_achievement).toBe('0');
    expect(draft.requirements.R0).toEqual({ status: 'MISSING', evidence: '' });
    expect(draft.scores.grammatical_accuracy).toBeUndefined();
  });
  it('ignores stale findings on keep-AI/legacy feedback composition', () => {
    expect(composeTeacherFeedback(undefined, { ...emptyTeacherDraft(), feedbackTags: ['sentence_structure'] }, ' Teacher note ')).toBe('Teacher note');
  });
});
