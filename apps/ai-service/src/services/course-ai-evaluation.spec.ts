jest.mock('./ai-engine.service', () => ({ AiEngineService: class {} }));
jest.mock('./azure-speech.service', () => ({ AzureSpeechService: class {} }));

import { createHash } from 'crypto';
import { AiEvaluationService } from './ai-evaluation.service';
import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { analyzeSpeakingAudioQuality } from '@libs/common/src/utils/speaking-audio-quality.util';
import { courseSilentSpeakingResult } from '@libs/common/src/utils/course-silent-speaking.util';
import { WRITING_CRITERIA, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';

const audio = Buffer.alloc(240, 2);
const audioHash = createHash('sha256').update(audio).digest('hex');
const task = currentSpeakingTask({ exercise_type: 'OPINION_RESPONSE', grading_standard: 'PRACTICAL',
  task_prompt: 'Do you prefer working from home? Explain why.', course_grading_policy: 'course-evidence-v1',
  audio_data: audio.toString('base64'), audio_mime_type: 'audio/webm' });
const completion = (json: any) => ({ success: true, json, text: JSON.stringify(json), model: 'test-gemini',
  tokens_used: 10, input_tokens: 5, output_tokens: 5, cost_usd: 0, processing_time_ms: 1 });
const receipt = { accessLogId: 'quota-receipt', isPremium: false, planType: 'FREE', isAllowed: true };

function setup(azure: any = {}, requests?: any) {
  const evaluations: any = { findOne: jest.fn(() => ({ sort: async () => null })),
    create: jest.fn(async row => ({ ...row, _id: 'evaluation' })) };
  const usage: any = { create: jest.fn().mockResolvedValue(undefined), insertMany: jest.fn().mockResolvedValue([]) };
  const quota: any = { checkAndDeductQuota: jest.fn().mockResolvedValue(receipt),
    recordExecution: jest.fn().mockResolvedValue(undefined), recordEvaluationRetry: jest.fn().mockResolvedValue('retry-receipt') };
  const engine: any = { getProviderConfig: jest.fn().mockResolvedValue({ primary_provider: 'gemini' }),
    generateCompletion: jest.fn(), generateMultimodalCompletion: jest.fn() };
  const cache: any = { getCachedResponse: jest.fn().mockResolvedValue(null), setCachedResponse: jest.fn().mockResolvedValue(undefined) };
  const service = new AiEvaluationService(evaluations, usage, engine, quota, cache, azure, requests);
  return { service, engine, quota, evaluations };
}

describe('AI-first course evaluations', () => {
  it('inspects and scores silent course audio without calling Azure or an LLM', async () => {
    const quality = analyzeSpeakingAudioQuality(Buffer.alloc(32000));
    const azure: any = { inspectAudio: jest.fn().mockResolvedValue({ pcm: Buffer.alloc(32000), quality, sha256: audioHash }), assess: jest.fn() };
    const engine: any = { generateCompletion: jest.fn(), generateMultimodalCompletion: jest.fn() };
    const result = await new AzureSpeakingGraderService(azure, engine).grade(task, { user_id: 'learner', request_id: 'submission', exercise_id: 'session' });
    expect(result.success).toBe(true);
    expect((result.json as any).overall_score).toBe(0);
    expect(azure.assess).not.toHaveBeenCalled();
    expect(engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });

  it('persists a valid silent-audio zero as a completed automatic grade with truthful provider metrics', async () => {
    const json = courseSilentSpeakingResult(task, analyzeSpeakingAudioQuality(Buffer.alloc(32000)), audioHash);
    const azure: any = { enabled: () => true, grade: jest.fn().mockResolvedValue({ ...completion(json), model: 'local-silence-v1', provider: 'local-audio' }) };
    const test = setup(azure);
    const result = await (test.service as any).evaluateSpeaking({ source_service: 'COURSE', source_type: 'SPEAKING_ATTEMPT',
      source_id: 'submission', input_data: task }, 'learner');
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.overall_score).toBe(0);
    expect(result.provider_metrics.azure_speech_used).toBe(false);
    expect(result.provider_metrics.provider).toBe('local-audio');
  });

  it.each(['COURSE_AUDIO_REVIEW_REQUIRED', 'AZURE_TIMEOUT', 'SPEAKING_LANGUAGE_EVIDENCE_INVALID'])('uses original-audio multimodal AI when Azure returns %s', async code => {
    const azure: any = { enabled: () => true, grade: jest.fn().mockRejectedValue(new Error(code)) };
    if (code === 'SPEAKING_LANGUAGE_EVIDENCE_INVALID') azure.grade.mockResolvedValue({ ...completion(null), success: false, error: code });
    const test = setup(azure);
    const transcript = 'I would prefer to work from home because it saves commuting time and allows me to focus carefully on demanding projects without interruptions from a busy office.';
    test.engine.generateMultimodalCompletion.mockResolvedValue(completion({ audio_evaluated: true, transcript,
      overall_score: 82, raw_score: null, goal_accomplished: 'YES', missing_content: [],
      language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
      criteria_scores: { pronunciation: 82, fluency: 82, grammatical_accuracy: 82, lexical_resource: 82, task_achievement: 85, naturalness: 82 },
      criteria_feedback: Object.fromEntries(['pronunciation', 'fluency', 'grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness']
        .map(key => [key, { comment: 'Bài nói đáp ứng yêu cầu đề bài.', evidence: [transcript] }])),
      task_assessment: { outcome: 'ON_TASK', reason: 'Bài nói nêu quan điểm và giải thích rõ lý do.',
        requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [transcript] }] },
      grammar_errors: [], vocabulary_errors: [], detailed_feedback: 'Bài nói rõ ràng và có lý do phù hợp.', strengths: [], weaknesses: [], actionable_tips: [],
    }));
    const result = await (test.service as any).evaluateSpeaking({ source_service: 'COURSE', source_type: 'SPEAKING_ATTEMPT',
      source_id: 'submission', input_data: task }, 'learner');
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.assessment_method).toBe('MULTIMODAL_AUDIO');
    expect(result.output_data.audio_sha256).toBe(audioHash);
    expect(result.provider_metrics.fallback_used).toBe(true);
    expect(result.tokens_used).toBe(code === 'SPEAKING_LANGUAGE_EVIDENCE_INVALID' ? 20 : 10);
    expect(result.output_data.azure_assessments).toBeUndefined();
  });

  it.each(['FAILED', 'PROCESSING'])('recovers a course Writing reservation in %s instead of permanently blocking after three attempts', async status => {
    const writingTask: any = { exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL',
      grading_version: 'writing-v4', task_prompt: 'Discuss remote work.', student_submission: 'xyzxyz', course_grading_policy: 'course-evidence-v1' };
    const canonical = (value: any): any => value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => [key, canonical(value[key])])) : value;
    const row = { _id: 'reservation', input_hash: createHash('sha256').update(JSON.stringify(canonical(writingTask))).digest('hex'),
      status, owner_token: 'old-worker', attempts: 3, provider_attempts: 3, quota_state: 'RESERVED', quota_receipt: receipt,
      lease_expires_at: new Date(Date.now() - 1000) };
    const requests: any = { collection: { createIndex: jest.fn().mockResolvedValue('unique') },
      create: jest.fn().mockRejectedValue({ code: 11000 }), findOne: jest.fn(() => ({ lean: async () => row })),
      findOneAndUpdate: jest.fn(async (_filter, update) => ({ ...row, ...update.$set })), updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
    const test = setup({}, requests);
    (test.service as any).recoverWritingEvaluation = jest.fn().mockResolvedValue(null);
    (test.service as any).evaluateWritingOnce = jest.fn().mockResolvedValue({ _id: 'evaluation', status: 'COMPLETED' });
    const result = await (test.service as any).evaluateWriting({ source_service: 'COURSE', source_type: 'WRITING_SUBMISSION',
      source_id: 'submission', input_data: writingTask }, 'learner');
    expect(result.status).toBe('COMPLETED');
    expect(requests.findOneAndUpdate).toHaveBeenCalled();
    const reserved = requests.findOneAndUpdate.mock.calls[0][1].$set;
    expect(reserved.owner_token).not.toBe('old-worker');
    const retried = await (test.service as any).reserveWritingQuota(row, 'learner', { source_service: 'COURSE', source_id: 'submission', input_data: writingTask }, false);
    expect(retried.accessLogId).toBe('retry-receipt');
    expect(test.quota.checkAndDeductQuota).not.toHaveBeenCalled();
  });

  it('retains a valid course Writing grade without waiting for another independent task assessment', async () => {
    const requests: any = { updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }) };
    const test = setup({}, requests);
    const writingTask: any = { exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', grading_version: 'writing-v4',
      task_prompt: 'Discuss remote work.', student_submission: 'xyzxyz', course_grading_policy: 'course-evidence-v1' };
    (test.service as any).recoverWritingEvaluation = jest.fn().mockResolvedValue(null);
    test.engine.generateCompletion.mockResolvedValue(completion({
      task_assessment: { outcome: 'OFF_TOPIC', reason: 'Bài viết không có nội dung có nghĩa và không đáp ứng đề bài.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] },
      grammar_errors: [], learning_observations: [], strengths: [], weaknesses: [], actionable_tips: [], raw_score: null,
      criteria_scores: Object.fromEntries(WRITING_CRITERIA.map(key => [key, 0])), criteria_bands: Object.fromEntries(WRITING_CRITERIA.map(key => [key, 'B0'])),
      criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map(key => [key, { comment: 'Chưa có nội dung có nghĩa.', evidence: [] }])),
      score_reason: 'Không có nội dung đáp ứng đề.', improved_version: 'xyzxyz',
    }));
    const result = await (test.service as any).evaluateWritingOnce({ source_service: 'COURSE', source_type: 'WRITING_SUBMISSION', source_id: 'submission', input_data: writingTask },
      'learner', { _id: 'reservation', owner_token: 'worker', quota_state: 'RESERVED', quota_receipt: receipt });
    expect(result.status).toBe('COMPLETED');
    expect(result.prompt_id).toBe(WRITING_PROMPT_VERSION);
    expect(result.output_data.overall_score).toBe(0);
    expect(result.output_data.course_task_verification.method).toBe('VALIDATED_AI_ASSESSMENT');
    expect(requests.updateOne.mock.calls[0][0].$or).toBeUndefined();
  });
});
