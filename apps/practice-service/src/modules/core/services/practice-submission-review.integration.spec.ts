import 'reflect-metadata';
import { createConnection, Connection, Model, Schema, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { PracticeSubmissionReviewService } from './practice-submission-review.service';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { SpeakingExerciseSchema } from '../schemas/speaking-exercise.schema';
import { WritingExerciseSchema } from '../schemas/writing-exercise.schema';
import { SpeakingGradingRequestSchema } from '../schemas/speaking-grading-request.schema';
import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';
import { UserSkillDailySchema } from '../schemas/user-skill-daily.schema';
import { UserSpeakingProfileSchema } from '../schemas/user-speaking-profile.schema';
import { PracticeReviewQueryDto } from '../dto/practice-review.dto';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sign } from 'jsonwebtoken';
import request from 'supertest';
import { JwtStrategy } from '@libs/common/src/strategies/jwt.strategy';
import { RedisService } from '@libs/common/src/redis/redis.service';
import { PracticeSubmissionReviewController } from '../practice-submission-review.controller';

jest.setTimeout(120000);
describe('Practice appeals remain separate from course assessment', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    service: PracticeSubmissionReviewService;
  let app: INestApplication;
  let speaking: Model<any>,
    writing: Model<any>,
    speakingRequests: Model<any>,
    writingRequests: Model<any>,
    profiles: Model<any>,
    daily: Model<any>,
    events: Model<any>;
  const admin: any = {
    user_id: 'admin',
    role: 'ADMIN',
    email: 'admin@example.test',
  };
  const teacher: any = {
    user_id: 'teacher',
    role: 'INSTRUCTOR',
    email: 'teacher@example.test',
  };
  const speaker = { submitSpeakingAttempt: jest.fn() },
    writer = { submitWritingSubmission: jest.fn() };
  const outbox = { createEvent: jest.fn() };
  const discovery = { callService: jest.fn(async (_service: string, path: string) => ({
    profile: { email: path.includes('learner') ? 'learner@example.test' : 'other@example.test', full_name: 'Do not display this name' },
  })) };
  const exerciseId = new Types.ObjectId();
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    speaking = db.model('SpeakingAttempt', SpeakingAttemptSchema);
    writing = db.model('WritingSubmission', WritingSubmissionSchema);
    const sx = db.model('SpeakingExercise', SpeakingExerciseSchema),
      wx = db.model('WritingExercise', WritingExerciseSchema);
    speakingRequests = db.model(
      'SpeakingGradingRequest',
      SpeakingGradingRequestSchema,
    );
    writingRequests = db.model(
      'WritingGradingRequest',
      WritingGradingRequestSchema,
    );
    profiles = db.model('UserPracticeProfile', UserPracticeProfileSchema);
    daily = db.model('UserSkillDaily', UserSkillDailySchema);
    const speakingProfiles = db.model(
      'UserSpeakingProfile',
      UserSpeakingProfileSchema,
    );
    events = db.model(
      'TestOutbox',
      new Schema({ queue: String, event: String, payload: Object }),
    );
    service = new PracticeSubmissionReviewService(
      speaking,
      writing,
      sx,
      wx,
      speakingRequests,
      writingRequests,
      profiles,
      daily,
      speakingProfiles,
      outbox as any,
      speaker as any,
      writer as any,
      discovery as any,
    );
    await Promise.all(Object.values(db.models).map((model) => model.init()));
    const module = await Test.createTestingModule({
      controllers: [PracticeSubmissionReviewController],
      providers: [
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: { getOrThrow: () => 'practice-review-test-secret' },
        },
        { provide: RedisService, useValue: { get: async () => null } },
        { provide: PracticeSubmissionReviewService, useValue: service },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(
      Object.values(db.models).map((model) => model.deleteMany({})),
    );
    jest.clearAllMocks();
    await db.collection('spaced_repetition_schedules').deleteMany({});
    outbox.createEvent.mockImplementation(
      async (queue, event, payload, session) =>
        (await events.create([{ queue, event, payload }], { session }))[0],
    );
  });
  const result = (skill = 'WRITING', extra: any = {}) =>
    (skill === 'WRITING' ? writing : speaking).create({
      user_id: 'learner',
      exercise_id: exerciseId,
      content: 'This is my answer.',
      transcription: 'This is my answer.',
      audio_url:
        'data:audio/webm;base64,' + Buffer.alloc(200).toString('base64'),
      overall_score: 80,
      original_ai_score: 80,
      grading_version: skill === 'WRITING' ? 'writing-v2' : 'speaking-v2',
      grading_standard: 'PRACTICAL',
      exercise_type:
        skill === 'WRITING' ? 'EXPRESS_OPINION' : 'OPINION_RESPONSE',
      ai_evaluation: {
        overall_score: 80,
        criteria_scores: { grammatical_accuracy: 70 },
        detailed_feedback: 'Original AI evidence',
      },
      ...extra,
    });
  const bearer = (user_id: string, role = 'STUDENT') =>
    `Bearer ${sign(
      { sub: user_id, user_id, role, email: `${user_id}@example.test` },
      'practice-review-test-secret',
      { expiresIn: '1h' },
    )}`;
  it('authenticates internal HTTP routes and never trusts identity headers or body fields', async () => {
    const row = await result();
    const path = `/practice/review-results/WRITING/${row._id}`;
    await request(app.getHttpServer())
      .get(path)
      .set('x-user-id', 'learner')
      .expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', bearer('other'))
      .expect(404);
    await request(app.getHttpServer())
      .post(`${path}/request`)
      .set('Authorization', bearer('learner'))
      .send({ reason: 'short' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`${path}/request`)
      .set('Authorization', bearer('learner'))
      .send({ reason: 'Please review the grammar.', user_id: 'other' })
      .expect(201);
    await request(app.getHttpServer())
      .get('/practice/admin/submissions/WRITING')
      .set('Authorization', bearer('learner'))
      .expect(403);
    await request(app.getHttpServer())
      .post(`/practice/admin/submissions/WRITING/${row._id}/review`)
      .set('Authorization', bearer('teacher', 'INSTRUCTOR'))
      .send({
        expected_revision: 1,
        decision: 'ADJUST',
        score: 999,
        feedback: 'An invalid score must be rejected.',
      })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/practice/admin/submissions/WRITING/${row._id}/review`)
      .set('Authorization', bearer('teacher', 'INSTRUCTOR'))
      .send({
        expected_revision: 1,
        decision: 'KEEP',
        feedback: 'The original score remains appropriate.',
        reviewer_id: 'forged',
      })
      .expect(201);
    const saved: any = await writing.findById(row._id).lean();
    expect(saved.practice_review.reviewer_id).toBe('teacher');
  });
  it('requires ownership and a valid score; repeated requests create one priority entry', async () => {
    const row = await result();
    await expect(
      service.requestReview(
        'WRITING',
        String(row._id),
        'other',
        'Please review my grammar.',
      ),
    ).rejects.toMatchObject({ status: 404 });
    const both = await Promise.all([
      service.requestReview(
        'WRITING',
        String(row._id),
        'learner',
        'Please review my grammar.',
      ),
      service.requestReview(
        'WRITING',
        String(row._id),
        'learner',
        'Please review my vocabulary.',
      ),
    ]);
    expect(
      both.every(
        (item) => item.revision === 1 && item.review.status === 'REQUESTED',
      ),
    ).toBe(true);
    const saved: any = await writing.findById(row._id).lean();
    expect(saved.overall_score).toBe(80);
    expect(saved.review_priority).toBe(1);
    expect(await events.countDocuments()).toBe(0);
    const failed = await result('WRITING', {
      status: 'FAILED',
      overall_score: null,
    });
    await expect(
      service.requestReview(
        'WRITING',
        String(failed._id),
        'learner',
        'Please review my grammar.',
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('places open appeals first, oldest request first; non-appealed results remain optional', async () => {
    const first = await result(),
      second = await result(),
      ordinary = await result();
    for (const row of [first, second])
      await service.requestReview(
        'WRITING',
        String(row._id),
        'learner',
        'Please review this score.',
      );
    await writing.updateOne(
      { _id: first._id },
      { $set: { 'practice_review.requested_at': new Date('2026-01-01') } },
    );
    await writing.updateOne(
      { _id: second._id },
      { $set: { 'practice_review.requested_at': new Date('2026-01-02') } },
    );
    const list = await service.list(
      'WRITING',
      admin,
      new PracticeReviewQueryDto(),
    );
    expect(list.items.map((item) => item.id)).toEqual([
      String(first._id),
      String(second._id),
      String(ordinary._id),
    ]);
    expect(list.pending).toBe(2);
  });
  it('loads account email, actual submission times and legacy exercise labels for list and detail', async () => {
    await db.models.WritingExercise.collection.insertOne({ _id: exerciseId, title: 'Legacy writing task', exercise_type: 'EXPRESS_OPINION' });
    const submitted = new Date('2026-10-01T04:00:00Z');
    const row = await result('WRITING', { submitted_at: submitted });
    const list = await service.list('WRITING', admin, new PracticeReviewQueryDto());
    expect(list.items[0]).toMatchObject({ user_email: 'learner@example.test', title: 'Legacy writing task', submitted_at: submitted });
    expect(list.items[0]).not.toHaveProperty('full_name');
    const detail = await service.detail('WRITING', String(row._id), admin);
    expect(detail).toMatchObject({ user_email: 'learner@example.test', title: 'Legacy writing task', submitted_at: submitted });
    expect(detail.task_snapshot).toBeUndefined();
    expect(list.reviewed).toBe(0);
  });
  it('uses speaking completion time and searches account email before pagination', async () => {
    const completed = new Date('2026-10-01T04:05:00Z');
    await result('SPEAKING', { completed_at: completed });
    const list = await service.list('SPEAKING', admin, { ...new PracticeReviewQueryDto(), search: 'learner@example.test', limit: 1 });
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({ user_email: 'learner@example.test', submitted_at: completed, completed_at: completed });
  });
  it('includes account and submission time for failed grading requests', async () => {
    const pending = await writingRequests.create({ user_id: 'learner', exercise_id: String(exerciseId), request_id: 'failed-test', input: {}, context: { exercise: { title: 'Unfinished task' } }, status: 'FAILED', error: 'Provider unavailable' });
    const list = await service.list('WRITING', admin, { ...new PracticeReviewQueryDto(), status: 'FAILED', search: 'learner@example.test' });
    expect(list.items[0]).toMatchObject({ user_email: 'learner@example.test', submitted_at: pending.createdAt, record_type: 'GRADING_REQUEST', title: 'Unfinished task' });
    expect(list.total).toBe(1);
  });
  it('limits instructors to requested results, their decisions or exercises they authored', async () => {
    const row = await result();
    await expect(
      service.detail('WRITING', String(row._id), teacher),
    ).rejects.toMatchObject({ status: 404 });
    await service.requestReview(
      'WRITING',
      String(row._id),
      'learner',
      'Please review this score.',
    );
    expect((await service.detail('WRITING', String(row._id), teacher)).id).toBe(
      String(row._id),
    );
    await expect(
      service.list(
        'WRITING',
        { ...teacher, role: 'STUDENT' },
        new PracticeReviewQueryDto(),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it.each(['SPEAKING', 'WRITING'])(
    'keeps immutable AI evidence and accepts a real zero for %s without replaying learning rewards',
    async (skill) => {
      const row = await result(skill);
      await profiles.create({ user_id: 'learner' });
      const day = new Date(row.created_at).toISOString().slice(0, 10);
      await daily.create({
        user_id: 'learner',
        skill: skill.toLowerCase(),
        date: day,
        submissions: 1,
        xp_earned: 80,
      });
      const schedules = db.collection('spaced_repetition_schedules');
      await schedules.insertOne({
        user_id: 'learner',
        interval: 10,
        repetitions: 2,
      });
      const requested = await service.requestReview(
        skill,
        String(row._id),
        'learner',
        'Please inspect my answer.',
      );
      const reviewed = await service.decide(skill, String(row._id), teacher, {
        expected_revision: requested.revision,
        decision: 'ADJUST',
        score: 0,
        feedback: 'The answer does not address the task.',
      });
      expect(reviewed.ai_score).toBe(80);
      expect(reviewed.overall_score).toBe(0);
      expect(reviewed.raw_score).toBe(0);
      const model = skill === 'SPEAKING' ? speaking : writing;
      const saved: any = await model.findById(row._id).lean();
      expect(saved.ai_evaluation.criteria_scores.grammatical_accuracy).toBe(70);
      expect(saved.review_history).toHaveLength(1);
      expect(saved.review_priority).toBe(0);
      expect(await model.countDocuments()).toBe(1);
      const event: any = await events.findOne().lean();
      expect(event.queue).toBe('notification_queue');
      expect(event.event).toBe('PRACTICE_REVIEW_RESOLVED');
      expect(await schedules.findOne({ user_id: 'learner' })).toMatchObject({
        interval: 10,
        repetitions: 2,
      });
      const stats: any = await daily.findOne({ user_id: 'learner' }).lean();
      expect(stats.submissions).toBe(1);
      expect(stats.xp_earned).toBe(80);
      expect(stats.avg_overall_score).toBe(0);
      expect(await db.collection('user_course_progress').countDocuments()).toBe(
        0,
      );
    },
  );
  it('validates the native TOEIC task band and preserves original raw score', async () => {
    const row = await result('WRITING', {
      grading_standard: 'TOEIC',
      raw_score: 4,
      max_score: 5,
      original_ai_raw_score: 4,
    });
    await expect(
      service.decide('WRITING', String(row._id), admin, {
        expected_revision: 0,
        decision: 'ADJUST',
        score: 80,
        feedback: 'Adjust the response based on its rubric.',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      service.decide('WRITING', String(row._id), admin, {
        expected_revision: 0,
        decision: 'ADJUST',
        score: 2.5,
        feedback: 'Adjust the response based on its rubric.',
      }),
    ).rejects.toMatchObject({ status: 400 });
    const revised = await service.decide('WRITING', String(row._id), admin, {
      expected_revision: 0,
      decision: 'ADJUST',
      score: 3,
      feedback: 'Part of the response needs more support.',
    });
    expect(revised.raw_score).toBe(3);
    expect(revised.overall_score).toBe(60);
    expect(revised.original_ai_raw_score).toBe(4);
  });
  it('rejects a stale second decision and rolls back all writes if outbox persistence fails', async () => {
    const row = await result();
    outbox.createEvent.mockRejectedValueOnce(new Error('Outbox unavailable'));
    await expect(
      service.decide('WRITING', String(row._id), admin, {
        expected_revision: 0,
        decision: 'ADJUST',
        score: 20,
        feedback: 'This needs a different score.',
      }),
    ).rejects.toThrow('Outbox unavailable');
    expect((await writing.findById(row._id)).overall_score).toBe(80);
    const dto: any = {
      expected_revision: 0,
      decision: 'KEEP',
      feedback: 'The original AI score is appropriate.',
    };
    const outcomes = await Promise.allSettled([
      service.decide('WRITING', String(row._id), admin, dto),
      service.decide('WRITING', String(row._id), admin, dto),
    ]);
    expect(outcomes.filter((item) => item.status === 'fulfilled')).toHaveLength(
      1,
    );
    expect(await events.countDocuments()).toBe(1);
  });
  it('supports legacy records without inventing an original task snapshot', async () => {
    const row = await result();
    await writing.collection.updateOne(
      { _id: row._id },
      { $unset: { review_revision: '', original_ai_score: '', grading_version: '' } },
    );
    const requested = await service.requestReview(
      'WRITING',
      String(row._id),
      'learner',
      'Please check the original score.',
    );
    expect(requested.revision).toBe(1);
    expect(
      (await service.detail('WRITING', String(row._id), admin))
        .snapshot_available,
    ).toBe(false);
    await profiles.create({ user_id: 'learner', skills: { writing: { avg_overall_score: 90 } } });
    await service.decide('WRITING', String(row._id), admin, { expected_revision: requested.revision, decision: 'ADJUST', score: 40, feedback: 'The legacy answer only partially addresses the task.' });
    expect((await profiles.findOne({ user_id: 'learner' })).skills.writing.avg_overall_score).toBe(90);
  });
  it('exposes failed input as an ungraded request and retries frozen content only for admins', async () => {
    const row = await writingRequests.create({
      user_id: 'learner',
      exercise_id: String(exerciseId),
      request_id: 'request-123',
      input: { user_content: 'Original frozen answer' },
      context: {},
      status: 'FAILED',
    });
    const list = await service.list('WRITING', admin, {
      ...new PracticeReviewQueryDto(),
      status: 'FAILED',
    });
    expect(list.items[0].overall_score).toBeNull();
    expect(list.items[0]).not.toHaveProperty('input');
    await expect(
      service.retry('WRITING', String(row._id), teacher),
    ).rejects.toMatchObject({ status: 403 });
    writer.submitWritingSubmission.mockResolvedValue({});
    await service.retry('WRITING', String(row._id), admin);
    expect(writer.submitWritingSubmission).toHaveBeenCalledWith('learner', {
      user_content: 'Original frozen answer',
    });
  });
});
