import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MistakeService } from './mistake.service';
import { UserMistakeSchema } from '../schemas/user-mistake.schema';
import { SpacedRepetitionScheduleSchema } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeItemSchema } from '../../core/schemas/practice-item.schema';

jest.setTimeout(120000);
describe('Mistake skill classification and legacy course snapshots', () => {
  let mongo: MongoMemoryReplSet, db: Connection, mistakes: any, schedules: any, questions: any, service: MistakeService;
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    mistakes = db.model('UserMistake', UserMistakeSchema);
    schedules = db.model('SpacedRepetitionSchedule', SpacedRepetitionScheduleSchema);
    questions = db.model('PracticeItem', PracticeItemSchema);
    await Promise.all([mistakes.init(), schedules.init(), questions.init()]);
    service = new MistakeService(mistakes, schedules, questions, {} as any, {} as any,
      { updateProfileFromMistake: jest.fn() } as any, {} as any);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([mistakes, schedules, questions].map(m => m.collection.deleteMany({}))); });
  const row = (text: string, extra: any = {}) => ({
    user_id: 'owner', question_id: String(new Types.ObjectId()), source_type: 'COURSE_CHAPTER_TEST',
    question_text: text, options: [], user_answer: 'B', correct_answer: 'A',
    classification_snapshot: { domain: 'GRAMMAR', context_path: [] }, topic_name_vi: text,
    status: 'NEED_PRACTICE', next_due_at: new Date(Date.now() - 1000), created_at: new Date(), isDeleted: false, ...extra,
  });
  it('keeps one listening review and one schedule when the same passage is missed again', async () => {
    const data = { user_id: 'owner', question_id: 'listening:3:passage', source_type: 'PRACTICE_SESSION', question_text: 'Conversation', user_answer: '["B"]', correct_answer: '["A"]', classification_snapshot: { domain: 'LISTENING' }, question_data: { listening_review: { part: 3, questions: [] } } };
    await service.createMistake(data);
    await service.createMistake(data);
    const all = await mistakes.find({ user_id: 'owner' }).lean();
    expect(all).toHaveLength(1);
    expect(all[0].srs_schedule_id).toBeTruthy();
    expect(await schedules.countDocuments({ user_id: 'owner', content_id: data.question_id })).toBe(1);
    const schedule = await schedules.findById(all[0].srs_schedule_id).lean();
    expect(schedule.mistake_id).toBe(String(all[0]._id));
  });
  it('excludes mislabeled course listening/reading from grammar and keeps counts, topics and pages consistent', async () => {
    const legacy = row('[Part 2] Listen and select the best response.');
    await mistakes.collection.insertMany([
      row('She ___ home.'), legacy, row('[Part 7] Read the email.'),
      row('[📖 PHẦN II: ĐỀ THI ĐỌC - READING EXAM] Câu 1', { source_type: 'COURSE_FINAL_TEST' }),
      row('Another listening question', { classification_snapshot: { domain: 'LISTENING' } }),
      row('[Part 1] Other user', { user_id: 'other' }), row('[Part 1] Deleted', { isDeleted: true }),
    ]);
    const grammar = await service.getMyMistakes('owner', { domain: 'GRAMMAR' });
    expect(grammar.items.map(x => x.question_text)).toEqual(['She ___ home.']);
    expect(grammar.summary).toMatchObject({ total_all: 1, total_due_today: 1, total_need_practice: 1 });
    expect(grammar.topic_groups).toHaveLength(1);
    expect((await service.getUserMistakes('owner', { domain: 'GRAMMAR' })).pagination.total).toBe(1);
    const byDomain = await service.getMistakesByDomain('owner', 'LISTENING');
    expect(byDomain).toHaveLength(2);
    expect(byDomain.every(item => item.classification_snapshot.domain === 'LISTENING')).toBe(true);
    const listening = await service.getMyMistakes('owner', { domain: 'LISTENING', limit: 1 });
    expect(listening.pagination).toMatchObject({ total: 2, total_pages: 2 });
    expect(listening.summary.total_due_today).toBe(2);
    const second = await service.getMyMistakes('owner', { domain: 'LISTENING', limit: 1, page: 2 });
    expect(second.items[0]._id.toString()).not.toBe(listening.items[0]._id.toString());
    expect((await service.getMyMistakes('owner', { domain: 'READING' })).pagination.total).toBe(2);
    const all = await service.getMyMistakes('owner', {});
    expect(all.items.find(x => x.question_id === legacy.question_id).classification_snapshot.domain).toBe('LISTENING');
    expect((await mistakes.findOne({ question_id: legacy.question_id })).classification_snapshot.domain).toBe('GRAMMAR');
  });
  it('does not infer a skill from ordinary prose or relabel standalone grammar questions', async () => {
    await mistakes.collection.insertMany([
      row('Please listen to the grammar explanation.'),
      row('[Part 2] Grammar lesson reference', { source_type: 'PRACTICE_SESSION' }),
    ]);
    expect((await service.getMyMistakes('owner', { domain: 'GRAMMAR' })).items).toHaveLength(2);
    expect((await service.getMyMistakes('owner', { domain: 'LISTENING' })).items).toHaveLength(0);
  });
  it('stores course section skills in SRS mistakes and sends the same skills to profile recommendations', async () => {
    const profileUpdate = (service as any).profileService.updateProfileFromMistake as jest.Mock;
    profileUpdate.mockClear();
    await service.recordBatchMistakes('owner', [
      row('[🎧 ĐỀ KIỂM TRA NGHE - LISTENING] Câu 1', { domain: 'LISTENING' }),
      row('[📖 ĐỀ KIỂM TRA ĐỌC - READING] Câu 2', { domain: 'READING' }),
    ]);
    expect((await service.getMyMistakes('owner', { domain: 'LISTENING' })).pagination.total).toBe(1);
    expect((await service.getMyMistakes('owner', { domain: 'READING' })).pagination.total).toBe(1);
    expect(profileUpdate.mock.calls.map(call => call[1].classification_snapshot.domain)).toEqual(['LISTENING', 'READING']);
    expect(await schedules.countDocuments({ user_id: 'owner' })).toBe(2);
  });
  it('fixes recurring legacy snapshots, trusts referenced practice data and leaves unknown questions unclassified', async () => {
    const old = row('[Part 1] What is the person doing?');
    await mistakes.collection.insertOne(old);
    await service.recordBatchMistakes('owner', [old]);
    expect((await mistakes.findOne({ question_id: old.question_id })).classification_snapshot.domain).toBe('LISTENING');
    const id = new Types.ObjectId();
    await questions.collection.insertOne({ _id: id, domain: 'LISTENING', isDeleted: false });
    await service.recordBatchMistakes('owner', [row('Canonical question', { question_id: String(id), domain: 'GRAMMAR' })]);
    expect((await mistakes.findOne({ question_id: String(id) })).classification_snapshot.domain).toBe('LISTENING');
    const unknown = row('No skill metadata');
    await service.recordBatchMistakes('owner', [unknown]);
    expect((await mistakes.findOne({ question_id: unknown.question_id })).classification_snapshot.domain).toBe('GENERAL');
    expect(await mistakes.countDocuments({ question_id: old.question_id })).toBe(1);
  });
});
