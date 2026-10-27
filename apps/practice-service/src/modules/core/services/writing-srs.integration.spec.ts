import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import 'reflect-metadata';
import {
  INestApplication,
  HttpException,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createConnection, Connection, Model, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { WritingSrsService } from './writing-srs.service';
import { WritingPracticeService } from './writing-practice.service';
import { WritingSrsController } from '../writing-srs.controller';
import {
  WritingExercise,
  WritingExerciseSchema,
} from '../schemas/writing-exercise.schema';
import {
  WritingSubmission,
  WritingSubmissionSchema,
} from '../schemas/writing-submission.schema';
import {
  WritingLearningEvidence,
  WritingLearningEvidenceSchema,
  WritingReviewSession,
  WritingReviewSessionSchema,
} from '../schemas/writing-learning.schema';
import {
  SpacedRepetitionSchedule,
  SpacedRepetitionScheduleSchema,
} from '../../srs/schemas/spaced-repetition-schedule.schema';
import {
  GrammarKnowledge,
  GrammarKnowledgeSchema,
} from '../../taxonomy/schemas/grammar-knowledge.schema';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { SrsService } from '../../srs/services/srs.service';
import {
  validatedWritingResult,
  WRITING_CRITERIA,
  WritingTask,
} from '@libs/common/src/utils/writing-grading.util';

jest.setTimeout(120000);
describe('Writing SRS: evidence, transactions, scheduling and authenticated gateway', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    internal: INestApplication,
    gateway: INestApplication;
  let schedules: Model<any>,
    evidence: Model<any>,
    sessions: Model<any>,
    submissions: Model<any>,
    exercises: Model<any>,
    grammar: Model<any>;
  let srs: WritingSrsService, writer: WritingPracticeService;
  const user = 'writing-learner',
    other = 'another-learner',
    contextId = new Types.ObjectId().toString();
  const outbox = { createEvent: jest.fn().mockResolvedValue({}) },
    profile = { updateWritingStats: jest.fn().mockResolvedValue({}) };
  const contexts = {
    getContextById: jest.fn().mockResolvedValue({
      _id: contextId,
      name_vi: 'Hẹn lịch công việc',
      name_en: 'Work appointments',
    }),
    getContextDescendantIds: jest.fn(async (id) => [id]),
  };
  const task = (row: any, content: string, targets = []): WritingTask => ({
    grading_standard: row.grading_standard,
    exercise_type: row.exercise_type,
    task_prompt: row.prompt_text,
    student_submission: content,
    learning_targets: targets,
  });
  const grade = (input: WritingTask, error = true, observations?: any[]) =>
    validatedWritingResult(
      {
        raw_score: input.grading_standard === 'TOEIC' ? 3 : null,
        score_reason: 'Nhận xét theo nội dung bài.',
        criteria_scores: Object.fromEntries(
          WRITING_CRITERIA.map((key) => [key, 80]),
        ),
        criteria_feedback: Object.fromEntries(
          WRITING_CRITERIA.map((key) => [
            key,
            {
              comment: 'Nhận xét cụ thể.',
              evidence: [input.student_submission],
            },
          ]),
        ),
        strengths: ['Ý rõ.'],
        weaknesses: [],
        actionable_tips: ['Kiểm tra cách chia động từ.'],
        improved_version: error
          ? 'She goes to work.'
          : input.student_submission,
        grammar_errors: error
          ? [
              {
                original: 'She go',
                corrected: 'She goes',
                category: 'GRAMMAR',
                rule_code: 'SUBJECT_VERB_AGREEMENT',
                explanation: 'Chủ ngữ số ít cần động từ phù hợp.',
              },
            ]
          : [],
        learning_observations: observations || [],
      },
      input,
    );
  const exercise = (extra = {}) =>
    exercises.create({
      title: 'Writing real task',
      exercise_type: 'EXPRESS_OPINION',
      prompt_text: 'Describe your work routine.',
      context_id: contextId,
      cefr_level: 'B1',
      grading_standard: 'PRACTICAL',
      status: 'PUBLISHED',
      ...extra,
    });
  const submit = (row: any, content = 'She go to work.', extra = {}) =>
    writer.submitWritingSubmission(user, {
      exercise_id: String(row._id),
      user_content: content,
      request_id: new Types.ObjectId().toString(),
      ...extra,
    });
  const saved = async (
    row: any,
    date: Date,
    error = true,
    observations?: any[],
    extra = {},
  ) => {
    const input = task(
        row,
        error ? 'She go to work.' : 'She goes to work.',
        observations?.map((ob) => ({
          key: ob.key,
          kind: 'GRAMMAR',
          label: 'Hòa hợp',
          label_en: 'Agreement',
        })) || [],
      ),
      result = grade(input, error, observations);
    return submissions.create({
      user_id: user,
      exercise_id: row._id,
      exercise_type: row.exercise_type,
      context_id: row.context_id,
      content: input.student_submission,
      grading_version: 'writing-v2',
      grading_standard: row.grading_standard,
      overall_score: result.overall_score,
      raw_score: result.raw_score,
      max_score: result.max_score,
      status: 'COMPLETED',
      ai_evaluation: result,
      writing_source: { title: row.title, cefr_level: 'B1' },
      created_at: date,
      ...extra,
    });
  };
  const http = (account = user) => {
    const agent = request(gateway.getHttpServer());
    return {
      get: (path: string) => agent.get(path).set('x-test-user', account),
      post: (path: string) => agent.post(path).set('x-test-user', account),
      patch: (path: string) => agent.patch(path).set('x-test-user', account),
    };
  };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    db = await createConnection(mongo.getUri(), {
      dbName: 'writing_srs_test',
    }).asPromise();
    schedules = db.model(
      SpacedRepetitionSchedule.name,
      SpacedRepetitionScheduleSchema.clone(),
    );
    evidence = db.model(
      WritingLearningEvidence.name,
      WritingLearningEvidenceSchema.clone(),
    );
    sessions = db.model(
      WritingReviewSession.name,
      WritingReviewSessionSchema.clone(),
    );
    submissions = db.model(
      WritingSubmission.name,
      WritingSubmissionSchema.clone(),
    );
    exercises = db.model(WritingExercise.name, WritingExerciseSchema.clone());
    grammar = db.model(GrammarKnowledge.name, GrammarKnowledgeSchema.clone());
    await Promise.all(
      [schedules, evidence, sessions, submissions, exercises, grammar].map(
        (model) => model.init(),
      ),
    );
    srs = new WritingSrsService(
      schedules,
      evidence,
      sessions,
      submissions,
      exercises,
      contexts as any,
      grammar,
    );
    const discovery = {
      callService: jest.fn(async (_target, _path, options) => {
        const input = options.body.input_data;
        const error = input.student_submission.includes('She go ');
        return {
          _id: new Types.ObjectId().toString(),
          status: 'COMPLETED',
          model_id: 'configured-test-model',
          output_data: grade(
            input,
            error,
            input.learning_targets.map((target) => ({
              key: target.key,
              outcome: error ? 'ERROR' : 'APPLIED',
              evidence: [input.student_submission],
              explanation: 'Có bằng chứng trong bài.',
            })),
          ),
        };
      }),
    };
    writer = new WritingPracticeService(
      exercises as any,
      submissions as any,
      outbox as any,
      discovery as any,
      profile as any,
      {} as any,
      srs,
      submissions.db.model('WritingGradingRequest', WritingGradingRequestSchema) as any,
    );
    const module = await Test.createTestingModule({
      controllers: [WritingSrsController],
      providers: [{ provide: WritingSrsService, useValue: srs }],
    }).compile();
    internal = module.createNestApplication({ logger: false });
    await internal.init();
    const forward = async (_target, method, path, body) => {
      const response = await request(internal.getHttpServer())
        [method.toLowerCase()](path)
        .send(body);
      if (response.status >= 400)
        throw new HttpException(response.body, response.status);
      return response.body;
    };
    const gatewayModule = await Test.createTestingModule({
      controllers: [PracticeGatewayController],
      providers: [
        { provide: ApiGatewayService, useValue: { forwardRequest: forward } },
      ],
    }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req, _res, next) => {
      if (req.headers['x-test-user'] !== 'anonymous')
        req.user = {
          user_id: req.headers['x-test-user'] || user,
          role: 'USER',
        };
      next();
    });
    gateway.useGlobalGuards({
      canActivate: (ctx: ExecutionContext) => {
        if (!ctx.switchToHttp().getRequest().user)
          throw new UnauthorizedException();
        return true;
      },
    });
    await gateway.init();
  });
  afterAll(async () => {
    await gateway?.close();
    await internal?.close();
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const model of [
      schedules,
      evidence,
      sessions,
      submissions,
      exercises,
      grammar,
    ])
      await model.collection.deleteMany({});
    outbox.createEvent.mockClear();
  });
  it('full graded submission creates a concept target, evidence and schedule; retry has no duplicate XP or evidence', async () => {
    const row = await exercise(),
      request_id = 'stable-request';
    const first = await submit(row, 'She go to work.', { request_id });
    const second = await submit(row, 'She go to work.', { request_id });
    expect(first.writing_srs_version).toBe(1);
    expect(String(second._id)).toBe(String(first._id));
    expect(await evidence.countDocuments({})).toBe(1);
    expect(await schedules.countDocuments({})).toBe(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    const item = await schedules.findOne({});
    expect(item).toMatchObject({
      content_type: 'WRITING',
      content_id: 'GRAMMAR:SUBJECT_VERB_AGREEMENT',
      writing: { error_count: 1, state: 'MONITORING' },
    });
  });
  it('does not infer success from high overall score or an empty correction list', async () => {
    const row = await exercise(),
      first = await saved(row, new Date(Date.now() - 3 * 86400000));
    await srs.record(String(first._id), user);
    const second = await saved(await exercise(), new Date(), false);
    await srs.record(String(second._id), user);
    expect((await schedules.findOne({})).writing.independent_successes).toBe(0);
  });
  it('recognizes stable application only after two independent, spaced, distinct exercises', async () => {
    const first = await saved(
      await exercise(),
      new Date(Date.now() - 4 * 86400000),
    );
    await srs.record(String(first._id), user);
    const key = 'GRAMMAR:SUBJECT_VERB_AGREEMENT';
    const observations = [
      {
        key,
        outcome: 'APPLIED',
        evidence: ['She goes'],
        explanation: 'Dùng đúng với chủ ngữ số ít.',
      },
    ];
    for (const lag of [2, 0]) {
      const row = await saved(
        await exercise(),
        new Date(Date.now() - lag * 86400000),
        false,
        observations,
      );
      await srs.record(String(row._id), user);
    }
    const item = await schedules.findOne({});
    expect(item.writing).toMatchObject({
      state: 'STABLE',
      independent_successes: 2,
      error_count: 1,
    });
    expect(item.interval_days).toBe(6);
  });
  it('does not credit repeated old exercises or same-day practice', async () => {
    const row = await exercise(),
      first = await saved(row, new Date(Date.now() - 3 * 86400000));
    await srs.record(String(first._id), user);
    const observations = [
      {
        key: 'GRAMMAR:SUBJECT_VERB_AGREEMENT',
        outcome: 'APPLIED',
        evidence: ['She goes'],
        explanation: 'Đúng.',
      },
    ];
    const rewrite = await saved(row, new Date(), false, observations);
    await srs.record(String(rewrite._id), user);
    expect((await schedules.findOne({})).writing.independent_successes).toBe(0);
    const another = await saved(
      await exercise(),
      new Date(),
      false,
      observations,
    );
    await srs.record(String(another._id), user);
    const tooSoon = await saved(
      await exercise(),
      new Date(),
      false,
      observations,
    );
    await srs.record(String(tooSoon._id), user);
    expect((await schedules.findOne({})).writing.independent_successes).toBe(1);
  });
  it('NOT_OBSERVED records uncertainty without advancing or failing the schedule', async () => {
    const row = await saved(
      await exercise(),
      new Date(Date.now() - 3 * 86400000),
    );
    await srs.record(String(row._id), user);
    const before = (await schedules.findOne({})).toObject();
    const another = await saved(await exercise(), new Date(), false, [
      {
        key: before.content_id,
        outcome: 'NOT_OBSERVED',
        evidence: [],
        explanation: 'Bài không dùng cấu trúc này.',
      },
    ]);
    await srs.record(String(another._id), user);
    const after = await schedules.findOne({});
    expect(after.due_at).toEqual(before.due_at);
    expect(after.total_reviews).toBe(before.total_reviews);
  });
  it('a recurring error resets transfer evidence even if the essay total is high', async () => {
    const source = await saved(
      await exercise(),
      new Date(Date.now() - 4 * 86400000),
    );
    await srs.record(String(source._id), user);
    const good = await saved(
      await exercise(),
      new Date(Date.now() - 2 * 86400000),
      false,
      [
        {
          key: 'GRAMMAR:SUBJECT_VERB_AGREEMENT',
          outcome: 'APPLIED',
          evidence: ['She goes'],
          explanation: 'Đúng.',
        },
      ],
    );
    await srs.record(String(good._id), user);
    const bad = await saved(await exercise(), new Date());
    await srs.record(String(bad._id), user);
    const item = await schedules.findOne({});
    expect(item.writing).toMatchObject({
      independent_successes: 0,
      state: 'NEEDS_PRACTICE',
      error_count: 2,
    });
    expect(item.interval_days).toBe(1);
  });
  it('concurrent materialization produces one evidence and one target update', async () => {
    const row = await saved(await exercise(), new Date());
    await Promise.all([
      srs.recordSafely(String(row._id), user),
      srs.recordSafely(String(row._id), user),
    ]);
    await srs.sync(user);
    expect(await evidence.countDocuments({})).toBe(1);
    expect((await schedules.findOne({})).writing.error_count).toBe(1);
  });
  it('repairs failed materialization from stored grades without a new AI call', async () => {
    const row = await saved(await exercise(), new Date());
    const fail = jest
      .spyOn(evidence, 'create')
      .mockRejectedValueOnce(new Error('Transient failure') as never);
    expect(await srs.recordSafely(String(row._id), user)).toBe(false);
    expect(await schedules.countDocuments({})).toBe(0);
    fail.mockRestore();
    expect(await srs.sync(user)).toMatchObject({ processed: 1, remaining: 0 });
    expect(await schedules.countDocuments({})).toBe(1);
  });
  it('hint state survives reload and assisted transfer never increases independence', async () => {
    const original = await saved(
      await exercise(),
      new Date(Date.now() - 3 * 86400000),
    );
    await srs.record(String(original._id), user);
    const target = await schedules.findOne({}),
      another = await exercise();
    const started = await srs.start(user, String(target._id), {
      mode: 'TRANSFER',
      exercise_id: String(another._id),
    });
    expect(
      (await srs.session(user, started.review_session_id)).targets[0].corrected,
    ).toBeUndefined();
    await srs.hint(user, started.review_session_id);
    expect((await srs.session(user, started.review_session_id)).assisted).toBe(
      true,
    );
    await submit(another, 'She goes to work.', {
      review_session_id: started.review_session_id,
    });
    expect((await schedules.findOne({})).writing.independent_successes).toBe(0);
  });
  it('rejects forged/expired sessions and mismatched exercises before grading', async () => {
    const row = await saved(await exercise(), new Date());
    await srs.record(String(row._id), user);
    const target = await schedules.findOne({});
    const started = await srs.start(user, String(target._id), {
      mode: 'REWRITE',
    });
    await expect(
      srs.session(other, started.review_session_id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      submit(await exercise(), 'She goes to work.', {
        review_session_id: started.review_session_id,
      }),
    ).rejects.toMatchObject({ status: 404 });
    await sessions.collection.updateOne(
      { _id: new Types.ObjectId(started.review_session_id) },
      { $set: { expires_at: new Date(0) } },
    );
    await expect(
      srs.session(user, started.review_session_id),
    ).rejects.toMatchObject({ status: 404 });
  });
  it('blocks client self-grading of Writing SRS while leaving other content types intact', async () => {
    const row = await saved(await exercise(), new Date());
    await srs.record(String(row._id), user);
    const target = await schedules.findOne({});
    const ordinary = new SrsService(schedules as any, outbox as any);
    await expect(
      ordinary.submitSrsReview(user, { srs_id: String(target._id), grade: 5 }),
    ).rejects.toMatchObject({ status: 400 });
    const vocabulary = await schedules.create({
      user_id: user,
      content_type: 'VOCABULARY',
      content_id: 'word',
      due_at: new Date(),
    });
    expect(
      (
        await ordinary.submitSrsReview(user, {
          srs_id: String(vocabulary._id),
          grade: 4,
        })
      ).repetitions,
    ).toBe(1);
  });
  it('gateway derives ownership from identity; filters/search/pause persist across reload', async () => {
    const row = await saved(
      await exercise(),
      new Date(Date.now() - 3 * 86400000),
    );
    await srs.record(String(row._id), user);
    const target = await schedules.findOne({});
    const list = await http()
      .get('/practice/writing/srs?status=DUE&kind=GRAMMAR')
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.contexts[0].name).toBe('Hẹn lịch công việc');
    await http(other)
      .get(`/practice/writing/srs/targets/${target._id}?userId=${user}`)
      .expect(404);
    await http('anonymous').get('/practice/writing/srs').expect(401);
    await http()
      .patch(`/practice/writing/srs/targets/${target._id}/pause`)
      .send({ paused: true })
      .expect(200);
    expect(
      (await http().get('/practice/writing/srs?status=DUE')).body.total,
    ).toBe(0);
    expect(
      (await http().get('/practice/writing/srs?status=PAUSED')).body.total,
    ).toBe(1);
    await http()
      .patch(`/practice/writing/srs/targets/${target._id}/pause`)
      .send({ paused: false })
      .expect(200);
    expect(
      (await http().get('/practice/writing/srs?status=ALL&search=H%C3%B2a'))
        .body.total,
    ).toBe(1);
  });
  it('rejects malformed filters, invalid target IDs and unavailable exercises', async () => {
    await http().get('/practice/writing/srs?kind=FAKE').expect(400);
    await http().get('/practice/writing/srs/targets/not-an-id').expect(400);
    const original = await saved(await exercise(), new Date());
    await srs.record(String(original._id), user);
    const target = await schedules.findOne({});
    await exercises.updateOne(
      { _id: original.exercise_id },
      { $set: { status: 'ARCHIVED' } },
    );
    expect((await srs.detail(user, String(target._id))).can_rewrite).toBe(
      false,
    );
    await expect(
      srs.start(user, String(target._id), { mode: 'REWRITE' }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('tracks vocabulary in context but excludes optional STYLE suggestions', async () => {
    const row = await saved(await exercise(), new Date());
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: {
          'ai_evaluation.grammar_errors': [
            {
              original: 'She go',
              corrected: 'She goes',
              category: 'VOCABULARY',
              target_phrase: 'goes',
              explanation: 'Cách dùng từ trong ngữ cảnh.',
            },
            {
              original: 'work',
              corrected: 'the workplace',
              category: 'STYLE',
              explanation: 'Gợi ý tùy chọn.',
            },
          ],
        },
      },
    );
    await srs.record(String(row._id), user);
    const items = await schedules.find({});
    expect(items).toHaveLength(1);
    expect(items[0].writing).toMatchObject({
      kind: 'VOCABULARY',
      phrase: 'goes',
      context_stats: [{ context_id: contextId, errors: 1 }],
    });
  });
  it('communication targets remain specific to context and task type; N/A is not a weakness', async () => {
    const row = await saved(await exercise(), new Date(), false);
    await submissions.updateOne(
      { _id: row._id },
      {
        $set: {
          'ai_evaluation.criteria_scores.task_achievement': 30,
          'ai_evaluation.criteria_scores.register': null,
        },
      },
    );
    await srs.record(String(row._id), user);
    const item = await schedules.findOne({});
    expect(item.writing.kind).toBe('COMMUNICATION');
    expect(item.writing.criterion).toBe('task_achievement');
    expect(
      await srs.learningTargets(user, {
        _id: new Types.ObjectId(),
        exercise_type: 'WRITE_EMAIL',
        context_id: contextId,
      }),
    ).toHaveLength(0);
  });
  it('late error evidence adds history counts without replacing a newer schedule', async () => {
    const latest = await saved(await exercise(), new Date());
    await srs.record(String(latest._id), user);
    const before = await schedules.findOne({});
    const older = await saved(
      await exercise(),
      new Date(Date.now() - 7 * 86400000),
    );
    await srs.record(String(older._id), user);
    const after = await schedules.findOne({});
    expect(after.due_at).toEqual(before.due_at);
    expect(after.writing.last_error_submission_id).toBe(String(latest._id));
    expect(after.writing.error_count).toBe(2);
    expect(after.writing.context_stats[0].errors).toBe(2);
  });
  it('unclassified grammar examples never become falsely stable', async () => {
    const first = await saved(
      await exercise(),
      new Date(Date.now() - 3 * 86400000),
    );
    await submissions.updateOne(
      { _id: first._id },
      { $set: { 'ai_evaluation.grammar_errors.0.rule_code': null } },
    );
    await srs.record(String(first._id), user);
    const target = await schedules.findOne({});
    const next = await saved(await exercise(), new Date(), false, [
      {
        key: target.content_id,
        outcome: 'APPLIED',
        evidence: ['She goes'],
        explanation: 'Dùng đúng câu tương tự.',
      },
    ]);
    await srs.record(String(next._id), user);
    expect((await schedules.findOne({})).writing.independent_successes).toBe(0);
  });
  it('allows a fresh active target after an explicit generic soft delete', async () => {
    const original = await saved(
      await exercise(),
      new Date(Date.now() - 86400000),
    );
    await srs.record(String(original._id), user);
    const target = await schedules.findOne({});
    await schedules.updateOne(
      { _id: target._id },
      { $set: { isDeleted: true } },
    );
    const next = await saved(await exercise(), new Date());
    await srs.record(String(next._id), user);
    expect(
      await schedules.collection.countDocuments({ isDeleted: false }),
    ).toBe(1);
  });
  it('pausing a target during a review disables that session without losing the response', async () => {
    const original = await saved(await exercise(), new Date());
    await srs.record(String(original._id), user);
    const target = await schedules.findOne({});
    const started = await srs.start(user, String(target._id), {
      mode: 'REWRITE',
    });
    await srs.pause(user, String(target._id), true);
    expect(
      (await srs.session(user, started.review_session_id)).can_submit,
    ).toBe(false);
    await expect(
      submit(
        await exercises.findById(original.exercise_id),
        'She goes to work.',
        { review_session_id: started.review_session_id },
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('rejects a changed exercise revision before grading an active review', async () => {
    const original = await saved(await exercise(),new Date()); await srs.record(String(original._id),user);const target=await schedules.findOne({});const next=await exercise();
    const started=await srs.start(user,String(target._id),{mode:'TRANSFER',exercise_id:String(next._id)});
    await exercises.updateOne({_id:next._id},{$set:{revision:1,prompt_text:'A different task'}});
    expect((await srs.session(user,started.review_session_id)).can_submit).toBe(false);
    await expect(submit(await exercises.findById(next._id),'She goes to work.',{review_session_id:started.review_session_id})).rejects.toMatchObject({status:409});
  });
  it('does not generate SRS evidence for failed or legacy grades', async () => {
    const row = await saved(await exercise(), new Date());
    await submissions.updateOne(
      { _id: row._id },
      { $set: { grading_version: 'legacy' } },
    );
    await srs.record(String(row._id), user);
    expect(await evidence.countDocuments({})).toBe(0);
  });
});
