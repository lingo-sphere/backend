import { AiEvaluationService } from './ai-evaluation.service';
import { feedbackTask } from '@libs/common/src/utils/writing-feedback.test-fixtures';

describe('Writing input is rejected before provider/quota/storage work', () => {
  function fixture() {
    const quota = { checkAndDeductQuota: jest.fn(), recordEvaluationRetry: jest.fn() };
    const engine = { generateCompletion: jest.fn(), generateMultimodalCompletion: jest.fn() };
    const model = { findOne: jest.fn(), create: jest.fn() };
    const cache = { getCachedResponse: jest.fn() };
    const requests = { create: jest.fn() };
    const images = { load: jest.fn() };
    const service = new AiEvaluationService(model as any, {} as any, engine as any, quota as any, cache as any,
      undefined, requests as any, undefined, images as any);
    return { service, quota, engine, model, cache, requests, images };
  }
  it.each(['PRACTICE', 'COURSE', 'EXAM', 'VOCABULARY'])('rejects invalid Writing from %s without charging or preparing images', async source_service => {
    const f = fixture();
    await expect(f.service.evaluateSubmission({ source_service, source_type: 'WRITING_SUBMISSION', source_id: 'new', evaluation_type: 'WRITING',
      input_data: { ...feedbackTask, rubric: {}, student_submission: 'こんにちは、これは日本語です。' } }, 'learner')).rejects.toThrow('Chưa gọi AI');
    for (const mock of [f.quota.checkAndDeductQuota, f.quota.recordEvaluationRetry, f.engine.generateCompletion,
      f.engine.generateMultimodalCompletion, f.model.findOne, f.model.create, f.cache.getCachedResponse, f.requests.create, f.images.load])
      expect(mock).not.toHaveBeenCalled();
  });
  it('does not reject a short English response at the input boundary', async () => {
    const f = fixture();
    const evaluate = jest.spyOn(f.service as any, 'evaluateWriting').mockResolvedValue({ status: 'fixture' });
    await f.service.evaluateSubmission({ source_service: 'PRACTICE', source_type: 'WRITING_SUBMISSION', source_id: 'new', evaluation_type: 'WRITING',
      input_data: { ...feedbackTask, rubric: {}, student_submission: 'I agree.' } }, 'learner');
    expect(evaluate).toHaveBeenCalledTimes(1);
  });
});
