import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';
import { validationException } from '@libs/common/src/utils/validation-error.util';
import 'reflect-metadata';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { MediaStorageService } from '@apps/media-service/src/services/media-storage.service';
import { VocabularyAudioService } from '@apps/media-service/src/services/vocabulary-audio.service';
import { MediaFile, MediaFileModel, MediaFileSchema } from '@apps/media-service/src/schemas/media-file.schema';
import { DiscoveryClientService } from '@libs/config/src';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import { PracticeItem, PracticeItemModel, PracticeItemSchema } from '../schemas/practice-item.schema';
import { GrammarKnowledge, GrammarKnowledgeModel, GrammarKnowledgeSchema } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { PracticeSession, PracticeSessionModel, PracticeSessionSchema } from '../schemas/practice-session.schema';
import { GrammarAdminController } from '../grammar-admin.controller';
import { GrammarPracticeService } from './grammar-practice.service';
import { GrammarAdminService } from './grammar-admin.service';
import { ContextService } from '../../taxonomy/services/context.service';
import { GRAMMAR_ADMIN_TYPES } from '../dto/grammar-admin.dto';

jest.setTimeout(180000);
describe('Grammar Admin: real gateway, practice/media services, MongoDB; external upload fixture', () => {
  let mongo: MongoMemoryReplSet; let connection: Connection;
  let internal: INestApplication; let mediaApp: INestApplication; let gateway: INestApplication;
  let topics: GrammarKnowledgeModel; let items: PracticeItemModel; let sessions: PracticeSessionModel; let files: MediaFileModel; let service: GrammarAdminService; let storage: MediaStorageService;
  const root = new Types.ObjectId().toString(); const child = new Types.ObjectId().toString();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jSxkAAAAASUVORK5CYII=', 'base64');
  const base = '/practice/admin/grammar';
  const http = (role = 'ADMIN') => { const agent = request(gateway.getHttpServer()); return { get: (path: string) => agent.get(path).set('x-test-role', role), post: (path: string) => agent.post(path).set('x-test-role', role), put: (path: string) => agent.put(path).set('x-test-role', role), delete: (path: string) => agent.delete(path).set('x-test-role', role) }; };
  const send = async (app: INestApplication, method: string, path: string, body?: object) => {
    const response = await request(app.getHttpServer())[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path).send(body);
    if (response.status >= 400) throw new HttpException(response.body, response.status); return response.body;
  };
  const topic = (code = 'TENSES', status = 'ACTIVE') => ({ code, name_en: code, name_vi: `Chủ điểm ${code}`, category: 'TENSES', status, cefr_level: 'B1', description: 'Theory', description_vi: 'Lý thuyết', structure_pattern: 'S + V' });
  const image = async () => String((await files.create({ filename: 'picture.png', storage_key: `practice/grammar/image/${new Types.ObjectId()}.png`, file_path: 'practice/grammar/image/picture.png', mime_type: 'image/png', file_size_bytes: 10, media_owner_type: 'SYSTEM', content_type: 'IMAGE', status: 'CONFIRMED' }))._id);
  const draft = (type = 'MULTIPLE_CHOICE') => ({ question_type: type, question_text_en: `Question ${type}` });
  const payload = (type: string, grammarId: string, status = 'PUBLISHED') => ({ ...draft(type), status, context_id: child, grammar_knowledge_id: grammarId, question_data: { options: type === 'MULTIPLE_CHOICE' ? [{ key: 'A', text: 'goes' }, { key: 'B', text: 'go' }] : [], correct_answer: type === 'MULTIPLE_CHOICE' ? 'A' : type === 'FILL_BLANK' ? 'goes' : 'I like the red book', alternative_answers: type === 'FILL_BLANK' ? ['went'] : [], ordering_items: type === 'ORDERING' ? ['red', 'book', 'I', 'the', 'like'] : [], explanation: 'Explanation', explanation_vi: 'Giải thích' } });
  const createTopic = async (code = 'TENSES', extra: any = {}) => (await http().post(`${base}/topics`).send({ ...topic(code), ...extra }).expect(201)).body;
  const topicPayload = (row: any) => ({ ...Object.fromEntries(['code', 'name_en', 'name_vi', 'category', 'parent_id', 'cefr_level', 'status', 'description', 'description_vi', 'structure_pattern', 'example_sentences', 'common_mistakes'].filter(key => row[key] != null).map(key => [key, JSON.parse(JSON.stringify(row[key]))])), expected_revision: row.revision || 0 });
  const questionPayload = (row: any): any => ({ ...Object.fromEntries(['question_type', 'exercise_type', 'question_text_en', 'question_text_vi', 'instruction_en', 'instruction_vi', 'grammar_knowledge_id', 'context_id', 'cefr_level', 'difficulty_level', 'status', 'media_id', 'question_data'].filter(key => row[key] != null).map(key => [key, JSON.parse(JSON.stringify(row[key]))])), expected_revision: row.revision || 0 });
  const reader = () => { const value = Object.create(GrammarPracticeService.prototype); Object.assign(value, { grammarModel: topics, practiceItemModel: items, sessionModel: sessions, profileModel: connection.models.UserPracticeProfile || connection.model('UserPracticeProfile', UserPracticeProfileSchema) }); return value as GrammarPracticeService; };

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } }); connection = await createConnection(mongo.getUri()).asPromise();
    topics = connection.model(GrammarKnowledge.name, GrammarKnowledgeSchema.clone()) as unknown as GrammarKnowledgeModel;
    files = connection.model(MediaFile.name, MediaFileSchema.clone()) as unknown as MediaFileModel; items = connection.model(PracticeItem.name, PracticeItemSchema.clone()) as unknown as PracticeItemModel; sessions = connection.model(PracticeSession.name, PracticeSessionSchema.clone()) as unknown as PracticeSessionModel; await Promise.all([topics.init(), items.init(), sessions.init(), files.init()]);
    const config = new ConfigService({ r2: { accountId: 'test', accessKeyId: 'test', secretAccessKey: 'test-secret', bucketName: 'test', publicUrl: 'https://r2.test' }, gatewayUrl: 'http://gateway.test' });
    storage = new MediaStorageService(files, { create: jest.fn() } as any, { create: jest.fn() } as any, { checkStorageQuota: jest.fn(), updateUserQuotaUsage: jest.fn() } as any, config);
    const mediaModule = await Test.createTestingModule({ controllers: [MediaServiceController], providers: [
      { provide: VocabularyAudioService, useValue: {} }, { provide: MediaServiceService, useValue: {
        getFileById: (id: string) => storage.getFileById(id), confirmMedia: (keys: string[], id: string) => storage.confirmMedia(keys, id), getPresignedUploadUrl: (dto: any) => storage.getPresignedUploadUrl(dto, 'admin-test', 'ADMIN'),
      } },
    ] }).compile();
    mediaApp = mediaModule.createNestApplication({ logger: false }); mediaApp.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await mediaApp.init();
    const discovery = { callService: async (_target: string, path: string, options: any = {}) => { try { return await send(mediaApp, options.method || 'GET', path, options.body); } catch { return null; } } } as DiscoveryClientService;
    const contexts = { getContextById: async (id: string) => [root, child].includes(id) ? { _id: id, path: ['Travel'] } : null, getAllGrammarKnowledge: async () => [{ _id: root, code: 'TENSES', name_en: 'Tenses', name_vi: 'Các thì' }], getContextDescendantIds: async (id: string) => id === root ? [root, child] : [id] } as ContextService;
    service = new GrammarAdminService(connection, topics, items, contexts, discovery);
    const practiceModule = await Test.createTestingModule({ controllers: [GrammarAdminController], providers: [{ provide: GrammarAdminService, useValue: service }] }).compile();
    internal = practiceModule.createNestApplication({ logger: false }); internal.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await internal.init();
    const gatewayModule = await Test.createTestingModule({ controllers: [PracticeGatewayController], providers: [{ provide: ApiGatewayService, useValue: { forwardRequest: (_target: string, method: string, path: string, body?: object) => send(internal, method, path, body) } }] }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-role'] !== 'ANONYMOUS') req.user = { user_id: 'admin-test', role: req.headers['x-test-role'] || 'ADMIN' }; next(); });
    gateway.useGlobalGuards(new RolesGuard(new Reflector())); await gateway.init();
  });
  afterAll(async () => { await gateway?.close(); await internal?.close(); await mediaApp?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([topics.collection.deleteMany({}), items.collection.deleteMany({}), sessions.collection.deleteMany({}), files.collection.deleteMany({}), connection.collection('practice_attempts').deleteMany({}), connection.collection('user_mistakes').deleteMany({}), connection.collection('writing_exercises').deleteMany({}), connection.collection('speaking_exercises').deleteMany({})]); });
  it('topic CRUD retains examples/mistakes and restores inactive; duplicate codes include trash', async () => {
    const created = await createTopic('PRESENT', { example_sentences: [{ en: 'She goes.', vi: 'Cô ấy đi.', is_correct: true }], common_mistakes: [{ wrong: 'She go.', correct: 'She goes.', explanation: 'Third person' }] });
    expect(created).toMatchObject({ revision: 0, path: ['PRESENT'], level: 0 });
    const edited = await http().put(`${base}/topics/${created._id}`).send({ ...topicPayload(created), name_vi: 'Tên mới' }).expect(200); expect(edited.body.example_sentences[0].is_correct).toBe(true);
    await http().delete(`${base}/topics/${created._id}?revision=1`).expect(200); await http().post(`${base}/topics`).send(topic('PRESENT')).expect(409);
    const restored = await http().post(`${base}/topics/${created._id}/restore`).send({ expected_revision: 2 }).expect(201); expect(restored.body.status).toBe('INACTIVE');
  });
  it('reparents/renames entire subtree, updates paths/parent codes and descendant revisions', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id }); const c = await createTopic('C', { parent_id: b._id }); const d = await createTopic('D');
    await http().put(`${base}/topics/${b._id}`).send({ ...topicPayload(b), parent_id: d._id, code: 'B_NEW', name_en: 'Bee' }).expect(200);
    expect(await service.detail('topics', c._id)).toMatchObject({ path: ['D', 'Bee', 'C'], level: 2, parent_code: 'B_NEW', revision: 1 });
    await http().put(`${base}/topics/${c._id}`).send(topicPayload(c)).expect(409);
  });
  it('rejects self/descendant cycles, missing parent and active child under inactive parent', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id }); const off = await createTopic('OFF', { status: 'INACTIVE' });
    await http().put(`${base}/topics/${a._id}`).send({ ...topicPayload(a), parent_id: b._id }).expect(400);
    await http().put(`${base}/topics/${a._id}`).send({ ...topicPayload(a), parent_id: a._id }).expect(400);
    await http().post(`${base}/topics`).send({ ...topic('BAD'), parent_id: new Types.ObjectId().toString() }).expect(400);
    await http().post(`${base}/topics`).send({ ...topic('BAD'), parent_id: off._id }).expect(400);
  });
  it('serializes concurrent reparenting so two requests cannot introduce a cycle', async () => {
    const a = await createTopic('A'); const b = await createTopic('B'); const responses = await Promise.all([http().put(`${base}/topics/${a._id}`).send({ ...topicPayload(a), parent_id: b._id }), http().put(`${base}/topics/${b._id}`).send({ ...topicPayload(b), parent_id: a._id })]);
    expect(responses.map(row => row.status).sort()).toEqual([200, 400]);
  });
  it('guards active children and cross-practice links; trash child must restore after parent', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id });
    await http().delete(`${base}/topics/${a._id}?revision=0`).expect(409); await http().put(`${base}/topics/${a._id}`).send({ ...topicPayload(a), status: 'INACTIVE' }).expect(409);
    await http().delete(`${base}/topics/${b._id}?revision=0`).expect(200); await http().delete(`${base}/topics/${a._id}?revision=0`).expect(200); await http().post(`${base}/topics/${b._id}/restore`).send({ expected_revision: 1 }).expect(409);
    await http().post(`${base}/topics/${a._id}/restore`).send({ expected_revision: 1 }).expect(201); await http().post(`${base}/topics/${b._id}/restore`).send({ expected_revision: 1 }).expect(201);
    const linked = await createTopic('LINK'); await connection.collection('writing_exercises').insertOne({ grammar_knowledge_id: linked._id, status: 'PUBLISHED', isDeleted: false });
    await http().delete(`${base}/topics/${linked._id}?revision=0`).expect(409); await http().put(`${base}/topics/${linked._id}`).send({ ...topicPayload(linked), status: 'INACTIVE' }).expect(409);
  });
  it.each(GRAMMAR_ADMIN_TYPES)('%s: full question CRUD persists answers and restores draft', async type => {
    const t = await createTopic(); const created = await http().post(`${base}/questions`).send(draft(type)).expect(201); const id = created.body._id;
    const published = await http().put(`${base}/questions/${id}`).send({ ...payload(type, t._id), expected_revision: 0 }).expect(200); expect(published.body.status).toBe('PUBLISHED');
    const edited = await http().put(`${base}/questions/${id}`).send({ ...questionPayload(published.body), question_text_vi: 'Câu tiếng Việt' }).expect(200);
    if (type === 'ORDERING') expect(edited.body.question_data.correct_order).toEqual([2, 4, 3, 0, 1]);
    if (type === 'FILL_BLANK') expect(edited.body.question_data.alternative_answers).toEqual(['went']);
    await http().delete(`${base}/questions/${id}?revision=2`).expect(200); await http().get(`${base}/questions/${id}`).expect(404);
    const restored = await http().post(`${base}/questions/${id}/restore`).send({ expected_revision: 3 }).expect(201); expect(restored.body).toMatchObject({ status: 'DRAFT', revision: 4 });
  });
  it.each(GRAMMAR_ADMIN_TYPES)('%s: incomplete publication is rejected', async type => { await http().post(`${base}/questions`).send({ ...draft(type), status: 'PUBLISHED' }).expect(400); });
  it('checks MCQ keys/one answer and canonicalizes flags for the actual grader', async () => {
    const t = await createTopic(); const data: any = payload('MULTIPLE_CHOICE', t._id); data.question_data.options[1].is_correct = true;
    const created = await http().post(`${base}/questions`).send(data).expect(201); expect(created.body.question_data.options.map(option => option.is_correct)).toEqual([true, false]); expect((reader() as any).checkIsCorrect(created.body, 'A')).toBe(true);
    data.question_data.correct_answer = 'Z'; await http().post(`${base}/questions`).send(data).expect(400); data.question_data.correct_answer = 'A'; data.question_data.options[1].key = 'A'; await http().post(`${base}/questions`).send(data).expect(400);
  });
  it('ordering supports duplicate tokens, derives a permutation and uses shared whitespace/case normalization', async () => {
    const t = await createTopic(); const data: any = payload('ORDERING', t._id); data.question_data.ordering_items = ['the', 'cat', 'the', 'sees', 'dog']; data.question_data.correct_answer = ' THE   cat sees the dog ';
    const created = await http().post(`${base}/questions`).send(data).expect(201); expect(created.body.question_data.correct_order).toEqual([0, 1, 3, 2, 4]); expect((reader() as any).checkIsCorrect(created.body, 'THE   cat sees THE dog')).toBe(true);
    data.question_data.correct_order = [2, 1, 3, 0, 4]; await http().post(`${base}/questions`).send(data).expect(201); data.question_data.correct_order = [];
    data.question_data.correct_answer = 'the cat sees dog'; await http().post(`${base}/questions`).send(data).expect(400); data.question_data.correct_answer = 'the cat sees the dog'; data.question_data.correct_order = [0, 1, 2, 3, 4]; await http().post(`${base}/questions`).send(data).expect(400);
  });
  it('fill blank persists/deduplicates alternatives and the actual grader accepts them', async () => {
    const t = await createTopic(); const data: any = payload('FILL_BLANK', t._id); data.question_data.alternative_answers = ['went', ' WENT ', 'has   gone']; const created = await http().post(`${base}/questions`).send(data).expect(201);
    expect(created.body.question_data.alternative_answers).toEqual(['WENT', 'has gone']); expect((reader() as any).checkIsCorrect(created.body, 'HAS    gone')).toBe(true);
  });
  it('in-progress and completed sessions protect content; explanation/status can change; history survives trash', async () => {
    const t = await createTopic(); const created = await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201); const id = created.body._id; await sessions.create({ user_id: 'learner', practice_mode: 'CONTEXT', domain: 'GRAMMAR', grammar_knowledge_id: t._id, question_ids: [id], total_questions: 1 });
    await http().put(`${base}/questions/${id}`).send({ ...questionPayload(created.body), question_text_en: 'Changed' }).expect(409);
    const meta = questionPayload(created.body); meta.question_data.explanation_vi = 'Sửa giải thích'; await http().put(`${base}/questions/${id}`).send(meta).expect(200);
    await http().delete(`${base}/questions/${id}?revision=1`).expect(200); expect(await sessions.countDocuments({})).toBe(1); await http().post(`${base}/questions/${id}/restore`).send({ expected_revision: 2 }).expect(201);
  });
  it('new learner sessions serve only published supported questions from active topics; soft-deleted selected items still grade', async () => {
    const t = await createTopic(); const ids = [];
    for (let i = 0; i < 6; i++) ids.push((await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201)).body._id);
    await http().post(`${base}/questions`).send({ ...draft('FILL_BLANK'), grammar_knowledge_id: t._id }).expect(201);
    const session = await reader().createSession('learner', { grammar_knowledge_id: t._id }); expect(session.questions).toHaveLength(6); expect(JSON.stringify(session)).not.toContain('correct_answer');
    const selected = session.questions[0].question_id; await http().delete(`${base}/questions/${selected}?revision=0`).expect(200);
    const response = await reader().submitAnswer('learner', { session_id: session.session_id, question_index: 0, answer: 'went' }); expect(response.is_correct).toBe(true); expect((await sessions.findById(session.session_id).lean()).answers['0']).toBe('went');
    const visible = await reader().getGrammarTopics(); expect(visible[0].total_questions).toBe(5);
    expect((await reader().getGrammarLevels()).map(row => row.level)).toContain('C2');
  });
  it('scope, revisions and legacy zero prevent lost updates and cross-domain writes', async () => {
    const t = await createTopic(); const created = await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201); const id = created.body._id; await items.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { revision: '' } });
    const data = questionPayload(created.body); const responses = await Promise.all(['One', 'Two'].map(text => http().put(`${base}/questions/${id}`).send({ ...data, question_text_en: text }))); expect(responses.map(row => row.status).sort()).toEqual([200, 409]);
    const foreign = await items.collection.insertOne({ domain: 'READING', question_type: 'MULTIPLE_CHOICE', isDeleted: false } as any); await http().get(`${base}/questions/${foreign.insertedId}`).expect(404); await http().delete(`${base}/questions/${foreign.insertedId}?revision=0`).expect(404);
  });
  it('server filters topic descendants/context/search/type with real total, usage counts and pagination', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id });
    for (let i = 0; i < 12; i++) await http().post(`${base}/questions`).send({ ...payload(i % 2 ? 'FILL_BLANK' : 'MULTIPLE_CHOICE', b._id), question_text_en: `Question [${i}]` }).expect(201);
    const result = await http().get(`${base}/questions`).query({ filters: JSON.stringify({ grammar_knowledge_id: [a._id], context_id: [root], question_type: ['FILL_BLANK'] }), limit: 2, page: 3 }).expect(200); expect(result.body.pagination.total).toBe(6); expect(result.body.items).toHaveLength(2);
    expect((await http().get(`${base}/questions`).query({ search: '[11]' })).body.pagination.total).toBe(1);
    const topicsResult = await http().get(`${base}/topics`).query({ filters: JSON.stringify({ usage_count: ['12', '12'] }) }).expect(200); expect(topicsResult.body.items[0]._id).toBe(b._id);
    await http().get(`${base}/questions`).query({ filters: JSON.stringify({ $where: ['bad'] }) }).expect(400);
  });
  it('rejects invalid refs, unsupported interaction, URL media and unsafe storage keys', async () => {
    await http().get(`${base}/questions/bad`).expect(400); await http().post(`${base}/questions`).send({ ...draft(), question_type: 'SHORT_ANSWER' }).expect(400);
    await http().post(`${base}/questions`).send({ ...draft(), media_id: 'https://r2.test/a.png' }).expect(400);
    const t = await createTopic(); await http().post(`${base}/questions`).send({ ...payload('FILL_BLANK', t._id), grammar_knowledge_id: new Types.ObjectId().toString() }).expect(400);
    const ref = await image(); await http().post(`${base}/questions`).send({ ...draft(), media_id: ref }).expect(201); await files.collection.updateOne({ _id: new Types.ObjectId(ref) }, { $set: { storage_key: 'https://r2.test/a.png' } }); await http().post(`${base}/questions`).send({ ...draft(), media_id: ref }).expect(400);
  });
  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('denies %s all admin routes', async role => {
    const id = new Types.ObjectId().toString(); await http(role).get(`${base}/tree`).expect(403);
    for (const kind of ['topics', 'questions']) { await http(role).get(`${base}/${kind}`).expect(403); await http(role).get(`${base}/${kind}/${id}`).expect(403); await http(role).post(`${base}/${kind}`).send({}).expect(403); await http(role).put(`${base}/${kind}/${id}`).send({}).expect(403); await http(role).delete(`${base}/${kind}/${id}?revision=0`).expect(403); await http(role).post(`${base}/${kind}/${id}/restore`).send({ expected_revision: 0 }).expect(403); }
  });
  it('rolls back subtree edits when descendant persistence fails', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id }); const original = topics.collection.updateOne.bind(topics.collection);
    const spy = jest.spyOn(topics.collection, 'updateOne').mockImplementation((...args: any[]) => String(args[0]._id) === b._id ? Promise.reject(new Error('Subtree write failure')) : (original as any)(...args));
    await http().put(`${base}/topics/${a._id}`).send({ ...topicPayload(a), name_en: 'Failed rename' }).expect(500); spy.mockRestore();
    expect(await service.detail('topics', a._id)).toMatchObject({ name_en: 'A', revision: 0 }); expect(await service.detail('topics', b._id)).toMatchObject({ path: ['A', 'B'], revision: 0 });
  });
  it('cross-domain question links prevent topic deletion; edits preserve vocabulary reference data', async () => {
    const t = await createTopic(); await items.collection.insertOne({ domain: 'READING', grammar_knowledge_id: t._id, status: 'ARCHIVED', isDeleted: true } as any); await http().delete(`${base}/topics/${t._id}?revision=0`).expect(409);
    const created = await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201); const vocab = new Types.ObjectId().toString(); await items.collection.updateOne({ _id: new Types.ObjectId(created.body._id) }, { $set: { vocabulary_ids: [vocab], target_vocabularies: [{ vocabulary_id: vocab, word: 'go', meaning_vi: 'đi' }] } });
    const changed = await http().put(`${base}/questions/${created.body._id}`).send({ ...questionPayload(created.body), instruction_vi: 'Hướng dẫn mới' }).expect(200); expect(changed.body.vocabulary_ids).toEqual([vocab]); expect(changed.body.target_vocabularies[0].word).toBe('go');
  });
  it('standalone Mongo reports replica-set requirement without partially writing learning data', async () => {
    const single = await MongoMemoryServer.create(); const db = await createConnection(single.getUri()).asPromise(); try {
      const t = db.model(GrammarKnowledge.name, GrammarKnowledgeSchema.clone()) as unknown as GrammarKnowledgeModel; const q = db.model(PracticeItem.name, PracticeItemSchema.clone()) as unknown as PracticeItemModel; await Promise.all([t.init(), q.init()]); const admin = new GrammarAdminService(db, t, q, {} as any, {} as any);
      await expect(admin.saveTopic(null, topic() as any)).rejects.toMatchObject({ status: 503 }); expect(await t.countDocuments({})).toBe(0); expect(await q.countDocuments({})).toBe(0);
    } finally { await db.close(); await single.stop(); }
  });
  it('allows theory repair on an already inactive legacy topic without enabling its published questions', async () => {
    const t = await createTopic(); await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201); await topics.collection.updateOne({ _id: new Types.ObjectId(t._id) }, { $set: { status: 'INACTIVE' } });
    const row = await service.detail('topics', t._id); await http().put(`${base}/topics/${t._id}`).send({ ...topicPayload(row), description_vi: 'Sửa lý thuyết', status: 'INACTIVE' }).expect(200); expect(await reader().getGrammarTopics()).toEqual([]); await expect(reader().createSession('learner', { grammar_knowledge_id: t._id })).rejects.toMatchObject({ status: 400 });
  });
  it('manages linked legacy vocabulary questions without changing domain or historical grading', async () => {
    const t = await createTopic(); const vocab = new Types.ObjectId().toString(); const item = await items.create({ domain: 'VOCABULARY', question_type: 'MULTIPLE_CHOICE', exercise_type: 'TENSES', question_text_en: 'Legacy vocabulary grammar?', grammar_knowledge_id: t._id, context_id: child, question_data: { options: [{ key: 'A', text: 'goes', is_correct: true }, { key: 'B', text: 'go', is_correct: false }] }, vocabulary_ids: [vocab], status: 'PUBLISHED', total_attempts: 1 });
    const id = String(item._id); const detail = await http().get(`${base}/questions/${id}`).expect(200); const data = questionPayload(detail.body); data.question_data.explanation_vi = 'Bổ sung giải thích'; const saved = await http().put(`${base}/questions/${id}`).send(data).expect(200); expect(saved.body.domain).toBe('VOCABULARY'); expect(saved.body.vocabulary_ids).toEqual([vocab]); expect(saved.body.question_data.correct_answer).toBe('A'); expect((reader() as any).checkIsCorrect(saved.body, 'A')).toBe(true);
    const unrelated = await items.create({ domain: 'VOCABULARY', question_type: 'MULTIPLE_CHOICE', exercise_type: 'SYNONYMS', question_text_en: 'Unrelated', question_data: {} }); await http().get(`${base}/questions/${unrelated._id}`).expect(404);
  });
  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN') => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'grammar-test'); localStorage.setItem('i18nextLng', 'vi'); });
    const page = await context.newPage(); page.setDefaultTimeout(15000); const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.error('Grammar UI runtime:', error.message); });
    let failSave = false; let failConfirm = false;
    await page.route('**/*', async route => {
      const req = route.request();
      if (req.resourceType() === 'image' && new URL(req.url()).pathname.includes('/media/stream/')) return route.fulfill({ status: 200, contentType: 'image/png', body: png });
      if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      const url = new URL(req.url()); const path = url.pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      try {
        if (path.includes(base)) {
          if (failSave && req.method() === 'PUT') return json({ message: 'Lỗi lưu thử nghiệm' }, 400);
          const response = await http(role)[req.method().toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path.slice(path.indexOf(base)) + url.search).send(req.postDataJSON()); return json(response.body, response.status);
        }
        if (path.endsWith('/auth/me') || path.includes('/profile')) return json({ user_id: 'admin-test', email: 'admin@test.local', full_name: 'Grammar Admin', role });
        if (path.endsWith('/practice/contexts')) return json([{ _id: root, name: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }, { _id: child, parent_id: root, name: 'Airport', name_vi: 'Sân bay', code: 'AIRPORT', level: 1 }]);
        if (path.endsWith('/media/presigned-url')) { const data = await send(mediaApp, 'POST', '/media/presigned-url', req.postDataJSON()); data.upload_url = 'https://grammar-upload.test/file'; return json(data); }
        if (url.hostname === 'grammar-upload.test') return route.fulfill({ status: 200, body: '' });
        if (failConfirm && path.endsWith('/media/confirm')) return json({ message: 'Media confirmation failed' }, 503);
        if (path.includes('/media/files/') || path.endsWith('/media/confirm')) return json(await send(mediaApp, req.method(), path.slice(path.indexOf('/media/')) + url.search, req.postDataJSON()));
        return json([]);
      } catch (cause) { return json({ message: cause.message }, cause.status || 500); }
    });
    try { await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/grammar`); if (role === 'ADMIN') { await page.getByRole('heading', { name: /Quản lý Ngữ pháp/ }).waitFor(); await page.getByRole('button', { name: /Ngân hàng bài tập thực hành/ }).click(); } } catch (error) { await browser.close(); throw error; }
    return { browser, page, errors, failSaving: (value: boolean) => { failSave = value; }, failConfirming: (value: boolean) => { failConfirm = value; } };
  };
  browserTest('browser: creates/edits topics with theory, false example and common mistake; reload persists', async () => {
    const test = await openBrowser(); try { const { page } = test; await page.getByRole('button', { name: '+ Thêm chủ điểm', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Mã chủ điểm', { exact: true }).fill('UI_PRESENT'); await drawer.getByLabel('Tên tiếng Anh', { exact: true }).fill('UI Present'); await drawer.getByLabel('Tên tiếng Việt', { exact: true }).fill('Hiện tại UI'); await drawer.getByLabel('Lý thuyết (Việt)', { exact: true }).fill('Lý thuyết đủ nội dung');
      await drawer.getByRole('button', { name: 'Thêm ví dụ', exact: true }).click(); await drawer.getByLabel('Ví dụ (Anh)', { exact: true }).fill('She go.'); await drawer.getByLabel('Ví dụ đúng', { exact: true }).click(); await drawer.getByRole('button', { name: 'Thêm lỗi thường gặp', exact: true }).click(); await drawer.getByLabel('Câu sai', { exact: true }).fill('She go.'); await drawer.getByLabel('Câu sửa đúng', { exact: true }).fill('She goes.'); await drawer.getByLabel('Giải thích lỗi', { exact: true }).fill('Thêm s.'); await drawer.getByRole('button', { name: 'Lưu & kích hoạt', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      await page.reload(); await page.getByRole('button', { name: /Ngân hàng bài tập thực hành/ }).click(); await page.locator('tbody tr').filter({ hasText: 'UI_PRESENT' }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.getByLabel('Tên tiếng Việt', { exact: true }).fill('Tên UI mới'); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const row = await topics.collection.findOne({ code: 'UI_PRESENT' }); expect(row.example_sentences[0].is_correct).toBe(false); expect(row.common_mistakes[0].correct).toBe('She goes.'); expect(row.name_vi).toBe('Tên UI mới'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: moves topic to another parent and descendant path updates; view locks editing', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id }); const c = await createTopic('C', { parent_id: b._id }); await createTopic('D'); const test = await openBrowser(); try { const { page } = test;
      await page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'B', exact: true }) }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Chủ điểm cha', { exact: true }).click(); await page.locator('.ant-select-dropdown:visible').getByText('Chủ điểm D', { exact: true }).click(); await drawer.getByLabel('Tên tiếng Anh', { exact: true }).fill('Moved B'); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); expect((await service.detail('topics', c._id)).path).toEqual(['D', 'Moved B', 'C']);
      await page.locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Moved B', exact: true }) }).getByRole('button', { name: 'Xem', exact: true }).click(); expect(await drawer.getByLabel('Tên tiếng Anh', { exact: true }).isDisabled()).toBe(true); expect(await drawer.getByRole('button', { name: 'Thêm ví dụ', exact: true }).isDisabled()).toBe(true); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: creates/edits drafts of all three types and reload preserves them', async () => {
    const test = await openBrowser(); try { const { page } = test; await page.getByRole('tab', { name: 'Câu hỏi', exact: true }).click(); const labels = ['Trắc nghiệm', 'Điền từ', 'Sắp xếp câu'];
      for (const [index, type] of GRAMMAR_ADMIN_TYPES.entries()) { await page.getByRole('button', { name: '+ Thêm câu hỏi', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Dạng câu hỏi', { exact: true }).click(); await page.getByRole('button', { name: labels[index], exact: true }).click(); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill(`UI ${type}`); await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await page.locator('tbody tr').filter({ hasText: `UI ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill(`Edited ${type}`); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); await page.reload(); await page.getByRole('button', { name: /Ngân hàng bài tập thực hành/ }).click(); await page.locator('tbody tr').filter({ hasText: `Edited ${type}` }).waitFor(); }
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const type of GRAMMAR_ADMIN_TYPES) browserTest(`browser: publishes ${type} and preserves grading data`, async () => {
    const t = await createTopic(); const created = await http().post(`${base}/questions`).send(payload(type, t._id, 'DRAFT')).expect(201); const test = await openBrowser(); try { const { page } = test; await page.getByRole('tab', { name: 'Câu hỏi', exact: true }).click(); await page.locator('tbody tr').filter({ hasText: `Question ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click(); await page.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const row = await service.detail('questions', created.body._id); expect(row.status).toBe('PUBLISHED'); expect((reader() as any).checkIsCorrect(row, type === 'MULTIPLE_CHOICE' ? 'A' : type === 'FILL_BLANK' ? 'went' : 'I like the red book')).toBe(true); expect(test.errors).toEqual([]); } finally { await test.browser.close(); }
  });
  browserTest('browser: tree selects descendants and prefills topic for a freshly authored/published fill question', async () => {
    const a = await createTopic('A'); const b = await createTopic('B', { parent_id: a._id }); await http().post(`${base}/questions`).send(payload('FILL_BLANK', b._id)).expect(201); const test = await openBrowser(); try { const { page } = test;
      await page.locator('.ant-tree').getByText('Chủ điểm A', { exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Question FILL_BLANK' }).waitFor(); await page.getByRole('button', { name: '+ Thêm câu hỏi', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Dạng câu hỏi', { exact: true }).click(); await page.getByRole('button', { name: 'Điền từ', exact: true }).click(); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill('Fresh fill question'); await drawer.getByLabel('Chủ đề', { exact: true }).click(); await page.locator('.ant-select-dropdown:visible').getByText('Du lịch', { exact: true }).click(); await drawer.getByLabel('Đáp án đúng', { exact: true }).fill('goes'); await drawer.getByLabel('Đáp án thay thế', { exact: true }).fill('went'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const row = await items.collection.findOne({ question_text_en: 'Fresh fill question' }); expect(row.grammar_knowledge_id).toBe(a._id); expect(row.status).toBe('PUBLISHED'); expect(row.question_data.alternative_answers).toEqual(['went']); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: ordering builder handles duplicate words by index and persists both permutation and answer', async () => {
    const t = await createTopic(); const data: any = payload('ORDERING', t._id, 'DRAFT'); data.question_data.ordering_items = ['the', 'cat', 'the', 'sees', 'dog']; data.question_data.correct_answer = 'the cat sees the dog'; const created = await http().post(`${base}/questions`).send(data).expect(201); const test = await openBrowser(); try { const { page } = test; await page.getByRole('tab', { name: 'Câu hỏi', exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Question ORDERING' }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByRole('button', { name: 'Xếp lại', exact: true }).click();
      for (const index of [2, 1, 3, 0, 4]) await drawer.getByRole('button', { name: `Chọn từ ${index + 1}: ${data.question_data.ordering_items[index]}`, exact: true }).click(); expect(await drawer.getByLabel('Đáp án chuẩn', { exact: true }).inputValue()).toBe('the cat sees the dog'); await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const row = await service.detail('questions', created.body._id); expect(row.question_data.correct_order).toEqual([2, 1, 3, 0, 4]); expect((reader() as any).checkIsCorrect(row, 'the   cat sees the dog')).toBe(true); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: filters outside/header share URL; failed save retains form; trash/restore work', async () => {
    const t = await createTopic(); await http().post(`${base}/questions`).send(payload('FILL_BLANK', t._id)).expect(201); const test = await openBrowser(); try { const { page } = test; await page.getByRole('tab', { name: 'Câu hỏi', exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Question FILL_BLANK' }).waitFor(); await page.locator('[aria-label="Lọc dạng câu hỏi"]').click(); await page.getByRole('button', { name: 'Điền từ', exact: true }).click(); await page.keyboard.press('Escape'); await page.getByRole('columnheader', { name: /Dạng câu hỏi/ }).locator('.ant-table-filter-trigger').click(); await page.locator('.ant-table-filter-dropdown:visible').getByText('Điền từ', { exact: true }).waitFor(); await page.reload(); await page.getByRole('button', { name: /Ngân hàng bài tập thực hành/ }).click(); await page.locator('tbody tr').filter({ hasText: 'Question FILL_BLANK' }).waitFor();
      await page.locator('tbody tr').filter({ hasText: 'Question FILL_BLANK' }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill('Unsaved grammar'); test.failSaving(true); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await drawer.getByText('Lỗi lưu thử nghiệm', { exact: true }).waitFor(); expect(await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).inputValue()).toBe('Unsaved grammar'); test.failSaving(false); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      await page.locator('tbody tr').filter({ hasText: 'Unsaved grammar' }).getByRole('button', { name: 'Xóa', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Xóa', exact: true }).click(); await page.getByText('Đã chuyển vào thùng rác', { exact: true }).waitFor(); await page.getByText('Thùng rác', { exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Unsaved grammar' }).getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.getByText('Đã khôi phục', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
    } catch (error) { mkdirSync(resolve('.tmp/grammar-tests'), { recursive: true }); await test.page.screenshot({ path: resolve('.tmp/grammar-tests/filter-failure.png'), animations: 'disabled' }); throw error; } finally { await test.browser.close(); }
  });
  browserTest('browser: media ID/key upload, confirm retry, narrow dark view and instructor denial', async () => {
    const test = await openBrowser(); try { const { page } = test; await page.setViewportSize({ width: 430, height: 900 }); await page.evaluate(() => localStorage.setItem('lingosphere-admin-theme', JSON.stringify('dark'))); await page.reload(); await page.getByRole('button', { name: /Ngân hàng bài tập thực hành/ }).click(); await page.getByRole('tab', { name: 'Câu hỏi', exact: true }).click(); await page.getByRole('button', { name: '+ Thêm câu hỏi', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill('Uploaded grammar'); await drawer.locator('input[type="file"]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: png }); await page.waitForFunction(() => Array.from(document.querySelectorAll('.ant-drawer img')).some(node => (node as HTMLImageElement).naturalWidth > 0)); expect((await page.locator('.ant-drawer-content-wrapper').boundingBox()).width).toBeLessThanOrEqual(430); expect(await page.locator('html').getAttribute('data-theme')).toBe('dark'); mkdirSync(resolve('.tmp/grammar-tests'), { recursive: true }); await page.screenshot({ path: resolve('.tmp/grammar-tests/narrow-question.png'), animations: 'disabled' });
      test.failConfirming(true); await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await drawer.getByText('Câu đã lưu; media chưa được xác nhận. Hãy thử lại để giữ tệp lâu dài.', { exact: true }).waitFor(); test.failConfirming(false); await drawer.getByRole('button', { name: 'Thử lại', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const row = await items.collection.findOne({ question_text_en: 'Uploaded grammar' }); expect(row.media_id).toMatch(/^[a-f\d]{24}$/); const file = await files.collection.findOne({ _id: new Types.ObjectId(row.media_id) }); expect(file.storage_key).toMatch(/^practice\/grammar\/image\//); expect(file.status).toBe('CONFIRMED'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
    const denied = await openBrowser('INSTRUCTOR'); try { await denied.page.locator('.ant-result-403').waitFor(); } finally { await denied.browser.close(); }
  });
});
