import { PracticeSubmissionReviewService } from './practice-submission-review.service';

describe('explicit administrative claim of an unreviewed completed result', () => {
  function fixture(overrides: Record<string, unknown> = {}) {
    const row = { _id: 'result', user_id: 'learner', status: 'COMPLETED', overall_score: 80,
      practice_review: null, review_revision: 0, ...overrides };
    const target = {
      findOne: jest.fn(() => ({ lean: async () => row })),
      findOneAndUpdate: jest.fn(async () => ({ ...row, review_revision: 1 })),
    };
    const service: any = Object.create(PracticeSubmissionReviewService.prototype);
    service.model = () => target;
    service.scope = async () => ({});
    service.id = (id: string) => id;
    service.detail = jest.fn(async () => ({ id: 'result', revision: 1 }));
    return { service, target };
  }
  const admin = { user_id: 'admin', role: 'ADMIN', email: 'admin@example.test' };

  it('claims a null review with a revision guard, without inventing a learner appeal', async () => {
    const { service, target } = fixture();
    await expect(service.claim('WRITING', 'result', admin, {})).resolves.toEqual({ id: 'result', revision: 1 });
    const [filter, update] = target.findOneAndUpdate.mock.calls[0] as unknown as [any, any];
    expect(filter).toMatchObject({ status: 'COMPLETED', 'practice_review.status': { $exists: false } });
    expect(update.$set.practice_review).toMatchObject({ status: 'CLAIMED', initiated_by: 'ADMIN', claimed_by: 'admin' });
    expect(update.$set.practice_review.reason).toBeUndefined();
    expect(update.$inc.review_revision).toBe(1);
  });

  it('allows an instructor to start a review after the scoped lookup authorizes the result', async () => {
    const { service, target } = fixture();
    await expect(service.claim('WRITING', 'result', { ...admin, role: 'INSTRUCTOR' }, {})).resolves.toBeDefined();
    const [, update] = target.findOneAndUpdate.mock.calls[0] as unknown as [any, any];
    expect(update.$set.practice_review.initiated_by).toBe('INSTRUCTOR');
    expect(update.$set.practice_review.reason).toBeUndefined();
  });

  it('does not bypass instructor scope or grant access to students', async () => {
    const { service, target } = fixture();
    service.scope = async () => { throw new Error('Không có quyền'); };
    await expect(service.claim('WRITING', 'result', { ...admin, role: 'INSTRUCTOR' }, {})).rejects.toThrow('Không có quyền');
    expect(target.findOneAndUpdate).not.toHaveBeenCalled();
    const student = fixture();
    await expect(student.service.claim('WRITING', 'result', { ...admin, role: 'STUDENT' }, {})).rejects.toThrow('Không có quyền');
    expect(student.target.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('exposes a claim action on completed results without an appeal, including zero scores', () => {
    const { service } = fixture();
    const row = { _id: 'result', status: 'COMPLETED', overall_score: 0, practice_review: null };
    expect(service.summary(row, 'WRITING', admin).can_claim).toBe(true);
    expect(service.summary(row, 'WRITING', { ...admin, role: 'INSTRUCTOR' }).can_claim).toBe(true);
    expect(service.summary({ ...row, practice_review: { status: 'CLAIMED' } }, 'WRITING', admin).can_claim).toBe(false);
    expect(service.summary({ ...row, practice_review: { status: 'RESOLVED' } }, 'WRITING', admin).can_claim).toBe(false);
    expect(service.summary({ ...row, status: 'PROCESSING' }, 'WRITING', admin).can_claim).toBe(false);
    expect(service.summary(row, 'WRITING', { ...admin, role: 'STUDENT' }).can_claim).toBe(false);
  });

  it('rejects unfinished results and a concurrent claim', async () => {
    const pending = fixture({ status: 'PROCESSING' });
    await expect(pending.service.claim('WRITING', 'result', admin, {})).rejects.toThrow('chưa có kết quả hợp lệ');
    const concurrent = fixture();
    concurrent.target.findOneAndUpdate.mockResolvedValueOnce(null as any);
    await expect(concurrent.service.claim('WRITING', 'result', admin, {})).rejects.toThrow('đã được nhận hoặc cập nhật');
  });

  it('keeps an existing claim idempotent for its owner', async () => {
    const { service, target } = fixture({ practice_review: { status: 'CLAIMED', claimed_by: 'admin' } });
    await expect(service.claim('WRITING', 'result', admin, {})).resolves.toBeDefined();
    expect(target.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
