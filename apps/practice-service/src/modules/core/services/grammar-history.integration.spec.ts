import { Connection, createConnection, Schema, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { GrammarPracticeService } from './grammar-practice.service';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { IS_PUBLIC_KEY } from '@libs/common/src/decorators/customize.decorator';

jest.setTimeout(120000);

describe('Grammar session history filters', () => {
  let mongo: MongoMemoryServer;
  let db: Connection;
  let service: GrammarPracticeService;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    const model = db.model('HistorySession', new Schema({}, { strict: false, collection: 'practice_sessions' }));
    service = Object.assign(Object.create(GrammarPracticeService.prototype), {
      sessionModel: model,
      grammarModel: db.model('HistoryGrammar', new Schema({}, { strict: false, collection: 'grammar_knowledge' })),
      practiceItemModel: db.model('HistoryPracticeItem', new Schema({}, { strict: false, collection: 'practice_items' })),
      profileModel: db.model('HistoryProfile', new Schema({}, { strict: false, collection: 'user_practice_profiles' })),
    });
    await db.collection('user_practice_profiles').insertOne({ user_id: 'learner', skills: { grammar: { by_level: {
      A1: { total: 28, correct: 17 }, A2: { total: 10, correct: 0 },
    } } } });
    const row = (day: number, extra = {}) => ({
      _id: new Types.ObjectId(), user_id: 'learner', domain: 'GRAMMAR', status: 'COMPLETED',
      cefr_level: 'A1', grammar_snapshot: { topic_name_vi: 'Hiện tại đơn', topic_name_en: 'Present simple' },
      total_questions: 10, correct_answers: 8, score_percent: 80, time_spent_seconds: 125,
      completed_at: new Date(Date.UTC(2026, 10, day)), updated_at: new Date(Date.UTC(2026, 10, day)),
      ...extra,
    });
    await db.collection('practice_sessions').insertMany([
      row(1), row(2, { correct_answers: 0, score_percent: 0 }), row(3, { cefr_level: 'B1' }),
      row(4, { status: 'IN_PROGRESS' }), row(5, { status: 'ABANDONED' }),
      row(6, { user_id: 'another-learner' }), row(7, { isDeleted: true }), row(8, { domain: 'LISTENING' }),
    ]);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });

  it('counts and paginates completed owned sessions with saved score and timing', async () => {
    const first = await service.getGrammarSessions('learner', 2, 1, 'COMPLETED');
    expect(first).toMatchObject({ total: 3, page: 1, limit: 2 });
    expect(first.items).toHaveLength(2);
    expect(first.items[0]).toMatchObject({ cefr_level: 'B1', topic_name_vi: 'Hiện tại đơn', correct_count: 8, total_time_seconds: 125 });
    expect(first.items[1]).toMatchObject({ score_percent: 0, correct_count: 0 });
    expect((await service.getGrammarSessions('learner', 2, 2, 'COMPLETED')).items).toHaveLength(1);
  });

  it('applies level and status before counting and keeps unfinished sessions separate', async () => {
    expect(await service.getGrammarSessions('learner', 20, 1, 'COMPLETED', 'A1')).toMatchObject({ total: 2 });
    expect(await service.getGrammarSessions('learner', 5, 1, 'IN_PROGRESS')).toMatchObject({ total: 1, items: [{ status: 'IN_PROGRESS' }] });
    expect(await service.getGrammarSessions('learner', 20, 1, 'ABANDONED')).toMatchObject({ total: 1 });
    expect(await service.getGrammarSessions('learner', 20, 1, 'COMPLETED', 'C2')).toMatchObject({ total: 0, items: [] });
  });

  it('preserves the unfiltered endpoint while excluding deleted, foreign and other-domain rows', async () => {
    expect(await service.getGrammarSessions('learner')).toMatchObject({ total: 5 });
    expect(await service.getGrammarSessions('unknown')).toMatchObject({ total: 0, items: [] });
  });

  it('rejects unauthenticated requests and unsupported filters', async () => {
    await expect(service.getGrammarSessions()).rejects.toThrow('Hãy đăng nhập');
    await expect(service.getGrammarSessions('learner', 20, 1, 'invalid')).rejects.toThrow('Trạng thái phiên không hợp lệ');
    await expect(service.getGrammarSessions('learner', 20, 1, 'COMPLETED', 'invalid')).rejects.toThrow('Cấp độ ngữ pháp không hợp lệ');
  });

  it('distinguishes measured accuracy, a measured zero, and no submitted answers', async () => {
    const levels = await service.getGrammarLevels('learner');
    expect(levels.find(row => row.level === 'A1')).toMatchObject({ accuracy_rate: 61, total_attempts: 28, total_correct: 17 });
    expect(levels.find(row => row.level === 'A2')).toMatchObject({ accuracy_rate: 0, total_attempts: 10, total_correct: 0 });
    expect(levels.find(row => row.level === 'B1')).toMatchObject({ accuracy_rate: 0, total_attempts: 0, total_correct: 0 });
  });

  it('requires authentication for personal progress and ignores client-supplied owner IDs', async () => {
    const prototype = PracticeGatewayController.prototype;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, prototype.getMyGrammarLevels)).not.toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, prototype.getMyGrammarTopics)).not.toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, prototype.getGrammarLevels)).toBe(true);
    const forwardRequest = jest.fn().mockResolvedValue({});
    const gateway = new PracticeGatewayController({ forwardRequest } as any);
    const user = { user_id: 'learner' } as any;
    await gateway.getMyGrammarLevels(user, {});
    await gateway.getMyGrammarTopics({ userId: 'another-learner', level: 'A1' }, user, {});
    for (const call of forwardRequest.mock.calls) {
      expect(new URL(call[2], 'http://internal').searchParams.get('userId')).toBe('learner');
    }
  });
});
