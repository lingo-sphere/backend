import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { AiEvaluationService } from './ai-evaluation.service';
import { SPEAKING_PROMPT_VERSION } from '@libs/common/src/utils/speaking-calibration.util';
import { validatedSpeakingResult } from '@libs/common/src/utils/speaking-grading.util';

const copy = (value: any) => JSON.parse(JSON.stringify(value));
const transcript = 'He go to work. She work at home. They is busy.';
const input: any = { task_policy_version: 'speaking-task-gate-v1', speaking_prompt_version: SPEAKING_PROMPT_VERSION,
  exercise_type: 'ANSWER_QUESTION', task_prompt: 'Describe where these people work.', grading_standard: 'PRACTICAL', audio_data: Buffer.alloc(300).toString('base64') };
const acoustic = { version: 'azure-speaking-v1', provider: 'AZURE_SPEECH', result_ids: ['id'], mode: 'UNSCRIPTED', locale: 'en-US',
  transcript, speech_status: 'SPEECH', accuracy: 90, fluency: 85, confidence: 0.9, completeness: null, duration_seconds: 6,
  words: transcript.replace(/\./g, '').split(' ').map(word => ({ word, accuracy: 90, error_type: 'None', phonemes: [] })), omitted_words: [], inserted_words: [] };
function language(score = 40, band = 'PERVASIVE_ERRORS'): any {
  const scores = { grammatical_accuracy: score, lexical_resource: 80, task_achievement: 90, naturalness: 75 };
  return { criteria_scores: scores, language_control: { grammatical_accuracy: band, lexical_resource: 'LOCAL_WEAKNESSES' },
    criteria_feedback: Object.fromEntries(Object.keys(scores).map(k => [k, { comment: 'Còn lỗi chia động từ trong nhiều câu.', evidence: [transcript] }])),
    goal_accomplished: 'YES', missing_content: [],
    task_assessment: { outcome: 'ON_TASK', reason: 'Nêu được thông tin làm việc theo yêu cầu.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [transcript] }] },
    detailed_feedback: 'Lỗi động từ xuất hiện trong hầu hết các câu.', strengths: ['Nêu được thông tin.'], weaknesses: ['Chia động từ chưa đúng.'], actionable_tips: ['Luyện hòa hợp chủ ngữ và động từ.'], covered_ideas: [], missing_ideas: [],
    grammar_errors: [{ turn_number: 0, original: 'He go to work.', corrected: 'He goes to work.', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'He là chủ ngữ số ít, dùng goes ở hiện tại đơn.', practice: 'Viết câu với he và goes.' }], vocabulary_errors: [] };
}
const completion = (json: any) => ({ success: true, json: copy(json), text: '', model: 'stub', tokens_used: 10, input_tokens: 6, output_tokens: 4, cost_usd: 0, processing_time_ms: 0 });
function fixture() {
  const azure = { assess: jest.fn(async () => copy(acoustic)) };
  const engine = { generateMultimodalCompletion: jest.fn(async () => completion(language())) };
  return { azure, engine, grader: new AzureSpeakingGraderService(azure as any, engine as any) };
}
const context = { user_id: 'learner', request_id: 'request-0001', exercise_id: 'exercise' };

describe('New Speaking grading contract with providers stubbed', () => {
  it('repairs contradictory high grammar without another Azure request', async () => {
    const f = fixture(); f.engine.generateMultimodalCompletion.mockResolvedValueOnce(completion(language(90, 'RECURRING_ERRORS')));
    const result = await f.grader.grade(input, context);
    expect(result.success).toBe(true); expect(f.azure.assess).toHaveBeenCalledTimes(1); expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    const checked = validatedSpeakingResult(result.json, input.exercise_type, 'PRACTICAL', input);
    expect(checked.criteria_scores.grammatical_accuracy).toBe(40); expect(checked.overall_score).toBe(79);
    expect(checked.grammar_errors[0].corrected).toBe('He goes to work.'); expect(result.tokens_used).toBe(20);
  });
  it('leaves a repeated contradiction ungraded instead of silently awarding 90', async () => {
    const f = fixture(); f.engine.generateMultimodalCompletion.mockImplementation(async () => completion(language(90, 'PERVASIVE_ERRORS')));
    const result = await f.grader.grade(input, context);
    expect(result.success).toBe(false); expect(result.error).toBe('SPEAKING_LANGUAGE_EVIDENCE_INVALID'); expect(result.json).toBeNull();
    expect(f.azure.assess).toHaveBeenCalledTimes(1); expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });
  it('uses one ordinary language call and requires both band labels and task evidence in its schema', async () => {
    const f = fixture(); const result = await f.grader.grade(input, context);
    expect(result.success).toBe(true); expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
    const call: any[] = f.engine.generateMultimodalCompletion.mock.calls[0];
    expect(call[1]).toContain(SPEAKING_PROMPT_VERSION); expect(call[1]).toContain('WITH DIACRITICS');
    expect(call[2].response_schema.required).toEqual(expect.arrayContaining(['language_control', 'task_assessment']));
  });
  it('does not let language output overwrite measured acoustic scores', async () => {
    const f = fixture(); const row = language(); row.criteria_scores.pronunciation = 100; row.criteria_scores.fluency = 100;
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(completion(row));
    const result: any = await f.grader.grade(input, context);
    expect(result.json.criteria_scores.pronunciation).toBe(90); expect(result.json.criteria_scores.fluency).toBe(85);
  });

  function fallback(json: any) {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.azureGrader = { enabled: () => false };
    service.aiEngineService = { generateMultimodalCompletion: jest.fn(async () => completion(json)) };
    service.evaluationModel = { findOne: () => ({ sort: async () => null }), create: async (v: any) => ({ _id: 'evaluation', ...v }) };
    service.aiQuotaService = { checkAndDeductQuota: jest.fn(async () => ({ accessLogId: 'receipt' })), recordExecution: jest.fn(async () => {}) };
    service.usageLogModel = { create: async () => {} };
    return service;
  }
  const dto = () => ({ source_service: 'PRACTICE', source_type: 'SPEAKING_ATTEMPT', source_id: 'request-0001', evaluation_type: 'SPEAKING', input_data: { ...input, audio_transcription: transcript } });
  const fallbackOutput = () => ({ ...language(), audio_evaluated: true, overall_score: 95, transcript,
    criteria_scores: { ...language().criteria_scores, pronunciation: 90, fluency: 85 },
    criteria_feedback: { ...language().criteria_feedback, pronunciation: { comment: 'Âm thanh rõ.', evidence: ['He'] }, fluency: { comment: 'Có ngắt câu.', evidence: ['He go to work.'] } } });
  it('does not replace uncertain Azure evidence with a second provider guess', async () => {
    const service = fallback(fallbackOutput());
    service.azureGrader = { enabled: () => true, grade: jest.fn(async () => { throw new Error('SPEAKING_AUDIO_REVIEW_REQUIRED'); }) };
    const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.status).toBe('FAILED');
    expect(result.output_data).toEqual({});
    expect(result.error_message).toBe('SPEAKING_AUDIO_REVIEW_REQUIRED');
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it.each(['AZURE_TIMEOUT', 'AZURE_START_FAILED', 'AZURE_CANCEL_4', 'AZURE_PROVIDER_UNAVAILABLE', 'FFMPEG_UNAVAILABLE', 'AUDIO_DECODE_TIMEOUT'])('falls back from infrastructure failure %s using original audio for practice', async code => {
    const service = fallback(fallbackOutput());
    service.azureGrader = { enabled: () => true, grade: jest.fn(async () => { throw new Error(code); }) };
    service.transcribeWithWhisper = jest.fn(async () => transcript);
    const request = dto(); delete request.input_data.audio_transcription;
    const result = await service.evaluateSpeaking(request, 'learner');
    expect(result.status).toBe('COMPLETED'); expect(result.provider_metrics.fallback_used).toBe(true);
    expect(service.transcribeWithWhisper).toHaveBeenCalledWith(input.audio_data);
    expect(service.aiEngineService.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
    expect(service.aiEngineService.generateMultimodalCompletion.mock.calls[0][0]).toEqual(expect.arrayContaining([expect.objectContaining({ inlineData: expect.objectContaining({ data: input.audio_data }) })]));
    expect(result.output_data.overall_score).toBe(79); // Same strict score policy after fallback.
  });
  it.each(['AZURE_TIMEOUT', 'FFMPEG_UNAVAILABLE'])('does not fallback for strict course infrastructure failure %s', async code => {
    const service = fallback(fallbackOutput());
    service.azureGrader = { enabled: () => true, grade: jest.fn(async () => { throw new Error(code); }) };
    const request = dto(); request.source_service = 'COURSE'; (request.input_data as any).course_grading_policy = 'course-evidence-v1';
    const result = await service.evaluateSpeaking(request, 'learner');
    expect(result.status).toBe('FAILED'); expect(result.output_data).toEqual({});
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it.each(['AUDIO_INVALID', 'AUDIO_SIZE_INVALID', 'AZURE_REFERENCE_REQUIRED', 'SPEAKING_LANGUAGE_EVIDENCE_INVALID', 'AZURE_RESULT_INVALID'])('never masks invalid input or evidence %s with fallback', async code => {
    const service = fallback(fallbackOutput());
    service.azureGrader = { enabled: () => true, grade: jest.fn(async () => { throw new Error(code); }) };
    const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.status).toBe('FAILED'); expect(result.error_message).toBe(code);
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('retains paid execution metrics when a measured grade fails language validation', async () => {
    const service = fallback(fallbackOutput());
    service.azureGrader = { enabled: () => true, grade: jest.fn(async () => ({ ...completion(null), success: false, tokens_used: 123, cost_usd: 0.02, error: 'SPEAKING_LANGUAGE_EVIDENCE_INVALID' })) };
    const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.status).toBe('FAILED');
    expect(result.error_message).toBe('SPEAKING_LANGUAGE_EVIDENCE_INVALID');
    expect(service.aiQuotaService.recordExecution.mock.calls[0][1]).toMatchObject({ tokens_used: 123, cost_usd: 0.02 });
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('applies the same strict contract and original-sentence corrections in multimodal fallback', async () => {
    const service = fallback(fallbackOutput()); const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.status).toBe('COMPLETED'); expect(result.output_data.grading_version).toBe('speaking-v4');
    expect(result.output_data.overall_score).toBe(79); expect(result.output_data.learning_issues[0].corrected).toBe('He goes to work.');
    const call = service.aiEngineService.generateMultimodalCompletion.mock.calls[0];
    expect(call[1]).toContain(SPEAKING_PROMPT_VERSION); expect(call[1]).not.toContain('"overall_score": 85'); expect(call[2].temperature).toBe(0);
  });
  it('does not save a contradictory fallback score as a completed grade', async () => {
    const row = fallbackOutput(); row.criteria_scores.grammatical_accuracy = 95;
    const service = fallback(row); const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.status).toBe('FAILED'); expect(result.output_data).toEqual({}); expect(result.error_message).toContain('SPEAKING_LANGUAGE_BAND_CONFLICT');
  });
  it('rejects a stale requested prompt version before quota or provider use', async () => {
    const service = fallback(fallbackOutput()); const request = dto(); request.input_data.speaking_prompt_version = 'obsolete';
    await expect(service.evaluateSpeaking(request, 'learner')).rejects.toThrow('SPEAKING_PROMPT_VERSION_MISMATCH');
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it.each([undefined, '', 'speaking-v2', 'speaking-v3'])('rejects unsupported/missing prompt metadata %s before quota use', async version => {
    const service = fallback(fallbackOutput()); const request = dto(); request.input_data.speaking_prompt_version = version;
    await expect(service.evaluateSpeaking(request, 'learner')).rejects.toThrow('SPEAKING_PROMPT_VERSION_MISMATCH');
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled(); expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('does not allow a missing task-policy marker to bypass current evidence checks', async () => {
    const service = fallback(fallbackOutput()); const request = dto(); delete request.input_data.task_policy_version;
    await expect(service.evaluateSpeaking(request, 'learner')).rejects.toThrow('SPEAKING_PROMPT_VERSION_MISMATCH');
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
  });
  it('rejects a stale grading version even when the prompt marker is current', async () => {
    const service = fallback(fallbackOutput()); const request: any = dto(); request.input_data.grading_version = 'speaking-v3';
    await expect(service.evaluateSpeaking(request, 'learner')).rejects.toThrow('SPEAKING_PROMPT_VERSION_MISMATCH');
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
  });
  it('ignores an old completed grading cache and reuses its quota receipt for the current grader', async () => {
    const service = fallback(fallbackOutput());
    service.evaluationModel.findOne = () => ({ sort: async () => ({ status: 'COMPLETED', learner_quota_log_id: 'original-receipt',
      output_data: { ...fallbackOutput(), overall_score: 98, grading_version: 'speaking-v3', speaking_prompt_version: 'obsolete' } }) });
    const result = await service.evaluateSpeaking(dto(), 'learner');
    expect(result.output_data.grading_version).toBe('speaking-v4'); expect(result.output_data.overall_score).toBe(79);
    expect(service.aiEngineService.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
    expect(service.aiQuotaService.recordExecution.mock.calls[0][0]).toBe('original-receipt');
  });
  it('reuses only a completed current cache after validating its evidence', async () => {
    const service = fallback(fallbackOutput()); const cached = { status: 'COMPLETED', output_data: { ...fallbackOutput(), overall_score: 79,
      grading_version: 'speaking-v4', speaking_prompt_version: SPEAKING_PROMPT_VERSION } };
    service.evaluationModel.findOne = () => ({ sort: async () => cached });
    expect(await service.evaluateSpeaking(dto(), 'learner')).toBe(cached);
    expect(service.aiEngineService.generateMultimodalCompletion).not.toHaveBeenCalled(); expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
  });
  it('does not confuse a course prompt upgrade with changed audio or task content', async () => {
    const service = fallback(fallbackOutput()); const request = dto(); request.source_service = 'COURSE';
    service.evaluationModel.findOne = () => ({ sort: async () => ({ status: 'COMPLETED', learner_quota_log_id: 'original-receipt',
      input_data: { ...request.input_data, speaking_prompt_version: 'obsolete', task_policy_version: undefined }, output_data: { grading_version: 'speaking-v3' } }) });
    const result = await service.evaluateSpeaking(request, 'learner');
    expect(result.status).toBe('FAILED'); expect(result.error_message).toBe('COURSE_AZURE_REQUIRED');
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
  });
});
