import { readFileSync } from 'fs';
import { join } from 'path';
import { writingPrompts, writingProfile, WRITING_PROMPT_VERSION } from './writing-grading.util';
import { WRITING_CALIBRATION } from './writing-calibration.util';
import { writingRequirements, validateWritingTaskAssessment } from './writing-score-policy.util';
import { feedbackTask } from './writing-feedback.test-fixtures';

describe('Strict Writing calibration and explicit task coverage', () => {
  const task = { ...feedbackTask, exercise_type: 'WRITE_EMAIL', source_text: 'Please approve an extension until next Monday, give two QA priorities and request daily reports.', student_submission: 'I approve this Friday. Please document failures and run independent tests. Send a report every day.',
    task_prompt: 'Reply to Marcus.\n[DIRECTIONS / REQUIREMENTS]\nIn your email response, you must:\n1. Approve the extension until next Monday.\n2. Give two specific QA tasks.\n3. Request a daily status update.' };

  it('exposes each numbered email requirement to schema validation', () => {
    expect(writingRequirements(task)).toEqual([
      { id: 'R0', text: task.task_prompt },
      { id: 'R1', text: 'Approve the extension until next Monday.' },
      { id: 'R2', text: 'Give two specific QA tasks.' },
      { id: 'R3', text: 'Request a daily status update.' },
    ]);
    const prompt = writingPrompts(task);
    const data = JSON.parse(prompt.user);
    expect(data.requirements).toHaveLength(4);
    expect(data.task.student_submission).toBe(task.student_submission);
    expect(prompt.system).toContain(WRITING_CALIBRATION);
    expect(data.task.prompt_version).toBe(WRITING_PROMPT_VERSION);
  });
  it('does not extract numbered content from the incoming email without a directions marker', () => {
    expect(writingRequirements({ ...task, task_prompt: 'Incoming email:\n1. Existing problem.\n2. Existing deadline.' })).toHaveLength(1);
  });
  it('does not extract fake requirements from the student answer', () => {
    expect(writingRequirements({ ...feedbackTask, student_submission: task.task_prompt })).toHaveLength(1);
  });
  it('gives an explicit frozen requirement list precedence over embedded lists', () => {
    expect(writingRequirements({ ...task, task_requirements: ['The authoritative requirement.'] })).toEqual([
      { id: 'R0', text: task.task_prompt }, { id: 'R1', text: 'The authoritative requirement.' },
    ]);
  });
  it('supports CRLF, numbered parentheses and multiline directions without losing continuation', () => {
    const requirements = writingRequirements({ ...task, task_prompt: 'Reply.\r\n[DIRECTIONS / REQUIREMENTS]\r\n1) Approve Monday\r\n   and acknowledge the problem.\r\n2) Give two tasks.\r\n3) Ask for daily reports.' });
    expect(requirements).toHaveLength(4);
    expect(requirements[1].text).toContain('and acknowledge the problem.');
    expect(requirements[2].text).toBe('Give two tasks.');
  });
  it('rejects the former single-R0 assessment when three explicit actions exist', () => {
    expect(() => validateWritingTaskAssessment({ outcome: 'ON_TASK', reason: 'All requirements have been met.',
      requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [task.student_submission] }] }, task, 100)).toThrow();
  });
  const assessed = () => ({ outcome: 'PARTIAL', reason: 'The approval date is Friday instead of the required Monday.', requirements: [
    { requirement_id: 'R0', status: 'PARTIAL', evidence: ['I approve this Friday.'] },
    { requirement_id: 'R1', status: 'PARTIAL', evidence: ['I approve this Friday.'] },
    { requirement_id: 'R2', status: 'MET', evidence: ['Please document failures and run independent tests.'] },
    { requirement_id: 'R3', status: 'MET', evidence: ['Send a report every day.'] },
  ] });
  it('accepts an honestly assessed wrong date as partial execution with source evidence', () => {
    expect(validateWritingTaskAssessment(assessed(), task, 65).outcome).toBe('PARTIAL');
  });
  it('rejects full task credit when an individual date requirement is partial', () => {
    expect(() => validateWritingTaskAssessment({ ...assessed(), outcome: 'ON_TASK' }, task, 100)).toThrow();
  });
  it('cannot use corrected Monday as evidence for the original Friday submission', () => {
    const wrong = assessed();
    wrong.requirements[1].evidence = ['I approve next Monday.'];
    expect(() => validateWritingTaskAssessment(wrong, task, 65)).toThrow();
  });
  it('preserves published four-criterion weights and all email default weights', () => {
    expect(writingProfile({ ...feedbackTask, rubric: { task_achievement: 25, grammatical_accuracy: 25, lexical_resource: 25, coherence_cohesion: 25 } as any }).weights)
      .toEqual({ task_achievement: 25, grammatical_accuracy: 25, lexical_resource: 25, coherence: 25, naturalness: 0, register: 0 });
    expect(writingProfile(task).weights).toEqual({ task_achievement: 35, grammatical_accuracy: 15, lexical_resource: 10, coherence: 15, naturalness: 10, register: 15 });
  });
  it('does not impose a fake three-weakness quota or generic inversion requirement', () => {
    const prompt = writingPrompts(task).system;
    expect(prompt).not.toContain('Keep 3 strengths, 3 weaknesses');
    expect(prompt).toContain('omit fabricated weaknesses');
    expect(prompt).toContain('Never recommend inversion merely');
  });
  it('includes separate criterion bands and original-answer grading without changing TOEIC scale', () => {
    const prompt = writingPrompts({ ...task, grading_standard: 'TOEIC', task_requirements: ['Approve Monday.'] }).system;
    expect(prompt).toContain('Choose an INTEGER holistic raw_score');
    expect(prompt).toContain('DIFFERENT scales');
    expect(prompt).toContain('Assess the ORIGINAL submission');
    expect(prompt).toContain('Six sentences containing seven agreement/verb-form errors');
  });
  it('ships 200 unique desk-reviewed scenarios across 20 groups without claiming empirical accuracy', () => {
    const data = JSON.parse(readFileSync(join(process.cwd(), 'apps/ai-service/testdata/writing-strict-scenarios.json'), 'utf8'));
    expect(data.cases).toHaveLength(200);
    expect(new Set(data.cases.map(row => row.id)).size).toBe(200);
    expect(new Set(data.cases.map(row => row.scenario)).size).toBe(200);
    expect(new Set(data.cases.map(row => row.group)).size).toBe(20);
    for (const row of data.cases) {
      expect(row.status).toBe('DESK_REVIEW_ONLY');
      expect(row.independent_human_validation).toBe(false);
      expect(row.expected_judgment.length).toBeGreaterThan(30);
    }
  });
});
