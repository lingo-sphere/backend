import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { SkillSubmissionService } from './skill-submission.service';
import { CourseAssessmentService } from './course-assessment.service';
import { UserSkillSubmissionSchema } from '../schemas/user-skill-submission.schema';
import { CourseTestSessionSchema } from '../schemas/course-test-session.schema';
import { teacherRubric } from '@libs/common/src/utils/teacher-grading.util';
jest.mock('./assessment-progress.service', () => ({
  AssessmentProgressService: class {},
}));
jest.mock('./course-progress.service', () => ({
  CourseProgressService: class {},
}));
jest.setTimeout(120000);
describe('course teacher queue with real Mongo atomic updates', () => {
  let mongo: MongoMemoryServer,
    connection: Connection,
    submissions: Model<any>,
    sessions: Model<any>;
  let service: SkillSubmissionService,
    assessment: CourseAssessmentService,
    progress: any;
  const admin = { user_id: 'teacher-a', role: 'ADMIN', name: 'Teacher A' };
  const other = { user_id: 'teacher-b', role: 'ADMIN', name: 'Teacher B' };
  const task = {
    exercise_type: 'EXPRESS_OPINION',
    grading_standard: 'PRACTICAL',
    grading_version: 'writing-v4',
    course_grading_policy: 'course-evidence-v1',
    task_prompt: 'Explain why teamwork is useful.',
  };
  const essay = 'Teamwork is useful because we can share ideas.';
  const pending = (sessionId = String(new Types.ObjectId())) =>
    submissions.create({
      user_id: 'learner',
      course_id: 'course',
      session_id: sessionId,
      skill: 'WRITING',
      test_type: 'final-test',
      status: 'WAITING_TEACHER',
      grading_owner: 'TEACHER',
      teacher_queue_entered_at: new Date(Date.now() - 600000),
      task_snapshot: task,
      essay_text: essay,
    });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    connection = await createConnection(mongo.getUri()).asPromise();
    submissions = connection.model(
      'TeacherQueueSubmission',
      UserSkillSubmissionSchema,
    );
    sessions = connection.model('TeacherQueueSession', CourseTestSessionSchema);
    await submissions.init();
    await sessions.init();
  });
  afterAll(async () => {
    await connection?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await submissions.deleteMany({});
    await sessions.deleteMany({});
    assessment = new CourseAssessmentService(
      sessions as any,
      submissions as any,
      {} as any,
      {} as any,
    );
    progress = { finalizeReadySession: jest.fn(async () => undefined) };
    service = new SkillSubmissionService(
      submissions as any,
      {} as any,
      {} as any,
      { createEvent: jest.fn(async () => undefined) } as any,
      {} as any,
      assessment,
      {
        getCourseCurriculumFromService: jest.fn(async () => ({
          course: { author_id: 'author' },
        })),
      } as any,
      progress,
    );
  });
  it('allows only one of two simultaneous teachers to claim a submission', async () => {
    const row = await pending();
    const results = await Promise.allSettled([
      service.claimSubmission(String(row._id), admin),
      service.claimSubmission(String(row._id), other),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect((await submissions.findById(row._id)).review_revision).toBe(1);
  });
  it('preserves queue age on release, rejects other owners, and invalidates the previous revision', async () => {
    const row = await pending();
    await service.claimSubmission(String(row._id), admin);
    await expect(
      service.claimSubmission(
        String(row._id),
        { user_id: 'author', role: 'INSTRUCTOR' },
        true,
        1,
      ),
    ).rejects.toThrow();
    await service.claimSubmission(String(row._id), admin, true, 1);
    const next = await service.claimSubmission(String(row._id), other);
    expect(next.teacher_queue_entered_at).toEqual(row.teacher_queue_entered_at);
    expect(next.review_revision).toBe(3);
    expect(next.teacher_claimed_by).toBe(other.user_id);
    await expect(
      service.teacherReviewSubmission(
        String(row._id),
        admin.user_id,
        admin.name,
        { teacher_score: 90, expected_revision: 1 } as any,
        admin.role,
      ),
    ).rejects.toThrow();
  });
  it('rejects instructors who do not own the course', async () => {
    const row = await pending();
    await expect(
      service.claimSubmission(String(row._id), {
        user_id: 'stranger',
        role: 'INSTRUCTOR',
      }),
    ).rejects.toThrow('không phụ trách');
    await expect(
      service.gradingQueue('course', { user_id: 'learner', role: 'STUDENT' }),
    ).rejects.toThrow();
  });
  it('rejects late AI using the database clock, and recovers the job even when all workers are busy', async () => {
    const row = await pending();
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: {
          status: 'PROCESSING',
          grading_owner: 'AI',
          grading_token: 'ai',
          ai_deadline_at: new Date(Date.now() - 1),
        },
      },
    );
    const result = await submissions.findOneAndUpdate(
      {
        _id: row._id,
        status: 'PROCESSING',
        grading_token: 'ai',
        $expr: { $gt: ['$ai_deadline_at', '$$NOW'] },
      },
      { $set: { status: 'AI_GRADED', final_score: 99 } },
    );
    expect(result).toBeNull();
    expect((await submissions.findById(row._id)).final_score).toBeNull();
    for (const id of ['one', 'two', 'three']) (service as any).running.add(id);
    await (service as any).recoverPending();
    expect((await submissions.findById(row._id)).status).toBe(
      'WAITING_TEACHER',
    );
  });
  it('finalizes the submitted test from a teacher grade without another learner request', async () => {
    const snapshot = {
      version: 'test-v1',
      required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
      questions: [{ skill_type: 'LISTENING' }, { skill_type: 'READING' }],
      speaking: {},
      writing: task,
      passing_score: 70,
      minimum_scores: {},
      weights: { LISTENING: 1, READING: 1, SPEAKING: 1, WRITING: 1 },
      duration_minutes: 10,
      order_index: 1,
    };
    const session = await sessions.create({
      user_id: 'learner',
      course_id: 'course',
      test_type: 'final-test',
      expires_at: new Date(),
      assessment_snapshot: snapshot,
    });
    await submissions.create({
      user_id: 'learner',
      course_id: 'course',
      session_id: String(session._id),
      skill: 'SPEAKING',
      status: 'AI_GRADED',
      grading_version: 'speaking-v3',
      final_score: 80,
    });
    const row = await pending(String(session._id));
    const persist = jest.fn(async () => ({ score: 90, is_passed: true }));
    const quiz = () => ({
      calculatedScore: 100,
      correctCount: 2,
      gradedQuestions: [{ is_correct: true }, { is_correct: true }],
    });
    const finalize = () =>
      assessment.finalize(
        'learner',
        'course',
        '',
        'final-test',
        { session_id: String(session._id), answers: [] },
        quiz,
        persist,
      );
    const waiting = await finalize();
    expect(waiting.assessment_status).toBe('AWAITING_GRADING');
    expect(waiting.score).toBeNull();
    expect(persist).not.toHaveBeenCalled();
    progress.finalizeReadySession.mockImplementation(finalize);
    const claimed = await service.claimSubmission(String(row._id), admin);
    const rubric = teacherRubric('WRITING', task);
    await service.teacherReviewSubmission(
      String(row._id),
      admin.user_id,
      admin.name,
      {
        expected_revision: claimed.review_revision,
        teacher_feedback:
          'The response explains the benefit clearly with relevant supporting ideas.',
        teacher_grading: {
          criteria_scores: Object.fromEntries(
            rubric.criteria.map((c) => [c.key, c.applicable ? 80 : null]),
          ),
          task_assessment: {
            outcome: 'ON_TASK',
            reason:
              'The answer explains the value of teamwork with a relevant reason.',
            requirements: [
              { requirement_id: 'R0', status: 'MET', evidence: [essay] },
            ],
          },
        },
      } as any,
      admin.role,
    );
    const finished = await sessions.findById(session._id);
    expect(finished.status).toBe('SUBMITTED');
    expect(finished.score).toBe(90);
    expect(finished.result.skill_scores).toEqual({
      LISTENING: 100,
      READING: 100,
      SPEAKING: 80,
      WRITING: 80,
    });
    expect(finished.result_notification_pending).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
    await finalize();
    expect(persist).toHaveBeenCalledTimes(1);
  });
  it('blocks whole-test review while any skill is still pending', async () => {
    const session = await sessions.create({
      user_id: 'learner',
      course_id: 'course',
      test_type: 'final-test',
      status: 'AWAITING_GRADING',
      expires_at: new Date(),
    });
    const Actual = jest.requireActual(
      './assessment-progress.service',
    ).AssessmentProgressService;
    const review = new Actual({}, {}, sessions, {}, {}, {}, assessment, {});
    await expect(
      review.reviewCourseTestSession(
        'course',
        String(session._id),
        'teacher-a',
        'Teacher A',
        { score: 100 },
      ),
    ).rejects.toThrow('chưa có đủ điểm');
    expect((await sessions.findById(session._id)).score).toBeNull();
  });
  it('retries notification delivery without losing the saved result or changing its deduplication key', async () => {
    const session = await sessions.create({
      user_id: 'learner',
      course_id: 'course',
      test_type: 'final-test',
      status: 'SUBMITTED',
      expires_at: new Date(),
      score: 90,
      result_notification_pending: true,
    });
    const Actual = jest.requireActual(
      './assessment-progress.service',
    ).AssessmentProgressService;
    const outbox = {
      createEvent: jest
        .fn()
        .mockRejectedValueOnce(new Error('temporarily unavailable'))
        .mockResolvedValue(undefined),
    };
    const sender = new Actual({}, {}, sessions, {}, {}, outbox, assessment, {});
    await expect(sender.notifyReadyResults()).rejects.toThrow();
    expect(
      (await sessions.findById(session._id)).result_notification_pending,
    ).toBe(true);
    await sender.notifyReadyResults();
    await sender.notifyReadyResults();
    expect(outbox.createEvent).toHaveBeenCalledTimes(2);
    expect(outbox.createEvent.mock.calls[0][2]).toEqual(
      outbox.createEvent.mock.calls[1][2],
    );
    expect(outbox.createEvent.mock.calls[1][2]).toMatchObject({
      event: 'COURSE_TEST_GRADED',
      score: 90,
      idempotency_key: `course-result:${session._id}`,
    });
    expect(
      (await sessions.findById(session._id)).result_notification_pending,
    ).toBe(false);
  });
  function reviewPayload(revision?: number) {
    const rubric = teacherRubric('WRITING', task);
    return {
      expected_revision: revision,
      teacher_feedback:
        'The answer gives a clear and relevant reason about teamwork.',
      teacher_grading: {
        criteria_scores: Object.fromEntries(
          rubric.criteria.map((c) => [c.key, c.applicable ? 80 : null]),
        ),
        task_assessment: {
          outcome: 'ON_TASK',
          reason: 'The response explains a relevant benefit of teamwork.',
          requirements: [
            { requirement_id: 'R0', status: 'MET', evidence: [essay] },
          ],
        },
      },
    } as any;
  }
  const saveAs = (id: string, actor: typeof admin, revision?: number) =>
    service.teacherReviewSubmission(
      id,
      actor.user_id,
      actor.name,
      reviewPayload(revision),
      actor.role,
    );

  it('persists AI-versus-teacher flags and keeps comparing repeated revisions with the original AI', async () => {
    const row = await pending();
    await submissions.updateOne({ _id: row._id }, { $set: { status: 'AI_GRADED', ai_score: 74 } });
    const first = await saveAs(String(row._id), admin, 0);
    expect(first.grading_comparison).toMatchObject({ ai_score: 74, teacher_score: 80, delta_points: 6, threshold_points: 5, status: 'REVIEW_REQUIRED' });
    const payload = reviewPayload(first.review_revision);
    payload.teacher_grading.reviewed_ai_feedback = { grammatical_accuracy: 'Teacher confirmed sentence structure.' };
    payload.teacher_grading.criteria_scores = Object.fromEntries(teacherRubric('WRITING', task).criteria.map(c => [c.key, c.applicable ? 81 : null]));
    const second = await service.teacherReviewSubmission(String(row._id), admin.user_id, admin.name, payload, admin.role);
    expect(second.ai_score).toBe(74);
    expect(second.grading_comparison).toMatchObject({ ai_score: 74, teacher_score: 81, delta_points: 7 });
    const persisted = await submissions.findById(row._id);
    expect(persisted.review_history[0].grading_comparison.delta_points).toBe(6);
    expect(persisted.review_history[1].grading_comparison.delta_points).toBe(7);
    expect(persisted.teacher_grading.reviewed_ai_feedback.grammatical_accuracy).toBe('Teacher confirmed sentence structure.');
  });

  it('keeps edited teacher comments when explicitly approving the original AI score', async () => {
    const row = await pending();
    const original = reviewPayload(0).teacher_grading;
    await submissions.updateOne({ _id: row._id }, { $set: { status: 'AI_GRADED', ai_score: 80, ai_evaluation: { ...original, raw_score: 80 } } });
    const payload = reviewPayload(0);
    payload.decision = 'KEEP_AI';
    payload.teacher_grading.reviewed_ai_feedback = { grammatical_accuracy: 'Teacher corrected the AI explanation, keeping the score.' };
    payload.teacher_grading.teacher_notes = 'A teacher clarification.';
    const saved = await service.teacherReviewSubmission(String(row._id), admin.user_id, admin.name, payload, admin.role);
    expect(saved.teacher_grading.reviewed_ai_feedback.grammatical_accuracy).toBe('Teacher corrected the AI explanation, keeping the score.');
    expect(saved.teacher_grading.teacher_notes).toBe('A teacher clarification.');
    expect(saved.grading_comparison).toMatchObject({ ai_score: 80, teacher_score: 80, status: 'WITHIN_TOLERANCE' });
  });

  it.each([75, 85])('stores exact five-point course differences as within tolerance for AI=%s', async (ai) => {
    const row = await pending();
    await submissions.updateOne({ _id: row._id }, { $set: { status: 'AI_GRADED', ai_score: ai } });
    const saved = await saveAs(String(row._id), admin, 0);
    expect(saved.grading_comparison).toMatchObject({ ai_score: ai, teacher_score: 80, absolute_delta_points: 5, threshold_points: 5, version: 'ai-teacher-delta-v2', status: 'WITHIN_TOLERANCE' });
    expect((await submissions.findById(row._id)).review_history[0].grading_comparison.status).toBe('WITHIN_TOLERANCE');
  });

  it('rejects an omitted revision rather than accepting a stale form as current', async () => {
    const row = await pending();
    await service.claimSubmission(String(row._id), admin);
    await expect(saveAs(String(row._id), admin)).rejects.toThrow();
    expect((await submissions.findById(row._id)).final_score).toBeNull();
  });
  it('rejects another teacher saving against the current claim even with a fresh revision', async () => {
    const row = await pending();
    const claimed = await service.claimSubmission(String(row._id), admin);
    await expect(
      saveAs(String(row._id), other, claimed.review_revision),
    ).rejects.toThrow();
    expect((await submissions.findById(row._id)).final_score).toBeNull();
  });
  it('keeps ownership after completion, so another teacher cannot directly overwrite the result', async () => {
    const row = await pending();
    const claimed = await service.claimSubmission(String(row._id), admin);
    const graded = await saveAs(
      String(row._id),
      admin,
      claimed.review_revision,
    );
    await expect(
      saveAs(String(row._id), other, graded.review_revision),
    ).rejects.toThrow();
    expect((await submissions.findById(row._id)).teacher_id).toBe(
      admin.user_id,
    );
  });
  it('allows only one save from two tabs using the same form revision', async () => {
    const row = await pending();
    const claimed = await service.claimSubmission(String(row._id), admin);
    const outcomes = await Promise.allSettled([
      saveAs(String(row._id), admin, claimed.review_revision),
      saveAs(String(row._id), admin, claimed.review_revision),
    ]);
    expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((x) => x.status === 'rejected')).toHaveLength(1);
    expect((await submissions.findById(row._id)).review_history).toHaveLength(
      1,
    );
  });
  it('rejects a previous tab after the same teacher releases and reclaims the submission', async () => {
    const row = await pending();
    const old = await service.claimSubmission(String(row._id), admin);
    await service.claimSubmission(
      String(row._id),
      admin,
      true,
      old.review_revision,
    );
    const current = await service.claimSubmission(String(row._id), admin);
    await expect(
      saveAs(String(row._id), admin, old.review_revision),
    ).rejects.toThrow();
    await saveAs(String(row._id), admin, current.review_revision);
  });
  it('rejects a save if ownership is transferred between reading and committing the grade', async () => {
    const row = await pending();
    const claimed = await service.claimSubmission(String(row._id), admin);
    const original = submissions.findOneAndUpdate.bind(submissions);
    const spy = jest
      .spyOn(submissions, 'findOneAndUpdate')
      .mockImplementationOnce(((filter: any, update: any, options: any) => {
        spy.mockRestore();
        return (async () => {
          await service.claimSubmission(
            String(row._id),
            admin,
            true,
            claimed.review_revision,
          );
          await service.claimSubmission(String(row._id), other);
          return original(filter, update, options);
        })();
      }) as any);
    try {
      await expect(
        saveAs(String(row._id), admin, claimed.review_revision),
      ).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
    const current = await submissions.findById(row._id);
    expect(current.teacher_claimed_by).toBe(other.user_id);
    expect(current.final_score).toBeNull();
  });
  it('resuming the same claim preserves its revision and does not extend or replace ownership', async () => {
    const row = await pending();
    const first = await service.claimSubmission(String(row._id), admin);
    const resumed = await service.claimSubmission(String(row._id), admin);
    expect(resumed.review_revision).toBe(first.review_revision);
    expect(resumed.teacher_claimed_at).toEqual(first.teacher_claimed_at);
  });

  it('rejects a stale admin release after the submission has been handed to another teacher', async () => {
    const row = await pending();
    const first = await service.claimSubmission(String(row._id), admin);
    await service.claimSubmission(
      String(row._id),
      admin,
      true,
      first.review_revision,
    );
    const next = await service.claimSubmission(String(row._id), other);
    await expect(
      service.claimSubmission(
        String(row._id),
        admin,
        true,
        first.review_revision,
      ),
    ).rejects.toThrow();
    expect((await submissions.findById(row._id)).teacher_claimed_by).toBe(
      other.user_id,
    );
    await service.claimSubmission(
      String(row._id),
      admin,
      true,
      next.review_revision,
    );
    expect((await submissions.findById(row._id)).status).toBe(
      'WAITING_TEACHER',
    );
  });
  it('rejects release without a form revision and preserves the active claim', async () => {
    const row = await pending();
    await service.claimSubmission(String(row._id), admin);
    await expect(
      service.claimSubmission(String(row._id), admin, true),
    ).rejects.toThrow();
    expect((await submissions.findById(row._id)).status).toBe(
      'TEACHER_GRADING',
    );
  });
  it('establishes ownership when an AI-graded submission receives its first teacher review', async () => {
    const row = await pending();
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: {
          status: 'AI_GRADED',
          grading_owner: 'AI',
          grading_version: 'writing-v4',
        },
      },
    );
    const saved = await saveAs(String(row._id), admin, 0);
    expect(saved.teacher_claimed_by).toBe(admin.user_id);
    expect(saved.grading_owner).toBe('TEACHER');
    await expect(
      saveAs(String(row._id), other, saved.review_revision),
    ).rejects.toThrow();
  });
  it('does not permit a whole-test score edit to bypass the skill review owner', async () => {
    const session = await sessions.create({
      user_id: 'learner',
      course_id: 'course',
      test_type: 'final-test',
      status: 'SUBMITTED',
      expires_at: new Date(),
      score: 90,
    });
    const row = await pending(String(session._id));
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: {
          status: 'TEACHER_REVIEWED',
          teacher_claimed_by: admin.user_id,
          teacher_id: admin.user_id,
          final_score: 80,
        },
      },
    );
    const Actual = jest.requireActual(
      './assessment-progress.service',
    ).AssessmentProgressService;
    const reviewer = new Actual({}, {}, sessions, {}, {}, {}, assessment, {});
    await expect(
      reviewer.reviewCourseTestSession(
        'course',
        String(session._id),
        other.user_id,
        other.name,
        { score: 99 },
      ),
    ).rejects.toThrow('giáo viên khác');
    expect((await sessions.findById(session._id)).score).toBe(90);
    await expect(
      assessment.assertSessionReviewOwner(String(session._id), admin.user_id),
    ).resolves.toBeUndefined();
  });
  it('does not allow claiming or grading a deleted submission', async () => {
    const row = await pending();
    const claimed = await service.claimSubmission(String(row._id), admin);
    await submissions.updateOne(
      { _id: row._id },
      { $set: { isDeleted: true } },
    );
    await expect(
      service.claimSubmission(String(row._id), admin),
    ).rejects.toThrow();
    await expect(
      saveAs(String(row._id), admin, claimed.review_revision),
    ).rejects.toThrow();
  });
  it('preserves ownership checks for older reviewed records without claim metadata', async () => {
    const row = await pending();
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: { status: 'TEACHER_REVIEWED', teacher_id: admin.user_id },
        $unset: { teacher_claimed_by: 1 },
      },
    );
    await expect(
      assessment.assertSessionReviewOwner(row.session_id, admin.user_id),
    ).resolves.toBeUndefined();
    await expect(
      assessment.assertSessionReviewOwner(row.session_id, other.user_id),
    ).rejects.toThrow();
    await expect(saveAs(String(row._id), other, 0)).rejects.toThrow();
  });
});
