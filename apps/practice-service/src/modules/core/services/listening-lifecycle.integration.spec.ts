import { Connection, createConnection, Model, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ListeningPart2Service } from './listening-part2.service';
import { ListeningPart3Service } from './listening-part3.service';
import { ListeningPart4Service } from './listening-part4.service';
import { ListeningDictationService } from './listening-dictation.service';
import { ListeningProgressService } from './listening-progress.service';
import {
  ListeningQuestionResponse,
  ListeningQuestionResponseSchema,
} from '../schemas/listening-question-response.schema';
import {
  ListeningConversation,
  ListeningConversationSchema,
} from '../schemas/listening-conversation.schema';
import {
  ListeningTalk,
  ListeningTalkSchema,
} from '../schemas/listening-talk.schema';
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
import {
  ListeningDictation,
  ListeningDictationSchema,
  DEFAULT_DICTATION_DIFFICULTY,
} from '../schemas/dictation.schema';
import {
  DictationSegment,
  DictationSegmentSchema,
} from '../schemas/dictation-segment.schema';
import {
  DictationAttempt,
  DictationAttemptSchema,
} from '../schemas/dictation-attempt.schema';
import { DictationDifficulty, SubmitDictationDto } from '../dto/dictation.dto';
import { CreatePart3SessionDto } from '../dto/listening-part3.dto';
import { HttpException, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ListeningProgressController } from '../listening-progress.controller';
import { PracticeGatewayController } from '../../../../../api-gateway/src/controllers/practice-gateway.controller';
import { ApiGatewayService } from '../../../../../api-gateway/src/api-gateway.service';

