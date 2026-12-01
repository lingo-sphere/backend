import 'reflect-metadata';
import { createConnection, Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { DashboardDiagnosisService } from './dashboard-diagnosis.service';
import { UserWeaknessService } from './user-weakness.service';
import { UserWeaknessSchema } from '../schemas/user-weakness.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import {
  inspectWeaknessHistory,
  repairWeaknessHistory,
} from './weakness-history-repair';

describe('dashboard diagnosis workflow', () => {
  let mongo: MongoMemoryServer,
    db: Connection,
    weakModel: any,
    service: DashboardDiagnosisService,
    discovery: any;
  const user = 'fixture-user';
  const quota = { remaining: 3, used: 0, reserved: 0, limit: 3, plan: 'FREE' };
  const generationCalls = () => discovery.callService.mock.calls.filter(c => c[2]?.method === 'POST');
  const weakness = (extra = {}) => ({
    weakness_type: 'grammar',
    target_id: 'articles',
    topic_name: 'Articles',
    total_attempts: 5,
    total_mistakes: 3,
    accuracy_rate: 40,
    history_version: 2,
    stats_version: 2,
    last_5_attempts: [true, true, false, false, false],
    ...extra,
  });
  const answer = (payload: any) => ({
    headline: 'Nên đối chiếu các mẫu câu đã làm với phần giải thích.',
    diagnosed_weaknesses: payload.weaknesses.map((t) => ({
      topic_id: t.topic_id,
      skill: t.skill,
      root_cause: 'Có thể cần ôn lại quy tắc; cần thêm bài để kiểm tra.',
      exam_trap: 'Đọc kỹ ngữ cảnh câu hỏi.',
      context_hint: 'Dựa trên câu hỏi đã cung cấp.',
      next_morning_step: 'Làm lại câu và giải thích lựa chọn.',
      evidence_ids: [t.sample_mistakes[0].id],
    })),
    next_morning_plan: [
      {
        duration: '5 phút',
        title: 'Ôn tập',
        action_text: 'Mở câu sai',
        action_url: '/practice/mistakes',
      },
    ],
  });
  const mistake = (extra = {}) => ({
    user_id: user,
    source_type: 'PRACTICE_SESSION',
    isDeleted: false,
    status: 'NEED_PRACTICE',
    updated_at: new Date(),
    question_text: 'It is __ apple.',
    user_answer: 'a',
    correct_answer: 'an',
    classification_snapshot: {
      domain: 'GRAMMAR',
      grammar_knowledge_id: 'articles',
    },
    ...extra,
  });
  const insight = async (rows: any[], diagnosis: any = service) => {
    const profile: any = Object.create(UserPracticeProfileService.prototype);
    profile.logger = { warn: jest.fn() };
    profile.dashboardDiagnosis = diagnosis;
    return profile.generateDiagnosticInsights(user, rows, 0);
  };
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    weakModel = db.model('UserWeakness', UserWeaknessSchema);
    await weakModel.init();
  }, 60000);
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(
      [
        'user_weaknesses',
        'user_mistakes',
        'dashboard_diagnosis_jobs',
        'practice_attempts',
        'dashboard_weakness_history_repairs',
      ].map((name) => db.collection(name).deleteMany({})),
    );
    discovery = {
      callService: jest.fn(async (_svc, url, options) => url.includes('/practice-analysis/quota/') ? quota : answer(options.body)),
    };
    service = new DashboardDiagnosisService({ db } as any, discovery);
  });

  it('records wrong answers as false, then counts correct reviews and recovery', async () => {
    const ws = new UserWeaknessService(weakModel);
    for (let i = 0; i < 3; i++)
      await ws.track({
        userId: user,
        weaknessType: 'grammar',
        targetId: 'articles',
        isCorrect: false,
      });
    let row = await weakModel.findOne().lean();
    expect(row.last_5_attempts).toEqual([false, false, false]);
    expect(
      (await insight([row])).enrichedWeaknesses[0].recovery_status.status,
    ).toBe('RECURRENT');
    for (let i = 0; i < 3; i++)
      await ws.updateTrend(user, 'grammar', 'articles', true);
    row = await weakModel.findOne().lean();
    expect(row.total_attempts).toBe(6);
    expect(row.total_mistakes).toBe(3);
    expect(row.accuracy_rate).toBe(50);
    expect(row.trend).toBe('IMPROVING');
    expect(
      (await insight([row])).enrichedWeaknesses[0].recovery_status.status,
    ).toBe('RECOVERING');
  });
  it('does not interpret or invert ambiguous legacy history', async () => {
    await db
      .collection('user_weaknesses')
      .insertOne({
        ...weakness(),
        history_version: 1,
        user_id: user,
        last_5_attempts: [true, true, true],
      });
    const old = await weakModel.findOne().lean();
    expect(
      (await insight([old])).enrichedWeaknesses[0].recovery_status.status,
    ).toBe('NEW');
    await new UserWeaknessService(weakModel).track({
      userId: user,
      weaknessType: 'grammar',
      targetId: 'articles',
      isCorrect: false,
    });
    expect((await weakModel.findOne().lean()).last_5_attempts).toEqual([false]);
  });
  it('atomically keeps concurrent attempt counters and the last five results', async () => {
    await new UserWeaknessService(weakModel).track({
      userId: user,
      weaknessType: 'grammar',
      targetId: 'articles',
      isCorrect: false,
    });
    await Promise.all(
      Array.from({ length: 15 }, () =>
        new UserWeaknessService(weakModel).track({
          userId: user,
          weaknessType: 'grammar',
          targetId: 'articles',
          isCorrect: true,
        }),
      ),
    );
    const row = await weakModel.findOne().lean();
    expect(row.total_attempts).toBe(16);
    expect(row.total_mistakes).toBe(1);
    expect(row.last_5_attempts).toEqual([true, true, true, true, true]);
    expect(row.trend).toBe('STABLE');
  });
  it('does not lose attempts when the first requests create the same topic concurrently', async () => {
    const ws = new UserWeaknessService(weakModel);
    await Promise.all(
      Array.from({ length: 10 }, () =>
        ws.track({
          userId: user,
          weaknessType: 'grammar',
          targetId: 'articles',
          isCorrect: false,
        }),
      ),
    );
    expect(await weakModel.countDocuments()).toBe(1);
    expect((await weakModel.findOne().lean()).total_attempts).toBe(10);
  });
  it('marks cross-skill contexts as mixed instead of diagnosing them as one skill', async () => {
    const ws = new UserWeaknessService(weakModel);
    await ws.track({
      userId: user,
      weaknessType: 'context',
      targetId: 'office',
      isCorrect: false,
      domain: 'listening',
    });
    await ws.updateTrend(user, 'context', 'office', true, 'grammar');
    const row = await weakModel.findOne().lean();
    expect(row.domain).toBe('mixed');
    expect(await service.evidence(user, row)).toBeNull();
  });
  it('does not call one wrong answer critical, and reports the real critical count', async () => {
    const d = await insight([
      weakness({
        total_attempts: 1,
        total_mistakes: 1,
        accuracy_rate: 0,
        last_5_attempts: [false],
      }),
    ]);
    expect(d.enrichedWeaknesses[0].severity_level).toBe('MODERATE');
    expect(d.aiDailySummary.total_critical_count).toBe(0);
    expect(
      (await insight([weakness()])).aiDailySummary.total_critical_count,
    ).toBe(1);
  });
  it('does not call lack of data good control', async () => {
    const d = await insight([]);
    expect(d.aiDailySummary.diagnosis_status).toBe('INSUFFICIENT_EVIDENCE');
    expect(d.aiDailySummary.status_badge).not.toContain('Kiểm soát tốt');
    expect(generationCalls()).toHaveLength(0);
  });
  it('selects only the user, exact topic and domain; excludes deleted/mastered rows', async () => {
    const expected = await db.collection('user_mistakes').insertOne(mistake());
    await db
      .collection('user_mistakes')
      .insertMany([
        mistake({
          classification_snapshot: {
            domain: 'GRAMMAR',
            grammar_knowledge_id: 'tenses',
          },
        }),
        mistake({ isDeleted: true }),
        mistake({ status: 'MASTERED' }),
        mistake({ user_id: 'another-user' }),
        mistake({
          classification_snapshot: {
            domain: 'READING',
            grammar_knowledge_id: 'articles',
          },
        }),
      ]);
    const t = await service.evidence(user, weakness());
    expect(t.sample_mistakes.map((m) => m.id)).toEqual([
      String(expected.insertedId),
    ]);
  });
  it('never sends context as a skill or diagnoses reading without passage context', async () => {
    await db
      .collection('user_mistakes')
      .insertOne(
        mistake({
          classification_snapshot: { domain: 'READING', context_id: 'work' },
        }),
      );
    const w = weakness({ weakness_type: 'context', target_id: 'work' });
    expect(await service.evidence(user, w)).toBeNull();
    await db
      .collection('user_mistakes')
      .updateOne(
        {},
        { $set: { question_data: { passage: 'Original passage text' } } },
      );
    const t = await service.evidence(user, w);
    expect(t.skill).toBe('reading');
    expect(t.sample_mistakes[0].context).toContain('Original passage text');
  });
  it('does not treat a correct review answer as a fresh wrong answer', async () => {
    await db
      .collection('user_mistakes')
      .insertOne(mistake({ user_answer: 'an' }));
    expect(await service.evidence(user, weakness())).toBeNull();
  });
  it('withholds diagnosis when legacy counters have not been verified', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    expect(
      await service.evidence(user, weakness({ stats_version: undefined })),
    ).toBeNull();
    const d = await insight([weakness({ stats_version: undefined })]);
    expect(d.enrichedWeaknesses[0].statistics_verified).toBe(false);
    expect(d.aiDailySummary.total_critical_count).toBe(0);
  });
  it('repairs legacy data from recorded attempts with a backup and compare-and-set', async () => {
    const old = {
      ...weakness(),
      history_version: 1,
      stats_version: 1,
      total_attempts: 3,
      total_mistakes: 3,
      user_id: user,
      updated_at: new Date(),
    };
    const inserted = await db.collection('user_weaknesses').insertOne(old);
    const row = { ...old, _id: inserted.insertedId };
    await db.collection('practice_attempts').insertMany(
      [false, false, false, true, true, true].map((correct, i) => ({
        user_id: user,
        isDeleted: false,
        domain: 'GRAMMAR',
        is_correct: correct,
        classification_snapshot: { grammar_knowledge_id: 'articles' },
        created_at: new Date(1000 * i),
      })),
    );
    const proposal = await inspectWeaknessHistory(db, row);
    expect(proposal.patch.last_5_attempts).toEqual([
      false,
      false,
      true,
      true,
      true,
    ]);
    expect(proposal.patch.total_attempts).toBe(6);
    expect(proposal.patch.accuracy_rate).toBe(50);
    expect(await repairWeaknessHistory(db, row, proposal.patch)).toBe(true);
    expect(
      await db
        .collection('dashboard_weakness_history_repairs')
        .countDocuments(),
    ).toBe(1);
    expect(await repairWeaknessHistory(db, row, proposal.patch)).toBe(false);
  });
  it('skips incomplete attempts and SRS histories whose order cannot be reconstructed', async () => {
    const row = {
      ...weakness(),
      user_id: user,
      history_version: 1,
      stats_version: 1,
    };
    expect((await inspectWeaknessHistory(db, row)).patch).toBeNull();
    await db
      .collection('user_mistakes')
      .insertOne(mistake({ last_reviewed_at: new Date() }));
    expect((await inspectWeaknessHistory(db, row)).reason).toBe(
      'REVIEW_HISTORY_NOT_RECORDED',
    );
  });
  it('deduplicates concurrent requests durably and keeps AI out of dashboard response', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    const output = await Promise.all([
      service.readOrQueue(user, [weakness()], 0),
      service.readOrQueue(user, [weakness()], 0),
    ]);
    expect(output.map((o) => o.status)).toEqual(['PENDING', 'PENDING']);
    expect(generationCalls()).toHaveLength(0);
    expect(
      await db.collection('dashboard_diagnosis_jobs').countDocuments(),
    ).toBe(1);
    await service.drain();
    expect(generationCalls()).toHaveLength(1);
    const ready = await service.readOrQueue(user, [weakness()], 0);
    expect(ready.status).toBe('COMPLETED');
    expect(ready.source).toBe('AI');
    expect(ready.result.diagnosed_weaknesses[0].evidence_ids).toHaveLength(1);
  });
  it('reuses minor counter changes and withholds advice when the actual evidence changes', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user, [weakness()], 0);
    await service.drain();
    const current = await service.readOrQueue(
      user,
      [weakness({ total_attempts: 6 })],
      0,
    );
    expect(current.status).toBe('COMPLETED');
    expect(current.stale).toBe(true);
    await db
      .collection('user_mistakes')
      .updateOne({}, { $set: { user_answer: 'the' } });
    await service.readOrQueue(user, [weakness()], 0);
    expect(
      await db.collection('dashboard_diagnosis_jobs').countDocuments(),
    ).toBe(1);
  });
  it('rejects empty/error payloads and applies cooldown instead of caching success', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    discovery.callService.mockImplementation(async (_svc, url) => url.includes('/practice-analysis/quota/') ? quota : { diagnosed_weaknesses: [], error: 'provider unavailable' });
    await service.readOrQueue(user, [weakness()], 0);
    await service.drain();
    expect((await service.readOrQueue(user, [weakness()], 0)).status).toBe(
      'DEFERRED',
    );
    await service.drain();
    expect(generationCalls()).toHaveLength(1);
    expect(
      (await db.collection('dashboard_diagnosis_jobs').findOne({})).result,
    ).toBeUndefined();
  });
  it('recovers a lease after worker restart and stops exhausted jobs waiting forever', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user, [weakness()], 0);
    await db
      .collection('dashboard_diagnosis_jobs')
      .updateOne(
        {},
        {
          $set: {
            status: 'PROCESSING',
            attempts: 1,
            lease_until: new Date(0),
            owner: 'dead-worker',
          },
        },
      );
    await service.drain();
    expect((await service.readOrQueue(user, [weakness()], 0)).status).toBe(
      'COMPLETED',
    );
    await db
      .collection('dashboard_diagnosis_jobs')
      .updateOne(
        {},
        {
          $set: { status: 'PROCESSING', attempts: 3, lease_until: new Date(0) }, $unset: { result: '' },
        },
      );
    await service.drain();
    expect((await service.readOrQueue(user, [weakness()], 0)).status).toBe(
      'UNAVAILABLE',
    );
  });
  it('fences a late worker after another worker acquires its expired lease', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user, [weakness()], 0);
    let resolveFirst: (value: any) => void;
    let started: () => void;
    const entered = new Promise<void>((r) => {
      started = r;
    });
    discovery.callService.mockImplementationOnce(() => {
      started();
      return new Promise((r) => {
        resolveFirst = r;
      });
    });
    const first = service.drain();
    await entered;
    await db
      .collection('dashboard_diagnosis_jobs')
      .updateOne({}, { $set: { lease_until: new Date(0) } });
    const second = new DashboardDiagnosisService({ db } as any, discovery);
    await second.drain();
    resolveFirst({ error: 'late failure' });
    await first;
    expect((await service.readOrQueue(user, [weakness()], 0)).status).toBe(
      'COMPLETED',
    );
  });
  it('reuses unchanged results after thirty minutes without another model call', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user,[weakness()],0); await service.drain();
    await db.collection('dashboard_diagnosis_jobs').updateOne({},{$set:{completed_at:new Date(Date.now()-3600000)}});
    expect((await service.readOrQueue(user,[weakness()],0)).status).toBe('COMPLETED');
    await service.drain(); expect(generationCalls()).toHaveLength(1);
  });
  it('coalesces new observations into one pending job and runs only the latest input', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    for (const count of [5,6,7,8]) await service.readOrQueue(user,[weakness({total_attempts:count})],0);
    expect(await db.collection('dashboard_diagnosis_jobs').countDocuments()).toBe(1);
    await service.drain();
    expect(generationCalls()).toHaveLength(1);
    expect(generationCalls()[0][2].body.weaknesses[0].total_attempts).toBe(8);
  });
  it('does not schedule a model call with no daily quota, while retaining previous valid advice', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user,[weakness()],0); await service.drain();
    discovery.callService.mockImplementation(async (_svc,url,options) => url.includes('/practice-analysis/quota/') ? {...quota,remaining:0,used:3} : answer(options.body));
    const result = await service.readOrQueue(user,[weakness({total_attempts:20})],0);
    expect(result.status).toBe('LIMIT_REACHED'); expect(result.source).toBe('AI');
    await service.drain(); expect(generationCalls()).toHaveLength(1);
  });
  it('refreshes meaningful changes after the cooldown instead of refreshing each answer', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user,[weakness()],0); await service.drain();
    expect((await service.readOrQueue(user,[weakness({total_attempts:15})],0)).status).toBe('DEFERRED');
    await db.collection('dashboard_diagnosis_jobs').updateOne({},{$set:{next_attempt_at:new Date(0)}});
    await service.drain(); expect(generationCalls()).toHaveLength(2);
  });
  it('retries the same logical request after transport failure even if new input arrived', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user,[weakness()],0);
    discovery.callService.mockImplementationOnce(async () => {throw new Error('lost response');});
    await service.drain();
    const requestId = generationCalls()[0][2].body.request_id;
    await service.readOrQueue(user,[weakness({total_attempts:6})],0);
    await db.collection('dashboard_diagnosis_jobs').updateOne({},{$set:{next_attempt_at:new Date(0)}});
    await service.drain();
    expect(generationCalls()[1][2].body.request_id).toBe(requestId);
    expect(generationCalls()[1][2].body.weaknesses[0].total_attempts).toBe(5);
  });
  it('polls persisted status without consulting quota or generating another analysis', async () => {
    await db.collection('user_mistakes').insertOne(mistake());
    await service.readOrQueue(user,[weakness()],0);
    const calls = discovery.callService.mock.calls.length;
    expect(await service.status(user)).toEqual({status:'PENDING'});
    expect(await service.status(user)).toEqual({status:'PENDING'});
    expect(discovery.callService.mock.calls.length).toBe(calls);
  });
  it('matches exact legacy BSON references and lower-case domains without broadening the topic', async () => {
    const inserted = await db.collection('user_mistakes').insertOne(mistake());
    await db.collection('user_mistakes').updateOne({_id:inserted.insertedId},{$set:{classification_snapshot:{domain:'grammar',grammar_knowledge_id:inserted.insertedId}}});
    expect((await service.evidence(user,weakness({target_id:String(inserted.insertedId)}))).sample_mistakes).toHaveLength(1);
  });
});
