import { ServiceUnavailableException } from '@nestjs/common';
import { WritingPracticeService } from './writing-practice.service';
import { PracticeGradingJobsService } from './practice-grading-jobs.service';
import { WRITING_AI_UNAVAILABLE_MESSAGE } from '@libs/common/src/utils/writing-latency-policy.util';

jest.mock('../../../../../ai-service/src/services/calibration-anchor.service', () => ({ CalibrationAnchorService: class {} }));

const input = { request_id: 'original-request', exercise_id: 'exercise', user_content: 'Original learner text.' };
const row = () => ({ _id: '6b2161b710ef5d0a09296a95', user_id: 'learner', request_id: input.request_id,
  exercise_id: input.exercise_id, input: { ...input, async_grading: true }, context: {}, status: 'PENDING' });

function fixture() {
  const saved: any = row();
  const model = { findOne: jest.fn(async () => saved), exists: jest.fn(async () => true),
    findOneAndUpdate: jest.fn(async (_filter, update) => Object.assign(saved, update.$set)),
    updateOne: jest.fn(async (_filter, update) => { Object.assign(saved, update.$set); return {}; }) };
  const service: any = Object.create(WritingPracticeService.prototype);
  Object.assign(service, { gradingRequests: model, submissionModel: { findOne: async () => null }, logger: { warn: jest.fn() } });
  return { service, saved, model };
}

describe('Practice Writing fast failure and manual retry', () => {
  it('returns an already persisted grade while post-grading updates are still processing', async () => {
    const { service, model } = fixture();
    model.findOne = jest.fn(() => ({ select: () => ({ lean: async () => ({ status: 'PROCESSING' }) }) }));
    const grade = { _id: 'saved-grade', overall_score: 77 };
    service.submissionModel.findOne = jest.fn(() => ({ lean: async () => grade }));
    await expect(service.writingGradingStatus('learner', input.request_id)).resolves.toBe(grade);
    expect(service.submissionModel.findOne).toHaveBeenCalledWith({ user_id: 'learner', request_id: input.request_id });
  });

  it('stores a provider failure immediately without scheduling another background attempt', async () => {
    const { service, saved, model } = fixture();
    service.gradeWritingSubmission = jest.fn(async () => { throw new ServiceUnavailableException({
      message: WRITING_AI_UNAVAILABLE_MESSAGE, error_code: 'WRITING_AI_UNAVAILABLE' }); });
    await expect(service.submitWritingSubmission('learner', { ...input, async_grading: false })).rejects.toThrow();
    expect(saved).toMatchObject({ status: 'FAILED', retryable: true, error_code: 'WRITING_AI_UNAVAILABLE', input: { ...input, async_grading: true } });
    expect(saved.next_retry_at).toBeUndefined();
    expect(model.updateOne.mock.calls.every(([, update]: any) => update.$set.status !== 'PENDING')).toBe(true);
    expect(service.gradeWritingSubmission).toHaveBeenCalledTimes(1);
  });

  it('does not let a second worker silently reclaim a job that has just failed', async () => {
    const { service, model, saved } = fixture();
    model.findOneAndUpdate.mockImplementation(async filter => {
      expect(filter.$or[0].status).toBe('PENDING');
      return null;
    });
    model.findOne = jest.fn().mockResolvedValueOnce(saved)
      .mockImplementation(() => ({ select: () => ({ lean: async () => ({ status: 'FAILED' }) }) }));
    service.writingGradingStatus = jest.fn(async () => ({ status: 'FAILED', request_id: input.request_id }));
    service.gradeWritingSubmission = jest.fn();
    await expect(service.submitWritingSubmission('learner', { ...input, async_grading: false })).resolves.toMatchObject({ status: 'FAILED' });
    expect(service.gradeWritingSubmission).not.toHaveBeenCalled();
  });

  it('marks an exhausted request for teacher support rather than offering endless retries', async () => {
    const { service, saved } = fixture();
    service.gradeWritingSubmission = jest.fn(async () => { throw new ServiceUnavailableException({
      message: 'Nhờ giáo viên', error_code: 'WRITING_RETRY_LIMIT' }); });
    await expect(service.submitWritingSubmission('learner', { ...input, async_grading: false })).rejects.toThrow();
    expect(saved).toMatchObject({ status: 'FAILED', retryable: false });
  });

  it('requeues the same saved request once, retains its input, and rejects a duplicate retry', async () => {
    const saved: any = { ...row(), status: 'FAILED', error: 'old error', next_retry_at: new Date() };
    const model = { findOneAndUpdate: jest.fn(async (filter, update) => {
      expect(filter).toMatchObject({ user_id: 'learner', _id: saved._id, status: 'FAILED', retryable: { $ne: false } });
      if (saved.status !== 'FAILED') return null;
      Object.assign(saved, update.$set);
      for (const key of Object.keys(update.$unset)) delete saved[key];
      return saved;
    }) };
    const service = new PracticeGradingJobsService({} as any, model as any, {} as any);
    await expect(service.retry('WRITING', saved._id, 'learner')).resolves.toEqual({ status: 'PENDING', request_id: 'original-request' });
    expect(saved.input).toEqual({ ...input, async_grading: true });
    expect(saved.next_retry_at).toBeUndefined();
    await expect(service.retry('WRITING', saved._id, 'learner')).rejects.toThrow();
  });
});
