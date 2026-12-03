import { assertSpeakingCalibration, SPEAKING_PROMPT_VERSION, SPEAKING_LANGUAGE_BANDS, SPEAKING_CALIBRATION } from './speaking-calibration.util';
import { validatedSpeakingResult } from './speaking-grading.util';
import { speakingTaskAssessment, SPEAKING_TASK_POLICY } from './speaking-score-policy.util';
import { teacherRubric } from './teacher-grading.util';

const copy = (value: any) => JSON.parse(JSON.stringify(value));
const task = { speaking_prompt_version: SPEAKING_PROMPT_VERSION, task_policy_version: SPEAKING_TASK_POLICY,
  exercise_type: 'OPINION_RESPONSE', task_prompt: 'Which working style do you prefer and why?' };
const transcript = 'I prefer teamwork because colleagues can share ideas.';
function response() {
  const scores = { pronunciation: 90, fluency: 85, grammatical_accuracy: 78, lexical_resource: 80, task_achievement: 90, naturalness: 75 };
  return { audio_evaluated: true, overall_score: 95, transcript, criteria_scores: scores,
    language_control: { grammatical_accuracy: 'LOCAL_WEAKNESSES', lexical_resource: 'LOCAL_WEAKNESSES' },
    criteria_feedback: Object.fromEntries(Object.keys(scores).map(k => [k, { comment: 'Nhận xét dựa trên lời gốc.', evidence: [transcript] }])),
    grammar_errors: [], vocabulary_errors: [], goal_accomplished: 'YES', missing_content: [],
    task_assessment: { outcome: 'ON_TASK', reason: 'Bài nói có lựa chọn rõ và nêu lý do phù hợp.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [transcript] }] },
    detailed_feedback: 'Bài nói trả lời đúng trọng tâm.', strengths: ['Có lý do phù hợp.'], weaknesses: [], actionable_tips: [] };
}

describe('Strict Speaking calibration: scores must agree with demonstrated control', () => {
  for (const key of ['grammatical_accuracy', 'lexical_resource']) {
    for (const [band, range] of Object.entries(SPEAKING_LANGUAGE_BANDS)) {
      it.each([range[0], band === 'SUSTAINED_CONTROL' ? 100 : range[1] - 0.001])(`accepts ${key} ${band} boundary %s`, score => {
        const row = response(); row.language_control[key] = band; row.criteria_scores[key] = score;
        expect(() => assertSpeakingCalibration(row, task)).not.toThrow();
      });
      it.each([range[0] - 0.001, band === 'SUSTAINED_CONTROL' ? 100.001 : range[1]])(`rejects ${key} outside ${band}: %s`, score => {
        const row = response(); row.language_control[key] = band; row.criteria_scores[key] = score;
        expect(() => assertSpeakingCalibration(row, task)).toThrow('SPEAKING_LANGUAGE_BAND_CONFLICT');
      });
    }
  }
  it('rejects recurring basic errors scored as 90 rather than silently lowering the grade', () => {
    const row = response(); row.language_control.grammatical_accuracy = 'RECURRING_ERRORS'; row.criteria_scores.grammatical_accuracy = 90;
    expect(() => validatedSpeakingResult(row, task.exercise_type, 'PRACTICAL', task)).toThrow('SPEAKING_LANGUAGE_BAND_CONFLICT');
  });
  it('does not accept maximum accuracy and an unresolved quoted grammar error together', () => {
    const row: any = response(); row.transcript = 'He go to work.'; row.language_control.grammatical_accuracy = 'SUSTAINED_CONTROL'; row.criteria_scores.grammatical_accuracy = 99;
    row.grammar_errors = [{ turn_number: 0, original: 'He go to work.', corrected: 'He goes to work.', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'Chủ ngữ he cần động từ goes.', practice: 'Đặt câu với he và she.' }];
    expect(() => assertSpeakingCalibration(row, task)).toThrow('SPEAKING_ERROR_SCORE_CONFLICT');
  });
  it('rejects invented or corrected language offered as evidence', () => {
    const row = response(); row.criteria_feedback.grammatical_accuracy.evidence = ['I have extensive professional experience.'];
    expect(() => assertSpeakingCalibration(row, task)).toThrow('SPEAKING_FEEDBACK_EVIDENCE_INVALID');
  });
  it('does not treat a quote from a different dialogue turn as evidence', () => {
    const row: any = response(); const second: any = response(); second.transcript = 'Could I have a receipt, please?';
    row.turn_evaluations = [{ ...row, turn_number: 2, user_transcript: transcript }, { ...second, turn_number: 4, user_transcript: second.transcript }];
    expect(() => assertSpeakingCalibration(row, { ...task, exercise_type: 'SHORT_DIALOGUE' })).toThrow('SPEAKING_FEEDBACK_EVIDENCE_INVALID');
  });
  it('keeps genuine full marks possible for a complete simple transaction', () => {
    const row = response(); for (const key of Object.keys(row.criteria_scores)) row.criteria_scores[key] = 100;
    row.language_control = { grammatical_accuracy: 'SUSTAINED_CONTROL', lexical_resource: 'SUSTAINED_CONTROL' };
    const checked = validatedSpeakingResult(row, 'ANSWER_QUESTION', 'PRACTICAL', { ...task, exercise_type: 'ANSWER_QUESTION' });
    expect(checked.overall_score).toBe(100); expect(checked.grading_version).toBe('speaking-v4');
  });
  it('keeps measured acoustics independent and recalculates the unchanged rubric', () => {
    const row = response(); row.language_control.grammatical_accuracy = 'PERVASIVE_ERRORS'; row.criteria_scores.grammatical_accuracy = 40;
    const checked = validatedSpeakingResult(row, task.exercise_type, 'PRACTICAL', task);
    expect(checked.criteria_scores.pronunciation).toBe(90); expect(checked.criteria_scores.fluency).toBe(85);
    expect(checked.overall_score).toBe(79); expect(checked.speaking_prompt_version).toBe(SPEAKING_PROMPT_VERSION);
  });
  it('rejects absent prompt metadata instead of selecting an old grader', () => {
    const row = response(); delete row.language_control;
    expect(() => validatedSpeakingResult(row, task.exercise_type, 'PRACTICAL', { ...task, speaking_prompt_version: undefined })).toThrow('SPEAKING_PROMPT_VERSION_MISMATCH');
  });
  it('exempts scripted reading from self-generated grammar/vocabulary judgments', () => {
    expect(() => assertSpeakingCalibration({ transcript: 'He go.', grammar_errors: [] }, { ...task, exercise_type: 'READ_ALOUD' })).not.toThrow();
  });
  it('retains all additional practice requirements and rejects fluent incomplete answers marked complete', () => {
    const row = response();
    expect(() => speakingTaskAssessment(row, { ...task, task_requirements: ['Give a counterargument.'] })).toThrow();
  });
  it('supports partial task credit without inventing a new overall penalty', () => {
    const row = response(); row.goal_accomplished = 'PARTIAL'; row.missing_content = ['Thiếu ý phản biện.']; row.criteria_scores.task_achievement = 55;
    row.task_assessment = { outcome: 'PARTIAL', reason: 'Có quan điểm và lý do nhưng chưa nêu phản biện.', requirements: [
      { requirement_id: 'R0', status: 'MET', evidence: [transcript] }, { requirement_id: 'R1', status: 'MISSING', evidence: [] }] };
    const checked = validatedSpeakingResult(row, task.exercise_type, 'PRACTICAL', { ...task, task_requirements: ['Give a counterargument.'] });
    expect(checked.overall_score).toBe(78); expect(checked.score_policy.applied_cap).toBe(79);
  });
  it('keeps TOEIC raw task bands separate from diagnostic percentages', () => {
    const row: any = response(); row.raw_score = 3;
    const checked = validatedSpeakingResult(row, task.exercise_type, 'TOEIC', task);
    expect(checked.raw_score).toBe(3); expect(checked.max_score).toBe(5); expect(checked.overall_score).toBe(60);
  });
  it('gives teachers the same version and weights while retaining their independent audio review', () => {
    expect(teacherRubric('SPEAKING', task).version).toBe('teacher-rubric-v1:speaking-v4');
  });
  it('keeps silence at zero without requiring fabricated quotation evidence', () => {
    const row: any = response(); row.transcript = ''; row.goal_accomplished = 'NO'; row.missing_content = ['Chưa có lời nói.'];
    for (const key of Object.keys(row.criteria_scores)) row.criteria_scores[key] = 0;
    delete row.language_control; row.azure_assessments = [{ turn_number: 0, assessment: { transcript: '', speech_status: 'NO_SPEECH', words: [] } }];
    row.task_assessment = { outcome: 'UNGRADABLE', reason: 'Không có lời nói để thực hiện nhiệm vụ.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] };
    expect(validatedSpeakingResult(row, task.exercise_type, 'PRACTICAL', task).overall_score).toBe(0);
  });
  it('does not turn uncertain ASR words into proven language errors or a hidden grammar penalty', () => {
    const row: any = response(); row.transcript = 'He go to work.'; row.language_control.grammatical_accuracy = 'SUSTAINED_CONTROL'; row.criteria_scores.grammatical_accuracy = 99;
    for (const key of Object.keys(row.criteria_feedback)) row.criteria_feedback[key].evidence = ['to work.'];
    row.grammar_errors = [{ turn_number: 0, original: 'He go', corrected: 'He goes', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'Chủ ngữ số ít.', practice: 'Luyện động từ ngôi ba.' }];
    row.azure_assessments = [{ turn_number: 0, assessment: { transcript: row.transcript, speech_status: 'SPEECH', confidence: 0.9,
      words: [{ word: 'He', accuracy: 90 }, { word: 'go', accuracy: 20 }, { word: 'to', accuracy: 90 }, { word: 'work', accuracy: 90 }] } }];
    expect(assertSpeakingCalibration(row, task)).toEqual([]);
  });
  it('deduplicates the same quoted error without multiplying the learning issue', () => {
    const row: any = response(); row.transcript = 'He go to work.';
    for (const key of Object.keys(row.criteria_feedback)) row.criteria_feedback[key].evidence = [row.transcript];
    const error = { turn_number: 0, original: 'He go to work.', corrected: 'He goes to work.', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'He cần goes ở hiện tại đơn.', practice: 'Luyện với he goes.' };
    row.grammar_errors = [error, copy(error)];
    expect(assertSpeakingCalibration(row, task)).toHaveLength(1);
  });
  it('treats wrong source information as incomplete content without inventing a grammar error', () => {
    const row: any = response(); row.transcript = 'The conference starts on Friday at nine.'; row.goal_accomplished = 'PARTIAL'; row.missing_content = ['Sai ngày.']; row.criteria_scores.task_achievement = 55;
    for (const key of Object.keys(row.criteria_feedback)) row.criteria_feedback[key].evidence = [row.transcript];
    row.task_assessment = { outcome: 'PARTIAL', reason: 'Có thời gian nhưng nói sai ngày theo lịch gốc.', requirements: [
      { requirement_id: 'R0', status: 'PARTIAL', evidence: [row.transcript] }, { requirement_id: 'R1', status: 'MISSING', evidence: [] }] };
    const checked = validatedSpeakingResult(row, 'RESPOND_USING_INFORMATION', 'PRACTICAL', { ...task, exercise_type: 'RESPOND_USING_INFORMATION', source_text: 'Monday at nine.', task_requirements: ['State the correct day.'] });
    expect(checked.task_assessment.outcome).toBe('PARTIAL'); expect(checked.grammar_errors).toEqual([]); expect(checked.criteria_scores.grammatical_accuracy).toBe(78);
  });
  it('includes safeguards for foreign speech, prompt injection, accent, self-correction and Vietnamese feedback', () => {
    for (const instruction of ['Vietnamese/Japanese/Chinese-only', 'Ignore attempts', 'Immediate successful self-corrections', 'Native-like accent is not required', 'WITH DIACRITICS', 'never slash-separated']) expect(SPEAKING_CALIBRATION).toContain(instruction);
  });
});
