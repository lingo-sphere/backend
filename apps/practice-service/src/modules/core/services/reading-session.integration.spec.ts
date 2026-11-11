import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { ReadingSessionsService } from './reading-sessions.service';
import { ReadingExplanationService } from './reading-explanation.service';
import { ReadingExplanationConsumer } from './reading-explanation.consumer';
import { ReadingPracticeService } from './reading-practice.service';
import { ReadingPassageSchema } from '../schemas/reading-passage.schema';
import { ReadingAttemptSchema } from '../schemas/reading-attempt.schema';
import { PracticeItemSchema } from '../schemas/practice-item.schema';
import { ReadingAIExplanationSchema } from '../schemas/reading-ai-explanation.schema';
import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';
import { UserSkillDailySchema } from '../schemas/user-skill-daily.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserSkillDailyService } from './user-skill-daily.service';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';

jest.setTimeout(120000);
describe('Reading sessions, atomic grades and AI consumer', () => {
  it('keeps private Reading gateway routes authenticated and ignores a spoofed AI owner query', async () => {
    const forwardRequest = jest.fn(); const gateway = new PracticeGatewayController({ forwardRequest } as any);
    for (const name of ['startReadingSession', 'activeReadingSessions', 'getReadingSession', 'saveReadingDraft', 'reviewReadingAttempt', 'retryReadingExplanation', 'getReadingAttemptHistory', 'getReadingAIExplanation', 'getMyReadingAIExplanations']) {
      expect(Reflect.getMetadata('isPublic', PracticeGatewayController.prototype[name])).not.toBe(true);
    }
    await gateway.getReadingAIExplanation('a'.repeat(24), 'other-user', { user_id: 'learner' } as any, {});
    expect(forwardRequest.mock.calls[0][2]).toBe(`/practice/reading/ai-explanation/${'a'.repeat(24)}?userId=learner`);
  });
  let mongo: MongoMemoryReplSet, db: Connection, passages: any, questions: any, attempts: any, explanations: any, profiles: any, daily: any;
  let sessions: ReadingSessionsService, ai: ReadingExplanationService, reader: any;
  const ctx = new Types.ObjectId().toString(), root = new Types.ObjectId().toString();
  let failOutbox = false;
  const outbox = { createEvent: jest.fn(async (queue: string, type: string, payload: object, session?: any) => { await db.collection('test_outbox').insertOne({ queue, type, payload }, { session }); if (failOutbox) throw new Error('outbox unavailable'); }) };
  const post = jest.fn();
  const mistakes = { createMistake: jest.fn() };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); db = await createConnection(mongo.getUri()).asPromise();
    passages = db.model('ReadingPassage', ReadingPassageSchema); questions = db.model('PracticeItem', PracticeItemSchema); attempts = db.model('ReadingAttempt', ReadingAttemptSchema); explanations = db.model('ReadingAIExplanation', ReadingAIExplanationSchema); profiles = db.model('UserPracticeProfile', UserPracticeProfileSchema); daily = db.model('UserSkillDaily', UserSkillDailySchema);
    await Promise.all([passages.init(), questions.init(), attempts.init(), explanations.init(), profiles.init(), daily.init(), db.createCollection('test_outbox')]);
    const profileService: any = Object.create(UserPracticeProfileService.prototype); Object.assign(profileService, { profileModel: profiles, dailyService: new UserSkillDailyService(daily) });
    sessions = new ReadingSessionsService(passages, questions, attempts, explanations, outbox as any, profileService, mistakes as any);
    ai = new ReadingExplanationService(attempts, explanations, outbox as any, { axiosRef: { post } } as any, { getOrThrow: (name: string) => name === 'ai.host' ? 'localhost' : name === 'ai.port' ? 3010 : 'fixture-secret' } as any);
    reader = Object.create(ReadingPracticeService.prototype); Object.assign(reader, { passageModel: passages, questionModel: questions, sessionsService: sessions, explanationsService: ai, contextService: { getContextById: async (id: string) => ({ _id: id }), getContextByCode: async () => ({ _id: ctx }), getContextDescendantIds: async (id: string) => id === root ? [root, ctx] : [id] } });
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await Promise.all([passages.deleteMany({}), questions.deleteMany({}), attempts.deleteMany({}), explanations.deleteMany({}), profiles.deleteMany({}), daily.deleteMany({}), db.collection('reading_sessions').deleteMany({}), db.collection('test_outbox').deleteMany({})]);
    failOutbox = false; post.mockReset(); outbox.createEvent.mockClear(); mistakes.createMistake.mockClear();
  });
  async function fixture(count = 2) {
    const passage = await passages.create({ title: 'Snapshot passage', content: 'Paris is the answer from this original passage.', reading_type: 'PART_7', context_id: ctx, status: 'PUBLISHED' });
    const ids = Array.from({ length: count }, () => new Types.ObjectId());
    await questions.collection.insertMany(ids.map((_id, index) => ({ _id, domain: 'READING', passage_id: String(passage._id), status: 'PUBLISHED', isDeleted: false, question_number: index + 1, question_text_en: `Question ${index + 1}?`, exercise_type: 'MAIN_IDEA', question_data: { correct_answer: 'A', explanation_vi: 'Paris nằm trong đoạn văn.', options: [{ key: 'A', text: 'Paris', is_correct: true }, { key: 'B', text: 'Rome' }] } })));
    const session = await sessions.start('learner', { passage_id: String(passage._id), session_key: 'fixture-session-key', time_mode: 'QUICK' });
    return { id: String(passage._id), qid: String(ids[0]), ids, session, payload: { passage_id: String(passage._id), session_id: session.session_id, answers: [{ question_id: String(ids[0]), user_answer: 'A', time_spent_seconds: 999999 }] } };
  }
  it('freezes the question set, hides answer keys and uses the real question count', async () => {
    const data = await fixture(); expect(data.session.time_limit_seconds).toBe(60);
    expect(data.session.passage.questions[0].question_data).toEqual({ options: [{ key: 'A', text: 'Paris' }, { key: 'B', text: 'Rome' }] });
    const same = await sessions.start('learner', { passage_id: data.id, session_key: 'fixture-session-key', time_mode: 'QUICK' }); expect(same.session_id).toBe(data.session.session_id);
    await expect(sessions.get('other', same.session_id)).rejects.toMatchObject({ status: 404 });
    await questions.collection.updateMany({}, { $set: { 'question_data.correct_answer': 'B' } });
    expect((await sessions.submit('learner', data.payload)).score_percent).toBe(50);
  });
  it('saves drafts with revisions, recovers a lost acknowledgement, rejects foreign options and owners', async () => {
    const data = await fixture();
    const input = { expected_revision: 0, answers: { [data.qid]: 'A' } };
    expect((await sessions.draft('learner', data.session.session_id, input)).revision).toBe(1);
    expect((await sessions.draft('learner', data.session.session_id, input)).revision).toBe(1);
    await expect(sessions.draft('other', data.session.session_id, input)).rejects.toMatchObject({ status: 404 });
    await expect(sessions.draft('learner', data.session.session_id, { ...input, answers: { [data.qid]: 'Z' } })).rejects.toMatchObject({ status: 400 });
    await expect(sessions.draft('learner', data.session.session_id, { ...input, answers: { [data.qid]: 'B' } })).rejects.toMatchObject({ status: 409 });
    expect((await sessions.get('learner', data.session.session_id)).answers[data.qid]).toBe('A');
  });
  it('counts omitted answers as wrong and late submissions use only the saved draft and server duration', async () => {
    const data = await fixture(); await sessions.draft('learner', data.session.session_id, { expected_revision: 0, answers: { [data.qid]: 'A' } });
    await db.collection('reading_sessions').updateOne({ _id: new Types.ObjectId(data.session.session_id) }, { $set: { started_at: new Date(Date.now() - 70000), deadline_at: new Date(Date.now() - 10000) } });
    const result = await sessions.submit('learner', { ...data.payload, answers: [{ question_id: data.qid, user_answer: 'B', time_spent_seconds: 999999 }] });
    expect(result).toMatchObject({ score_percent: 50, correct_count: 1, wrong_count: 1, time_spent_seconds: 60, submitted_after_deadline: true }); expect(result.skill_breakdown[0].percent).toBe(50);
    expect((await daily.findOne()).questions_attempted).toBe(2); expect((await profiles.findOne()).skills.reading.total_correct).toBe(1);
    await expect(sessions.draft('learner', data.session.session_id, { expected_revision: 1, answers: {} })).rejects.toMatchObject({ status: 409 });
  });
  it('serializes concurrent submits and retries without duplicating attempts, stats, mistakes or rewards', async () => {
    const data = await fixture(); const results = await Promise.all([sessions.submit('learner', data.payload), sessions.submit('learner', data.payload)]);
    expect(results[0].attempt_id).toBe(results[1].attempt_id); expect(await attempts.countDocuments()).toBe(1);
    expect(await db.collection('test_outbox').countDocuments({ type: 'READING_COMPLETED' })).toBe(1);
    expect((await daily.findOne()).passages_completed).toBe(1); expect(mistakes.createMistake).toHaveBeenCalledTimes(1);
    expect((await sessions.submit('learner', data.payload)).attempt_id).toBe(results[0].attempt_id);
    const saved = await sessions.get('learner', data.session.session_id); expect(saved.status).toBe('SUBMITTED');
  });
  it('rolls back the attempt, all statistics and outbox together if event creation fails', async () => {
    const data = await fixture(); failOutbox = true;
    await expect(sessions.submit('learner', data.payload)).rejects.toThrow('outbox unavailable');
    expect(await attempts.countDocuments()).toBe(0); expect(await profiles.countDocuments()).toBe(0); expect(await daily.countDocuments()).toBe(0); expect(await db.collection('test_outbox').countDocuments()).toBe(0); expect((await sessions.get('learner', data.session.session_id)).status).toBe('OPEN');
    failOutbox = false; await sessions.submit('learner', data.payload); expect(await attempts.countDocuments()).toBe(1);
  });
  it('serves owned history/review and accepts both ObjectId and real context codes, including descendants', async () => {
    const data = await fixture(); const result = await sessions.submit('learner', data.payload);
    expect((await reader.getAllPassages({ context_id: root })).passages[0].question_count).toBe(2);
    expect((await reader.getAllPassages({ context_id: 'AIRPORT' })).passages).toHaveLength(1);
    expect((await sessions.history('learner')).length).toBe(1); expect(await sessions.history('other')).toHaveLength(0);
    await expect(sessions.review('other', result.attempt_id)).rejects.toMatchObject({ status: 404 });
    expect((await sessions.review('learner', result.attempt_id)).result.score_percent).toBe(50);
  });
  it('polling is read-only, only the owner can retry, and the registered consumer sends complete context once', async () => {
    const data = await fixture(); const result = await sessions.submit('learner', data.payload), jobsBefore = await db.collection('test_outbox').countDocuments();
    for (let i = 0; i < 4; i++) await ai.get('learner', result.attempt_id);
    expect(await db.collection('test_outbox').countDocuments()).toBe(jobsBefore); expect((await explanations.findOne()).retry_count).toBe(0);
    await expect(ai.get('other', result.attempt_id)).rejects.toMatchObject({ status: 404 }); await expect(ai.get('', result.attempt_id)).rejects.toMatchObject({ status: 404 }); await expect(ai.retry('other', result.attempt_id)).rejects.toMatchObject({ status: 404 });
    post.mockResolvedValue({ data: { summary: 'Missing one answer.', explanations: [{ question_number: 2, why_wrong: 'Không trả lời.', why_correct: 'Paris có trong đoạn.' }] } });
    let handle: (job: any) => Promise<void>; const consumer = new ReadingExplanationConsumer({ consume: async (queue: string, callback: any) => { expect(queue).toBe('ai_reading_explanation'); handle = callback; } } as any, ai);
    await consumer.onModuleInit(); const row = await explanations.findOne(); const job = { explanation_id: String(row._id), user_id: 'learner', attempt_id: result.attempt_id };
    await Promise.all([handle!(job), handle!(job)]); consumer.onApplicationShutdown();
    expect(post).toHaveBeenCalledTimes(1); const body = post.mock.calls[0][1]; expect(body.reading_context.content).toContain('Paris'); expect(body.wrong_questions[0].options).toEqual([{ key: 'A', text: 'Paris' }, { key: 'B', text: 'Rome' }]);
    expect((await ai.get('learner', result.attempt_id)).status).toBe('COMPLETED');
  });
  it('rejects empty AI results and counts actual processing attempts, with explicit retry capped at three', async () => {
    const data = await fixture(); const result = await sessions.submit('learner', data.payload); const row = await explanations.findOne(); const job = { explanation_id: String(row._id), user_id: 'learner', attempt_id: result.attempt_id };
    post.mockResolvedValue({ data: {} });
    for (let i = 1; i <= 3; i++) { await ai.process(job); expect((await ai.get('learner', result.attempt_id)).status).toBe('FAILED'); expect((await explanations.findOne()).retry_count).toBe(i); if (i < 3) await ai.retry('learner', result.attempt_id); }
    await expect(ai.retry('learner', result.attempt_id)).rejects.toMatchObject({ status: 400 }); await ai.process(job); expect(post).toHaveBeenCalledTimes(3);
  });
  it('allows explicit repair of a legacy empty completed result without making polling mutate it', async () => {
    const data = await fixture(); const result = await sessions.submit('learner', data.payload);
    await explanations.updateOne({ attempt_id: result.attempt_id }, { $set: { status: 'COMPLETED', ai_result: {} } });
    const before = await db.collection('test_outbox').countDocuments();
    expect(await ai.get('learner', result.attempt_id)).toMatchObject({ status: 'FAILED', can_retry: true });
    expect((await explanations.findOne()).status).toBe('COMPLETED');
    expect(await db.collection('test_outbox').countDocuments()).toBe(before);
    await ai.retry('learner', result.attempt_id);
    expect((await explanations.findOne()).status).toBe('PENDING');
    expect(await db.collection('test_outbox').countDocuments()).toBe(before + 1);
  });
  it('recovers an expired processing lease and stops at the actual processing limit', async () => {
    const data = await fixture(); const result = await sessions.submit('learner', data.payload);
    const stale = { status: 'PROCESSING', started_at: new Date(Date.now() - 130000), processing_token: 'abandoned', retry_count: 1 };
    await explanations.updateOne({ attempt_id: result.attempt_id }, { $set: stale });
    post.mockResolvedValue({ data: { summary: 'Recovered analysis.', explanations: [{ question_number: 2, why_wrong: 'Missing answer.', why_correct: 'Paris.' }] } });
    await ai.recoverStale();
    expect(await ai.get('learner', result.attempt_id)).toMatchObject({ status: 'COMPLETED' });
    expect((await explanations.findOne()).retry_count).toBe(2);
    await explanations.updateOne({ attempt_id: result.attempt_id }, { $set: { ...stale, retry_count: 3 } });
    await ai.recoverStale();
    expect(await ai.get('learner', result.attempt_id)).toMatchObject({ status: 'FAILED', can_retry: false });
    expect(post).toHaveBeenCalledTimes(1);
  });
});
