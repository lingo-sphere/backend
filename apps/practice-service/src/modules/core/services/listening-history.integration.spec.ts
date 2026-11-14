import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ListeningProgressService } from './listening-progress.service';
import { ListeningProgressController } from '../listening-progress.controller';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';

jest.setTimeout(120000);

describe('Listening history across Parts 1–4 and dictation', () => {
  let mongo: MongoMemoryServer;
  let db: Connection;
  let service: ListeningProgressService;
  const first = new Types.ObjectId(), third = new Types.ObjectId(), dictation = new Types.ObjectId(), legacy = new Types.ObjectId();
  const saved = { score_percent: 75, correct_count: 3, total_questions: 4, total_time_seconds: 65, details: [{ question_index: 0, user_answer: 'A', correct_answer: 'B', is_correct: false }] };
  const part = (id: Types.ObjectId, number: number, day: number, extra = {}) => ({
    _id: id, user_id: 'learner', domain: 'LISTENING',
    exercise_type: number === 1 ? 'PICTURE_DESCRIPTION' : 'SHORT_CONVERSATION',
    status: 'COMPLETED', completed_at: new Date(Date.UTC(2026, 10, day)),
    metadata: { toeic_part: number, ...(number === 1 ? { part1_result: saved } : { listening_result: saved }) },
    ...extra,
  });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    service = new ListeningProgressService(db);
    await db.collection('practice_sessions').insertMany([
      part(first, 1, 1), part(third, 3, 3),
      part(legacy, 1, 2, { metadata: { toeic_part: 1 }, correct_answers: 0, total_questions: 4, score_percent: 0 }),
      part(new Types.ObjectId(), 1, 10, { user_id: 'someone-else' }),
      part(new Types.ObjectId(), 1, 11, { isDeleted: true }),
      part(new Types.ObjectId(), 1, 12, { status: 'IN_PROGRESS' }),
    ]);
    await db.collection('dictation_attempts').insertMany([
      { _id: dictation, user_id: 'learner', status: 'COMPLETED', completed_at: new Date(Date.UTC(2026, 10, 4)), practice_state: { result: { ...saved, title: 'Airport dictation', total_blanks: 4, segment_results: [] } } },
      { user_id: 'someone-else', status: 'COMPLETED', completed_at: new Date(), practice_state: { result: saved } },
      { user_id: 'learner', status: 'IN_PROGRESS', practice_state: { result: saved } },
      { user_id: 'learner', status: 'COMPLETED', isDeleted: true, practice_state: { result: saved } },
    ]);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });

  it('paginates a single newest-first timeline without exposing other learners or deleted/unfinished sessions', async () => {
    const page = await service.history('learner', 1, 2);
    expect(page).toMatchObject({ total: 4, page: 1, limit: 2, total_pages: 2 });
    expect(page.items.map(row => row.session_id)).toEqual([`dict_${dictation}`, String(third)]);
    expect(page.items[0]).toMatchObject({ kind: 'dictation', title: 'Airport dictation', score_percent: 75, correct_count: 3, total: 4, result_available: true });
    expect(page.items[0]).not.toHaveProperty('saved_result');
    const next = await service.history('learner', 2, 2);
    expect(next.items.map(row => row.session_id)).toEqual([String(legacy), String(first)]);
    expect(next.items[0]).toMatchObject({ score_percent: 0, correct_count: 0, result_available: false });
  });

  it('filters by kind before counting and paginating', async () => {
    expect(await service.history('learner', 1, 20, 'dictation')).toMatchObject({ total: 1, items: [{ kind: 'dictation' }] });
    expect(await service.history('learner', 1, 20, 'part1')).toMatchObject({ total: 2 });
    expect(await service.history('learner', 1, 20, 'part2')).toMatchObject({ total: 0, items: [] });
  });

  it('reviews the saved owned result without loading the current exercise or changing the session', async () => {
    expect(await service.get('part1', String(first), 'learner')).toMatchObject({ status: 'COMPLETED', result: saved });
    await expect(service.get('part1', String(first), 'someone-else')).rejects.toThrow('Không tìm thấy phiên luyện tập');
    expect((await db.collection('practice_sessions').findOne({ _id: first })).status).toBe('COMPLETED');
  });

  it('validates pagination and kind and forwards only the authenticated owner at the gateway', async () => {
    const controller = new ListeningProgressController(service);
    await expect(controller.history('learner', '1.5', '20')).rejects.toThrow('Phân trang không hợp lệ');
    await expect(service.history('learner', 1, 100)).rejects.toThrow('Phân trang không hợp lệ');
    await expect(service.history('learner', 1, 20, 'grammar')).rejects.toThrow('Nhóm Listening không hợp lệ');
    await expect(service.history(undefined)).rejects.toThrow('Không tìm thấy người học');
    const forwardRequest = jest.fn().mockResolvedValue({});
    const gateway = new PracticeGatewayController({ forwardRequest } as any);
    await gateway.listeningHistory({ userId: 'someone-else', page: '2', limit: '20', kind: 'part1' }, { user_id: 'learner' } as any, {});
    const url = new URL(forwardRequest.mock.calls[0][2], 'http://internal');
    expect(url.searchParams.get('userId')).toBe('learner');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('kind')).toBe('part1');
  });
});
