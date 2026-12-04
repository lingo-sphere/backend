import { createHash } from 'crypto';
import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { validatedSpeakingResult } from '@libs/common/src/utils/speaking-grading.util';
import { teacherRubric } from '@libs/common/src/utils/teacher-grading.util';
import { speakingGradingFailure, speakingRetryPlan } from '@libs/common/src/utils/speaking-grading-failure.util';
import { courseGradingRetry } from '@libs/common/src/utils/course-grading-retry.util';
import { normalizeAzureAssessment } from '@libs/common/src/utils/azure-speaking.util';

const clone = (x: any) => JSON.parse(JSON.stringify(x));
const acoustic = () => ({ version: 'azure-speaking-v1', provider: 'AZURE_SPEECH', result_ids: ['measured'], mode: 'UNSCRIPTED', locale: 'en-US',
  transcript: 'I would like some tea.', speech_status: 'SPEECH', duration_seconds: 4, accuracy: 80, fluency: 70, prosody: null,
  completeness: 100, confidence: 0.9, words: [{ word: 'tea', accuracy: 80, error_type: 'None', offset_seconds: 1, duration_seconds: 0.5, phonemes: [] }], omitted_words: [], inserted_words: [] });
const context = { user_id: 'learner', request_id: 'same-submission', exercise_id: 'same-exercise' };
const audio = Buffer.alloc(300, 1).toString('base64');
const reading = () => currentSpeakingTask({ exercise_type: 'READ_ALOUD', task_prompt: 'Read the announcement.', reference_text: 'I would like some tea.', audio_data: audio,
  rubric: { pronunciation: 40, fluency: 30, grammar: 5, vocabulary: 10, coherence: 15 } });
