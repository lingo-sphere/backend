import { SPEAKING_CRITERIA, validatedSpeakingResult } from './speaking-grading.util';
import { validatedDialogueAssessment } from './speaking-dialogue-grading.util';
import { gradeByTeacher } from './teacher-grading.util';
import { SPEAKING_TASK_POLICY } from './speaking-score-policy.util';
import { applySpeakingRubric } from '@apps/practice-service/src/modules/core/services/speaking-policy';
const task = (type = 'ANSWER_QUESTION'): any => ({ task_policy_version: SPEAKING_TASK_POLICY, exercise_type: type, task_prompt: 'Explain why you prefer teamwork.', grading_standard: 'PRACTICAL' });
const result = (goal = 'NO', content = 20): any => ({ audio_evaluated: true, transcript: 'I study English every day.', overall_score: 95,
  goal_accomplished: goal, missing_content: goal === 'YES' ? [] : ['Chưa trả lời nhiệm vụ chính.'],
  criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, k === 'task_achievement' ? content : 98])),
  criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, { comment: 'Đối chiếu audio và nhiệm vụ gốc.', evidence: ['I study English every day.'] }])),
  detailed_feedback: 'Nhận xét nội dung và âm thanh được đánh giá riêng.', strengths: [], weaknesses: [], actionable_tips: [] });
describe('Speaking task gate shared by AI, practice and teacher', () => {
  it('gates an off-task response without lowering acoustic diagnostics', () => {
    const t = task(), grade = validatedSpeakingResult(result(), t.exercise_type, 'PRACTICAL', t);
    expect(grade.overall_score).toBe(0); expect(grade.criteria_scores.pronunciation).toBe(98);
    expect(grade.score_policy.pre_policy_score).toBeGreaterThan(70);
    expect(grade.grading_version).toBe('speaking-v3');
    expect(applySpeakingRubric(grade, t).overall_score).toBe(0);
    expect(gradeByTeacher('SPEAKING', t, { criteria_scores: grade.criteria_scores, task_assessment: grade.task_assessment }).overall_score).toBe(0);
  });
  it('preserves historical results', () => { expect(validatedSpeakingResult(result(), 'ANSWER_QUESTION').overall_score).toBe(95); });
  it('requires structured goals and rejects contradictions', () => {
    for (const raw of [{ ...result(), goal_accomplished: 'UNCERTAIN' }, result('NO', 95), { ...result(), goal_accomplished: undefined }]) expect(() => validatedSpeakingResult(raw, 'ANSWER_QUESTION', 'PRACTICAL', task())).toThrow();
  });
  it('does not allow zero task weight to bypass the gate', () => {
    expect(validatedSpeakingResult(result(), 'ANSWER_QUESTION', 'PRACTICAL', { ...task(), rubric: { grammar: 100 } }).overall_score).toBe(0);
  });
  it('keeps a partially completed free-speaking task below the existing full-goal band', () => {
    const grade = validatedSpeakingResult(result('PARTIAL', 60), 'ANSWER_QUESTION', 'PRACTICAL', task());
    expect(grade.score_policy.pre_policy_score).toBeGreaterThan(79);
    expect(grade.overall_score).toBe(79);
    expect(gradeByTeacher('SPEAKING', task(), { criteria_scores: grade.criteria_scores, task_assessment: grade.task_assessment }).overall_score).toBe(79);
  });
  it('limits reading to reference coverage and keeps Azure measurements intact', () => {
    const t = task('READ_ALOUD'), raw = result('PARTIAL', 40);
    raw.criteria_scores.grammatical_accuracy = null; raw.criteria_scores.lexical_resource = null; raw.acoustic_provider_version = 'azure-speaking-v1';
    const grade = validatedSpeakingResult(raw, t.exercise_type, 'PRACTICAL', t);
    expect(grade.overall_score).toBe(40); expect(grade.criteria_scores.pronunciation).toBe(98);
    expect((grade as any).acoustic_provider_version).toBe('azure-speaking-v1');
    expect(gradeByTeacher('SPEAKING', t, { criteria_scores: grade.criteria_scores, task_assessment: grade.task_assessment }).overall_score).toBe(40);
  });
  it.each([0, 1, 2, 3])('dialogue with %i performed goals uses turn coverage', fulfilled => {
    const ids = [2, 4, 6], t = { ...task('SHORT_DIALOGUE'), dialogue_scenario: { turns: ids.map(turn_number => ({ turn_number, speaker: 'USER', text_en: 'Request a service.', user_guidance: { goal_vi: 'Yêu cầu dịch vụ.' } })) } };
    const heard = ids.map(turn_number => ({ turn_number, audio_evaluated: true, speech_status: 'SPEECH', transcript: 'I study English every day.', pronunciation_observation: 'Clear audio words.', fluency_observation: 'Clear pauses.' }));
    const rows = ids.map((turn_number, i) => ({ ...result(i < fulfilled ? 'YES' : 'NO', i < fulfilled ? 100 : 20), turn_number, user_transcript: heard[i].transcript, feedback: 'Đối chiếu mục tiêu lượt theo lời thực sự nghe được.' }));
    const evidenced = validatedDialogueAssessment({ ...result(), turn_evaluations: rows, acoustic_transcripts: heard }, ids);
    const grade = validatedSpeakingResult(evidenced, t.exercise_type, 'PRACTICAL', t);
    expect(grade.overall_score).toBeLessThanOrEqual(Math.round(fulfilled / 3 * 100));
    const teacher = gradeByTeacher('SPEAKING', t, { criteria_scores: grade.criteria_scores, task_assessment: grade.task_assessment });
    expect(teacher.overall_score).toBe(grade.overall_score); expect(teacher.score_policy).toEqual(grade.score_policy);
  });
  it('rejects a high TOEIC band for a completely unrelated response', () => {
    const t = { ...task('OPINION_RESPONSE'), grading_standard: 'TOEIC' };
    expect(() => validatedSpeakingResult({ ...result(), raw_score: 5 }, t.exercise_type, 'TOEIC', t)).toThrow();
    expect(validatedSpeakingResult({ ...result(), raw_score: 0 }, t.exercise_type, 'TOEIC', t).overall_score).toBe(0);
  });
});
