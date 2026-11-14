import { validatedWritingResult, writingProfile, writingPrompts, WritingTask } from './writing-grading.util';
import { feedbackTask, feedbackOutput } from './writing-feedback.test-fixtures';
import { gradeByTeacher } from './teacher-grading.util';
import { applyWritingScorePolicy, WritingTaskAssessment, WritingTaskAssessmentError } from './writing-score-policy.util';
import { writingOutputSchema } from './writing-output-schema.util';

const task: WritingTask = { ...feedbackTask, grading_version: 'writing-v4', exercise_type: 'DESCRIBE_PICTURE', task_prompt: 'Describe the bronze statue in the plaza.', image_description: 'A bronze statue stands in a European plaza.',
  student_submission: 'I study English every day because I want to communicate with people.', rubric: { task_achievement: 25, grammar: 25, vocabulary: 25, coherence_cohesion: 25 } };
const offTopic = (): WritingTaskAssessment => ({ outcome: 'OFF_TOPIC', reason: 'Bài nói về việc học tiếng Anh thay vì mô tả tượng trong ảnh.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] });
function raw() {
  return { ...feedbackOutput(task), grammar_errors: [], criteria_scores: { task_achievement: 0, grammatical_accuracy: 90, lexical_resource: 85, coherence: 90, naturalness: 85, register: 85 }, task_assessment: offTopic() };
}
describe('Writing v4 task gate across AI and teacher', () => {
  it('replays W3 scores: 66 weighted, final zero, language diagnostics unchanged', () => {
    const result = validatedWritingResult(raw(), task);
    expect(result).toMatchObject({ grading_version: 'writing-v4', overall_score: 0, raw_score: 0, score_policy: { pre_policy_score: 66, final_score: 0, applied_cap: 0 }, criteria_scores: { grammatical_accuracy: 90, lexical_resource: 85 } });
    expect(validatedWritingResult(result, task)).toEqual(result);
    const teacher = gradeByTeacher('WRITING', task, { criteria_scores: raw().criteria_scores, task_assessment: offTopic() });
    expect(teacher.overall_score).toBe(result.overall_score);
    expect(teacher.score_policy).toEqual((result as any).score_policy);
  });
  it('does not rewrite v3 or unversioned historical results', () => {
    for (const version of ['writing-v3', undefined] as const) {
      const result = validatedWritingResult(raw(), { ...task, grading_version: version });
      expect(result.overall_score).toBe(66);
      expect((result as any).score_policy).toBeUndefined();
    }
  });
  it.each([[85, 40, 70, 80, 69], [100, 100, 100, 100, 100]])('keeps on-task W1/W2 weighted results', (achievement, grammar, vocab, coherence, expected) => {
    const currentTask = { ...task, student_submission: 'A bronze statue stands in the plaza.' };
    const input = raw(); input.improved_version = currentTask.student_submission;
    input.task_assessment = { outcome: 'ON_TASK', reason: 'Bài đã thực hiện đầy đủ nhiệm vụ theo yêu cầu.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [currentTask.student_submission] }] };
    input.criteria_scores = { ...input.criteria_scores, task_achievement: achievement, grammatical_accuracy: grammar, lexical_resource: vocab, coherence };
    expect(validatedWritingResult(input, currentTask).overall_score).toBe(expected);
  });
  it('gates even a rubric with zero task weight', () => {
    const result = validatedWritingResult(raw(), { ...task, rubric: { grammar: 100 } });
    expect(result.overall_score).toBe(0);
    expect((result as any).score_policy.pre_policy_score).toBe(90);
  });
  it.each(['missing', 'contradictory-score', 'uncertain', 'invented-quote', 'duplicate-id', 'unknown-id'])('rejects %s task evidence', mode => {
    const input: any = raw();
    if (mode === 'missing') delete input.task_assessment;
    if (mode === 'contradictory-score') input.criteria_scores.task_achievement = 95;
    if (mode === 'uncertain') input.task_assessment.outcome = 'UNCERTAIN';
    if (mode === 'invented-quote') input.task_assessment.requirements[0].evidence = ['I described a statue.'];
    if (mode === 'duplicate-id') input.task_assessment.requirements.push(input.task_assessment.requirements[0]);
    if (mode === 'unknown-id') input.task_assessment.requirements[0].requirement_id = 'invented';
    expect(() => validatedWritingResult(input, task)).toThrow(WritingTaskAssessmentError);
  });
  it('requires task assessment in the native schema and supplies frozen requirement IDs', () => {
    const schema: any = writingOutputSchema({ ...task, task_requirements: ['Mention the statue.'] });
    expect(schema.required).toContain('task_assessment');
    expect(schema.properties.task_assessment.properties.requirements.items.properties.requirement_id.enum).toEqual(['R0', 'R1']);
    expect(JSON.parse(writingPrompts(task).user).requirements[0].text).toBe(task.task_prompt);
    expect(writingProfile(task).version).toBe('writing-v4');
  });
  it('distinguishes partial fulfillment and leaves uncalibrated partial caps disabled', () => {
    const currentTask = { ...task, student_submission: 'A bronze statue stands.', task_requirements: ['Describe where the statue stands.'] };
    const input = raw(); input.criteria_scores.task_achievement = 60;
    input.improved_version = currentTask.student_submission;
    input.task_assessment = { outcome: 'PARTIAL', reason: 'Đã mô tả tượng nhưng chưa nêu vị trí của bức tượng.', requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: [currentTask.student_submission] }, { requirement_id: 'R1', status: 'MISSING', evidence: [] }] };
    const result = validatedWritingResult(input, currentTask);
    expect(result.overall_score).toBe(81);
    expect((result as any).score_policy).toMatchObject({ applied_cap: null, partial_caps_enabled: false });
  });
  it('rejects teacher outcome/criterion contradiction using the same validator', () => {
    expect(() => gradeByTeacher('WRITING', task, { criteria_scores: { ...raw().criteria_scores, task_achievement: 95 }, task_assessment: offTopic() })).toThrow(WritingTaskAssessmentError);
    expect(() => gradeByTeacher('WRITING', task, { criteria_scores: raw().criteria_scores })).toThrow(WritingTaskAssessmentError);
  });
  it('preserves TOEIC picture band 1 and rejects unrelated email/opinion high bands', () => {
    expect(applyWritingScorePolicy('TOEIC', 'DESCRIBE_PICTURE', 1, offTopic()).final_score).toBe(1);
    expect(() => applyWritingScorePolicy('TOEIC', 'DESCRIBE_PICTURE', 3, offTopic())).toThrow();
    for (const type of ['WRITE_EMAIL', 'EXPRESS_OPINION']) {
      expect(applyWritingScorePolicy('TOEIC', type, 0, offTopic()).final_score).toBe(0);
      expect(() => applyWritingScorePolicy('TOEIC', type, 3, offTopic())).toThrow();
    }
  });
});
