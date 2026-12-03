import { AiEvaluationService } from './ai-evaluation.service';
import { feedbackTask, feedbackOutput } from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { writingPrompts, validatedWritingResult } from '@libs/common/src/utils/writing-grading.util';

describe('Writing visual grading dispatch', () => {
  const task = { ...feedbackTask, exercise_type: 'DESCRIBE_PICTURE', task_image_id: '111111111111111111111111',
    image_description: 'Students are sitting in a classroom.',
    student_submission: 'Students is sitting.' };
  const image = { data: 'encoded-fixture', mime_type: 'image/jpeg', sha256: 'image-sha', bytes: 100, width: 100, height: 60 };
  function setup(imageFails = false) {
    const raw = feedbackOutput(task);
    raw.grammar_errors = [{ original: 'Students is', corrected: 'Students are', category: 'GRAMMAR', explanation: 'Chủ ngữ số nhiều cần are.' }];
    raw.improved_version = 'Students are sitting.';
    (raw as any).visual_assessment = { sentences: { S1: { status: 'SUPPORTED', reason: 'Nhìn thấy học sinh đang ngồi.' } } };
    const completion = { success: true, json: raw, text: JSON.stringify(raw), model: 'fixture', processing_time_ms: 5,
      tokens_used: 20, input_tokens: 10, output_tokens: 10, cost_usd: 0 };
    const engine = { getProviderConfig: jest.fn(async () => ({ primary_provider: 'groq', gemini_model: 'gemini-fixture', groq_model: 'groq-fixture' })),
      generateCompletion: jest.fn(async (..._args: any[]) => completion), generateMultimodalCompletion: jest.fn(async (..._args: any[]) => completion) };
    const evaluation = { findOne: jest.fn(() => ({ sort: () => ({ lean: async () => null }) })), create: jest.fn(async value => ({ _id: 'evaluation', ...value })) };
    const quota = { checkAndDeductQuota: jest.fn(async () => ({ accessLogId: 'receipt' })), recordExecution: jest.fn() };
    const cache = { getCachedResponse: jest.fn(async (..._args: any[]) => null), setCachedResponse: jest.fn() };
    const media = { load: jest.fn(async input => { if (imageFails) throw new Error('WRITING_IMAGE_UNAVAILABLE'); return input.task_image_id ? image : undefined; }) };
    const service = new AiEvaluationService(evaluation as any, { insertMany: jest.fn() } as any, engine as any, quota as any, cache as any,
      undefined, undefined, undefined, media as any);
    const dto = { source_service: 'PRACTICE', source_type: 'WRITING_SUBMISSION', source_id: 'source', evaluation_type: 'WRITING', input_data: task };
    return { service, dto, engine, evaluation, quota, cache };
  }
  it('uses a single image+text request and keys caches by prepared image content', async () => {
    const f = setup();
    const result = await (f.service as any).evaluateWritingOnce(f.dto, 'fixture-user');
    expect(result.status).toBe('COMPLETED');
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
    expect(f.engine.generateMultimodalCompletion.mock.calls[0][0][0].inlineData.data).toBe(image.data);
    expect(f.cache.getCachedResponse.mock.calls[0][1].image_sha256).toBe('image-sha');
    expect(result.provider_metrics.picture_input).toBe('IMAGE');
    expect(JSON.stringify(result.input_data)).not.toContain('encoded-fixture');
  });
  it('never silently produces a text-only grade or deducts quota when the image cannot load', async () => {
    const f = setup(true);
    await expect((f.service as any).evaluateWritingOnce(f.dto, 'fixture-user')).rejects.toThrow('WRITING_IMAGE_UNAVAILABLE');
    expect(f.quota.checkAndDeductQuota).not.toHaveBeenCalled();
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('keeps legacy description-only exercises on the text path with explicit metadata', async () => {
    const f = setup();
    const { task_image_id, ...textTask } = task;
    const result = await (f.service as any).evaluateWritingOnce({ ...f.dto, input_data: textTask }, 'fixture-user');
    expect(f.engine.generateCompletion).toHaveBeenCalledTimes(1);
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
    expect(result.provider_metrics.picture_input).toBe('DESCRIPTION_ONLY');
  });
  it('does not serialize inline image bytes into the text prompt', () => {
    const prompt = writingPrompts({ ...task, task_image: { data: 'private-image-base64', mime_type: 'image/jpeg' } });
    expect(prompt.user).not.toContain('private-image-base64');
    expect(JSON.parse(prompt.user).task.picture_evidence).toBe('IMAGE_ATTACHED');
  });
  it('exposes uncertain visual claims without automatically treating them as false or lowering scores', () => {
    const raw = feedbackOutput(task);
    (raw as any).visual_assessment = { sentences: { S1: { status: 'UNVERIFIABLE', reason: 'Ảnh không cho thấy rõ hành động này.' } } };
    const result = validatedWritingResult(raw, task);
    expect(result.criteria_feedback.task_achievement.comment).toContain('Đối chiếu ảnh:');
    expect(result.criteria_feedback.task_achievement.comment).toContain('Ảnh không cho thấy rõ hành động này.');
    expect(result.criteria_scores.task_achievement).toBe(raw.criteria_scores.task_achievement);
  });
  it('rejects an image grade that omits the per-sentence visual assessment', () => {
    expect(() => validatedWritingResult(feedbackOutput(task), task)).toThrow();
  });
});