const dialogue = () => currentSpeakingTask({ exercise_type: 'SHORT_DIALOGUE', task_prompt: 'Order tea and confirm the order.', dialogue_scenario: { turns: [
  { turn_number: 1, speaker: 'AI', text_en: 'What would you like?' },
  { turn_number: 2, speaker: 'USER', user_guidance: { goal_vi: 'Order tea.' } },
  { turn_number: 3, speaker: 'AI', text_en: 'Please confirm your order.' },
  { turn_number: 4, speaker: 'USER', user_guidance: { goal_vi: 'Confirm tea.' } },
] }, dialogue_turns_audio: [2, 4].map(turn_number => ({ turn_number, speaker: 'USER', audio_data: audio, mime_type: 'audio/webm' })) });
function turn(turn_number: number, bad = false) {
  return { turn_number, language_control: { grammatical_accuracy: bad ? 'PERVASIVE_ERRORS' : 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
    goal_accomplished: 'YES', missing_content: [], criteria_scores: { grammatical_accuracy: 85, lexical_resource: 85, task_achievement: 85, naturalness: 85 },
    criteria_feedback: Object.fromEntries(['grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness'].map(k => [k, { comment: 'Có đủ minh chứng cho nhận định.', evidence: ['I would like some tea.'] }])),
    feedback: 'Đã nêu đúng yêu cầu.', better_alternative: 'I would like some tea, please.' };
}
function completion(turns: any[]) {
  return { success: true, model: 'mock', tokens_used: 10, input_tokens: 7, output_tokens: 3, cost_usd: 0.001, processing_time_ms: 0,
    json: { turn_evaluations: turns, grammar_errors: [], vocabulary_errors: [], strengths: [], weaknesses: [], actionable_tips: [], covered_ideas: [], missing_ideas: [], detailed_feedback: 'Đánh giá hội thoại.' }, text: '' };
}
function fixture() {
  const entries = new Map<string, any>();
  const hash = (v: any) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
  const cache = { generateHash: hash,
    getCachedResponse: jest.fn(async (_type, key) => entries.has(hash(key)) ? clone(entries.get(hash(key))) : null),
    setCachedResponse: jest.fn(async (_type, key, value) => { entries.set(hash(key), clone(value)); }) };
  const azure = { assess: jest.fn(async () => acoustic()) };
  const engine = { generateMultimodalCompletion: jest.fn(async (_parts: any, _prompt: string, _options: any) => completion([turn(2), turn(4)])) };
  return { azure, engine, cache, grader: new AzureSpeakingGraderService(azure as any, engine as any, cache as any) };
}

describe('Speaking resilience without paid provider calls', () => {
  it('does not count Azure omission placeholders as words actually spoken or reject their missing timestamps', () => {
    const result = normalizeAzureAssessment([{ RecognitionStatus: 'Success', Duration: 20000000, NBest: [{
      Display: 'Good.', Confidence: 0.9, PronunciationAssessment: { FluencyScore: 70 }, Words: [
        { Word: 'good', Offset: 0, Duration: 1000000, PronunciationAssessment: { AccuracyScore: 80, ErrorType: 'None' } },
        { Word: 'morning', PronunciationAssessment: { ErrorType: 'Omission' } },
        { Word: 'everyone', PronunciationAssessment: { ErrorType: 'Omission' } },
      ],
    }] }], 2, 'Good morning everyone.', 'en-US', ['result']);
    expect(result.words.map(w => w.word)).toEqual(['good']);
    expect(result.completeness).toBe(33.33);
    expect(result.omitted_words).toEqual(['morning', 'everyone']);
  });
  it.each([2.5, 30, 100])('completes partial/full reference coverage %s without Gemini or invented language scores', async coverage => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), completeness: coverage });
    const task = reading();
    const completion = await f.grader.grade(task, context);
    const result = validatedSpeakingResult(completion.json, 'READ_ALOUD', 'PRACTICAL', task);
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
    expect(result.overall_score).toBeLessThanOrEqual(coverage);
    expect(result.criteria_scores.grammatical_accuracy).toBeNull();
    expect(result.criteria_scores.lexical_resource).toBeNull();
    expect(result.criteria_scores.naturalness).toBeNull();
    expect(result.grammar_errors).toEqual([]);
    expect(completion.tokens_used).toBe(0);
    expect(teacherRubric('SPEAKING', task).criteria.find(c => c.key === 'naturalness')!.applicable).toBe(false);
  });
  it.each([0.09, 0.2, 0.29])('does not turn uncertain recognition confidence %s into a zero or a guessed grade', async confidence => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), confidence });
    await expect(f.grader.grade(reading(), context)).rejects.toThrow('SPEAKING_AUDIO_REVIEW_REQUIRED');
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('does not assume an empty recognition result proves silence', async () => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), transcript: '', speech_status: 'NO_SPEECH', words: [], accuracy: 0, fluency: 0 });
    await expect(f.grader.grade(reading(), context)).rejects.toThrow('SPEAKING_AUDIO_REVIEW_REQUIRED');
  });
  it('repairs only the rejected dialogue turn and restores validated turns without another LLM call', async () => {
    const f = fixture();
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(completion([turn(2), turn(4, true)]))
      .mockResolvedValueOnce(completion([turn(4)]));
    const result = await f.grader.grade(dialogue(), context);
    expect(result.success).toBe(true);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    expect(f.engine.generateMultimodalCompletion.mock.calls[1][1]).toContain('giữ đúng turn_number [4]');
    expect((result.json as any).turn_evaluations).toHaveLength(2);
    await f.grader.grade(dialogue(), context);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    const key = f.cache.setCachedResponse.mock.calls[0][1];
    expect(JSON.stringify(key)).not.toContain(audio);
    expect(key.user_id).toBe('learner');
  });
  it('retains good turns across a failed attempt; neither a final score nor a failed turn is cached', async () => {
    const f = fixture();
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(completion([turn(2), turn(4, true)]))
      .mockResolvedValueOnce(completion([turn(4, true)]));
    const failed = await f.grader.grade(dialogue(), context);
    expect(failed.success).toBe(false); expect(failed.json).toBeNull();
    expect(failed.speaking_progress).toEqual({ completed_turns: [2], pending_turns: [4] });
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(completion([turn(4)]));
    const retry = await f.grader.grade(dialogue(), context);
    expect(retry.success).toBe(true);
    expect(retry.speaking_progress).toEqual({ completed_turns: [2, 4], pending_turns: [] });
    expect(f.engine.generateMultimodalCompletion.mock.calls[2][1]).toContain('giữ đúng turn_number [4]');
  });
  it.each([undefined, null])('normalizes omitted diagnostics %s without a repair when core dialogue evidence is valid', async missing => {
    const f = fixture(); const row: any = completion([turn(2), turn(4)]);
    row.json.grammar_errors = missing; row.json.vocabulary_errors = missing;
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(row);
    const result: any = await f.grader.grade(dialogue(), context);
    expect(result.success).toBe(true);
    expect(result.json.grammar_errors).toEqual([]); expect(result.json.vocabulary_errors).toEqual([]);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
  });
  it('still repairs malformed diagnostics rather than masking an invalid non-array value', async () => {
    const f = fixture(); const row: any = completion([turn(2), turn(4)]); row.json.grammar_errors = 'not an array';
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(row);
    expect((await f.grader.grade(dialogue(), context)).success).toBe(true);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });
  it('does not let omitted diagnostics hide missing required turns', async () => {
    const f = fixture(); const row: any = completion([turn(2)]); delete row.json.grammar_errors; delete row.json.vocabulary_errors;
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(row);
    expect((await f.grader.grade(dialogue(), context)).success).toBe(true);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });
  it.each([0.3, 0.4, 0.49])('grades reference audio at confidence %s with a visible warning and unchanged coverage caps', async confidence => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), confidence, completeness: 30 });
    const task = reading(); const result: any = await f.grader.grade(task, context);
    expect(result.success).toBe(true);
    expect(result.json.transcription_warnings).toEqual([expect.objectContaining({ turn_number: 0 })]);
    expect(validatedSpeakingResult(result.json, 'READ_ALOUD', 'PRACTICAL', task).overall_score).toBeLessThanOrEqual(30);
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('grades medium-confidence dialogue with warnings while retaining every required turn', async () => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), confidence: 0.4 });
    const result: any = await f.grader.grade(dialogue(), context);
    expect(result.success).toBe(true); expect(result.json.turn_evaluations).toHaveLength(2);
    expect(result.json.transcription_warnings.map((t: any) => t.turn_number)).toEqual([2, 4]);
  });
  it('keeps strict course confidence requirements unchanged', async () => {
    const f = fixture(); f.azure.assess.mockResolvedValue({ ...acoustic(), confidence: 0.4 });
    await expect(f.grader.grade({ ...reading(), course_grading_policy: 'course-evidence-v1' }, context)).rejects.toThrow('COURSE_AUDIO_REVIEW_REQUIRED');
  });
  it('repairs a successful response missing JSON only once and keeps its real token cost', async () => {
    const f = fixture(); const bad: any = completion([]); bad.json = null;
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(bad).mockResolvedValueOnce(completion([turn(2), turn(4)]));
    const result = await f.grader.grade(dialogue(), context);
    expect(result.success).toBe(true);
    expect(result.tokens_used).toBe(20);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });
  it('does not reuse a turn checkpoint across learners', async () => {
    const f = fixture();
    await f.grader.grade(dialogue(), context);
    await f.grader.grade(dialogue(), { ...context, user_id: 'another-learner' });
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });
  it('bounds background retries to three attempts with delayed scheduling, without retrying evidence errors', () => {
    expect(speakingRetryPlan('AZURE_TIMEOUT', 1, true, 1000, 0)).toMatchObject({ retry: true, next_grading_at: new Date(6000) });
    expect(speakingRetryPlan('AZURE_TIMEOUT', 2, true, 1000, 0)).toMatchObject({ retry: true, next_grading_at: new Date(11000) });
    expect(speakingRetryPlan('AZURE_TIMEOUT', 3, true, 1000, 0)).toMatchObject({ retry: false, next_grading_at: null });
    expect(speakingRetryPlan('AZURE_TIMEOUT', 1, false).retry).toBe(false);
    expect(speakingRetryPlan('SPEAKING_AUDIO_REVIEW_REQUIRED', 1, true).retry).toBe(false);
    for (const code of ['SPEAKING_GRAMMAR_ERRORS_MISSING', 'SPEAKING_LANGUAGE_EVIDENCE_INVALID', 'SPEAKING_TURN_MISSING']) {
      expect(speakingRetryPlan(code, 1, true, 1000, 0)).toMatchObject({ category: 'RESULT_VALIDATION', retry: true, next_grading_at: new Date(6000) });
      expect(speakingRetryPlan(code, 3, true).retry).toBe(false);
      expect(speakingRetryPlan(code, 1, false).retry).toBe(false);
    }
    expect(courseGradingRetry('SPEAKING_AUDIO_REVIEW_REQUIRED', 1).status).toBe('REVIEW_REQUIRED');
    expect(courseGradingRetry('SPEAKING_LANGUAGE_EVIDENCE_INVALID', 1).status).toBe('REVIEW_REQUIRED');
  });
  it.each([
    ['AZURE_TIMEOUT', 'PROVIDER_TRANSIENT', true], ['SPEAKING_PROVIDER_UNAVAILABLE', 'PROVIDER_TRANSIENT', true],
    ['SPEAKING_AUDIO_REVIEW_REQUIRED', 'EVIDENCE_REVIEW', false], ['SPEAKING_LANGUAGE_EVIDENCE_INVALID', 'RESULT_VALIDATION', false],
    ['AZURE_RESULT_INVALID', 'RESULT_VALIDATION', false], ['AUDIO_DECODE_FAILED', 'AUDIO_INPUT', false],
  ])('classifies %s without converting it into a score', (code, category, retryable) => {
    expect(speakingGradingFailure(code as string)).toMatchObject({ category, retryable });
  });
  it.each([[4, 1], [1, 2]])('allocates dialogue turns according to configured workers=%s (peak audio calls=%s)', async (workers, expected) => {
    const f = fixture(); let active = 0, maximum = 0;
    f.azure.assess.mockImplementation(async () => {
      maximum = Math.max(maximum, ++active); await new Promise(resolve => setTimeout(resolve, 5)); active--; return acoustic();
    });
    const config = { get: (key: string) => ({ AI_GRADING_MAX_CONCURRENT: '4', SPEAKING_GRADING_MAX_WORKERS: String(workers) })[key] };
    const grader = new AzureSpeakingGraderService(f.azure as any, f.engine as any, f.cache as any, config as any);
    expect((await grader.grade(dialogue(), context)).success).toBe(true); expect(maximum).toBe(expected);
  });

});
