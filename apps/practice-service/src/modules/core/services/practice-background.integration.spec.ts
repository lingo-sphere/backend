import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { Connection, createConnection, Model, Schema, Types } from 'mongoose';
import { PracticeGradingJobsService } from './practice-grading-jobs.service';
import { PracticeSubmissionReviewService } from './practice-submission-review.service';
import { WritingPracticeService } from './writing-practice.service';
import { SpeakingPracticeService } from './speaking-practice.service';
import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import { SpeakingGradingRequestSchema } from '../schemas/speaking-grading-request.schema';
import { addPracticeReviewFields } from '../schemas/practice-review.fields';
import { teacherRubric } from '@libs/common/src/utils/teacher-grading.util';
jest.setTimeout(120000);

describe('practice background grading and explicit teacher support', () => {
  let mongo: MongoMemoryReplSet, db: Connection;
  let writing: Model<any>,
    speaking: Model<any>,
    writingResults: Model<any>,
    speakingResults: Model<any>,
    exercises: Model<any>;
  let jobs: PracticeGradingJobsService,
    reviews: PracticeSubmissionReviewService,
    writer: WritingPracticeService,
    speaker: SpeakingPracticeService,
    outbox: any;
  const actor: any = {
    user_id: 'teacher-a',
    role: 'INSTRUCTOR',
    email: 'a@example.test',
  };
  const other: any = {
    user_id: 'teacher-b',
    role: 'INSTRUCTOR',
    email: 'b@example.test',
  };
  const admin: any = { user_id: 'admin', role: 'ADMIN' };
  const task = {
    task_prompt: 'Explain why teamwork is useful.',
    exercise_type: 'EXPRESS_OPINION',
    grading_standard: 'PRACTICAL',
    grading_version: 'writing-v4',
  };
  const essay = 'Teamwork is useful because we can share ideas.';
  const exerciseId = String(new Types.ObjectId());
  const makeJob = (skill: string, status = 'FAILED') => {
    const requestId = String(new Types.ObjectId());
    return (skill === 'WRITING' ? writing : speaking).create({
      user_id: 'learner',
      exercise_id: exerciseId,
      request_id: requestId,
      status,
      input: {
        request_id: requestId,
        user_content: essay,
        exercise_id: exerciseId,
        audio_data: 'frozen-audio',
        async_grading: true,
      },
      context: {
        task: { ...task, student_submission: essay },
        exercise: { title: 'Teamwork' },
      },
      exercise_snapshot: { ...task, title: 'Teamwork' },
    });
  };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    writing = db.model('BackgroundWritingRequest', WritingGradingRequestSchema);
    speaking = db.model(
      'BackgroundSpeakingRequest',
      SpeakingGradingRequestSchema,
    );
    writingResults = db.model(
      'BackgroundWritingResult',
      WritingSubmissionSchema,
    );
    speakingResults = db.model(
      'BackgroundSpeakingResult',
      SpeakingAttemptSchema,
    );
    exercises = db.model(
      'BackgroundExercise',
      new Schema({}, { strict: false }),
    );
    await Promise.all([
      writing.init(),
      speaking.init(),
      writingResults.init(),
      speakingResults.init(),
    ]);
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const model of [
      writing,
      speaking,
      writingResults,
      speakingResults,
      exercises,
    ])
      await model.deleteMany({});
    outbox = { createEvent: jest.fn(async () => undefined) };
    jobs = new PracticeGradingJobsService(speaking, writing, outbox);
    writer = new WritingPracticeService(
      exercises as any,
      writingResults as any,
      outbox,
      {} as any,
      {} as any,
      {} as any,
      { recordSafely: jest.fn() } as any,
      writing as any,
      {} as any,
    );
    speaker = new SpeakingPracticeService(
      exercises as any,
      speakingResults as any,
      {} as any,
      outbox,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      speaking as any,
      {} as any,
    );
    reviews = new PracticeSubmissionReviewService(
      speakingResults,
      writingResults,
      exercises,
      exercises,
      speaking,
      writing,
      {} as any,
      {} as any,
      {} as any,
      outbox,
      speaker,
      writer,
    );
    // Recording archival has a dedicated persistence suite; this fixture exercises queue leases.
    jest.spyOn(speaker as any, 'archiveRequest').mockImplementation(async (job: any) => ({ ...job, recordings: [] }));
    jest.spyOn(reviews as any, 'refreshScores').mockResolvedValue(undefined);
  });
  async function eventually(check: () => Promise<boolean>) {
    const deadline = Date.now() + 5000;
    while (!await check()) {
      if (Date.now() > deadline) throw new Error('Background job did not settle');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
  afterEach(async () => {
    writer.onModuleDestroy();
    speaker.onModuleDestroy();
    jobs.onModuleDestroy();
    await eventually(async () => (writer as any).gradingWorkers === 0 && (speaker as any).gradingWorkers === 0);
    jest.restoreAllMocks();
  });

  it.each(['WRITING', 'SPEAKING'])(
    '%s: lists saved requests without leaking original text or audio or another user',
    async (skill) => {
      const row = await makeJob(skill, 'PENDING');
      const model = skill === 'WRITING' ? writing : speaking;
      await model.create({
        ...row.toObject(),
        _id: new Types.ObjectId(),
        request_id: 'other-request',
        user_id: 'other',
      });
      const list = await jobs.list(skill, 'learner');
      expect(list).toHaveLength(1);
      expect(list[0].status).toBe('PENDING');
      expect(JSON.stringify(list)).not.toContain(essay);
      expect(JSON.stringify(list)).not.toContain('frozen-audio');
    },
  );
  it.each(['WRITING', 'SPEAKING'])(
    '%s: preserves frozen input when retrying and does not create a scored attempt',
    async (skill) => {
      const row = await makeJob(skill);
      const model = skill === 'WRITING' ? writing : speaking;
      await jobs.retry(skill, String(row._id), 'learner');
      const saved = await model.findById(row._id);
      expect(saved.status).toBe('PENDING');
      expect(saved.input).toEqual(row.input);
      expect(await writingResults.countDocuments()).toBe(0);
      expect(await speakingResults.countDocuments()).toBe(0);
      await expect(
        jobs.retry(skill, String(row._id), 'other'),
      ).rejects.toThrow();
    },
  );
  it.each(['WRITING', 'SPEAKING'])(
    '%s: only explicit support requests enter the teacher queue and stop AI retry',
    async (skill) => {
      const row = await makeJob(skill);
      expect(await reviews.workQueue(actor)).toHaveLength(0);
      await jobs.requestSupport(skill, String(row._id), 'learner');
      await jobs.requestSupport(skill, String(row._id), 'learner');
      const queue = await reviews.workQueue(actor);
      expect(queue).toHaveLength(1);
      expect((queue[0] as any).record_type).toBe('GRADING_REQUEST');
      await expect(
        jobs.retry(skill, String(row._id), 'learner'),
      ).rejects.toThrow();
      await expect(
        jobs.requestSupport(skill, String(row._id), 'other'),
      ).rejects.toThrow();
    },
  );
  it.each(['WRITING', 'SPEAKING'])(
    '%s: two teachers cannot claim the same support request',
    async (skill) => {
      const row = await makeJob(skill);
      await jobs.requestSupport(skill, String(row._id), 'learner');
      const outcomes = await Promise.allSettled([
        reviews.claim(skill, String(row._id), actor, {}),
        reviews.claim(skill, String(row._id), other, {}),
      ]);
      expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      expect(outcomes.filter((x) => x.status === 'rejected')).toHaveLength(1);
    },
  );
  it('blocks stale or unauthorized releases and preserves support age when handed over', async () => {
    const row = await makeJob('WRITING');
    await jobs.requestSupport('WRITING', String(row._id), 'learner');
    const claimed = await reviews.claim('WRITING', String(row._id), actor, {});
    const requested = (await writing.findById(row._id)).support_review
      .requested_at;
    await expect(
      reviews.claim('WRITING', String(row._id), other, {
        release: true,
        expected_revision: claimed.revision,
      }),
    ).rejects.toThrow();
    await reviews.claim('WRITING', String(row._id), actor, {
      release: true,
      expected_revision: claimed.revision,
    });
    const next = await reviews.claim('WRITING', String(row._id), other, {});
    await expect(
      reviews.claim('WRITING', String(row._id), admin, {
        release: true,
        expected_revision: claimed.revision,
      }),
    ).rejects.toThrow();
    expect(next.review?.claimed_by).toBe(other.user_id);
    expect(
      (await writing.findById(row._id)).support_review.requested_at,
    ).toEqual(requested);
  });
  it('requires a claim and valid revision for manual support, then stores a real teacher result', async () => {
    const row = await makeJob('WRITING');
    await jobs.requestSupport('WRITING', String(row._id), 'learner');
    const rubric = teacherRubric('WRITING', task);
    const payload: any = {
      expected_revision: 1,
      decision: 'ADJUST',
      feedback:
        'The response gives a relevant reason and is easy to understand.',
      teacher_grading: {
        feedback_tags: ['sentence_structure'],
        criteria_scores: Object.fromEntries(
          rubric.criteria.map((c) => [c.key, c.applicable ? 80 : null]),
        ),
        task_assessment: {
          outcome: 'ON_TASK',
          reason: 'The response directly explains the benefit of teamwork.',
          requirements: [
            { requirement_id: 'R0', status: 'MET', evidence: [essay] },
          ],
        },
      },
    };
    await expect(
      reviews.decide('WRITING', String(row._id), actor, payload),
    ).rejects.toThrow();
    const claimed = await reviews.claim('WRITING', String(row._id), actor, {});
    await expect(
      reviews.decide('WRITING', String(row._id), other, {
        ...payload,
        expected_revision: claimed.revision,
      }),
    ).rejects.toThrow();
    const saved = await reviews.decide('WRITING', String(row._id), actor, {
      ...payload,
      expected_revision: claimed.revision,
    });
    expect(saved.overall_score).toBe(80);
    expect(saved.ai_score).toBeNull();
    expect(saved.grading_comparison.status).toBe('UNAVAILABLE');
    expect(saved.grading_origin).toBe('TEACHER');
    expect(saved.review.teacher_grading.feedback_tags).toEqual(['sentence_structure']);
    expect((await writing.findById(row._id)).status).toBe('COMPLETED');
    await expect(
      reviews.decide('WRITING', String(row._id), actor, {
        ...payload,
        expected_revision: claimed.revision,
      }),
    ).rejects.toThrow();
  });
  it('claims an appeal atomically and only one tab can save the same revision', async () => {
    const result = await writingResults.create({
      user_id: 'learner',
      exercise_id: exerciseId,
      request_id: 'appeal',
      status: 'COMPLETED',
      overall_score: 75,
      content: essay,
      practice_review: { status: 'REQUESTED', requested_at: new Date() },
    });
    const outcomes = await Promise.allSettled([
      reviews.claim('WRITING', String(result._id), actor, {}),
      reviews.claim('WRITING', String(result._id), other, {}),
    ]);
    const fulfilled: any = outcomes.find((x) => x.status === 'fulfilled');
    expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const owner =
      fulfilled.value.review.claimed_by === actor.user_id ? actor : other;
    const dto: any = {
      expected_revision: fulfilled.value.revision,
      decision: 'KEEP',
      feedback: 'The original score reflects the response accurately.',
    };
    const saves = await Promise.allSettled([
      reviews.decide('WRITING', String(result._id), owner, dto),
      reviews.decide('WRITING', String(result._id), owner, dto),
    ]);
    expect(saves.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(saves.filter((x) => x.status === 'rejected')).toHaveLength(1);
    expect(
      (await writingResults.findById(result._id)).review_history,
    ).toHaveLength(1);
    expect((await writingResults.findById(result._id)).practice_review.grading_comparison).toMatchObject({ ai_score: 75, teacher_score: 75, delta_points: 0, status: 'WITHIN_TOLERANCE' });
  });

  it.each([{ ai: 75, delta: 5, status: 'WITHIN_TOLERANCE' }, { ai: 74, delta: 6, status: 'REVIEW_REQUIRED' }, { ai: 86, delta: -6, status: 'REVIEW_REQUIRED' }])('compares practice AI $ai with teacher80 using the five-point rule and preserves the original score', async ({ ai, delta, status }) => {
    const result = await writingResults.create({ user_id: 'learner', exercise_id: exerciseId, request_id: 'delta-review', status: 'COMPLETED', overall_score: ai, content: essay, task_snapshot: task, practice_review: { status: 'REQUESTED', requested_at: new Date() } });
    const claimed = await reviews.claim('WRITING', String(result._id), actor, {});
    const rubric = teacherRubric('WRITING', task);
    const saved = await reviews.decide('WRITING', String(result._id), actor, { expected_revision: claimed.revision, decision: 'ADJUST', feedback: 'The teacher corrected the original AI evaluation.', teacher_grading: {
      criteria_scores: Object.fromEntries(rubric.criteria.map(c => [c.key, c.applicable ? 80 : null])),
      reviewed_ai_feedback: { grammatical_accuracy: 'Structure confirmed by the teacher.' },
      task_assessment: { outcome: 'ON_TASK', reason: 'The answer explains the benefit of teamwork.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [essay] }] },
    } } as any);
    expect(saved.ai_score).toBe(ai);
    expect(saved.grading_comparison).toMatchObject({ ai_score: ai, teacher_score: 80, delta_points: delta, threshold_points: 5, version: 'ai-teacher-delta-v2', status });
    const stored = await writingResults.findById(result._id);
    expect(stored.original_ai_score).toBe(ai);
    expect(stored.review_history[0].grading_comparison.delta_points).toBe(delta);
    expect(stored.practice_review.teacher_grading.reviewed_ai_feedback.grammatical_accuracy).toBe('Structure confirmed by the teacher.');
  });
  it('Writing acknowledges saved input immediately and recovers it after a process restart', async () => {
    jest.spyOn(writer as any, 'prepareWriting').mockResolvedValue({
      exercise: { title: 'Teamwork' },
      task: { ...task, student_submission: essay },
    });
    const grade = jest
      .spyOn(writer as any, 'gradeWritingSubmission')
      .mockImplementation(
        async (userId: string, dto: any, _context: any, check: any) => {
          await check();
          return writingResults.create({
            user_id: userId,
            exercise_id: dto.exercise_id,
            request_id: dto.request_id,
            content: dto.user_content,
            overall_score: 80,
            status: 'COMPLETED',
          });
        },
      );
    const dto = {
      exercise_id: exerciseId,
      request_id: '65eb2a4e-7c1a-4aac-a30d-844a534067c1',
      user_content: essay,
      async_grading: true,
    };
    const ack: any = await writer.submitWritingSubmission('learner', dto);
    expect(ack.status).toBe('PENDING');
    expect(grade).not.toHaveBeenCalled();
    expect(await writingResults.countDocuments()).toBe(0);
    await writer.processQueuedWriting();
    await eventually(async () => (await jobs.list('WRITING', 'learner'))[0]?.status === 'COMPLETED');
    expect((await jobs.list('WRITING', 'learner'))[0].status).toBe('COMPLETED');
    expect(grade).toHaveBeenCalledTimes(1);
    await writer.submitWritingSubmission('learner', dto);
    expect(grade).toHaveBeenCalledTimes(1);
  });
  it('Speaking acknowledges the request and processes saved audio on the server', async () => {
    const exercise = await exercises.create({
      _id: exerciseId,
      status: 'PUBLISHED',
      title: 'Teamwork',
      exercise_type: 'OPINION_RESPONSE',
    });
    jest
      .spyOn(speaker as any, 'validateRecordingSession')
      .mockResolvedValue(exercise.toObject());
    const grade = jest
      .spyOn(speaker as any, 'gradeSpeakingAttempt')
      .mockImplementation(
        async (
          userId: string,
          dto: any,
          _file: any,
          _snapshot: any,
          check: any,
        ) => {
          await check();
          return {
            attempt: await speakingResults.create({
              user_id: userId,
              exercise_id: dto.exercise_id,
              request_id: dto.request_id,
              status: 'COMPLETED',
              overall_score: 80,
            }),
            analysis: {},
          };
        },
      );
    const ack: any = await speaker.submitSpeakingAttempt('learner', {
      exercise_id: exerciseId,
      request_id: 'speaking-request',
      recording_session_id: 'session',
      audio_data: 'frozen-audio',
      async_grading: true,
    } as any);
    expect(ack.status).toBe('PENDING');
    expect(grade).not.toHaveBeenCalled();
    await speaker.processQueuedSpeaking();
    await eventually(async () => (await jobs.list('SPEAKING', 'learner'))[0]?.status === 'COMPLETED');
    expect(grade).toHaveBeenCalledTimes(1);
    expect((await jobs.list('SPEAKING', 'learner'))[0].status).toBe(
      'COMPLETED',
    );
  });
  it('retains input without creating a score when background grading fails', async () => {
    const row = await makeJob('WRITING', 'PENDING');
    jest
      .spyOn(writer as any, 'gradeWritingSubmission')
      .mockRejectedValue(new Error('provider unavailable'));
    await writer.processQueuedWriting();
    await eventually(async () => (await writing.findById(row._id))?.status === 'FAILED');
    const saved = await writing.findById(row._id);
    expect(saved.status).toBe('FAILED');
    expect(saved.input.user_content).toBe(essay);
    expect(await writingResults.countDocuments()).toBe(0);
    expect(
      (await jobs.list('WRITING', 'learner'))[0].result_id,
    ).toBeUndefined();
  });
  it('retries failed notification delivery with the same deduplication key', async () => {
    const row = await makeJob('WRITING', 'COMPLETED');
    await writing.updateOne(
      { _id: row._id },
      { $set: { notification_pending: true, submission_id: 'result-id' } },
    );
    outbox.createEvent.mockRejectedValueOnce(new Error('outbox unavailable'));
    await jobs.notifyCompleted();
    expect((await writing.findById(row._id)).notification_pending).toBe(true);
    await jobs.notifyCompleted();
    await jobs.notifyCompleted();
    expect(outbox.createEvent).toHaveBeenCalledTimes(2);
    expect(outbox.createEvent.mock.calls[0][2]).toEqual(
      outbox.createEvent.mock.calls[1][2],
    );
    expect((await writing.findById(row._id)).notification_pending).toBe(false);
  });
  it.each(['WRITING', 'SPEAKING'])(
    '%s: does not transfer a still-processing AI job to a teacher',
    async (skill) => {
      const row = await makeJob(skill, 'PROCESSING');
      await expect(
        jobs.requestSupport(skill, String(row._id), 'learner'),
      ).rejects.toThrow();
      expect(await reviews.workQueue(actor)).toHaveLength(0);
    },
  );
  it.each(['WRITING', 'SPEAKING'])(
    '%s: recovers a stale processing lease using its saved request id',
    async (skill) => {
      const row = await makeJob(skill, 'PROCESSING');
      const model = skill === 'WRITING' ? writing : speaking;
      await model.updateOne(
        { _id: row._id },
        {
          $set: {
            started_at: new Date(Date.now() - 181000),
            processing_token: 'old',
          },
        },
      );
      if (skill === 'WRITING') {
        jest
          .spyOn(writer as any, 'gradeWritingSubmission')
          .mockImplementation(
            async (userId: string, dto: any, _ctx: any, check: any) => {
              await check();
              return writingResults.create({
                user_id: userId,
                exercise_id: dto.exercise_id,
                request_id: dto.request_id,
                content: dto.user_content,
                status: 'COMPLETED',
                overall_score: 80,
              });
            },
          );
        await writer.processQueuedWriting();
      } else {
        jest
          .spyOn(speaker as any, 'gradeSpeakingAttempt')
          .mockImplementation(
            async (
              userId: string,
              dto: any,
              _file: any,
              _ctx: any,
              check: any,
            ) => {
              await check();
              return {
                attempt: await speakingResults.create({
                  user_id: userId,
                  exercise_id: dto.exercise_id,
                  request_id: dto.request_id,
                  status: 'COMPLETED',
                  overall_score: 80,
                }),
                analysis: {},
              };
            },
          );
        await speaker.processQueuedSpeaking();
      }
      await eventually(async () => (await model.findById(row._id))?.status === 'COMPLETED');
      const saved = await model.findById(row._id);
      expect(saved.status).toBe('COMPLETED');
      expect(saved.request_id).toBe(row.request_id);
    },
  );
  it('notifies grading failure without announcing a score or a completed result', async () => {
    const row = await makeJob('WRITING');
    await writing.updateOne(
      { _id: row._id },
      { $set: { notification_pending: true } },
    );
    await jobs.notifyCompleted();
    expect(outbox.createEvent).toHaveBeenCalledWith(
      'notification_queue',
      'PRACTICE_GRADING_FAILED',
      expect.objectContaining({
        event: 'PRACTICE_GRADING_FAILED',
        action_url: '/writing/history',
      }),
    );
    expect(outbox.createEvent.mock.calls[0][2].score).toBeUndefined();
    expect(await writingResults.countDocuments()).toBe(0);
  });
  it('returns the completed Writing result to its owner for foreground polling', async () => {
    const row = await makeJob('WRITING', 'COMPLETED');
    await writingResults.create({
      user_id: 'learner',
      exercise_id: exerciseId,
      request_id: row.request_id,
      content: essay,
      status: 'COMPLETED',
      overall_score: 85,
    });
    const result: any = await writer.writingGradingStatus(
      'learner',
      row.request_id,
    );
    expect(result.status).toBe('COMPLETED');
    expect(result.overall_score).toBe(85);
    expect(result.content).toBe(essay);
    await expect(
      writer.writingGradingStatus('other-user', row.request_id),
    ).rejects.toThrow();
  });
  it('keeps Writing polling pending rather than exposing an incomplete completed marker', async () => {
    const row = await makeJob('WRITING', 'COMPLETED');
    const result: any = await writer.writingGradingStatus(
      'learner',
      row.request_id,
    );
    expect(result.status).toBe('PROCESSING');
    expect(result.overall_score).toBeUndefined();
  });
});
