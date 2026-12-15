import { ObjectId } from 'mongodb';
import { courseGradeAdjustmentNotification } from '@libs/common/src/utils/course-grade-adjustment.util';
import { NotificationEventConsumer } from './notification-event.consumer';
import { ExamAttemptService } from '@apps/exam-service/src/services/exam-attempt.service';
import { CourseAssessmentService } from '@apps/progress-service/src/services/course-assessment.service';
import { AssessmentProgressService } from '@apps/progress-service/src/services/assessment-progress.service';
import { PracticeSubmissionReviewService } from '@apps/practice-service/src/modules/core/services/practice-submission-review.service';
import { InAppNotificationService } from './in-app-notification.service';
import { readFileSync } from 'fs';
import { join } from 'path';
import { render } from 'ejs';

jest.mock('../../../ai-service/src/services/calibration-anchor.service', () => ({ CalibrationAnchorService: class {} }));

const sessionId = new ObjectId().toHexString();
const submissionId = new ObjectId().toHexString();
const resultUrl = `/exam-history/${sessionId}?sourceType=COURSE&courseId=course-1`;
const submission = { _id: submissionId, user_id: 'student-1', course_id: 'course-1', session_id: sessionId,
  skill: 'SPEAKING', ai_score: 70, final_score: 70 };

async function consumerFixture() {
  let receive: (event: any) => Promise<void>;
  const handled = new Set<string>();
  const notifications = { createNotification: jest.fn(async value => value) };
  const email = { sendExamScoreUpdatedEmail: jest.fn(async () => true) };
  const consumer = new NotificationEventConsumer({ consume: async (_queue, handler) => { receive = handler; } } as any,
    { checkAndLock: async key => { if (handled.has(key)) return false; handled.add(key); return true; },
      markSuccess: jest.fn(), unlock: async key => handled.delete(key) } as any,
    email as any, notifications as any, { create: jest.fn() } as any, {} as any);
  await (consumer as any).listenToNotificationQueue();
  return { receive: event => receive(event), notifications, email };
}

