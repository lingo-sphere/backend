import { createConnection, Connection, Model, Types } from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListeningPart1Service } from './listening-part1.service';
import {
  ListeningExercise,
  ListeningExerciseSchema,
} from '../schemas/listening-exercise.schema';
import {
  PracticeItem,
  PracticeItemSchema,
} from '../schemas/practice-item.schema';
import {
  PracticeSession,
  PracticeSessionSchema,
} from '../schemas/practice-session.schema';
import {
  PracticeAttempt,
  PracticeAttemptSchema,
} from '../schemas/practice-attempt.schema';
import {
  ListeningPartAttempt,
  ListeningPartAttemptSchema,
} from '../schemas/listening-part-attempt.schema';
import { CreatePart1SessionDto } from '../dto/listening-part1.dto';

jest.setTimeout(180000);
describe('Listening catalog: real Part 1 selection, ownership and saved results', () => {
  let mongo: MongoMemoryReplSet, db: Connection, service: ListeningPart1Service;
  let models: Model<any>[];
  const root = String(new Types.ObjectId()),
    child = String(new Types.ObjectId());
  const profile = { updateListeningStats: jest.fn() },
    outbox = { createEvent: jest.fn() },
    mistakes = { createMistake: jest.fn() };
  const row = (overrides = {}) => ({
    title: 'A photograph',
    media_id: String(new Types.ObjectId()),
    audio_url: 'practice/listening/a.mp3',
    image_url: 'practice/listening/a.png',
    exercise_type: 'PICTURE_DESCRIPTION',
    toeic_part: 1,
    context_id: child,
    cefr_level: 'B1',
    difficulty_level: 'EASY',
    picture_type: 'SCENE',
    correct_answer: 'B',
    options: 'ABCD'
      .split('')
      .map((key) => ({ key, text: `Option ${key}`, is_correct: key === 'B' })),
    ...overrides,
  });
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    db = await createConnection(mongo.getUri()).asPromise();
    models = [
      [ListeningExercise, ListeningExerciseSchema],
      [PracticeItem, PracticeItemSchema],
      [PracticeSession, PracticeSessionSchema],
      [PracticeAttempt, PracticeAttemptSchema],
      [ListeningPartAttempt, ListeningPartAttemptSchema],
    ].map(([entity, schema]: any[]) => db.model(entity.name, schema.clone()));
    await Promise.all(models.map((model) => model.init()));
    service = new ListeningPart1Service(
      ...(models as [any, any, any, any, any]),
      {
        getContextDescendantIds: async (id: string) =>
          id === root ? [root, child] : [id],
      } as any,
      mistakes as any,
      profile as any,
      outbox as any,
      {} as any,
    );
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(models.map((model) => model.collection.deleteMany({})));
    jest.clearAllMocks();
  });

  it('selects the clicked exercise, not another item, and hides grading flags', async () => {
    const [first] = await models[0].create([row(), row()]);
    const session = await service.createSession('learner', {
      exercise_ids: [String(first._id)],
      limit: 1,
      random: false,
    });
    expect(session.questions.map((question) => question.question_id)).toEqual([
      String(first._id),
    ]);
    expect(session.questions[0].options[1]).not.toHaveProperty('is_correct');
  });
  it('uses parent Context and picture/CEFR/difficulty filters for random practice', async () => {
    const [match] = await models[0].create([
      row(),
      row({ picture_type: 'OBJECT' }),
      row({ status: 'DRAFT' }),
      row({ cefr_level: 'A1' }),
    ]);
    const filters: any = {
      context_id: root,
      picture_type: 'SCENE',
      cefr_level: 'B1',
      difficulty: 'EASY',
    };
    expect(
      (await service.getAllPart1Questions(filters)).items.map((item) =>
        String(item._id),
      ),
    ).toEqual([String(match._id)]);
    expect(
      (
        await service.createSession('learner', { ...filters, limit: 6 })
      ).questions.map((item) => item.question_id),
    ).toEqual([String(match._id)]);
  });
  it('supports legacy ObjectId Context storage in both list and session', async () => {
    const item = await models[0].create(row());
    await models[0].collection.updateOne(
      { _id: item._id },
      { $set: { context_id: new Types.ObjectId(child) } },
    );
    expect(
      (await service.getAllPart1Questions({ context_id: root })).pagination
        .total,
    ).toBe(1);
    expect(
      (await service.createSession('learner', { context_id: root }))
        .total_questions,
    ).toBe(1);
  });
  it('rejects unavailable or wrong-part selected IDs rather than silently replacing them', async () => {
    const item = await models[0].create(row({ exercise_type: 'DICTATION' }));
    await expect(
      service.createSession('learner', { exercise_ids: [String(item._id)] }),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('includes legacy photographs without toeic_part but excludes explicit other Parts', async () => {
    const [legacy] = await models[0].create([row(), row({ toeic_part: 2 })]);
    await models[0].collection.updateOne(
      { _id: legacy._id },
      { $unset: { toeic_part: '' } },
    );
    expect((await service.getAllPart1Questions({})).pagination.total).toBe(1);
    expect(
      (await service.createSession('learner', { limit: 6 })).total_questions,
    ).toBe(1);
  });
  it('validates selected IDs and picture types at the DTO boundary', async () => {
    expect(
      (
        await validate(
          plainToInstance(CreatePart1SessionDto, {
            exercise_ids: ['bad'],
            picture_type: 'ACTION_PERSON',
          }),
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (
        await validate(
          plainToInstance(CreatePart1SessionDto, { exercise_ids: [] }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });
  const start = async () => {
    const item = await models[0].create(row());
    return service.createSession('learner', {
      exercise_ids: [String(item._id)],
      limit: 1,
    });
  };
  it('persists server-graded answers and both attempt records; repeated submit is idempotent', async () => {
    const session = await start();
    await expect(service.submitSession('learner', { session_id: session.session_id, expected_draft_revision: 1 })).rejects.toMatchObject({ status: 409 });
    const result = await service.submitSession('learner', {
      session_id: session.session_id,
      answers: { '0': 'B' },
      total_time_seconds: 7,
    });
    expect(result).toMatchObject({ correct_count: 1, score_percent: 100 });
    expect(
      (
        await models[2].collection.findOne({
          _id: new Types.ObjectId(session.session_id),
        })
      ).answers,
    ).toEqual({ '0': 'B' });
    const replay = await service.submitSession('learner', {
      session_id: session.session_id,
      answers: { '0': 'A' },
    });
    expect(replay.score_percent).toBe(100);
    expect(await models[3].countDocuments({})).toBe(1);
    expect(await models[4].countDocuments({ part_number: 1 })).toBe(1);
    expect(profile.updateListeningStats).toHaveBeenCalledTimes(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('serializes simultaneous submissions without duplicate attempts/rewards', async () => {
    const session = await start();
    const results = await Promise.all(
      [0, 1].map(() =>
        service.submitSession('learner', {
          session_id: session.session_id,
          answers: { '0': 'B' },
        }),
      ),
    );
    expect(results.every((result) => result.score_percent === 100)).toBe(true);
    expect(await models[3].countDocuments({})).toBe(1);
    expect(await models[4].countDocuments({})).toBe(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('prevents reading, answering and submitting another learner session', async () => {
    const session = await start();
    await expect(
      service.getSession(session.session_id, 'other'),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.submitAnswer('other', {
        session_id: session.session_id,
        question_index: 0,
        answer: 'B',
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.submitSession('other', { session_id: session.session_id }),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('rejects malformed answer objects and out-of-range skipped indices without writing', async () => {
    const session = await start();
    for (const payload of [
      { answers: { '0': 1 } },
      { answers: { '1': 'A' } },
      { skipped_indices: [1] },
    ])
      await expect(
        service.submitSession('learner', {
          session_id: session.session_id,
          ...payload,
        } as any),
      ).rejects.toMatchObject({ status: 400 });
    expect(await models[3].countDocuments({})).toBe(0);
  });
  it('grades an unanswered question as skipped and keeps a mistake record integration', async () => {
    const session = await start();
    expect(
      await service.submitSession('learner', {
        session_id: session.session_id,
      }),
    ).toMatchObject({ skipped_count: 1, score_percent: 0 });
    expect(mistakes.createMistake).toHaveBeenCalledTimes(1);
  });
  it('can finish a selected session after its exercise is archived/deleted softly', async () => {
    const session = await start();
    await models[0].collection.updateMany(
      {},
      { $set: { status: 'ARCHIVED', isDeleted: true } },
    );
    expect(
      await service.submitSession('learner', {
        session_id: session.session_id,
        answers: { '0': 'B' },
      }),
    ).toMatchObject({ score_percent: 100 });
    expect((await service.getAllPart1Questions({})).pagination.total).toBe(0);
  });
  it('rolls back attempts and session completion if the part attempt write fails', async () => {
    const session = await start();
    const failure = jest
      .spyOn(models[4], 'create')
      .mockRejectedValueOnce(new Error('injected storage failure'));
    await expect(
      service.submitSession('learner', {
        session_id: session.session_id,
        answers: { '0': 'B' },
      }),
    ).rejects.toThrow('injected');
    failure.mockRestore();
    expect(await models[3].countDocuments({})).toBe(0);
    expect(
      (
        await models[2].collection.findOne({
          _id: new Types.ObjectId(session.session_id),
        })
      ).status,
    ).toBe('IN_PROGRESS');
    expect(
      await service.submitSession('learner', {
        session_id: session.session_id,
        answers: { '0': 'B' },
      }),
    ).toMatchObject({ score_percent: 100 });
  });
  it('returns clear 503 on standalone Mongo without writing partial attempts', async () => {
    const standalone = await MongoMemoryServer.create();
    const connection = await createConnection(standalone.getUri()).asPromise();
    try {
      const sessions = connection.model(
        PracticeSession.name,
        PracticeSessionSchema.clone(),
      );
      const entry = await sessions.create({
        user_id: 'learner',
        domain: 'LISTENING',
        exercise_type: 'PICTURE_DESCRIPTION',
        total_questions: 1,
      });
      const target = new ListeningPart1Service(
        models[0] as any,
        models[1] as any,
        sessions as any,
        models[3] as any,
        models[4] as any,
        {} as any,
        mistakes as any,
        profile as any,
        outbox as any,
        {} as any,
      );
      await expect(
        target.submitSession('learner', { session_id: String(entry._id) }),
      ).rejects.toMatchObject({ status: 503 });
      expect(await models[3].countDocuments({})).toBe(0);
    } finally {
      await connection.close();
      await standalone.stop();
    }
  });
});
