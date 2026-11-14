import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { GrammarPracticeService } from './grammar-practice.service';
import { PracticeItemSchema } from '../schemas/practice-item.schema';
import { PracticeSessionSchema } from '../schemas/practice-session.schema';
import { PracticeAttemptSchema } from '../schemas/practice-attempt.schema';
import { GrammarKnowledgeSchema } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';
import { UserSkillDailySchema } from '../schemas/user-skill-daily.schema';
import { UserWeaknessSchema } from '../schemas/user-weakness.schema';
import { UserMistakeSchema } from '../../mistakes/schemas/user-mistake.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserSkillDailyService } from './user-skill-daily.service';
import { UserWeaknessService } from './user-weakness.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';

jest.setTimeout(120000);
describe('Grammar lifecycle: real transactions, stats, weaknesses and mistakes', () => {
  let mongo: MongoMemoryReplSet, db: Connection, items: any, sessions: any, attempts: any, topics: any, profiles: any, daily: any, weaknesses: any, mistakes: any, service: GrammarPracticeService;
  let failOutbox = false, failMistake = false;
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); db = await createConnection(mongo.getUri()).asPromise();
    items = db.model('PracticeItem', PracticeItemSchema); sessions = db.model('PracticeSession', PracticeSessionSchema); attempts = db.model('PracticeAttempt', PracticeAttemptSchema); topics = db.model('GrammarKnowledge', GrammarKnowledgeSchema); profiles = db.model('UserPracticeProfile', UserPracticeProfileSchema); daily = db.model('UserSkillDaily', UserSkillDailySchema); weaknesses = db.model('UserWeakness', UserWeaknessSchema); mistakes = db.model('UserMistake', UserMistakeSchema);
    await Promise.all([items.init(), sessions.init(), attempts.init(), topics.init(), profiles.init(), daily.init(), weaknesses.init(), mistakes.init(), db.createCollection('test_grammar_outbox')]);
    const profile: any = Object.create(UserPracticeProfileService.prototype); Object.assign(profile, { profileModel: profiles, dailyService: new UserSkillDailyService(daily) });
    const mistake: any = Object.create(MistakeService.prototype); mistake.mistakeModel = mistakes;
    service = new GrammarPracticeService(items, sessions, attempts, topics, profiles, profile, new UserWeaknessService(weaknesses), { createMistake: (...args: any[]) => { if (failMistake) throw new Error('mistake unavailable'); return mistake.createMistake(...args); } } as any, { createEvent: async (queue: string, type: string, payload: any, session: any) => { await db.collection('test_grammar_outbox').insertOne({ queue, type, payload }, { session }); if (failOutbox) throw new Error('outbox unavailable'); } } as any);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([items, sessions, attempts, topics, profiles, daily, weaknesses, mistakes].map(model => model.collection.deleteMany({}))); await db.collection('test_grammar_outbox').deleteMany({}); failOutbox = false; failMistake = false; });
  async function topic(level = 'A1', code = 'TEST') {
    const id = new Types.ObjectId(); await topics.collection.insertOne({ _id: id, code, name_en: code, name_vi: 'Chủ đề ' + code, cefr_level: level, status: 'ACTIVE', category: 'TENSES', isDeleted: false });
    const ids = Array.from({ length: 6 }, () => new Types.ObjectId());
    await items.collection.insertMany(ids.map((_id, index) => ({ _id, domain: 'GRAMMAR', grammar_knowledge_id: String(id), cefr_level: level, status: 'PUBLISHED', question_type: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'][index % 3], exercise_type: 'VERB_TENSE', question_text_en: 'She ___ home.', instruction_vi: 'Chọn dạng đúng.', media_id: '1'.repeat(24), isDeleted: false, question_data: { correct_answer: index % 3 === 2 ? 'She goes home' : 'goes', alternative_answers: ['went'], ordering_items: ['home', 'She', 'goes'], options: [{ key: 'A', text: 'goes', is_correct: true }, { key: 'B', text: 'go' }], explanation_vi: 'Chủ ngữ số ít dùng goes.' } })));
    return String(id);
  }
  async function fixture() {
    const id = await topic(); const session = await service.createSession('owner', { grammar_knowledge_id: id, session_key: 'fixture-session-key', question_count: 6 });
    const answers = Object.fromEntries(session.questions.map(q => [String(q.question_index), q.question_type === 'MULTIPLE_CHOICE' ? 'A' : q.question_type === 'ORDERING' ? 'She goes home' : 'goes']));
    return { id, session, answers, payload: { session_id: session.session_id, answers, total_time_seconds: 60 } };
  }
  it('serves sanitized snapshots with media/instructions and stable create retries', async () => {
    const f = await fixture(); expect(f.session.questions).toHaveLength(6); expect(f.session.questions[0].media_id).toBe('1'.repeat(24)); expect(JSON.stringify(f.session.questions)).not.toContain('is_correct');
    expect((await service.createSession('owner', { grammar_knowledge_id: f.id, session_key: 'fixture-session-key' })).session_id).toBe(f.session.session_id);
    await items.collection.updateMany({}, { $set: { 'question_data.correct_answer': 'changed', 'question_data.options': [{ key: 'Z', text: 'changed', is_correct: true }] } });
    expect((await service.submitSession('owner', f.payload)).accuracy_rate).toBe(100);
  });
  it('rejects another owner on check, draft, resume and submission; requires authentication', async () => {
    const f = await fixture(), input = { session_id: f.session.session_id, question_index: 0, answer: f.answers['0'] };
    await expect(service.submitAnswer('other', input)).rejects.toMatchObject({ status: 404 });
    await expect(service.submitSession('other', f.payload)).rejects.toMatchObject({ status: 404 });
    await expect(service.getSession('other', f.session.session_id)).rejects.toMatchObject({ status: 404 });
    await expect(service.saveDraft('other', f.session.session_id, { expected_revision: 0, current_index: 0, answers: {}, time_spent_seconds: 0 })).rejects.toMatchObject({ status: 404 });
    await expect(service.createSession(undefined, { grammar_knowledge_id: f.id })).rejects.toMatchObject({ status: 401 });
    expect((await service.getGrammarSessions('other')).items).toHaveLength(0);
  });
  it('creates only one session for concurrent start requests with the same key', async () => {
    const id = await topic(); const input = { grammar_knowledge_id: id, session_key: 'parallel-session-key' };
    const rows = await Promise.all([service.createSession('owner', input), service.createSession('owner', input)]);
    expect(rows[0].session_id).toBe(rows[1].session_id); expect(await sessions.countDocuments()).toBe(1);
  });
  it('returns real feedback once, locks revealed answers and checks all three types', async () => {
    const f = await fixture();
    for (let i = 0; i < 6; i++) {
      const input = { session_id: f.session.session_id, question_index: i, answer: f.answers[String(i)] };
      const response = await service.submitAnswer('owner', input); expect(response).toMatchObject({ is_correct: true, explanation_vi: 'Chủ ngữ số ít dùng goes.' });
      expect((await service.submitAnswer('owner', input)).revision).toBe(response.revision);
      await expect(service.submitAnswer('owner', { ...input, answer: 'changed' })).rejects.toThrow();
    }
    expect(await mistakes.countDocuments()).toBe(0);
    await expect(service.submitSession('owner', { ...f.payload, answers: { ...f.answers, '0': '' } })).rejects.toMatchObject({ status: 409 });
  });
  it('grades option keys rather than confusing option A with the correct article a', async () => {
    const id = await topic();
    await items.collection.updateMany({}, { $set: {
      question_type: 'MULTIPLE_CHOICE', question_text_en: 'She is ___ university lecturer.',
      question_data: { correct_answer: 'B', options: [
        { key: 'A', text: 'an', is_correct: false }, { key: 'B', text: 'a', is_correct: true },
        { key: 'C', text: 'many', is_correct: false }, { key: 'D', text: 'some', is_correct: false },
      ] },
    } });
    const wrong = await service.createSession('owner', { grammar_knowledge_id: id });
    expect((await service.submitAnswer('owner', { session_id: wrong.session_id, question_index: 0, answer: 'A' })).is_correct).toBe(false);
    const wrongAnswers = Object.fromEntries(wrong.questions.map(q => [String(q.question_index), 'A']));
    expect((await service.submitSession('owner', { session_id: wrong.session_id, answers: wrongAnswers })).accuracy_rate).toBe(0);
    const right = await service.createSession('other-owner', { grammar_knowledge_id: id });
    expect((await service.submitAnswer('other-owner', { session_id: right.session_id, question_index: 0, answer: 'B' })).is_correct).toBe(true);
    const rightAnswers = Object.fromEntries(right.questions.map(q => [String(q.question_index), 'B']));
    expect((await service.submitSession('other-owner', { session_id: right.session_id, answers: rightAnswers })).accuracy_rate).toBe(100);
  });
  it('only publishes wrong answers to the vault on committed submission, including retry after failure', async () => {
    const f = await fixture();
    const wrong = f.session.questions[0].question_type === 'MULTIPLE_CHOICE' ? 'B' : 'wrong';
    expect((await service.submitAnswer('owner', { session_id: f.session.session_id, question_index: 0, answer: wrong })).is_correct).toBe(false);
    expect(await mistakes.countDocuments()).toBe(0);
    const input = { ...f.payload, answers: { ...f.answers, '0': wrong } };
    failMistake = true;
    await expect(service.submitSession('owner', input)).rejects.toThrow('mistake unavailable');
    expect(await mistakes.countDocuments()).toBe(0);
    expect(await attempts.countDocuments()).toBe(0);
    failMistake = false;
    await service.submitSession('owner', input);
    await service.submitSession('owner', input);
    expect(await mistakes.countDocuments()).toBe(1);
    expect((await mistakes.findOne()).classification_snapshot.domain).toBe('GRAMMAR');
  });
  it('resumes saved answers/current index/time with revision conflicts and lost acknowledgement recovery', async () => {
    const f = await fixture(); const input = { expected_revision: 0, current_index: 2, answers: f.answers, time_spent_seconds: 0 };
    expect(await service.saveDraft('owner', f.session.session_id, input)).toEqual({ revision: 1 });
    expect(await service.saveDraft('owner', f.session.session_id, input)).toEqual({ revision: 1 });
    expect(await service.getSession('owner', f.session.session_id)).toMatchObject({ current_index: 2, revision: 1, answers: f.answers });
    await expect(service.saveDraft('owner', f.session.session_id, { ...input, answers: {} , current_index: 1 })).rejects.toMatchObject({ status: 409 });
  });
  it('serializes concurrent submit and retry without duplicate attempts, statistics, mistakes or events', async () => {
    const f = await fixture(); const input = { ...f.payload, answers: {} };
    const results = await Promise.all([service.submitSession('owner', input), service.submitSession('owner', input)]);
    expect(results[0]).toEqual(results[1]); expect(await attempts.countDocuments()).toBe(6); expect(await mistakes.countDocuments()).toBe(6);
    expect((await profiles.findOne()).skills.grammar.total_attempts).toBe(6); expect((await daily.findOne()).questions_attempted).toBe(6); expect((await weaknesses.findOne()).total_attempts).toBe(6);
    expect(await db.collection('test_grammar_outbox').countDocuments()).toBe(1); expect((await service.submitSession('owner', input))).toEqual(results[0]);
    await expect(service.submitAnswer('owner', { session_id: f.session.session_id, question_index: 0, answer: 'A' })).rejects.toMatchObject({ status: 409 });
    await expect(service.saveDraft('owner', f.session.session_id, { expected_revision: 0, current_index: 0, answers: {}, time_spent_seconds: 0 })).rejects.toMatchObject({ status: 409 });
  });
  for (const failure of ['outbox', 'mistake']) it(`rolls back every write on ${failure} failure and can retry safely`, async () => {
    const f = await fixture(); failOutbox = failure === 'outbox'; failMistake = failure === 'mistake';
    await expect(service.submitSession('owner', { ...f.payload, answers: {} })).rejects.toThrow('unavailable');
    for (const model of [attempts, profiles, daily, weaknesses, mistakes]) expect(await model.countDocuments()).toBe(0);
    expect(await db.collection('test_grammar_outbox').countDocuments()).toBe(0); expect((await sessions.findById(f.session.session_id)).status).toBe('IN_PROGRESS');
    failOutbox = false; failMistake = false; expect((await service.submitSession('owner', f.payload)).accuracy_rate).toBe(100);
  });
  it('reads real progress, unlocks the next level at the stated threshold, and enforces it on start', async () => {
    const f = await fixture(), next = await topic('A2', 'NEXT');
    expect((await service.getGrammarTopics('A2', 'owner'))[0].is_unlocked).toBe(false);
    await expect(service.createSession('owner', { grammar_knowledge_id: next })).rejects.toMatchObject({ status: 403 });
    await service.submitSession('owner', f.payload);
    expect((await service.getGrammarTopics('A1', 'owner'))[0]).toMatchObject({ user_attempts: 6, user_accuracy: 100, is_completed: true });
    expect((await service.getGrammarLevels('owner')).find(l => l.level === 'A2').is_unlocked).toBe(true);
    expect((await service.createSession('owner', { grammar_knowledge_id: next })).questions).toHaveLength(6);
    await profiles.updateOne({ user_id: 'owner' }, { $set: { 'skills.grammar.by_level.A1.correct': 0 } });
    expect((await service.getGrammarLevels('owner')).find(l => l.level === 'A2').is_unlocked).toBe(true);
  });
  it('requires both exact eighty-percent thresholds and skips levels with no available content', async () => {
    const ids = []; for (let i = 0; i < 5; i++) ids.push(await topic('A1', 'TOPIC_' + i));
    await topic('B1', 'ADVANCED');
    await profiles.create({ user_id: 'owner', skills: { grammar: { by_level: { A1: { total: 30, correct: 24 } }, by_topic: Object.fromEntries(ids.slice(0, 3).map(id => [id, { total: 6, correct: 6 }])) } } });
    expect((await service.getGrammarLevels('owner')).find(l => l.level === 'B1').is_unlocked).toBe(false);
    await profiles.updateOne({ user_id: 'owner' }, { $set: { [`skills.grammar.by_topic.${ids[3]}`]: { total: 6, correct: 6 } } });
    expect((await service.getGrammarLevels('owner')).find(l => l.level === 'B1').is_unlocked).toBe(true);
    await profiles.updateOne({ user_id: 'owner' }, { $set: { 'skills.grammar.by_level.A1.correct': 23 } });
    expect((await service.getGrammarLevels('owner')).find(l => l.level === 'B1').is_unlocked).toBe(false);
  });
  it('counts blanks as skipped and tracks each grammar weakness once per question, including correct answers', async () => {
    const f = await fixture(); const result = await service.submitSession('owner', { ...f.payload, answers: { '0': f.answers['0'] } });
    expect(result).toMatchObject({ correct_count: 1, skipped_count: 5, incorrect_count: 0 });
    expect((await weaknesses.findOne()).total_attempts).toBe(6); expect((await weaknesses.findOne()).total_mistakes).toBe(5); expect(await mistakes.countDocuments()).toBe(5);
  });
  it('restores a trashed mistake when it recurs without breaking submission or creating duplicates', async () => {
    const f = await fixture(); await service.submitSession('owner', { ...f.payload, answers: {} });
    await mistakes.collection.updateMany({}, { $set: { isDeleted: true, deletedAt: new Date() } });
    const next = await service.createSession('owner', { grammar_knowledge_id: f.id });
    await service.submitSession('owner', { session_id: next.session_id, answers: {} });
    expect(await mistakes.collection.countDocuments()).toBe(6); expect(await mistakes.countDocuments({ isDeleted: false })).toBe(6);
    expect(await attempts.countDocuments()).toBe(12);
  });
  it('bounds inputs and does not leak answers on the resume/history routes', async () => {
    const f = await fixture();
    await expect(service.submitSession('owner', { ...f.payload, answers: { '999': 'A' } })).rejects.toMatchObject({ status: 400 });
    await expect(service.submitSession('owner', { ...f.payload, total_time_seconds: -1 })).rejects.toMatchObject({ status: 400 });
    await expect(service.submitAnswer('owner', { session_id: f.session.session_id, question_index: 0.5, answer: 'A' })).rejects.toMatchObject({ status: 400 });
    expect(JSON.stringify((await service.getSession('owner', f.session.session_id)).questions)).not.toContain('correct_answer');
  });
  it('opens a completed legacy session using stored answers without regrading or creating attempts', async () => {
    const f = await fixture(); await service.submitSession('owner', f.payload);
    await sessions.collection.updateOne({ _id: new Types.ObjectId(f.session.session_id) }, { $unset: { grammar_result: 1, grammar_snapshot: 1, grammar_checked: 1 } });
    await items.collection.updateMany({}, { $set: { 'question_data.correct_answer': 'changed' } });
    expect((await service.getSession('owner', f.session.session_id)).result).toMatchObject({ correct_count: 6, accuracy_rate: 100 });
    expect(await attempts.countDocuments()).toBe(6);
    await expect(service.submitSession('owner', f.payload)).rejects.toMatchObject({ status: 409 });
  });
  it('keeps gateway lifecycle routes private and forwards the authenticated owner', async () => {
    const forwardRequest = jest.fn(), gateway = new PracticeGatewayController({ forwardRequest } as any);
    for (const name of ['getGrammarSessions', 'getGrammarSession', 'saveGrammarDraft', 'createGrammarSession', 'submitGrammarAnswer', 'submitGrammarSession']) expect(Reflect.getMetadata('isPublic', PracticeGatewayController.prototype[name])).not.toBe(true);
    await gateway.getGrammarSessions({ userId: 'other' }, { user_id: 'owner' } as any, {});
    expect(forwardRequest.mock.calls[0][2]).toContain('userId=owner'); expect(forwardRequest.mock.calls[0][2]).not.toContain('other');
  });
});