describe('teacher review notification delivery', () => {
  it('preserves result IDs and the notification type in the mobile push payload', async () => {
    const notification: any = { _id: 'notification-1', toObject: () => ({ _id: 'notification-1' }) };
    const pushes = { sendPushNotifications: jest.fn(async () => ({ successfulTokens: ['token-1'], unregisteredTokens: [] })) };
    const devices: any = { find: () => ({ lean: () => ({ exec: async () => [{ user_id: 'student-1', push_token: 'token-1' }] }) }) };
    const service = new InAppNotificationService({ create: async () => notification } as any, {} as any,
      devices, { create: jest.fn() } as any, pushes as any, {} as any, {} as any, { allows: async () => true } as any);
    await service.createNotification({ recipient_id: 'student-1', notification_type: 'COURSE_GRADE_ADJUSTED',
      notification_category: 'COURSE', title: 'Đã chấm xong', content: 'Điểm 0', action_url: resultUrl,
      data: { session_id: sessionId, course_id: 'course-1' } } as any);
    expect(pushes.sendPushNotifications).toHaveBeenCalledWith([expect.objectContaining({ data: expect.objectContaining({
      notification_type: 'COURSE_GRADE_ADJUSTED', recipient_id: 'student-1', action_url: resultUrl,
      data: { session_id: sessionId, course_id: 'course-1' },
    }) })]);
  });

  it('renders four-skill email scores including zero and retains two-skill compatibility', () => {
    const template = readFileSync(join(__dirname, '../templates/exam-score-updated.ejs'), 'utf8');
    const context = { full_name: 'Student', exam_title: 'Exam', total_scaled_score: 600,
      listening_scaled_score: 300, reading_scaled_score: 300, teacher_feedback: '', app_url: 'https://example.test/result' };
    const fourSkills = render(template, { ...context, speaking_scaled_score: 0, writing_scaled_score: 120 });
    expect(fourSkills).toMatch(/Speaking[\s\S]*?>0 <span/);
    expect(fourSkills).toMatch(/Writing[\s\S]*?>120 <span/);
    expect(render(template, context)).not.toMatch(/score-sub-label">Speaking/);
  });
  it.each([70, 73, 80, 0])('notifies a course review at %s regardless of the AI gap or previous score', async score => {
    const notification = courseGradeAdjustmentNotification(submission, score, 1, 'Đã kiểm tra bài gốc.');
    expect(notification).not.toBeNull();
    expect(notification!.payload.action_url).toBe(resultUrl);
    const f = await consumerFixture();
    await f.receive(notification!.payload);
    expect(f.notifications.createNotification).toHaveBeenCalledWith(expect.objectContaining({
      recipient_id: 'student-1', notification_type: 'COURSE_GRADE_ADJUSTED', action_url: resultUrl,
      content_vi: expect.stringContaining(`${score}/100`),
    }));
  });

  it('notifies a course review even when the AI never supplied a score', async () => {
    const event = courseGradeAdjustmentNotification({ ...submission, ai_score: null, final_score: null }, 0, 1)!;
    const f = await consumerFixture();
    await f.receive(event.payload);
    const notification = f.notifications.createNotification.mock.calls[0][0];
    expect(notification.content_vi).toContain('0/100');
    expect(notification.content_vi).not.toMatch(/null|undefined/);
  });

  it('delivers one notification per review revision when a delivery is retried', async () => {
    const f = await consumerFixture();
    const first = courseGradeAdjustmentNotification(submission, 70, 1)!;
    await f.receive(first.payload);
    await f.receive(first.payload);
    await f.receive(courseGradeAdjustmentNotification(submission, 70, 2)!.payload);
    expect(f.notifications.createNotification).toHaveBeenCalledTimes(2);
  });

  it.each(['SPEAKING', 'WRITING'])('opens the exact %s practice result including zero scores', async skill => {
    const f = await consumerFixture();
    await f.receive({ event: 'PRACTICE_REVIEW_RESOLVED', event_id: `review:${skill}`, user_id: 'student-1',
      skill, submission_id: submissionId, score: 0, feedback: 'Đã chấm xong.' });
    expect(f.notifications.createNotification).toHaveBeenCalledWith(expect.objectContaining({
      action_url: `/${skill.toLowerCase()}/result/${submissionId}`, content: expect.stringContaining('0/100'),
      data: expect.objectContaining({ skill, submission_id: submissionId, score: 0 }),
    }));
  });

  it('notifies four-skill exam results without requiring email', async () => {
    const f = await consumerFixture();
    await f.receive({ event: 'EXAM_SCORE_UPDATED', event_id: 'exam-review-1', user_id: 'student-1', attempt_id: sessionId,
      listening_scaled_score: 300, reading_scaled_score: 350, speaking_scaled_score: 0, writing_scaled_score: 120 });
    expect(f.email.sendExamScoreUpdatedEmail).not.toHaveBeenCalled();
    const notification = f.notifications.createNotification.mock.calls[0][0];
    expect(notification.action_url).toBe(`/exam-history/${sessionId}`);
    for (const score of ['Nghe: 300/495', 'Đọc: 350/495', 'Nói: 0/200', 'Viết: 120/200']) expect(notification.content).toContain(score);
  });

  it('keeps email optional and supplies all four scores when it is requested', async () => {
    const f = await consumerFixture();
    await f.receive({ event: 'EXAM_SCORE_UPDATED', event_id: 'exam-review-email', user_id: 'student-1', attempt_id: sessionId,
      email: 'student@example.test', speaking_scaled_score: 0, writing_scaled_score: 100 });
    expect(f.email.sendExamScoreUpdatedEmail).toHaveBeenCalledWith(expect.objectContaining({ speakingScore: 0, writingScore: 100 }));
    expect(f.notifications.createNotification).toHaveBeenCalledTimes(1);
  });

  it('links an initial course grading notification to its session result as well', async () => {
    const f = await consumerFixture();
    await f.receive({ event: 'COURSE_TEST_GRADED', event_id: 'initial-result', user_id: 'student-1', course_id: 'course-1',
      session_id: sessionId, score: 0 });
    expect(f.notifications.createNotification).toHaveBeenCalledWith(expect.objectContaining({ action_url: resultUrl }));
  });
});

describe('teacher review notification producers', () => {
  it.each([false, true])('publishes an exam review when send_email=%s and no email can be fetched', async send_email => {
    const row: any = { _id: sessionId, user_id: 'student-1', exam_id: 'exam-1', exam_title: '4 skills',
      listening_scaled_score: 300, reading_scaled_score: 300, speaking_scaled_score: 0, writing_scaled_score: 90,
      teacher_feedback: 'Nhận xét đã lưu.', save: jest.fn(async () => row) };
    const outbox = { createEvent: jest.fn(async () => ({})) };
    const service = new ExamAttemptService({ findById: async () => row } as any, {} as any,
      { findById: async () => ({ title: '4 skills' }) } as any, {} as any, {} as any, {} as any, {} as any,
      outbox as any, { callService: async () => { throw new Error('Profile unavailable'); } } as any, {} as any);
    jest.spyOn(service, 'getAdminAttemptResult').mockResolvedValue({} as any);
    await service.updateAdminAttemptScore(sessionId, { speaking_scaled_score: 0, send_email }, { user_id: 'teacher-1' });
    expect(row.save).toHaveBeenCalled();
    const event = outbox.createEvent.mock.calls[0] as any;
    expect(event[2]).toMatchObject({ event: 'EXAM_SCORE_UPDATED', attempt_id: sessionId,
      speaking_scaled_score: 0, writing_scaled_score: 90, teacher_feedback: 'Nhận xét đã lưu.' });
    expect(event[2].email).toBeUndefined();
  });

  it('publishes a course session review when the score is unchanged', async () => {
    const row: any = { _id: sessionId, user_id: 'student-1', course_id: 'course-1', status: 'SUBMITTED', score: 70,
      review_revision: 0, result: { score: 70 }, markModified: jest.fn(), save: jest.fn(async () => row), toObject: () => row };
    const outbox = { createEvent: jest.fn(async () => ({})) };
    const service = new AssessmentProgressService({} as any, {} as any, { findOne: async () => row } as any,
      {} as any, {} as any, {} as any, outbox as any, { assertSessionReviewOwner: jest.fn() } as any, {} as any);
    jest.spyOn(service as any, 'syncSessionReviewWithProgress').mockResolvedValue(undefined);
    await service.reviewCourseTestSession('course-1', sessionId, 'teacher-1', 'Teacher', { teacher_feedback: 'Giữ nguyên điểm.' });
    expect(outbox.createEvent).toHaveBeenCalledWith('notification_queue', 'COURSE_GRADE_ADJUSTED',
      expect.objectContaining({ teacher_score: 70, session_id: sessionId, action_url: resultUrl, review_revision: 1 }));
  });

  it('publishes a finalized objective course review and uses a stable event ID on recovery', async () => {
    const row: any = { _id: sessionId, user_id: 'student-1', course_id: 'course-1', score: 70, review_revision: 0 };
    const outbox = { createEvent: jest.fn(async () => ({})) };
    const model: any = { findById: async () => row,
      updateOne: jest.fn(async (_filter, update) => { Object.assign(row, update.$set); return { modifiedCount: 1 }; }) };
    const service = new CourseAssessmentService(model, {} as any, {} as any, {} as any, undefined, outbox as any);
    const job: any = { _id: 'case-1', source_key: `COURSE_SESSION:${sessionId}`, context: { id: sessionId },
      grading_status: 'FINALIZED', consensus: { method: 'SINGLE_TEACHER', score: 70, selected_reviewers: ['teacher-1'], feedback: 'Giữ nguyên điểm.' },
      votes: [{ reviewer_id: 'teacher-1', assessment: { question_grades: [] } }] };
    await service.applyObjectiveDecision(job);
    await service.applyObjectiveDecision(job);
    const events = (outbox.createEvent.mock.calls as any).map(call => call[2]);
    expect(events[0].action_url).toBe(resultUrl);
    expect(events[0].event_id).toBe(events[1].event_id);
    expect(model.updateOne).toHaveBeenCalledTimes(1);
  });

  it.each(['SPEAKING', 'WRITING'])('publishes %s teacher finalization without a score-change condition', async skill => {
    const row: any = { _id: new ObjectId(submissionId), user_id: 'student-1', overall_score: 70, grading_standard: 'PRACTICAL' };
    const session = {};
    const model: any = { db: { transaction: async fn => fn(session) },
      findById: () => ({ session: () => ({ lean: async () => row }) }),
      findOneAndUpdate: (_filter, update) => ({ lean: async () => Object.assign(row, update.$set) }) };
    const outbox = { createEvent: jest.fn(async () => ({})) };
    const service: any = Object.create(PracticeSubmissionReviewService.prototype);
    Object.assign(service, { speaking: model, writing: model, outbox });
    service.refreshScores = jest.fn(); service.enqueueCalibrationAnchor = jest.fn();
    await service.applyIndependentDecision({ source_key: `PRACTICE:${skill}:${submissionId}`, context: { skill, id: submissionId, ai_score: 70 },
      grading_status: 'FINALIZED', ai_baseline: { score: 70 }, votes: [{ assessment: {} }],
      consensus: { score: 70, method: 'SINGLE_TEACHER', selected_reviewers: ['teacher-1'], feedback: 'Đã chấm.' } });
    expect(outbox.createEvent).toHaveBeenCalledWith('notification_queue', 'PRACTICE_REVIEW_RESOLVED',
      expect.objectContaining({ user_id: 'student-1', skill, score: 70, action_url: `/${skill.toLowerCase()}/result/${submissionId}` }), session);
  });
});
