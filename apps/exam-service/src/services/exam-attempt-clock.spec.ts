jest.mock('@libs/common/src', () => ({ OutboxService: class {} }));
jest.mock('@libs/config/src', () => ({ DiscoveryClientService: class {} }));
jest.mock('./exam.service', () => ({ ExamService: class {} }));
jest.mock('./exam-profile.service', () => ({ ExamProfileService: class {} }));

import { ExamAttemptService } from './exam-attempt.service';

function harness(overrides = {}) {
  const attempt: any = { _id: 'attempt', user_id: 'learner', exam_id: 'exam', status: 'IN_PROGRESS',
    started_at: new Date(Date.now() - 3600000), expires_at: new Date(Date.now() - 1800000),
    submitted_at: new Date(Date.now() - 1900000), is_submitting: true, interim_answers: [],
    save: jest.fn(), ...overrides };
  const model: any = { findOne: jest.fn(async () => attempt), create: jest.fn(),
    findOneAndUpdate: jest.fn(async () => attempt), updateOne: jest.fn(async () => ({ matchedCount: 1 })) };
  const exam: any = { _id: 'exam', title: 'TOEIC', duration_minutes: 30, is_published: true };
  const exams: any = { findById: jest.fn(async () => { throw new Error('Temporary grading failure'); }) };
  const service = new ExamAttemptService(model, {} as any, exams, {} as any, {} as any,
    { resolveExamByIdOrPlacementSlug: async () => exam, getExamStructure: async () => ({}) } as any,
    {} as any, {} as any, {} as any, {} as any);
  return { service, model, attempt, exams };
}

describe('Exam grading freezes the learner clock', () => {
  it.each(['FULL_TEST', 'PLACEMENT', 'PART_PRACTICE', 'SECTION_PRACTICE'])('reopens a grading %s without expiring it or creating another attempt', async attempt_type => {
    const test = harness({ attempt_type });
    const reopened = await test.service.startExamAttempt('exam', 'learner', { attempt_type });
    expect(reopened).toMatchObject({ attempt_id: 'attempt', is_submitting: true,
      submitted_at: test.attempt.submitted_at, expires_at: test.attempt.expires_at });
    expect(test.attempt.save).not.toHaveBeenCalled();
    expect(test.model.create).not.toHaveBeenCalled();
  });

  it('returns grading status after the original deadline, but marks an unfinished unsubmitted exam as expired', async () => {
    const test = harness();
    expect(await test.service.getActiveExamAttempt('exam', 'learner')).toMatchObject({
      attempt_id: 'attempt', is_submitting: true, submitted_at: test.attempt.submitted_at,
    });
    test.attempt.is_submitting = false;
    expect(await test.service.getActiveExamAttempt('exam', 'learner')).toMatchObject({ is_expired: true });
  });

  it('prevents answer synchronization after submission, including a race with the grading lock', async () => {
    const test = harness({ is_submitting: false, expires_at: new Date(Date.now() + 60000) });
    test.model.updateOne.mockResolvedValue({ matchedCount: 0 });
    const result = await test.service.syncExamAnswers('attempt', 'learner', { answers: [{ question_id: 'q1', selected_option: 'B' }] });
    expect(test.model.findOne).toHaveBeenCalledWith(expect.objectContaining({ is_submitting: { $ne: true } }));
    expect(test.model.updateOne).toHaveBeenCalledWith(expect.objectContaining({ is_submitting: { $ne: true } }), expect.anything());
    expect(result.success).toBe(false);
    expect(test.attempt.save).not.toHaveBeenCalled();
  });

  it('atomically freezes the submission time and answers before AI starts, and releases a failed request', async () => {
    const test = harness({ is_submitting: false });
    const before = Date.now();
    await expect(test.service.submitExamAttempt('attempt', 'learner', {
      answers: [{ question_id: 'q1', selected_option: 'B' }], time_spent_seconds: 420,
    })).rejects.toThrow('Temporary grading failure');
    const update = test.model.findOneAndUpdate.mock.calls[0][1].$set;
    expect(update.is_submitting).toBe(true);
    expect(update.submitted_at.getTime()).toBeGreaterThanOrEqual(before);
    expect(update.interim_answers).toEqual([{ question_id: 'q1', selected_option: 'B' }]);
    expect(update.total_time_seconds).toBe(420);
    expect(test.model.updateOne).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'learner' }), {
      $set: { is_submitting: false }, $unset: { submitted_at: 1 },
    });
  });

  it('rejects duplicate submission while the same attempt is being graded', async () => {
    const test = harness();
    test.model.findOneAndUpdate.mockResolvedValue(null);
    await expect(test.service.submitExamAttempt('attempt', 'learner', { answers: [] })).rejects.toThrow('đang được hệ thống chấm điểm');
    expect(test.exams.findById).not.toHaveBeenCalled();
  });
});
