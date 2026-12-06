import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReadingSessionsService } from './reading-sessions.service';
import { ReadingAttemptSchema } from '../schemas/reading-attempt.schema';
import { ReadingHistoryQueryDto } from '../dto/reading-session.dto';

jest.setTimeout(120000);

describe('Reading lifecycle and Web API contracts', () => {
  let mongo: MongoMemoryReplSet;
  let db: Connection;
  let service: ReadingSessionsService;
  let attempts: any, passages: any, questions: any, explanations: any;
  const outbox = { createEvent: jest.fn() };
  const profiles = { updateReadingStats: jest.fn() };
  const mistakes = { createMistake: jest.fn() };
  const user = 'reading-owner';
  let passageId: string, questionId: string;

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await mongoose.createConnection(mongo.getUri()).asPromise();
    const schema = () => new mongoose.Schema({}, { strict: false });
    passages = db.model('ReadingTestPassage', schema(), 'reading_passages');
    questions = db.model('ReadingTestQuestion', schema(), 'practice_items');
    explanations = db.model('ReadingTestExplanation', schema(), 'reading_ai_explanations');
    attempts = db.model('ReadingTestAttempt', ReadingAttemptSchema, 'reading_attempts');
    service = new ReadingSessionsService(passages, questions, attempts, explanations, outbox as any, profiles as any, mistakes as any);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await Promise.all(['reading_sessions', 'reading_attempts', 'reading_passages', 'practice_items', 'reading_ai_explanations'].map(name => db.collection(name).deleteMany({})));
    jest.clearAllMocks();
    passageId = String(new Types.ObjectId()); questionId = String(new Types.ObjectId());
    await passages.collection.insertOne({ _id: new Types.ObjectId(passageId), title: 'Original title', title_vi: 'Bài đọc gốc', reading_type: 'PART_7', status: 'PUBLISHED', cefr_level: 'B1' });
    await questions.collection.insertOne({ _id: new Types.ObjectId(questionId), passage_id: passageId, domain: 'READING', status: 'PUBLISHED', question_number: 1, exercise_type: 'MAIN_IDEA', question_text_en: 'Choose', question_data: { options: [{ key: 'A', text: 'Right', is_correct: true }, { key: 'B', text: 'Wrong' }], correct_answer: 'A', explanation: 'Because A' } });
  });
  const start = () => service.start(user, { passage_id: passageId, time_mode: 'STANDARD', session_key: 'reading-test-key' });
  const payload = (id: string, revision = 0, answer = 'A') => ({ session_id: id, passage_id: passageId, expected_revision: revision, answers: [{ question_id: questionId, user_answer: answer, time_spent_seconds: 999999 }] });

  it('accepts old clients but creates untimed sessions and redacts answer keys', async () => {
    const row = await start();
    expect(row).toMatchObject({ time_mode: 'UNTIMED', deadline_at: null, time_limit_seconds: null });
    expect(JSON.stringify(row)).not.toContain('correct_answer');
    expect(JSON.stringify(row)).not.toContain('is_correct');
    const again = await service.start(user, { passage_id: passageId, time_mode: 'UNTIMED', session_key: 'reading-test-key' });
    expect(again.session_id).toBe(row.session_id);
    await expect(service.start(user, { passage_id: String(new Types.ObjectId()), time_mode: 'UNTIMED', session_key: 'reading-test-key' })).rejects.toThrow('Mã mở phiên đã dùng');
  });

  it('resumes an expired legacy session, saves and grades current answers without capping elapsed time', async () => {
    const row = await start();
    await db.collection('reading_sessions').updateOne({ _id: new Types.ObjectId(row.session_id) }, { $set: { time_mode: 'QUICK', time_limit_seconds: 30, deadline_at: new Date(Date.now() - 570000), started_at: new Date(Date.now() - 600000) } });
    expect(await service.get(user, row.session_id)).toMatchObject({ time_mode: 'UNTIMED', deadline_at: null });
    expect(await service.draft(user, row.session_id, { expected_revision: 0, answers: { [questionId]: 'B' } })).toEqual({ revision: 1 });
    await expect(service.submit(user, payload(row.session_id, 0))).rejects.toThrow('Bản nháp đã thay đổi');
    const result = await service.submit(user, payload(row.session_id, 1));
    expect(result.correct_count).toBe(1);
    expect(result.time_spent_seconds).toBeGreaterThanOrEqual(600);
    expect(result.time_spent_seconds).toBeLessThan(610);
    expect(result.submitted_after_deadline).toBe(false);
    expect(await service.submit(user, payload(row.session_id, 1, 'B'))).toEqual(result);
    expect(await attempts.countDocuments()).toBe(1);
    expect(profiles.updateReadingStats).toHaveBeenCalledTimes(1);
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    const review = await service.review(user, result.attempt_id);
    expect(review.passage.questions[0].question_data.correct_answer).toBe('A');
    expect((await service.get(user, row.session_id)).passage.questions[0].correct_answer).toBe('A');
    await expect(service.review('another-user', result.attempt_id)).rejects.toThrow('Không tìm thấy');
    await expect(service.get('another-user', row.session_id)).rejects.toThrow('Không tìm thấy');
    await expect(service.draft(user, row.session_id, { expected_revision: 1, answers: { [questionId]: 'B' } })).rejects.toThrow('phiên đã nộp');
  });

  it('returns stable history metadata and keeps legacy array responses', async () => {
    const row = await start();
    await service.submit(user, payload(row.session_id));
    await passages.updateOne({ _id: passageId }, { $set: { title: 'Edited title', reading_type: 'PART_6' } });
    const history = await service.history(user);
    expect(Array.isArray(history)).toBe(true);
    expect(history[0]).toMatchObject({ passage_title: 'Original title', passage_title_vi: 'Bài đọc gốc', reading_type: 'PART_7', cefr_level: 'B1' });
    expect(history[0].attempt_id).toBe(String(history[0]._id));
    expect(history[0].passage_snapshot).toBeUndefined();
    expect(await service.history('another-user')).toEqual([]);
  });

  it('filters and sorts before pagination, counts all matches and supports legacy attempts', async () => {
    const rows = Array.from({ length: 55 }, (_, i) => ({ user_id: user, passage_id: new Types.ObjectId(passageId), status: 'COMPLETED', score_percent: i, completed_at: new Date(1000 * i), ...(i ? { passage_snapshot: { title: 'Snapshot', reading_type: i % 2 ? 'PART_6' : 'PART_7' } } : {}) }));
    await attempts.collection.insertMany([...rows, { ...rows[1], user_id: 'someone-else' }, { ...rows[1], isDeleted: true }]);
    const result: any = await service.history(user, undefined, 5, 2, { paginated: 'true', reading_type: 'PART_7', sort: 'highest' });
    expect(result).toMatchObject({ total: 28, page: 2, limit: 5, total_pages: 6 });
    expect(result.items.map(item => item.score_percent)).toEqual([44, 42, 40, 38, 36]);
    const legacy: any = await service.history(user, passageId, 5, 1, { sort: 'lowest' });
    expect(legacy[0]).toMatchObject({ score_percent: 0, passage_title: 'Original title', reading_type: 'PART_7' });
    const empty: any = await service.history(user, undefined, 5, 99, { paginated: 'true' });
    expect(empty).toMatchObject({ items: [], total: 55, total_pages: 11 });
  });

  it('rejects malformed history queries instead of sending invalid values to MongoDB', async () => {
    const valid = plainToInstance(ReadingHistoryQueryDto, { page: '2', limit: '10', paginated: 'true', sort: 'highest', reading_type: 'PART_7' });
    expect(await validate(valid)).toHaveLength(0);
    for (const query of [{ page: '1.5' }, { limit: 'NaN' }, { limit: '51' }, { passage_id: 'bad' }, { sort: 'injected' }, { paginated: 'yes' }]) {
      expect((await validate(plainToInstance(ReadingHistoryQueryDto, query))).length).toBeGreaterThan(0);
    }
  });
});
