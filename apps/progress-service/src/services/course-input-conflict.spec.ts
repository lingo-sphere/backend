import { ObjectId } from 'mongodb';
import { SkillSubmissionService } from './skill-submission.service';
import { courseGradingRetry } from '@libs/common/src/utils/course-grading-retry.util';
import { DiscoveryHttpError } from '@libs/config/src';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';

describe('course input conflict handling', () => {
  it('hands a real identity conflict to review without another AI retry or a fabricated score', async () => {
    const task = currentSpeakingTask({ exercise_type: 'ANSWER_QUESTION', grading_standard: 'PRACTICAL', task_prompt: 'Describe your weekend.' });
    const row: any = { _id: new ObjectId(), user_id: 'user-1', course_id: 'course-1', session_id: 'session-1', skill: 'SPEAKING',
      task_snapshot: task, audio_url: 'data:audio/wav;base64,b3JpZ2luYWw=', recording_refs: [], status: 'PROCESSING',
      ai_deadline_at: new Date(Date.now() + 300000), grading_retry_count: 4 };
    const model: any = { findOneAndUpdate: jest.fn(async () => row), findById: jest.fn(async () => row),
      findOne: jest.fn(async () => row), updateOne: jest.fn(async (_filter, update) => { Object.assign(row, update.$set); return {}; }) };
    const discovery: any = { callService: jest.fn(async (_service, path: string) => {
      if (path.startsWith('/ai/evaluations/evaluate/'))
        throw new DiscoveryHttpError(409, { message: 'COURSE_INPUT_CONFLICT' });
      return {};
    }) };
    const service = new SkillSubmissionService(model, {} as any, {} as any, {} as any, discovery,
      { getSession: async () => ({ _id: 'session-1', assessment_snapshot: { speaking_tasks: [task] } }) } as any,
      { resolveCourseIdForUser: async () => 'course-1' } as any);
    jest.spyOn(service as any, 'archiveCourseSubmission').mockResolvedValue(row);
    jest.spyOn(service as any, 'readAudio').mockResolvedValue({ data: 'b3JpZ2luYWw=', mime: 'audio/wav' });
    const requeue = jest.spyOn(service as any, 'requeueForAi');
    await (service as any).gradeSubmission(String(row._id));
    expect(row).toMatchObject({ status: 'REVIEW_REQUIRED', grading_owner: 'TEACHER', grading_error_code: 'COURSE_INPUT_CONFLICT',
      next_grading_at: null, ai_score: null, final_score: null, teacher_handoff_reason: 'COURSE_INPUT_CONFLICT' });
    const audio = row.audio_url;
    await service.getSkillSubmission('user-1', 'course-1', 'session-1', 'SPEAKING');
    await service.submitSpeakingSubmission('user-1', 'course-1', { session_id: 'session-1', audio_url: 'replacement-recording', async_grading: true });
    expect(row.audio_url).toBe(audio);
    expect(row.task_snapshot).toEqual(expect.objectContaining({ task_prompt: 'Describe your weekend.' }));
    expect(requeue).not.toHaveBeenCalled();
    expect(discovery.callService.mock.calls.filter(([, path]) => path.startsWith('/ai/evaluations/evaluate/'))).toHaveLength(1);
  });

  it('excludes held conflicts from automatic recovery and from stale timeout requeues', async () => {
    const model: any = { updateMany: jest.fn(async () => ({})), updateOne: jest.fn(async () => ({})),
      find: jest.fn(() => ({ select: () => ({ limit: () => ({ lean: async () => [] }) }) })), findById: async () => ({}) };
    const service: any = new SkillSubmissionService(model, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    for (const method of ['recoverGradeChangeNotifications', 'recoverWritingSrsSync', 'recoverSpeakingSrsSync'])
      jest.spyOn(service, method).mockResolvedValue(undefined);
    await service.recoverPending();
    expect(model.updateMany.mock.calls[0][0]).toMatchObject({ grading_error_code: { $ne: 'COURSE_INPUT_CONFLICT' } });
    await service.requeueForAi('submission-1', 'AI_TIMEOUT', 'old-worker');
    expect(model.updateOne.mock.calls[0][0]).toMatchObject({
      $nor: [{ status: { $in: ['REVIEW_REQUIRED', 'WAITING_TEACHER'] }, grading_error_code: 'COURSE_INPUT_CONFLICT' }],
    });
  });

  it('still schedules normal transient provider failures for background retry', () => {
    expect(courseGradingRetry('AZURE_TIMEOUT', 1, 0)).toMatchObject({ status: 'PENDING', next_grading_at: new Date(30000) });
  });
});
