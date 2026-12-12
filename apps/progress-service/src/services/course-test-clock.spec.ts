jest.mock('@libs/common/src', () => ({ OutboxService: class {} }));
jest.mock('@libs/config/src', () => ({ DiscoveryClientService: class {} }));
jest.mock('./course-progress.service', () => ({ CourseProgressService: class {} }));
jest.mock('./course-measurement.service', () => ({ CourseMeasurementService: class {} }));
jest.mock('@libs/common/src/independent-grading/independent-grading.service', () => ({ IndependentGradingService: class {} }));

import { AssessmentProgressService } from './assessment-progress.service';
import { CourseAssessmentService } from './course-assessment.service';

describe('submitted course exam clock', () => {
  const submittedAt = new Date('2026-12-12T10:07:00Z');
  const expiresAt = new Date('2026-12-12T10:30:00Z');
  const sessionId = '6b1d272a76ce6eaf5cc7eb4b';
  const session = (status: string) => ({ _id: sessionId, user_id: 'learner', course_id: 'course', module_id: 'module',
    test_type: 'challenge', status, started_at: new Date('2026-12-12T10:00:00Z'),
    submitted_at: submittedAt, expires_at: expiresAt, duration_minutes: 30, interim_answers: [],
    assessment_snapshot: { questions: [], required: ['SPEAKING', 'WRITING'], weights: { SPEAKING: 1, WRITING: 1 }, minimum_scores: {}, passing_score: 80 },
  });

  it.each(['challenge', 'post-mini', 'final-test', 'exercise'].flatMap(testType =>
    ['AWAITING_GRADING', 'FINALIZING'].map(status => [testType, status])))('returns the frozen clock when reopening %s in %s', async (testType, status) => {
    const moduleId = testType === 'final-test' ? 'final' : 'module';
    const record = { ...session(status), test_type: testType, module_id: moduleId };
    const model: any = { findOne: jest.fn(async () => record), create: jest.fn() };
    const service = new AssessmentProgressService({} as any, {} as any, model,
      { resolveCourseIdForUser: async () => 'course' } as any, {} as any, {} as any,
      { savedSkills: async () => [] } as any, {} as any);
    (service as any).ensureUserEnrolled = jest.fn();
    const opened = await service.startCourseTestSession('learner', 'course', moduleId, { test_type: testType });
    expect(opened).toMatchObject({ status, submitted_at: submittedAt, expires_at: expiresAt });
    expect(model.create).not.toHaveBeenCalled();
    const active = await service.getActiveCourseTestSession('learner', 'course', moduleId, testType);
    expect(active).toMatchObject({ status, submitted_at: submittedAt, expires_at: expiresAt });
  });

  it('repeated submission while AI is grading returns the same timestamp without resetting it', async () => {
    const record = session('AWAITING_GRADING');
    const sessions: any = { findOne: async () => record, updateOne: jest.fn(async () => ({ matchedCount: 0 })),
      findById: async () => record };
    const submissions: any = { find: () => ({ lean: async () => [] }) };
    const service = new CourseAssessmentService(sessions, submissions, {} as any, {} as any);
    const persist = jest.fn();
    const response = await service.finalize('learner', 'course', 'module', 'challenge', { session_id: sessionId, answers: [] },
      () => ({ gradedQuestions: [], calculatedScore: 0 }), persist);
    expect(response).toMatchObject({ assessment_status: 'AWAITING_GRADING', submitted_at: submittedAt });
    expect(persist).not.toHaveBeenCalled();
    expect(sessions.updateOne).toHaveBeenCalledWith(expect.objectContaining({ status: 'IN_PROGRESS' }), expect.anything());
  });
});