jest.setTimeout(180000);
describe('Listening lifecycle: real source models, grading, drafts, resume and transactions', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    models: Model<any>[],
    progress: ListeningProgressService;
  const services: Record<number, any> = {},
    sources: Record<number, any> = {};
  const root = String(new Types.ObjectId()),
    child = String(new Types.ObjectId());
  const profile = { updateListeningStats: jest.fn() },
    outbox = { createEvent: jest.fn() },
    mistakes = { createMistake: jest.fn() };
  let dictation: ListeningDictationService;
  const options = (part: number) =>
    (part === 2 ? 'ABC' : 'ABCD')
      .split('')
      .map((key) => ({ key, text: `Option ${key}`, is_correct: key === 'B' }));
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    db = await createConnection(mongo.getUri()).asPromise();
    const definitions: any[] = [
      [PracticeItem, PracticeItemSchema],
      [PracticeSession, PracticeSessionSchema],
      [PracticeAttempt, PracticeAttemptSchema],
      [ListeningPartAttempt, ListeningPartAttemptSchema],
      [ListeningQuestionResponse, ListeningQuestionResponseSchema],
      [ListeningConversation, ListeningConversationSchema],
      [ListeningTalk, ListeningTalkSchema],
      [ListeningDictation, ListeningDictationSchema],
      [DictationSegment, DictationSegmentSchema],
      [DictationAttempt, DictationAttemptSchema],
    ];
    models = definitions.map(([entity, schema]) =>
      db.model(entity.name, schema.clone()),
    );
    await Promise.all(models.map((model) => model.init()));
    const contexts: any = {
      getContextDescendantIds: async (id) =>
        id === root ? [root, child] : [id],
    };
    for (const [part, Service] of [
      [2, ListeningPart2Service],
      [3, ListeningPart3Service],
      [4, ListeningPart4Service],
    ] as const) {
      sources[part] = models[part + 2];
      services[part] = new Service(
        sources[part],
        models[0] as any,
        models[1] as any,
        models[2] as any,
        models[3] as any,
        contexts,
        mistakes as any,
        profile as any,
        outbox as any,
        {} as any,
      );
    }
    progress = new ListeningProgressService(db);
    dictation = new ListeningDictationService(
      models[7] as any,
      models[8] as any,
      models[9] as any,
      contexts,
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
    for (const model of models) await model.collection.deleteMany({});
    jest.clearAllMocks();
  });
  const source = async (part: number, overrides: any = {}) => {
    const row: any = {
      _id: new Types.ObjectId(),
      title: `Part ${part}`,
      domain: 'LISTENING',
      toeic_part: part,
      status: 'PUBLISHED',
      isDeleted: false,
      context_id: child,
      cefr_level: 'B1',
      difficulty_level: 'EASY',
      audio_url: `practice/listening/part${part}.mp3`,
      question_type: 'WH',
      conversation_type: 'BUSINESS',
      talk_type: 'ANNOUNCEMENT',
      transcript: 'Hello there',
      correct_answer: 'B',
      options: options(part),
      ...overrides,
    };
    if (part > 2)
      row.questions =
        overrides.questions ||
        [0, 1, 2].map((question_index) => ({
          question_index,
          question_text: `Question ${question_index}`,
          question_type: 'DETAIL',
          correct_answer: 'B',
          options: options(part),
          explanation: 'Server explanation',
        }));
    await sources[part].collection.insertOne(row);
    return row;
  };
  const start = async (part: number) => {
    const item = await source(part);
    return services[part].createSession('learner', {
      exercise_ids: [String(item._id)],
      limit: 1,
      random: false,
    });
  };
  const draft = (answers = {}, revision = 0, index = 0) => ({
    expected_revision: revision,
    answers,
    current_index: index,
    elapsed_seconds: 7,
    audio_position: 3,
    playback_speed: 0.75,
  });
  describe.each([2, 3, 4])('Part %s', (part) => {
    it('creates the clicked source and keeps all questions in each audio group', async () => {
      const item = await source(part);
      await source(part);
      const session = await services[part].createSession('learner', {
        exercise_ids: [String(item._id)],
        limit: 1,
      });
      expect(session.total_questions).toBe(part === 2 ? 1 : 3);
      const rows = session.questions || session.conversations || session.talks;
      expect(rows).toHaveLength(1);
      expect(
        rows[0].question_id || rows[0].conversation_id || rows[0].talk_id,
      ).toBe(String(item._id));
      const question = part === 2 ? rows[0] : rows[0].questions[0];
      expect(question).not.toHaveProperty('correct_answer');
      expect(question.options[0]).not.toHaveProperty('is_correct');
    });
    it('filters parent Context, enum, CEFR and legacy ObjectId Context consistently', async () => {
      const item = await source(part, {
        context_id: new Types.ObjectId(child),
      });
      await source(part, { cefr_level: 'A1' });
      const enumFilter =
        part === 2
          ? { question_types: ['WH'] }
          : part === 3
          ? { conversation_types: ['BUSINESS'] }
          : { talk_types: ['ANNOUNCEMENT'] };
      const session = await services[part].createSession('learner', {
        ...enumFilter,
        context_id: root,
        cefr_level: 'B1',
        limit: 1,
      });
      expect(
        (
          await models[1].collection.findOne({
            _id: new Types.ObjectId(session.session_id),
          })
        ).exercise_ids,
      ).toEqual([String(item._id)]);
    });
    it('refuses draft/trash/unknown selected sources', async () => {
      const item = await source(part, { status: 'DRAFT' });
      await expect(
        services[part].createSession('learner', {
          exercise_ids: [String(item._id)],
        }),
      ).rejects.toMatchObject({ status: 404 });
    });
    it('saves and resumes drafts, rejects stale updates and isolates learner ownership', async () => {
      const session = await start(part),
        kind = `part${part}`,
        answers = { [part === 2 ? '0' : '0_0']: 'B' };
      await models[1].collection.updateOne({ _id: new Types.ObjectId(session.session_id) }, { $set: { updated_at: new Date('2000-01-01') } });
      expect(
        await progress.save(
          kind,
          session.session_id,
          'learner',
          draft(answers),
        ),
      ).toMatchObject({ revision: 1 });
      expect((await models[1].collection.findOne({ _id: new Types.ObjectId(session.session_id) })).updated_at.getFullYear()).toBeGreaterThan(2000);
      await expect(services[part].submitSession('learner', { session_id: session.session_id, expected_draft_revision: 0 })).rejects.toMatchObject({ status: 409 });
      expect(
        await progress.get(kind, session.session_id, 'learner'),
      ).toMatchObject({
        answers,
        revision: 1,
        audio_position: 3,
        playback_speed: 0.75,
      });
      await expect(
        progress.save(kind, session.session_id, 'learner', draft(answers)),
      ).rejects.toMatchObject({ status: 409 });
      await expect(
        progress.get(kind, session.session_id, 'other'),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        services[part].getSession(session.session_id, 'other'),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        services[part].submitSession('other', {
          session_id: session.session_id,
        }),
      ).rejects.toMatchObject({ status: 404 });
    });
    it('grades a full group with valid PracticeItem ObjectIds and idempotent final submission', async () => {
      const session = await start(part),
        answers =
          part === 2 ? { '0': 'B' } : { '0_0': 'B', '0_1': 'A', '0_2': 'B' };
      await progress.save(
        `part${part}`,
        session.session_id,
        'learner',
        draft(answers),
      );
      const result = await services[part].submitSession('learner', {
        session_id: session.session_id,
        total_time_seconds: 7,
      });
      expect(result.correct_count).toBe(part === 2 ? 1 : 2);
      expect(result.incorrect_count).toBe(part === 2 ? 0 : 1);
      if (part !== 2) {
        expect(mistakes.createMistake).toHaveBeenCalledTimes(1);
        expect(mistakes.createMistake.mock.calls[0][0].question_data.listening_review).toMatchObject({ part, questions: expect.arrayContaining([expect.objectContaining({ was_incorrect: true })]) });
        expect(mistakes.createMistake.mock.calls[0][0].question_data.listening_review.questions).toHaveLength(3);
      }
      const attempts = await models[2].collection.find({}).toArray();
      expect(attempts).toHaveLength(part === 2 ? 1 : 3);
      for (const attempt of attempts)
        expect(
          await models[0].collection.findOne({ _id: attempt.question_id }),
        ).not.toBeNull();
      expect(
        (
          await services[part].submitSession('learner', {
            session_id: session.session_id,
            answers: {},
          })
        ).score_percent,
      ).toBe(result.score_percent);
      expect(await models[3].countDocuments({ part_number: part })).toBe(1);
      expect(outbox.createEvent).toHaveBeenCalledTimes(1);
      expect(await progress.list('learner')).toHaveLength(0);
      await expect(
        progress.save(
          `part${part}`,
          session.session_id,
          'learner',
          draft(answers, 1),
        ),
      ).rejects.toMatchObject({ status: 409 });
    });
    it('serializes concurrent final submits and rolls back an injected attempt failure', async () => {
      const session = await start(part),
        answers =
          part === 2 ? { '0': 'B' } : { '0_0': 'B', '0_1': 'B', '0_2': 'B' };
      const fail = jest
        .spyOn(models[3], 'create')
        .mockRejectedValueOnce(new Error('injected write failure'));
      await expect(
        services[part].submitSession('learner', {
          session_id: session.session_id,
          answers,
        }),
      ).rejects.toThrow('injected');
      fail.mockRestore();
      expect(await models[2].countDocuments({})).toBe(0);
      await Promise.all(
        [0, 1].map(() =>
          services[part].submitSession('learner', {
            session_id: session.session_id,
            answers,
          }),
        ),
      );
      expect(await models[2].countDocuments({})).toBe(part === 2 ? 1 : 3);
      expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    });
    it('keeps selected content readable and gradeable after soft deletion', async () => {
      const session = await start(part);
      await sources[part].collection.updateMany(
        {},
        { $set: { isDeleted: true, status: 'ARCHIVED' } },
      );
      const restored = await services[part].getSession(
        session.session_id,
        'learner',
      );
      expect(restored.total_questions).toBe(part === 2 ? 1 : 3);
      const result = await services[part].submitSession('learner', {
        session_id: session.session_id,
      });
      expect(result.skipped_count).toBe(part === 2 ? 1 : 3);
    });
    it('rejects invalid answer indices/keys before writing any attempt', async () => {
      const session = await start(part);
      await expect(
        services[part].submitSession('learner', {
          session_id: session.session_id,
          answers: { '9_9': 'D' },
        }),
      ).rejects.toMatchObject({ status: 400 });
      expect(await models[2].countDocuments({})).toBe(0);
    });
  });
  const seedDictation = async () => {
    const id = new Types.ObjectId();
    await models[7].collection.insertOne({
      _id: id,
      title: 'Dictation source',
      audio_url: 'practice/dictation/audio.mp3',
      status: 'PUBLISHED',
      isDeleted: false,
      difficulty_settings: DEFAULT_DICTATION_DIFFICULTY,
      context_id: child,
    });
    for (const index of [2, 5])
      await models[8].collection.insertOne({
        dictation_id: id,
        segment_index: index,
        start_time: index * 2,
        end_time: index * 2 + 3,
        duration_seconds: 3,
        text: 'Hello world',
        total_blanks: 2,
        status: 'PUBLISHED',
        isDeleted: false,
        blanks: [
          {
            blank_index: 0,
            correct_answer: 'Hello',
            alternative_answers: ['Hi'],
            start_char: 0,
            end_char: 5,
            difficulty_weight: 2,
          },
          {
            blank_index: 1,
            correct_answer: 'world',
            start_char: 6,
            end_char: 11,
            difficulty_weight: 1,
          },
        ],
      });
    return id;
  };
  it('checks a hidden blank without locking or revealing its answer and protects session ownership', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.HARD, segment_indices: [2] });
    expect(session.segments[0].blanks[0].input_length).toBe(5);
    expect(await dictation.checkBlank('learner', session.attempt_id, { segment_index: 2, blank_index: 0, answer: 'Hello' })).toEqual({ is_correct: true });
    expect(await dictation.checkBlank('learner', session.attempt_id, { segment_index: 2, blank_index: 0, answer: 'zzzzz' })).toEqual({ is_correct: false });
    await expect(dictation.checkBlank('other', session.attempt_id, { segment_index: 2, blank_index: 0, answer: 'Hello' })).rejects.toMatchObject({ status: 404 });
    await expect(dictation.checkBlank('learner', session.attempt_id, { segment_index: 5, blank_index: 0, answer: 'Hello' })).rejects.toMatchObject({ status: 404 });
    expect((await dictation.getSession(session.session_id, 'learner') as any).segments[0].is_completed).toBe(false);
    await dictation.submitSegmentAnswer('learner', session.attempt_id, { segment_index: 2, answers: [{ blank_index: 0, answer: 'Hello' }] });
    await expect(dictation.checkBlank('learner', session.attempt_id, { segment_index: 2, blank_index: 0, answer: 'Hello' })).rejects.toMatchObject({ status: 409 });
  });
  it('HARD hides the entire sentence and all blank types despite legacy ratios and letter hints', async () => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: {
      'difficulty_settings.hard.hide_ratio': 0.9,
      'difficulty_settings.hard.blank_types': ['PHRASE'],
      'difficulty_settings.hard.show_first_letter': true,
      'difficulty_settings.hard.show_length': true,
    } });
    const session: any = await dictation.createSession('learner', {
      exercise_id: String(id), difficulty: DictationDifficulty.HARD,
    });
    expect(session.total_blanks).toBe(4);
    for (const segment of session.segments) {
      expect(segment.preview_text).toBe('[____]');
      expect(segment.blanks.every(blank => blank.is_hidden)).toBe(true);
      expect(segment.blanks.every(blank => blank.first_letter === undefined && blank.length === undefined)).toBe(true);
    }
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments.map(segment => segment.preview_text)).toEqual(['[____]', '[____]']);
  });
  it('Dictation snapshots selected noncontiguous segments and uses lowercase difficulty configuration', async () => {
    const id = await seedDictation(),
      session: any = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
        segment_indices: [5],
        playback_speed: 0.75,
      });
    expect(session.total_blanks).toBe(1);
    expect(session.segments.map((row) => row.segment_index)).toEqual([5]);
    expect(session.current_segment.time_limit_seconds).toBe(90);
    expect(session.current_segment.preview_text).toBe('[____] world');
    expect(session.current_segment.blanks[0].preview_text).not.toContain(
      'Hello',
    );
    expect(
      (await dictation.getSession(session.session_id, 'learner'))
        .playback_speed,
    ).toBe(0.75);
  });
  it('Dictation grades all final answers in one batch and counts only hidden blanks', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.HARD,
      });
    const result = await dictation.submitDictation(
      'learner',
      session.attempt_id,
      {
        final_answers: [
          { segment_index: 2, blank_index: 0, answer: 'Hi' },
          { segment_index: 2, blank_index: 1, answer: 'world' },
          { segment_index: 5, blank_index: 0, answer: '' },
          { segment_index: 5, blank_index: 1, answer: 'world' },
        ],
      },
    );
    expect(result).toMatchObject({
      total_blanks: 4,
      correct_count: 3,
      skipped_count: 1,
      score_percent: 75,
    });
    expect(result.segment_results[0].answers).toHaveLength(2);
    expect(
      (await dictation.submitDictation('learner', session.attempt_id, {}))
        .score_percent,
    ).toBe(75);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('Dictation resumes answer drafts, segment position and media time without exposing answers', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    await progress.save(
      'dictation',
      session.session_id,
      'learner',
      draft({ '5_0': 'Hello' }, 0, 1),
    );
    expect(
      await progress.get('dictation', session.session_id, 'learner'),
    ).toMatchObject({
      answers: { '5_0': 'Hello' },
      current_index: 1,
      revision: 1,
    });
    await expect(dictation.submitDictation('learner', session.attempt_id, { expected_draft_revision: 0 })).rejects.toMatchObject({ status: 409 });
    const result = await dictation.submitDictation(
      'learner',
      session.attempt_id,
      {},
    );
    expect(result.correct_count).toBe(1);
    expect(result.skipped_count).toBe(1);
  });
  it('Dictation enforces ownership across reads, submits and legacy segment/hint/replay actions', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    await expect(
      dictation.getSession(session.session_id, 'other'),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      dictation.submitDictation('other', session.attempt_id, {}),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      dictation.submitSegmentAnswer('other', session.attempt_id, {
        segment_index: 2,
        answers: [],
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      dictation.useHint('other', session.attempt_id, {
        segment_index: 2,
        blank_index: 0,
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      dictation.replaySegment('other', session.attempt_id, {
        segment_index: 2,
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('Dictation rejects duplicate/malformed final blank addresses and DTO malformed values', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    await expect(
      dictation.submitDictation('learner', session.attempt_id, {
        final_answers: [
          { segment_index: 2, blank_index: 0, answer: 'Hello' },
          { segment_index: 2, blank_index: 0, answer: 'Hello' },
        ],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(
      (
        await validate(
          plainToInstance(SubmitDictationDto, {
            final_answers: [{ segment_index: -1, blank_index: 0, answer: 4 }],
          }),
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (
        await validate(
          plainToInstance(CreatePart3SessionDto, { exercise_ids: ['bad'] }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });
  it('Dictation serializes concurrent submits and retains source after archive', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    await models[7].collection.updateMany(
      {},
      { $set: { isDeleted: true, status: 'ARCHIVED' } },
    );
    await models[8].collection.updateMany(
      {},
      { $set: { isDeleted: true, status: 'ARCHIVED' } },
    );
    expect(
      (await dictation.getSession(session.session_id, 'learner'))
        .total_segments,
    ).toBe(2);
    await Promise.all(
      [0, 1].map(() =>
        dictation.submitDictation('learner', session.attempt_id, {}),
      ),
    );
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('pending list is scoped to learner and group, with optimistic draft CAS under concurrency', async () => {
    const session = await start(2);
    await start(3);
    expect(await progress.list('other')).toHaveLength(0);
    expect(await progress.list('learner')).toHaveLength(2);
    const outcomes = await Promise.allSettled(
      [0, 1].map(() =>
        progress.save(
          'part2',
          session.session_id,
          'learner',
          draft({ '0': 'B' }),
        ),
      ),
    );
    expect(
      outcomes.filter((result) => result.status === 'fulfilled'),
    ).toHaveLength(1);
    await expect(
      progress.save(
        'part2',
        session.session_id,
        'learner',
        draft({ '2': 'A' }, 1),
      ),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      progress.get('part4', session.session_id, 'learner'),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('repairs null legacy draft containers without overwriting other session metadata', async () => {
    const session = await start(2);
    await models[1].collection.updateOne(
      { _id: new Types.ObjectId(session.session_id) },
      { $set: { metadata: null } },
    );
    await progress.save(
      'part2',
      session.session_id,
      'learner',
      draft({ '0': 'B' }),
    );
    expect(
      (
        await services[2].submitSession('learner', {
          session_id: session.session_id,
        })
      ).score_percent,
    ).toBe(100);
    const id = await seedDictation(),
      dict = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    await models[9].collection.updateOne(
      { _id: new Types.ObjectId(dict.attempt_id) },
      { $set: { practice_state: null } },
    );
    await progress.save(
      'dictation',
      dict.session_id,
      'learner',
      draft({ '2_0': 'Hello' }),
    );
    expect(
      (await dictation.submitDictation('learner', dict.attempt_id, {}))
        .correct_count,
    ).toBe(1);
  });
  it('concurrent learners create only one set of missing legacy PracticeItems', async () => {
    const item = await source(3);
    const sessions = await Promise.all(
      ['first', 'second'].map((user) =>
        services[3].createSession(user, {
          exercise_ids: [String(item._id)],
          limit: 1,
        }),
      ),
    );
    await Promise.all(
      sessions.map((session, index) =>
        services[3].submitSession(index ? 'second' : 'first', {
          session_id: session.session_id,
          answers: { '0_0': 'B', '0_1': 'B', '0_2': 'B' },
        }),
      ),
    );
    expect(await models[0].countDocuments({})).toBe(3);
    expect(await models[2].countDocuments({})).toBe(6);
  });
  it('checking a Dictation segment locks its answers until final submission', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.HARD,
        segment_indices: [2],
      });
    await dictation.submitSegmentAnswer('learner', session.attempt_id, {
      segment_index: 2,
      answers: [{ blank_index: 0, answer: 'Hello' }],
    });
    await expect(
      dictation.submitSegmentAnswer('learner', session.attempt_id, {
        segment_index: 2,
        answers: [{ blank_index: 1, answer: 'world' }],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      (await dictation.submitDictation('learner', session.attempt_id, {}))
        .score_percent,
    ).toBe(50);
  });
  it('hint/replay actions enforce selected segments and counters under concurrency', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
        segment_indices: [2],
      });
    await expect(
      dictation.useHint('learner', session.attempt_id, {
        segment_index: 5,
        blank_index: 0,
      }),
    ).rejects.toMatchObject({ status: 404 });
    const hints = await Promise.allSettled(
      [0, 1, 2, 3].map(() =>
        dictation.useHint('learner', session.attempt_id, {
          segment_index: 2,
          blank_index: 0,
        }),
      ),
    );
    expect(hints.filter((value) => value.status === 'fulfilled')).toHaveLength(
      3,
    );
    const restored: any = await dictation.getSession(
      session.session_id,
      'learner',
    );
    expect(restored.segments[0].blanks[0].hints_available).toBe(0);
    expect(restored.segments[0].blanks[0].last_hint).toContain('Hello');
    const replays = await Promise.allSettled(
      [0, 1, 2].map(() =>
        dictation.replaySegment('learner', session.attempt_id, {
          segment_index: 2,
        }),
      ),
    );
    expect(
      replays.filter((value) => value.status === 'fulfilled'),
    ).toHaveLength(2);
    await dictation.submitDictation('learner', session.attempt_id, {});
    await expect(
      dictation.useHint('learner', session.attempt_id, {
        segment_index: 2,
        blank_index: 0,
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('Dictation finalization rolls back a failure before commit and can be retried', async () => {
    const id = await seedDictation(),
      session = await dictation.createSession('learner', {
        exercise_id: String(id),
        difficulty: DictationDifficulty.MEDIUM,
      });
    const original = models[9].collection.updateOne.bind(models[9].collection);
    const fail = jest
      .spyOn(models[9].collection, 'updateOne')
      .mockImplementation(async (...args: any[]) => {
        if (args[1].$set?.status === 'COMPLETED')
          throw new Error('injected completion failure');
        return original(...(args as [any, any, any]));
      });
    await expect(
      dictation.submitDictation('learner', session.attempt_id, {}),
    ).rejects.toThrow('injected');
    fail.mockRestore();
    expect(
      (
        await models[9].collection.findOne({
          _id: new Types.ObjectId(session.attempt_id),
        })
      ).status,
    ).toBe('IN_PROGRESS');
    expect(outbox.createEvent).not.toHaveBeenCalled();
    expect(
      (await dictation.submitDictation('learner', session.attempt_id, {}))
        .status,
    ).toBe('COMPLETED');
  });
  it('gateway progress routes forward authenticated identity and validate draft DTOs', async () => {
    const session = await start(2);
    const module = await Test.createTestingModule({
      controllers: [ListeningProgressController],
      providers: [{ provide: ListeningProgressService, useValue: progress }],
    }).compile();
    const internal = module.createNestApplication({ logger: false });
    internal.useGlobalPipes(
      new ValidationPipe({ transform: true, whitelist: true }),
    );
    await internal.init();
    const gatewayModule = await Test.createTestingModule({
      controllers: [PracticeGatewayController],
      providers: [
        {
          provide: ApiGatewayService,
          useValue: {
            forwardRequest: async (
              _service: string,
              method: string,
              path: string,
              body?: object,
            ) => {
              const response = await request(internal.getHttpServer())
                [method.toLowerCase() as 'get' | 'put'](path)
                .send(body);
              if (response.status >= 400)
                throw new HttpException(response.body, response.status);
              return response.body;
            },
          },
        },
      ],
    }).compile();
    const gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res, next) => {
      req.user = { user_id: req.headers['x-user'] || 'learner' };
      next();
    });
    await gateway.init();
    try {
      const path = `/practice/listening/progress/part2/${session.session_id}`;
      await request(gateway.getHttpServer())
        .put(`${path}?userId=other`)
        .send(draft({ '0': 'B' }))
        .expect(200);
      await request(gateway.getHttpServer())
        .put(path)
        .send({ ...draft({}, 1), elapsed_seconds: -1 })
        .expect(400);
      await request(gateway.getHttpServer())
        .get(path)
        .set('x-user', 'other')
        .expect(404);
      expect(
        (
          await request(gateway.getHttpServer())
            .get('/practice/listening/progress')
            .expect(200)
        ).body,
      ).toHaveLength(1);
    } finally {
      await gateway.close();
      await internal.close();
    }
  });
  it('Part 2 keeps distractor explanations in the server result', async () => {
    const item = await source(2, {
      distractors: [
        { option_key: 'A', reason: 'Wrong context', reason_vi: 'Sai ngữ cảnh' },
      ],
    });
    const session = await services[2].createSession('learner', {
      exercise_ids: [String(item._id)],
      limit: 1,
    });
    const result = await services[2].submitSession('learner', {
      session_id: session.session_id,
      answers: { '0': 'A' },
    });
    expect(result.details[0]).toMatchObject({
      is_correct: false,
      distractor_reason_vi: 'Sai ngữ cảnh',
    });
  });
  it('Dictation list combines difficulty_level, parent Context and legacy ID storage', async () => {
    await seedDictation();
    await models[7].collection.updateMany({}, { $set: { context_id: new Types.ObjectId(child), difficulty_level: 'EASY', cefr_level: 'B1' } });
    expect((await dictation.getAllDictations({ context_id: root, difficulty_level: 'EASY', cefr_level: 'B1' })).pagination.total).toBe(1);
    expect((await dictation.getAllDictations({ context_id: root, difficulty_level: 'HARD' })).pagination.total).toBe(0);
  });


  it('snapshots per-exercise settings and budgets across admin edits and session resume', async () => {
    const item = await source(2, { settings: { allow_replay: true, replay_limit: 0, time_per_question: 30 } });
    const session: any = await services[2].createSession('learner', { exercise_ids: [String(item._id)], limit: 1, random: false });
    expect(session.total_time_seconds).toBe(30);
    expect(session.questions[0].settings).toMatchObject({ allow_replay: true, replay_limit: 0 });
    await sources[2].collection.updateOne({ _id: item._id }, { $set: { settings: { allow_replay: false, time_per_question: 99 }, audio_url: 'practice/listening/replaced.mp3' } });
    const resumed: any = await services[2].getSession(session.session_id, 'learner');
    expect(resumed.total_time_seconds).toBe(30);
    expect(resumed.questions[0].audio_url).toBe('practice/listening/part2.mp3');
    expect(resumed.questions[0].settings).toMatchObject({ allow_replay: true, replay_limit: 0 });
    await progress.playback('part2', session.session_id, 'learner', { group_index: 0, action: 'start' });
    await progress.playback('part2', session.session_id, 'learner', { group_index: 0, action: 'start' }); // pause/resume
    await progress.playback('part2', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    await expect(progress.playback('part2', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
    expect((await services[2].getSession(session.session_id, 'learner')).questions[0].has_listened).toBe(true);
  });
  it('preserves per-group elapsed time and blocks expired answer changes through drafts and final submit', async () => {
    const session: any = await start(2);
    await progress.save('part2', session.session_id, 'learner', { ...draft({ '0': 'B' }), group_elapsed: { 0: 10 } });
    await expect(progress.save('part2', session.session_id, 'learner', { ...draft({ '0': 'A' }, 1), group_elapsed: { 0: 0 } })).rejects.toMatchObject({ status: 409 });
    const saved = await progress.save('part2', session.session_id, 'learner', { ...draft({ '0': 'B' }, 1), group_elapsed: { 0: 0 } });
    expect(saved.group_elapsed[0]).toBe(10);
    await expect(services[2].submitSession('learner', { session_id: session.session_id, answers: { '0': 'A' } })).rejects.toMatchObject({ status: 409 });
    expect((await services[2].submitSession('learner', { session_id: session.session_id, answers: { '0': 'B' } })).score_percent).toBe(100);
  });
  it('uses admin hint permissions, filters blank types, and snapshots Dictation configuration', async () => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: { settings: { enable_hints: false, max_hints_per_segment: 0 }, 'difficulty_settings.easy.blank_types': ['PHRASE'] } });
    await models[8].collection.updateMany({}, { $set: { 'blanks.0.blank_type': 'PHRASE', 'blanks.1.blank_type': 'WORD' } });
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.EASY, enable_hints: true });
    expect(session.settings.enable_hints).toBe(false);
    expect(session.segments[0].blanks.filter(blank => blank.is_hidden).map(blank => blank.blank_index)).toEqual([0]);
    await expect(dictation.useHint('learner', session.attempt_id, { segment_index: 2, blank_index: 0 })).rejects.toMatchObject({ status: 400 });
    await models[7].collection.updateOne({ _id: id }, { $set: { 'settings.enable_hints': true, 'difficulty_settings.easy.time_per_segment': 300, audio_url: 'practice/dictation/replaced.mp3' } });
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.settings.enable_hints).toBe(false);
    expect(resumed.audio_url).toBe('practice/dictation/audio.mp3');
    expect(resumed.segments[0].time_limit_seconds).toBeNull();
    expect(resumed.settings.untimed).toBe(true);
  });
  it('shares the configured hint budget across every hidden blank in a Dictation segment', async () => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: { settings: { enable_hints: true, max_hints_per_segment: 1 } } });
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.HARD, segment_indices: [2] });
    await dictation.useHint('learner', session.attempt_id, { segment_index: 2, blank_index: 0 });
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments[0].blanks.map(blank => blank.hints_available)).toEqual([0, 0]);
    await expect(dictation.useHint('learner', session.attempt_id, { segment_index: 2, blank_index: 1 })).rejects.toMatchObject({ status: 400 });
  });
  it('returns immediate checked answers only when enabled and omits disabled post-submit transcript', async () => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: { transcript: 'Hello world', settings: { show_answers_immediately: true, show_transcript_after: false } } });
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.HARD, segment_indices: [2] });
    const checked: any = await dictation.submitSegmentAnswer('learner', session.attempt_id, { segment_index: 2, answers: [{ blank_index: 0, answer: 'Hello' }] });
    expect(checked.answers[0].correct_answer).toBe('Hello');
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments[0].checked_result.answers[0].correct_answer).toBe('Hello');
    const result: any = await dictation.submitDictation('learner', session.attempt_id, { final_answers: [{ segment_index: 2, blank_index: 0, answer: 'wrong' }] });
    expect(result.correct_count).toBe(1);
    expect(result.full_transcript).toBeUndefined();
    expect(result.segment_results[0].text).toBeUndefined();
  });

  it('creates a segment review for an incorrect dictation answer', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.HARD, segment_indices: [2] });
    await dictation.submitDictation('learner', session.attempt_id, { final_answers: [{ segment_index: 2, blank_index: 0, answer: 'wrong' }] });
    expect(mistakes.createMistake).toHaveBeenCalledWith(expect.objectContaining({ question_id: expect.stringContaining('dictation:'), question_data: expect.objectContaining({ listening_review: expect.objectContaining({ part: 'DICTATION' }) }) }), expect.anything());
  });

  it('EASY has no timer or replay ceiling and still saves, checks, and grades answers after a long practice', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.EASY });
    expect(session.settings).toMatchObject({ untimed: true, unlimited_replay: true, allow_replay: true });
    expect(session.total_time_seconds).toBe(0);
    expect(session.segments.every(segment => segment.time_limit_seconds === null && segment.replay_remaining === null)).toBe(true);
    await progress.save('dictation', session.session_id, 'learner', { ...draft({ '2_0': 'wrong', '5_0': 'wrong' }), group_elapsed: { 0: 7200, 1: 7200 } });
    for (let listen = 1; listen <= 7; listen++) {
      expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: listen, remaining: null, unlimited_replay: true });
      await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    }
    expect(await dictation.replaySegment('learner', session.attempt_id, { segment_index: 2 })).toMatchObject({ remaining: null, unlimited_replay: true });
    await dictation.useHint('learner', session.attempt_id, { segment_index: 2, blank_index: 0 });
    await progress.save('dictation', session.session_id, 'learner', { ...draft({ '2_0': 'Hello', '5_0': 'wrong' }, 1), group_elapsed: { 0: 7201, 1: 7200 } });
    await dictation.submitSegmentAnswer('learner', session.attempt_id, { segment_index: 2, answers: [{ blank_index: 0, answer: 'Hello' }] });
    await expect(dictation.submitSegmentAnswer('learner', session.attempt_id, { segment_index: 2, answers: [{ blank_index: 0, answer: 'changed' }] })).rejects.toMatchObject({ status: 409 });
    const result: any = await dictation.submitDictation('learner', session.attempt_id, { final_answers: [{ segment_index: 5, blank_index: 0, answer: 'Hello' }], total_time_seconds: 7201 });
    expect(result.correct_count).toBe(2);
    expect(result.total_time_seconds).toBe(7201);
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 404 });
  });
  it('resumed legacy EASY ignores its old timer and exhausted replay allowance', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.EASY });
    await models[9].collection.updateOne({ _id: new Types.ObjectId(session.attempt_id) }, { $set: {
      'practice_state.time_per_segment': 60,
      'practice_state.configuration.allow_replay': false,
      'practice_state.configuration.replay_limit': 0,
      'practice_state.media_state.2': { starts: 10, completed: true },
      'practice_state.draft.group_elapsed': { 0: 9000 },
    } });
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments[0]).toMatchObject({ time_limit_seconds: null, replay_remaining: null, settings: { untimed: true, unlimited_replay: true, allow_replay: true } });
    expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: 11, remaining: null });
    await progress.save('dictation', session.session_id, 'learner', { ...draft({ '2_0': 'Hello' }), group_elapsed: { 0: 9001 } });
  });
  it.each([DictationDifficulty.MEDIUM, DictationDifficulty.HARD])('%s retains timer enforcement and finite replays', async difficulty => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty });
    expect(session.settings).toMatchObject({ untimed: false, unlimited_replay: false });
    expect(session.segments[0].time_limit_seconds).toBeGreaterThan(0);
    expect(session.segments[0].replay_remaining).not.toBeNull();
    await progress.save('dictation', session.session_id, 'learner', { ...draft({ '2_0': 'old' }), group_elapsed: { 0: 9000 } });
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
    await expect(progress.save('dictation', session.session_id, 'learner', { ...draft({ '2_0': 'changed' }, 1) })).rejects.toMatchObject({ status: 409 });
    await expect(dictation.useHint('learner', session.attempt_id, { segment_index: 2, blank_index: 0 })).rejects.toMatchObject({ status: 400 });
    await expect(dictation.submitDictation('learner', session.attempt_id, { final_answers: [{ segment_index: 2, blank_index: 0, answer: 'changed' }] })).rejects.toMatchObject({ status: 409 });
  });
  it.each([undefined, {}])('legacy Dictation without a replay policy permits both advertised replays (%p)', async (legacyConfig) => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.MEDIUM });
    await models[7].collection.updateOne({ _id: id }, { $unset: { difficulty_settings: '' } });
    await models[9].collection.updateOne({ _id: new Types.ObjectId(session.attempt_id) }, legacyConfig === undefined
      ? { $unset: { 'practice_state.configuration': '' } }
      : { $set: { 'practice_state.configuration': legacyConfig } });
    for (let listen = 1; listen <= 3; listen++) {
      const expected = 2 - Math.max(0, listen - 1);
      expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: listen, completed: false, remaining: expected });
      // Pause/resume, media loading retries, and repeated completion must not spend a new listen.
      expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: listen, remaining: expected });
      await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
      await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
      const resumed: any = await dictation.getSession(session.session_id, 'learner');
      expect(resumed.segments[0]).toMatchObject({ segment_index: 2, replay_remaining: expected, play_count: listen, playback_completed: true });
      expect(resumed.segments[1].play_count).toBe(0);
    }
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400, message: 'Đã hết lượt nghe lại' });
  });
  it.each([0, 1, 2, 3])('Dictation respects an explicit replay limit of %i, including pause/resume of the last listen', async (limit) => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: { 'difficulty_settings.medium.replay_limit': limit } });
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.MEDIUM, segment_indices: [5] });
    for (let listen = 1; listen <= limit + 1; listen++) {
      await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' });
      expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: listen, remaining: limit + 1 - listen });
      await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    }
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments[0]).toMatchObject({ segment_index: 5, replay_remaining: 0, play_count: limit + 1 });
  });
  it('Dictation forbids replays when disabled but permits resuming the first listen', async () => {
    const id = await seedDictation();
    await models[7].collection.updateOne({ _id: id }, { $set: { 'difficulty_settings.medium.allow_replay': false } });
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.MEDIUM });
    await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' });
    expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: 1, remaining: 0 });
    await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
  });
  it('Dictation shares its budget with the legacy replay endpoint and guards concurrent starts', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.MEDIUM });
    await Promise.allSettled([0, 1].map(() => progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })));
    expect((await dictation.getSession(session.session_id, 'learner') as any).segments[0].play_count).toBe(1);
    await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    expect(await dictation.replaySegment('learner', session.attempt_id, { segment_index: 2 })).toMatchObject({ remaining: 1 });
    expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: 2, remaining: 1 });
    await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    expect(await progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).toMatchObject({ starts: 3, remaining: 0 });
    await expect(dictation.replaySegment('learner', session.attempt_id, { segment_index: 2 })).rejects.toMatchObject({ status: 400 });
  });
  it.each([2, 3, 4])('Part %i session view and playback API expose the same remaining replay budget', async (part) => {
    const item = await source(part, { settings: { allow_replay: true, replay_limit: 2 } });
    const session: any = await services[part].createSession('learner', { exercise_ids: [String(item._id)], limit: 1, random: false });
    for (let listen = 1; listen <= 3; listen++) {
      const state = await progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'start' });
      await progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'complete' });
      const resumed: any = await services[part].getSession(session.session_id, 'learner');
      const groups = resumed.questions || resumed.conversations || resumed.talks;
      expect(groups[0]).toMatchObject({ replay_remaining: state.remaining, play_count: listen, playback_completed: true });
    }
    await expect(progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
  });
  it.each([2, 3, 4])('Part %i restores counters for legacy sessions without changing their time budget', async (part) => {
    const session: any = await start(part);
    await models[1].collection.updateOne({ _id: new Types.ObjectId(session.session_id) }, { $unset: { 'metadata.listening_policy': '' } });
    for (let listen = 1; listen <= (part === 2 ? 1 : 2); listen++) {
      const state = await progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'start' });
      await progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'complete' });
      const resumed: any = await services[part].getSession(session.session_id, 'learner');
      const groups = resumed.questions || resumed.conversations || resumed.talks;
      expect(groups[0]).toMatchObject({ replay_remaining: state.remaining, play_count: listen, playback_completed: true });
      expect(resumed.total_time_seconds).toBe(session.total_time_seconds);
    }
    await expect(progress.playback(`part${part}`, session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
  });
  it('expired Dictation rejects playback for time expiry without consuming its remaining replay budget', async () => {
    const id = await seedDictation();
    const session: any = await dictation.createSession('learner', { exercise_id: String(id), difficulty: DictationDifficulty.MEDIUM });
    await progress.save('dictation', session.session_id, 'learner', { ...draft(), group_elapsed: { 0: 90 } });
    await expect(progress.playback('dictation', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400, message: 'Đoạn/câu đã hết thời gian' });
    const resumed: any = await dictation.getSession(session.session_id, 'learner');
    expect(resumed.segments[0]).toMatchObject({ play_count: 0, replay_remaining: 2 });
  });
  it('shares replay allowances between legacy endpoints and the current player', async () => {
    const session = await start(3);
    await progress.playback('part3', session.session_id, 'learner', { group_index: 0, action: 'start' });
    await progress.playback('part3', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    expect(await services[3].replayConversation({ session_id: session.session_id, conversation_index: 0 }, 'learner')).toMatchObject({ success: true, remaining_replays: 0 });
    await progress.playback('part3', session.session_id, 'learner', { group_index: 0, action: 'complete' });
    await expect(progress.playback('part3', session.session_id, 'learner', { group_index: 0, action: 'start' })).rejects.toMatchObject({ status: 400 });
    expect(await services[3].replayConversation({ session_id: session.session_id, conversation_index: 0 }, 'learner')).toMatchObject({ success: false });
  });
});
