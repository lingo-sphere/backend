import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';
import { AiEngineService } from '@apps/ai-service/src/services/ai-engine.service';
import { AiCacheService } from '@apps/ai-service/src/services/ai-cache.service';
import {
  AiEvaluationResult,
  AiEvaluationResultSchema,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';
import {
  AiUsageLog,
  AiUsageLogSchema,
} from '@apps/ai-service/src/schemas/ai-usage.schema';
import {
  AiCache,
  AiCacheSchema,
} from '@apps/ai-service/src/schemas/ai-cache.schema';
import {
  AiSetting,
  AiSettingSchema,
} from '@apps/ai-service/src/schemas/ai-setting.schema';
import {
  AiModel,
  AiModelSchema,
} from '@apps/ai-service/src/schemas/ai-model.schema';
import {
  WritingExercise,
  WritingExerciseSchema,
} from '../schemas/writing-exercise.schema';
import {
  WritingSubmission,
  WritingSubmissionSchema,
} from '../schemas/writing-submission.schema';
import { WritingPracticeService } from './writing-practice.service';
import {
  WritingTask,
  writingProfile,
  WRITING_CRITERIA,
} from '@libs/common/src/utils/writing-grading.util';

jest.setTimeout(120000);
describe('Writing grading: practice -> AI engine -> isolated service databases', () => {
  let mongo: MongoMemoryServer, practiceDb: Connection, aiDb: Connection;
  let exercises: Model<any>,
    submissions: Model<any>,
    evaluations: Model<any>,
    usage: Model<any>,
    cacheModel: Model<any>,
    settings: Model<any>,
    models: Model<any>;
  let service: WritingPracticeService,
    ai: AiEvaluationService,
    engine: AiEngineService;
  let fetchSpy: jest.SpyInstance;
  const user = 'learner-one',
    other = 'learner-two';
  const outbox = { createEvent: jest.fn() },
    profile = { updateWritingStats: jest.fn() },
    quota = {
      checkAndDeductQuota: jest
        .fn()
        .mockResolvedValue({ isPremium: false, planType: 'FREE' }),
    };
  let mode:
      | 'valid'
      | 'unavailable'
      | 'invalidJson'
      | 'invalidScore'
      | 'falseQuote'
      | 'fallback' = 'valid',
    captured: WritingTask[] = [];
  const output = (task: WritingTask) => {
    const grading = writingProfile(task);
    return {
      raw_score:
        grading.standard === 'TOEIC' ? (grading.max_score === 3 ? 2 : 3) : null,
      score_reason: 'Đáp ứng phần lớn yêu cầu, cần thêm chi tiết cụ thể.',
      criteria_scores: Object.fromEntries(
        WRITING_CRITERIA.map((key) => [
          key,
          grading.applicable.includes(key) ? 80 : null,
        ]),
      ),
      criteria_feedback: Object.fromEntries(
        WRITING_CRITERIA.map((key) => [
          key,
          {
            comment: 'Nhận xét theo bài viết.',
            evidence: [task.student_submission],
          },
        ]),
      ),
      strengths: ['Diễn đạt rõ ý.'],
      weaknesses: ['Cần thêm ví dụ.'],
      actionable_tips: ['Thêm một ví dụ cụ thể.'],
      grammar_errors: [],
      improved_version: task.student_submission,
    };
  };
  const exercise = async (extra: Record<string, unknown> = {}) =>
    exercises.create({
      title: 'Writing task',
      exercise_type: 'EXPRESS_OPINION',
      prompt_text: 'Explain your opinion on remote work.',
      status: 'PUBLISHED',
      grading_standard: 'PRACTICAL',
      ...extra,
    });
  const submit = (
    row: any,
    content = 'Remote work helps me save time.',
    extra = {},
  ) =>
    service.submitWritingSubmission(user, {
      exercise_id: String(row._id),
      user_content: content,
      time_spent_seconds: 90,
      ...extra,
    });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    practiceDb = await createConnection(mongo.getUri(), {
      dbName: 'practice_grading_test',
    }).asPromise();
    aiDb = await createConnection(mongo.getUri(), {
      dbName: 'ai_grading_test',
    }).asPromise();
    exercises = practiceDb.model(
      WritingExercise.name,
      WritingExerciseSchema.clone(),
    );
    submissions = practiceDb.model(
      WritingSubmission.name,
      WritingSubmissionSchema.clone(),
    );
    evaluations = aiDb.model(
      AiEvaluationResult.name,
      AiEvaluationResultSchema.clone(),
    );
    usage = aiDb.model(AiUsageLog.name, AiUsageLogSchema.clone());
    cacheModel = aiDb.model(AiCache.name, AiCacheSchema.clone());
    settings = aiDb.model(AiSetting.name, AiSettingSchema.clone());
    models = aiDb.model(AiModel.name, AiModelSchema.clone());
    await Promise.all(
      [
        exercises,
        submissions,
        evaluations,
        usage,
        cacheModel,
        settings,
        models,
      ].map((model) => model.init()),
    );
    const config = new ConfigService({
      gemini: {
        apiKey: 'test-key',
        model: 'configured-gemini',
        provider: 'gemini',
      },
      groq: { apiKey: 'test-key', model: 'configured-groq' },
    });
    engine = new AiEngineService(
      config,
      {
        get: jest.fn().mockResolvedValue(null),
        set: jest.fn().mockResolvedValue(undefined),
      } as any,
      settings as any,
      models as any,
    );
    ai = new AiEvaluationService(
      evaluations,
      usage,
      engine,
      quota as any,
      new AiCacheService(cacheModel),
    );
    const discovery = {
      callService: async (target: string, _path: string, options: any) => {
        expect(target).toBe('ai-service');
        return ai.evaluateSubmission(options.body, user);
      },
    };
    service = new WritingPracticeService(
      exercises as any,
      submissions as any,
      outbox as any,
      discovery as any,
      profile as any,
      {} as any,
      { learningTargets: jest.fn().mockResolvedValue([]), recordSafely: jest.fn().mockResolvedValue(true) } as any,
      submissions.db.model('WritingGradingRequest', WritingGradingRequestSchema) as any,
    );
    fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async (url: any, options: any) => {
        const gemini = String(url).includes(
          'generativelanguage.googleapis.com',
        );
        const groq = String(url).includes('api.groq.com');
        expect(gemini || groq).toBe(true);
        if (mode === 'unavailable' || (mode === 'fallback' && gemini))
          return new Response('Provider unavailable', { status: 503 });
        const body = JSON.parse(options.body);
        const userData = gemini
          ? body.contents[0].parts[0].text.split('User: ')[1]
          : body.messages.at(-1).content;
        const task = JSON.parse(userData).task as WritingTask;
        captured.push(task);
        const grade = output(task);
        if (mode === 'invalidScore')
          grade.criteria_scores.task_achievement = 999;
        if (mode === 'falseQuote')
          grade.criteria_feedback.task_achievement.evidence = [
            'Invented student text',
          ];
        const text =
          mode === 'invalidJson' ? '{"incomplete":' : JSON.stringify(grade);
        return new Response(
          JSON.stringify(
            gemini
              ? { candidates: [{ content: { parts: [{ text }] } }] }
              : { choices: [{ message: { content: text } }] },
          ),
          { status: 200 },
        );
      });
  });
  afterAll(async () => {
    fetchSpy?.mockRestore();
    await practiceDb?.close();
    await aiDb?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const model of [
      exercises,
      submissions,
      evaluations,
      usage,
      cacheModel,
      settings,
      models,
    ])
      await model.collection.deleteMany({});
    mode = 'valid';
    captured = [];
    outbox.createEvent.mockClear();
    profile.updateWritingStats.mockClear();
    quota.checkAndDeductQuota.mockClear();
    fetchSpy.mockClear();
  });
  it('retries a lost response without duplicate history, grading cost or XP', async () => {
    const row = await exercise(),
      request_id = '918c77c8-438b-4395-a80a-5722f81a9881';
    const first = await submit(row, 'Remote work helps.', { request_id });
    const retry = await submit(row, 'Remote work helps.', { request_id });
    expect(String(first._id)).toBe(String(retry._id));
    expect(await submissions.countDocuments({})).toBe(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    expect(profile.updateWritingStats).toHaveBeenCalledTimes(1);
    await expect(
      submit(row, 'Changed answer.', { request_id }),
    ).rejects.toMatchObject({ status: 409 });
  });
  it('concurrent retries save one submission and award XP only once', async () => {
    const row = await exercise(),
      request_id = '918c77c8-438b-4395-a80a-5722f81a9882';
    const [one, two] = await Promise.all([
      submit(row, 'Concurrent answer.', { request_id }),
      submit(row, 'Concurrent answer.', { request_id }),
    ]);
    expect(String(one._id)).toBe(String(two._id));
    expect(await submissions.countDocuments({})).toBe(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('retains a failed input and grades its original task snapshot after the exercise changes', async () => {
    const row = await exercise({ prompt_text: 'The original frozen writing task.' });
    const request_id = '918c77c8-438b-4395-a80a-5722f81a9889';
    mode = 'unavailable';
    await expect(submit(row, 'My frozen answer.', { request_id })).rejects.toMatchObject({ status: 503 });
    const requests = submissions.db.model('WritingGradingRequest');
    const failed: any = await requests.findOne({ request_id }).lean();
    expect(failed.status).toBe('FAILED');
    expect(failed.input.user_content).toBe('My frozen answer.');
    expect(await submissions.countDocuments()).toBe(0);
    expect(outbox.createEvent).not.toHaveBeenCalled();
    await exercises.updateOne({ _id: row._id }, { $set: { prompt_text: 'A changed task.', revision: 5 } });
    mode = 'valid';
    const saved = await submit(row, 'My frozen answer.', { request_id });
    expect((saved as any).get('task_snapshot').task_prompt).toBe('The original frozen writing task.');
    expect((await requests.findOne({ request_id })).status).toBe('COMPLETED');
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it('rejects transcript-only Practice Speaking while keeping exam Writing compatible', async () => {
    const completion = jest
      .spyOn(engine, 'generateCompletion')
      .mockResolvedValue({
        success: true,
        json: { overall_score: 70 },
        model: 'configured-model',
        text: '{}',
        tokens_used: 10,
        input_tokens: 5,
        output_tokens: 5,
        cost_usd: 0.001,
        processing_time_ms: 1,
      } as any);
    try {
      for (const [source_service, evaluation_type] of [
        ['PRACTICE', 'SPEAKING'],
        ['EXAM', 'WRITING'],
      ] as const) {
        const saved = await ai.evaluateSubmission(
          {
            source_service,
            source_type:
              evaluation_type === 'SPEAKING'
                ? 'SPEAKING_ATTEMPT'
                : 'WRITING_SUBMISSION',
            source_id: 'legacy',
            evaluation_type,
            input_data: {
              task_prompt: 'Original task',
              student_submission: 'Answer',
            },
          },
          user,
        );
        if (evaluation_type === 'SPEAKING') {
          expect(saved.status).toBe('FAILED');
          expect(saved.output_data.overall_score).toBeUndefined();
        } else {
          expect(saved.status).toBe('COMPLETED');
          expect(saved.output_data.overall_score).toBe(70);
        }
      }
    } finally {
      completion.mockRestore();
    }
  });
  it('persists practical six-criterion feedback, task context and real duration; reloads the grade', async () => {
    const row = await exercise({
      task_requirements: ['Give one reason.'],
      source_text: 'Source material',
      target_grammar_structures: ['because'],
    });
    const result = await submit(row);
    expect(result).toMatchObject({
      raw_score: 80,
      max_score: 100,
      overall_score: 80,
      grading_standard: 'PRACTICAL',
      writing_time_seconds: 90,
      status: 'COMPLETED',
    });
    expect(captured[0]).toMatchObject({
      source_text: 'Source material',
      task_requirements: ['Give one reason.'],
      target_grammar_structures: ['because'],
    });
    expect(
      (await service.getSubmissionById(String(result._id), user)).ai_evaluation
        .criteria_feedback.register.comment,
    ).toBeTruthy();
    expect(profile.updateWritingStats).toHaveBeenCalledTimes(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
  });
  it.each([
    ['DESCRIBE_PICTURE', 3, 2],
    ['WRITE_EMAIL', 4, 3],
    ['EXPRESS_OPINION', 5, 3],
  ])(
    '%s stores native TOEIC %s scale and does not mix the legacy practical radar',
    async (type, max, raw) => {
      const row = await exercise({
        exercise_type: type,
        grading_standard: 'TOEIC',
        image_description: 'A person working at a desk.',
        keywords: ['person', 'work'],
        source_text: 'Can you confirm the meeting time?',
        task_requirements: ['Confirm the time.'],
      });
      const saved = await submit(row);
      expect(saved).toMatchObject({
        raw_score: raw,
        max_score: max,
        overall_score: Math.round((Number(raw) / Number(max)) * 100),
      });
      expect(profile.updateWritingStats).not.toHaveBeenCalled();
      expect(saved.ai_evaluation.rubric_snapshot.standard).toBe('TOEIC');
    },
  );
  it('keeps N/A diagnostics null through MongoDB and never fabricates scores for sentence tasks', async () => {
    const result = await submit(
      await exercise({
        exercise_type: 'SENTENCE_COMPLETION',
        reference_answer: 'Remote work helps.',
      }),
    );
    expect(result.coherence_score).toBeNull();
    expect(result.register_score).toBeNull();
    expect(result.ai_evaluation.criteria_scores.coherence).toBeNull();
  });
  it.each([
    'unavailable',
    'invalidJson',
    'invalidScore',
    'falseQuote',
  ] as const)(
    '%s never creates a zero-grade submission, XP or profile updates',
    async (failure) => {
      mode = failure;
      await expect(submit(await exercise())).rejects.toMatchObject({
        status: 503,
      });
      expect(await submissions.collection.countDocuments({})).toBe(0);
      expect(outbox.createEvent).not.toHaveBeenCalled();
      expect(profile.updateWritingStats).not.toHaveBeenCalled();
      expect((await evaluations.findOne({})).status).toBe('FAILED');
      expect(await cacheModel.countDocuments({})).toBe(0);
    },
  );
  it('rejects missing image evidence and forged parent ownership before spending model quota', async () => {
    await expect(
      submit(await exercise({ exercise_type: 'DESCRIBE_PICTURE' })),
    ).rejects.toMatchObject({ status: 400 });
    const row = await exercise();
    await expect(
      submit(row, 'Test text', {
        parent_submission_id: new Types.ObjectId().toString(),
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(quota.checkAndDeductQuota).not.toHaveBeenCalled();
  });
  it('uses only configured providers and records the actual fallback model', async () => {
    mode = 'fallback';
    const saved = await submit(await exercise());
    expect(saved.grading_model).toBe('groq (configured-groq)');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });
  it('reuses valid cache, isolates changed exercise revisions, and never reuses grades across provider configuration', async () => {
    const row = await exercise();
    const first = await submit(row);
    const second = await submit(row);
    expect(second.ai_evaluation.raw_score).toBe(first.raw_score);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(quota.checkAndDeductQuota.mock.calls[1][2]).toBe(0);
    await exercises.collection.updateOne(
      { _id: row._id },
      { $set: { revision: 1 } },
    );
    await submit(row);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    await settings.create({ key: 'PRIMARY_AI_PROVIDER', value: 'groq' });
    await submit(row);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
  it('keeps standards and rubric versions in separate summary groups and protects submission ownership', async () => {
    await submit(await exercise());
    await submit(await exercise({ grading_standard: 'TOEIC' }));
    const history = await service.getMySubmissions(user);
    expect(history.score_groups).toHaveLength(2);
    expect(
      history.score_groups.map((group) => group._id.max_score).sort(),
    ).toEqual([5, 100].sort());
    await expect(
      service.getSubmissionById(String(history.items[0]._id), other),
    ).rejects.toMatchObject({ status: 404 });
  });
});
