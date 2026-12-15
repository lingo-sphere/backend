import { ConflictException } from '@nestjs/common';
import { isDeepStrictEqual } from 'util';
import { AiEvaluationService } from './ai-evaluation.service';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { compactSpeakingInput } from '@libs/common/src/utils/submitted-recording.util';
import { changedSpeakingSubmissionFields } from '@libs/common/src/utils/speaking-submission-identity.util';
import { silentSpeakingResult } from '@libs/common/src/utils/speaking-silence.util';
import { analyzeSpeakingAudioQuality } from '@libs/common/src/utils/speaking-audio-quality.util';

jest.mock('./calibration-anchor.service', () => ({ CalibrationAnchorService: class {} }));

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const task = () => currentSpeakingTask({ exercise_type: 'ANSWER_QUESTION', grading_standard: 'PRACTICAL',
  task_prompt: 'Describe your weekend.', student_submission: '', audio_mime_type: 'audio/wav',
  audio_data: Buffer.alloc(300).toString('base64') });

function fixture(previous?: any) {
  let saved = previous;
  const documents: any[] = [];
  const model = { findOne: () => ({ sort: async () => saved }), create: jest.fn(async row => {
    const doc = { _id: `evaluation-${documents.length}`, ...clone(row) };
    documents.push(doc); saved = doc; return doc;
  }) };
  const engine = { generateMultimodalCompletion: jest.fn(async () => ({ success: false,
    model: 'test-model', error: 'PROVIDER_UNAVAILABLE', text: '', tokens_used: 0, input_tokens: 0,
    output_tokens: 0, cost_usd: 0, processing_time_ms: 1 })) };
  const quota = { checkAndDeductQuota: jest.fn(async () => ({ accessLogId: 'receipt-1' })), recordExecution: jest.fn() };
  const azure = { enabled: () => true, grade: jest.fn(async () => { throw new Error('SPEAKING_AUDIO_REVIEW_REQUIRED'); }) };
  const service = new AiEvaluationService(model as any, { create: jest.fn() } as any, engine as any, quota as any, {} as any, azure as any);
  const transcribe = jest.spyOn(service as any, 'transcribeWithWhisper').mockResolvedValue('A derived transcript from the audio.');
  const evaluate = (input = task()) => (service as any).evaluateSpeaking({ source_service: 'COURSE',
    source_type: 'SPEAKING_ATTEMPT', source_id: 'submission-1', evaluation_type: 'SPEAKING', input_data: input }, 'user-1');
  return { service, model, engine, quota, azure, transcribe, evaluate, documents };
}

describe('course speaking input identity', () => {
  it('reproduces the legacy false conflict caused by saved Whisper fields', () => {
    const original = task();
    const saved = { ...compactSpeakingInput(original), audio_transcription: 'Derived speech.', student_submission: 'Derived speech.' };
    const oldComparable = value => JSON.parse(JSON.stringify({ ...compactSpeakingInput(value), audio_recordings: undefined,
      course_grading_policy: undefined, speaking_prompt_version: undefined, task_policy_version: undefined, grading_version: undefined }));
    expect(isDeepStrictEqual(oldComparable(saved), oldComparable(original))).toBe(false);
    expect(changedSpeakingSubmissionFields(saved, original)).toEqual([]);
  });

  it('keeps derived STT local to grading and allows the same frozen audio to retry', async () => {
    const f = fixture();
    const input = task();
    expect((await f.evaluate(input)).status).toBe('FAILED');
    expect(input.student_submission).toBe('');
    expect(input).not.toHaveProperty('audio_transcription');
    expect(f.documents[0].input_data).not.toHaveProperty('audio_data');
    expect(f.documents[0].input_data.student_submission).toBe('');
    await expect(f.evaluate(task())).resolves.toMatchObject({ status: 'FAILED', error_message: 'PROVIDER_UNAVAILABLE' });
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    expect(f.quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
  });

  it('recovers a submission whose earlier failed evaluation already contains derived STT', async () => {
    const f = fixture({ _id: 'legacy-1', status: 'FAILED', learner_quota_log_id: 'old-receipt',
      input_data: { ...compactSpeakingInput(task()), audio_transcription: 'Old STT.', student_submission: 'Old STT.' } });
    const output = silentSpeakingResult(task(), [{ turn_number: 0,
      quality: analyzeSpeakingAudioQuality(Buffer.alloc(32000)), sha256: 'a'.repeat(64) }]);
    (f.engine.generateMultimodalCompletion as jest.Mock).mockResolvedValueOnce({ success: true, json: output,
      text: JSON.stringify(output), model: 'test-model', tokens_used: 0, input_tokens: 0, output_tokens: 0,
      cost_usd: 0, processing_time_ms: 1 });
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.overall_score).toBe(0);
    expect(f.quota.checkAndDeductQuota).not.toHaveBeenCalled();
    expect(result.learner_quota_log_id).toBe('old-receipt');
  });

  it.each([
    ['task_prompt', input => ({ ...input, task_prompt: 'A different frozen question.' })],
    ['audio_sha256', input => ({ ...input, audio_data: Buffer.alloc(300, 1).toString('base64') })],
    ['reference_text', input => ({ ...input, reference_text: 'A changed reference.' })],
    ['rubric', input => ({ ...input, rubric: { content: 100 } })],
  ])('still rejects a real change to %s with HTTP 409 before quota or provider work', async (field, change) => {
    const f = fixture({ input_data: compactSpeakingInput(task()), status: 'FAILED', learner_quota_log_id: 'old-receipt' });
    const warn = jest.spyOn((f.service as any).logger, 'warn').mockImplementation(() => {});
    let error: any;
    try { await f.evaluate(change(task())); } catch (value) { error = value; }
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toMatchObject({ message: 'COURSE_INPUT_CONFLICT' });
    expect(JSON.parse(warn.mock.calls[0][0] as string).changed_fields).toEqual([field]);
    expect(f.quota.checkAndDeductQuota).not.toHaveBeenCalled();
    expect(f.azure.grade).not.toHaveBeenCalled();
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });

  it('ignores recording locations and grader version upgrades while preserving dialogue turn audio identities', () => {
    const first = { ...task(), exercise_type: 'SHORT_DIALOGUE', audio_recordings: [{ storage_key: 'old' }],
      dialogue_turns_audio: [{ turn_number: 2, audio_data: 'YXVkaW8=' }, { turn_number: 5, audio_data: 'b3RoZXI=' }] };
    const second = { ...clone(first), audio_recordings: [{ storage_key: 'new' }], grading_version: 'next-version' };
    expect(changedSpeakingSubmissionFields(compactSpeakingInput(first), second)).toEqual([]);
    second.dialogue_turns_audio[1].audio_data = 'Y2hhbmdlZA==';
    expect(changedSpeakingSubmissionFields(compactSpeakingInput(first), second)).toEqual(['dialogue_turns_audio']);
  });
});
