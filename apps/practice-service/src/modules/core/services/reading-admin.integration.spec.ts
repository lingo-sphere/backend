import { ReadingSessionsService } from './reading-sessions.service';
import { ReadingAIExplanationSchema } from '../schemas/reading-ai-explanation.schema';
import { validationException } from '@libs/common/src/utils/validation-error.util';
import 'reflect-metadata';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { mkdirSync, readFileSync } from 'fs';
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
import { ReadingAttempt, ReadingAttemptModel, ReadingAttemptSchema } from '../schemas/reading-attempt.schema';
import { ReadingPassage, ReadingPassageModel, ReadingPassageSchema } from '../schemas/reading-passage.schema';
import { ReadingAdminController } from '../reading-admin.controller';
import { ReadingPracticeService } from './reading-practice.service';
import { ReadingAdminService } from './reading-admin.service';
import { ContextService } from '../../taxonomy/services/context.service';
import { READING_ADMIN_TYPES } from '../dto/reading-admin.dto';

jest.setTimeout(180000);
describe('Reading Admin: real gateway, practice/media services, MongoDB; external upload fixture', () => {
  let mongo: MongoMemoryReplSet; let connection: Connection;
  let internal: INestApplication; let mediaApp: INestApplication; let gateway: INestApplication;
  let exercises: ReadingPassageModel; let items: PracticeItemModel; let attempts: ReadingAttemptModel; let files: MediaFileModel; let service: ReadingAdminService; let storage: MediaStorageService; let explanations: any;
  const root = new Types.ObjectId().toString(); const child = new Types.ObjectId().toString();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jSxkAAAAASUVORK5CYII=', 'base64');
  const video = readFileSync(resolve(__dirname, '__fixtures__/reading-preview.mp4'));
  const base = '/practice/admin/reading';
  const http = (role = 'ADMIN') => { const agent = request(gateway.getHttpServer()); return { get: (path: string) => agent.get(path).set('x-test-role', role), post: (path: string) => agent.post(path).set('x-test-role', role), put: (path: string) => agent.put(path).set('x-test-role', role), delete: (path: string) => agent.delete(path).set('x-test-role', role) }; };
  const send = async (app: INestApplication, method: string, path: string, body?: object) => {
    const response = await request(app.getHttpServer())[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path).send(body);
    if (response.status >= 400) throw new HttpException(response.body, response.status); return response.body;
  };
  const draft = (type = 'PART_7') => ({ title: `Test ${type}`, reading_type: type });
  const image = async () => String((await files.create({ filename: 'picture.png', storage_key: `practice/reading/image/${new Types.ObjectId()}.png`, file_path: 'practice/reading/image/picture.png', mime_type: 'image/png', file_size_bytes: 10, media_owner_type: 'SYSTEM', content_type: 'IMAGE', status: 'CONFIRMED' }))._id);
  const question = (question_number = 1) => ({ question_number, question_type: 'MULTIPLE_CHOICE', exercise_type: 'MAIN_IDEA', question_text_en: `Question ${question_number}?`, question_data: { options: ['A', 'B'].map(key => ({ key, text: `Text ${key}`, is_correct: key === 'A' })), correct_answer: 'A', explanation: 'Explanation EN', explanation_vi: 'Giải thích' } });
  const published = (type = 'PART_7', status = 'PUBLISHED') => ({ ...draft(type), status, context_id: child, content: type === 'PART_6' ? 'Hello [1] world [2].' : 'This is a useful reading passage.', questions: [question(1), question(2)], passage_metadata: type === 'REAL_WORLD_TASK' ? { scenario_title: 'Choose hotel', scenario_description: 'Choose the right hotel for a trip.', requirements: [{ id: 'req1', label: 'Near airport' }], data_cards: [{ id: 'hotel1', title: 'Airport Hotel', subtitle: 'Hotel', details: { Price: '$100', Location: 'Airport' } }] } : type === 'INFO_MATCHING' ? { info_paragraphs: [{ key: 'A', title: 'First', text: 'The first paragraph.' }, { key: 'B', title: 'Second', text: 'The second paragraph.' }] } : {} });
  const editPayload = (row: any): any => {
    row = JSON.parse(JSON.stringify(row));
    const passageKeys = ['title', 'title_vi', 'reading_type', 'content', 'content_summary', 'source', 'source_url', 'author', 'context_id', 'status', 'cefr_level', 'difficulty_level', 'tags', 'media_id', 'media_type', 'passage_metadata'];
    const questionKeys = ['_id', 'question_type', 'exercise_type', 'question_number', 'question_text_en', 'question_text_vi', 'instruction_en', 'instruction_vi', 'grammar_knowledge_id', 'vocabulary_ids', 'line_start', 'line_end', 'paragraph_index', 'question_data'];
    return { ...Object.fromEntries(passageKeys.filter(key => row[key] != null).map(key => [key, row[key]])), published_date: row.published_date ? new Date(row.published_date).toISOString() : '', expected_revision: row.revision || 0, questions: row.questions.map(q => Object.fromEntries(questionKeys.filter(key => q[key] != null).map(key => [key, key === '_id' ? String(q[key]) : q[key]]))) };
  };
  const reader = () => { const value = Object.create(ReadingPracticeService.prototype); value.sessionsService = new ReadingSessionsService(exercises, items, attempts, explanations, { createEvent: jest.fn() } as any, { updateReadingStats: jest.fn() } as any, undefined as any); Object.assign(value, { passageModel: exercises, questionModel: items, attemptModel: attempts, adminService: service, outboxService: { createEvent: jest.fn() }, profileService: { updateReadingStats: jest.fn() }, contextService: { getContextById: async () => ({ _id: child, code: 'AIRPORT', name_en: 'Airport' }) }, logger: { warn: jest.fn() } }); return value as ReadingPracticeService; };

  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } }); connection = await createConnection(mongo.getUri()).asPromise();
    exercises = connection.model(ReadingPassage.name, ReadingPassageSchema.clone()) as unknown as ReadingPassageModel;
    files = connection.model(MediaFile.name, MediaFileSchema.clone()) as unknown as MediaFileModel; items = connection.model(PracticeItem.name, PracticeItemSchema.clone()) as unknown as PracticeItemModel; attempts = connection.model(ReadingAttempt.name, ReadingAttemptSchema.clone()) as unknown as ReadingAttemptModel; explanations = connection.model('ReadingAIExplanation', ReadingAIExplanationSchema); await Promise.all([exercises.init(), items.init(), attempts.init(), files.init(), explanations.init()]);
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
    service = new ReadingAdminService(connection, exercises, items, contexts, discovery);
    const practiceModule = await Test.createTestingModule({ controllers: [ReadingAdminController], providers: [{ provide: ReadingAdminService, useValue: service }] }).compile();
    internal = practiceModule.createNestApplication({ logger: false }); internal.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await internal.init();
    const gatewayModule = await Test.createTestingModule({ controllers: [PracticeGatewayController], providers: [{ provide: ApiGatewayService, useValue: { forwardRequest: (_target: string, method: string, path: string, body?: object) => send(internal, method, path, body) } }] }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-role'] !== 'ANONYMOUS') req.user = { user_id: 'admin-test', role: req.headers['x-test-role'] || 'ADMIN' }; next(); });
    gateway.useGlobalGuards(new RolesGuard(new Reflector())); await gateway.init();
  });
  afterAll(async () => { await gateway?.close(); await internal?.close(); await mediaApp?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([exercises.collection.deleteMany({}), items.collection.deleteMany({}), attempts.collection.deleteMany({}), files.collection.deleteMany({}), connection.collection('practice_attempts').deleteMany({}), connection.collection('reading_ai_explanations').deleteMany({})]); });
  it.each(READING_ADMIN_TYPES)('%s: draft/publish/edit/archive/trash/restore persist parent and questions', async type => {
    const created = await http().post(base).send(draft(type)).expect(201); const id = created.body._id;
    const result = await http().put(`${base}/${id}`).send({ ...published(type), expected_revision: 0 }).expect(200);
    expect(result.body.question_count).toBe(2); const ids = result.body.questions.map(row => row._id);
    const body = editPayload(result.body); body.title = 'Updated metadata'; body.questions[0].question_data.explanation_vi = 'Giải thích mới';
    const edited = await http().put(`${base}/${id}`).send(body).expect(200); expect(edited.body.questions.map(row => row._id)).toEqual(ids);
    expect(edited.body.questions[0].question_data.explanation_vi).toBe('Giải thích mới');
    await http().put(`${base}/${id}`).send({ ...editPayload(edited.body), status: 'ARCHIVED' }).expect(200);
    await expect(reader().getPassageById(id)).rejects.toMatchObject({ status: 404 });
    await http().delete(`${base}/${id}?revision=3`).expect(200); await http().get(`${base}/${id}`).expect(404);
    expect((await http().get(`${base}?trash=true`)).body.pagination.total).toBe(1);
    const restored = await http().post(`${base}/${id}/restore`).send({ expected_revision: 4 }).expect(201); expect(restored.body).toMatchObject({ status: 'DRAFT', revision: 5 });
    expect(restored.body.questions.map(row => row._id)).toEqual(ids); expect(restored.body.questions.every(row => row.status === 'DRAFT')).toBe(true);
  });
  it.each(READING_ADMIN_TYPES)('%s: publication needs complete passage and questions', async type => { await http().post(base).send({ ...draft(type), status: 'PUBLISHED' }).expect(400); expect(await exercises.countDocuments({})).toBe(0); });
  it.each(['missing', 'duplicate', 'foreign'])('Part 6 rejects %s markers', async mode => {
    const content = mode === 'missing' ? 'Only [1].' : mode === 'duplicate' ? 'Twice [1] and [1].' : '[1] and [3].'; await http().post(base).send({ ...published('PART_6'), content }).expect(400);
  });
  it('requires scenario requirements/cards and matching paragraphs/options without inventing new question types', async () => {
    const task = published('REAL_WORLD_TASK'); task.passage_metadata = {} as any; await http().post(base).send(task).expect(400);
    const matching = published('INFO_MATCHING'); matching.questions[0].question_data.options[1].key = 'C'; await http().post(base).send(matching).expect(400);
    await http().post(base).send({ ...draft(), reading_type: 'NEW_READING_MODE' }).expect(400);
    const badType: any = published(); badType.questions[0].question_type = 'ORDERING'; await http().post(base).send(badType).expect(400);
  });
  it('derives one correct flag from answer key and rejects orphan answers, duplicate keys and blank published options', async () => {
    const data = published(); data.questions[0].question_data.options[1].is_correct = true;
    const result = await http().post(base).send(data).expect(201); expect(result.body.questions[0].question_data.options.map(option => option.is_correct)).toEqual([true, false]);
    for (const invalid of ['orphan', 'duplicate', 'blank']) { const payload = published(); if (invalid === 'orphan') payload.questions[0].question_data.correct_answer = 'Z'; if (invalid === 'duplicate') payload.questions[0].question_data.options[1].key = 'A'; if (invalid === 'blank') payload.questions[0].question_data.options[0].text = ''; await http().post(base).send(payload).expect(400); }
  });
  it('keeps stable question IDs through reorder/removal; parent restore never resurrects removed questions', async () => {
    const created = await http().post(base).send(published()).expect(201); const id = created.body._id; const body = editPayload(created.body); const original = created.body.questions.map(row => row._id);
    body.questions.reverse().forEach((q, index) => q.question_number = index + 1); const reordered = await http().put(`${base}/${id}`).send(body).expect(200); expect(reordered.body.questions.map(q => q._id)).toEqual([...original].reverse());
    const removed = editPayload(reordered.body); removed.questions = [removed.questions[0]]; await http().put(`${base}/${id}`).send(removed).expect(200);
    expect(await items.collection.findOne({ _id: new Types.ObjectId(original[0]) })).toMatchObject({ isDeleted: true });
    await http().delete(`${base}/${id}?revision=2`).expect(200); const restored = await http().post(`${base}/${id}/restore`).send({ expected_revision: 3 }).expect(201);
    expect(restored.body.questions.map(q => q._id)).toEqual([original[1]]); expect(await items.collection.countDocuments({})).toBe(2);
  });
  it('rejects foreign/duplicate child IDs and never takes children from another domain', async () => {
    const first = await http().post(base).send(published()).expect(201); const second = await http().post(base).send(published()).expect(201);
    const body = editPayload(first.body); body.questions[0]._id = second.body.questions[0]._id; await http().put(`${base}/${first.body._id}`).send(body).expect(400);
    body.questions = [body.questions[1], { ...body.questions[1], question_number: 2 }]; await http().put(`${base}/${first.body._id}`).send(body).expect(400);
    const unrelated = await items.collection.insertOne({ domain: 'GRAMMAR', passage_id: first.body._id, status: 'PUBLISHED', isDeleted: false } as any);
    await http().delete(`${base}/${first.body._id}?revision=0`).expect(200); expect((await items.collection.findOne({ _id: unrelated.insertedId })).status).toBe('PUBLISHED');
  });
  it('rolls back parent and all children when a child write fails', async () => {
    const created = await http().post(base).send(published()).expect(201); const body = editPayload(created.body); body.title = 'Should roll back';
    const spy = jest.spyOn(items.collection, 'updateOne').mockRejectedValueOnce(new Error('Simulated child DB failure') as never);
    await http().put(`${base}/${created.body._id}`).send(body).expect(500); spy.mockRestore();
    expect(await service.detail(created.body._id)).toMatchObject({ title: 'Test PART_7', revision: 0 });
  });
  it('detects lost updates and legacy revision 0; one concurrent update wins', async () => {
    const created = await http().post(base).send(published()).expect(201); const id = created.body._id;
    await exercises.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { revision: '' } }); const body = editPayload(created.body);
    const results = await Promise.all(['One', 'Two'].map(title => http().put(`${base}/${id}`).send({ ...body, title })));
    expect(results.map(response => response.status).sort()).toEqual([200, 409]); await http().delete(`${base}/${id}?revision=0`).expect(409);
    delete body.expected_revision; await http().put(`${base}/${id}`).send(body).expect(400);
  });
  it('retains history/AI explanations and blocks grading changes once attempts exist', async () => {
    const created = await http().post(base).send(published()).expect(201); const id = created.body._id; const body = editPayload(created.body);
    const attempt = await connection.collection('reading_attempts').insertOne({ passage_id: new Types.ObjectId(id), score_percent: 80 }); await connection.collection('reading_ai_explanations').insertOne({ attempt_id: attempt.insertedId });
    await http().put(`${base}/${id}`).send({ ...body, content: 'Different source' }).expect(409);
    body.questions[0].question_data.correct_answer = 'B'; await http().put(`${base}/${id}`).send(body).expect(409);
    const meta = editPayload(created.body); await http().put(`${base}/${id}`).send({ ...meta, title: 'Metadata only' }).expect(200);
    await http().delete(`${base}/${id}?revision=1`).expect(200); await http().post(`${base}/${id}/restore`).send({ expected_revision: 2 }).expect(201);
    expect(await connection.collection('reading_attempts').countDocuments({})).toBe(1); expect(await connection.collection('reading_ai_explanations').countDocuments({})).toBe(1);
  });
  it('filters count/words/type/context descendants and search across entire bank with stable paging', async () => {
    for (let i = 0; i < 12; i++) await http().post(base).send({ ...draft(), title: `Entry [${i}]`, context_id: child, content: 'word '.repeat(i + 1), questions: i >= 9 ? [question()] : [] }).expect(201);
    const result = await http().get(base).query({ filters: JSON.stringify({ context_id: [root], question_count: ['1', '1'], word_count: ['10', '12'] }), sort: 'word_count', order: 'asc', limit: 2, page: 2 }).expect(200);
    expect(result.body.pagination.total).toBe(3); expect(result.body.items[0].word_count).toBe(12);
    expect((await http().get(base).query({ search: '[11]' })).body.pagination.total).toBe(1); expect((await http().get(base).query({ filters: JSON.stringify({ reading_type: ['PART_6'] }) })).body.pagination.total).toBe(0);
    await http().get(base).query({ filters: JSON.stringify({ $where: ['bad'] }) }).expect(400);
  });
  it('validates media IDs, key-only metadata, kinds and references; preserves source URL as citation', async () => {
    for (const id of ['https://r2.test/file.png', 'practice/reading/file.png']) await http().post(base).send({ ...draft(), media_id: id, media_type: 'IMAGE' }).expect(400);
    const ref = await image(); const created = await http().post(base).send({ ...draft(), media_id: ref, media_type: 'IMAGE', source_url: 'https://example.com/article', author: 'Author', published_date: '2026-10-24' }).expect(201); expect(created.body.media_id).toBe(ref);
    await http().post(base).send({ ...draft(), media_id: ref, media_type: 'VIDEO' }).expect(400);
    await files.collection.updateOne({ _id: new Types.ObjectId(ref) }, { $set: { storage_key: 'https://r2.test/file.png' } }); await http().post(base).send({ ...draft(), media_id: ref, media_type: 'IMAGE' }).expect(400);
    await http().post(base).send({ ...draft(), media_id: new Types.ObjectId().toString(), media_type: 'IMAGE' }).expect(503);
  });
  it('hides answers, correct flags and explanations from learner reads; drafts/trash cannot be read/submitted', async () => {
    const created = await http().post(base).send(published()).expect(201); const id = created.body._id;
    const passage = await reader().getPassageById(id); expect(passage.questions[0].question_data.correct_answer).toBeUndefined(); expect(passage.questions[0].question_data.explanation).toBeUndefined(); expect(passage.questions[0].question_data.options.every(option => option.is_correct === undefined)).toBe(true);
    expect((await reader().getQuestionsByPassage(id))[0].question_data.correct_answer).toBeUndefined(); expect((await reader().getPassageForAttempt(id)).questions[0].question_data.correct_answer).toBe('A');
    await http().delete(`${base}/${id}?revision=0`).expect(200); await expect(reader().getQuestionsByPassage(id)).rejects.toMatchObject({ status: 404 }); await expect(reader().submitAttempt('learner', { passage_id: id, answers: [] })).rejects.toMatchObject({ status: 400 });
    const draftResult = await http().post(base).send(draft()).expect(201); await expect(reader().getPassageById(draftResult.body._id)).rejects.toMatchObject({ status: 404 });
  });
  it('real learner grading uses current stored answers, counts unanswered questions and rejects duplicate/foreign answers', async () => {
    const created = await http().post(base).send(published()).expect(201); const id = created.body._id; const qid = created.body.questions[0]._id;
    const value: any = reader(); const session = await value.sessionsService.start('learner', { passage_id: id, time_mode: 'STANDARD', session_key: 'admin-grade-session' });
    const result = await value.submitAttempt('learner', { passage_id: id, session_id: session.session_id, answers: [{ question_id: qid, user_answer: 'A', time_spent_seconds: 1 }] }); expect(result.score_percent).toBe(50); expect(result.context?.id).toBe(child);
    const duplicate = { question_id: qid, user_answer: 'A', time_spent_seconds: 1 }; await expect(value.submitAttempt('learner', { passage_id: id, session_id: session.session_id, answers: [duplicate, duplicate] })).rejects.toMatchObject({ status: 400 });
    await expect(value.submitAttempt('learner', { passage_id: id, session_id: session.session_id, answers: [{ ...duplicate, question_id: new Types.ObjectId().toString() }] })).rejects.toMatchObject({ status: 400 });
    expect(await attempts.countDocuments({})).toBe(1);
  });
  it('legacy creates delegate to aggregate validation, produce drafts and append with stable IDs', async () => {
    const value = reader(); const created: any = await value.createPassage({ title: 'Legacy', content: 'Legacy content' }, 'legacy-admin'); expect(created.status).toBe('DRAFT');
    const legacyQuestion: any = { passage_id: String(created._id), question_number: 1, question_type: 'MULTIPLE_CHOICE', exercise_type: 'MAIN_IDEA', question_text_en: 'Legacy?', options: question().question_data.options, correct_answer: 'A' };
    const first = await value.createQuestion(legacyQuestion, 'legacy-admin'); expect(first.question_number).toBe(1);
    const second = await value.createQuestion(legacyQuestion, 'legacy-admin'); expect(second.question_number).toBe(2);
    expect((await service.detail(String(created._id))).questions).toHaveLength(2);
  });
  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('denies %s all admin routes', async role => { const id = new Types.ObjectId().toString(); await http(role).get(base).expect(403); await http(role).get(`${base}/grammar-options`).expect(403); await http(role).get(`${base}/${id}`).expect(403); await http(role).post(base).send(draft()).expect(403); await http(role).put(`${base}/${id}`).send(draft()).expect(403); await http(role).delete(`${base}/${id}?revision=0`).expect(403); await http(role).post(`${base}/${id}/restore`).send({ expected_revision: 0 }).expect(403); });
  it('invalid IDs, missing context, malformed metadata and bad positions are client errors', async () => {
    expect((await http().get(`${base}/grammar-options`).expect(200)).body[0].code).toBe('TENSES');
    await http().get(`${base}/bad`).expect(400); expect(() => reader().getPassageForAttempt('bad')).toThrow('ID không hợp lệ'); await http().get(`${base}/${new Types.ObjectId()}`).expect(404);
    await http().post(base).send({ ...draft(), context_id: new Types.ObjectId().toString() }).expect(400);
    const data: any = published(); data.questions[0].line_start = 10; data.questions[0].line_end = 1; await http().post(base).send(data).expect(400);
    const task: any = published('REAL_WORLD_TASK'); task.passage_metadata.data_cards[0].details = { Price: { invalid: true } }; await http().post(base).send(task).expect(400);
  });
  it('standalone MongoDB returns a clear 503 and writes neither parent nor children', async () => {
    const single = await MongoMemoryServer.create(); const db = await createConnection(single.getUri()).asPromise();
    try {
      const parents = db.model(ReadingPassage.name, ReadingPassageSchema.clone()) as unknown as ReadingPassageModel;
      const children = db.model(PracticeItem.name, PracticeItemSchema.clone()) as unknown as PracticeItemModel; await Promise.all([parents.init(), children.init()]);
      const admin = new ReadingAdminService(db, parents, children, { getContextById: async () => null } as any, {} as any);
      await expect(admin.save(null, draft() as any)).rejects.toMatchObject({ status: 503 });
      expect(await parents.countDocuments({})).toBe(0); expect(await children.countDocuments({})).toBe(0);
    } finally { await db.close(); await single.stop(); }
  });
  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN') => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'reading-test'); localStorage.setItem('i18nextLng', 'vi'); });
    const page = await context.newPage(); page.setDefaultTimeout(15000); const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.error('Reading UI runtime:', error.message); });
    let failSave = false; let failConfirm = false;
    await page.route('**/*', async route => {
      const req = route.request();
      if (req.resourceType() === 'image' && new URL(req.url()).pathname.includes('/media/stream/')) return route.fulfill({ status: 200, contentType: 'image/png', body: png });
      if (req.resourceType() === 'media' && new URL(req.url()).pathname.includes('/media/stream/')) return route.fulfill({ status: 200, contentType: 'video/mp4', body: video });
      if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      const url = new URL(req.url()); const path = url.pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      try {
        if (path.includes(base)) {
          if (failSave && req.method() === 'PUT') return json({ message: 'Lỗi lưu thử nghiệm' }, 400);
          const response = await http(role)[req.method().toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path.slice(path.indexOf(base)) + url.search).send(req.postDataJSON()); return json(response.body, response.status);
        }
        if (path.endsWith('/auth/me') || path.includes('/profile')) return json({ user_id: 'admin-test', email: 'admin@test.local', full_name: 'Reading Admin', role });
        if (path.endsWith('/practice/contexts')) return json([{ _id: root, name: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }, { _id: child, parent_id: root, name: 'Airport', name_vi: 'Sân bay', code: 'AIRPORT', level: 1 }]);
        if (path.endsWith('/media/presigned-url')) { const data = await send(mediaApp, 'POST', '/media/presigned-url', req.postDataJSON()); data.upload_url = 'https://reading-upload.test/file'; return json(data); }
        if (url.hostname === 'reading-upload.test') return route.fulfill({ status: 200, body: '' });
        if (failConfirm && path.endsWith('/media/confirm')) return json({ message: 'Media confirmation failed' }, 503);
        if (path.includes('/media/files/') || path.endsWith('/media/confirm')) return json(await send(mediaApp, req.method(), path.slice(path.indexOf('/media/')) + url.search, req.postDataJSON()));
        return json([]);
      } catch (cause) { return json({ message: cause.message }, cause.status || 500); }
    });
    await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/reading`); if (role === 'ADMIN') await page.getByRole('heading', { name: 'Quản lý Luyện đọc', exact: true }).waitFor();
    return { browser, page, errors, failSaving: (value: boolean) => { failSave = value; }, failConfirming: (value: boolean) => { failConfirm = value; } };
  };
  browserTest('browser: creates/edits drafts in all four groups and persists after reload', async () => {
    const test = await openBrowser(); try {
      const { page } = test;
      for (const [index, type] of READING_ADMIN_TYPES.entries()) {
        await page.getByRole('tab').nth(index).click(); await page.getByRole('button', { name: 'Thêm bài đọc', exact: true }).click();
        const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill(`UI ${type}`); await drawer.getByRole('button', { name: 'Thêm câu hỏi', exact: true }).click(); await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).fill('Draft question?');
        await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await page.locator('tbody tr').filter({ hasText: `UI ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.getByLabel('Tiêu đề', { exact: true }).fill(`Edited ${type}`); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await page.reload(); await page.locator('tbody tr').filter({ hasText: `Edited ${type}` }).waitFor(); const row = await exercises.collection.findOne({ title: `Edited ${type}` }); expect((await service.detail(String(row._id))).questions[0].question_text_en).toBe('Draft question?');
      }
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const [index, type] of READING_ADMIN_TYPES.entries()) browserTest(`browser: publishes ${type} with stable answers and metadata`, async () => {
    const created = await http().post(base).send(published(type, 'DRAFT')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(index).click(); await page.locator('tbody tr').filter({ hasText: `Test ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await page.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const stored = await service.detail(created.body._id); expect(stored.status).toBe('PUBLISHED'); expect(stored.questions.map(q => String(q._id))).toEqual(created.body.questions.map(q => q._id)); expect(stored.questions[0].question_data).toMatchObject({ correct_answer: 'A', explanation_vi: 'Giải thích' });
      if (type === 'REAL_WORLD_TASK') expect(stored.passage_metadata.data_cards[0].details).toEqual({ Price: '$100', Location: 'Airport' });
      if (type === 'INFO_MATCHING') expect(stored.passage_metadata.info_paragraphs).toHaveLength(2);
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: Part 6 marker selection, reorder and removal preserve question identity', async () => {
    const created = await http().post(base).send(published('PART_6', 'DRAFT')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.setViewportSize({ width: 1640, height: 1000 }); await page.getByRole('tab').nth(0).click(); await page.locator('tbody tr').filter({ hasText: 'Test PART_6' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByRole('button', { name: 'Xuống', exact: true }).click(); expect(await page.locator('#reading-content').inputValue()).toBe('Hello [2] world [1].');
      await drawer.getByRole('tab', { name: 'Xem trước', exact: true }).click(); await drawer.getByRole('button', { name: 'Marker [1]', exact: true }).click(); expect(await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).inputValue()).toBe('Question 2?');
      mkdirSync(resolve('.tmp/reading-tests'), { recursive: true }); await page.locator('.ant-drawer-body').evaluate(node => node.scrollTop = 300); await page.screenshot({ path: resolve('.tmp/reading-tests/part6-editor.png'), animations: 'disabled' });
      await drawer.getByRole('button', { name: 'Xóa câu', exact: true }).click(); await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const stored = await service.detail(created.body._id); expect(stored.content).toBe('Hello [1] world .'); expect(stored.questions).toHaveLength(1); expect(String(stored.questions[0]._id)).toBe(created.body.questions[0]._id); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: read-only detail navigates every question and marker while all editing actions stay disabled', async () => {
    await http().post(base).send(published('PART_6')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(0).click(); await page.locator('tbody tr').filter({ hasText: 'Test PART_6' }).getByRole('button', { name: 'Xem', exact: true }).click(); const drawer = page.locator('.ant-drawer');
      await drawer.getByRole('button', { name: 'Chọn câu 2', exact: true }).click(); expect(await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).inputValue()).toBe('Question 2?'); expect(await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).isDisabled()).toBe(true);
      expect(await drawer.getByRole('button', { name: 'Thêm câu hỏi', exact: true }).isDisabled()).toBe(true); expect(await drawer.getByRole('button', { name: 'Thêm lựa chọn', exact: true }).isDisabled()).toBe(true); expect(await drawer.getByRole('button', { name: 'Lên', exact: true }).isDisabled()).toBe(true); expect(await drawer.getByRole('button', { name: 'Xóa câu', exact: true }).isDisabled()).toBe(true);
      await drawer.getByRole('tab', { name: 'Xem trước', exact: true }).click(); await drawer.getByRole('button', { name: 'Marker [1]', exact: true }).click(); expect(await drawer.getByLabel('Câu hỏi (Anh)', { exact: true }).inputValue()).toBe('Question 1?'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: edits real-world data card pairs; duplicate keys keep form for correction', async () => {
    const created = await http().post(base).send(published('REAL_WORLD_TASK', 'DRAFT')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(2).click(); await page.locator('tbody tr').filter({ hasText: 'Test REAL_WORLD_TASK' }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer');
      await drawer.getByLabel('Tên thông tin', { exact: true }).first().fill('Location'); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await drawer.getByText('Tên chi tiết thẻ phải duy nhất, không trống và không chứa dấu chấm/$', { exact: true }).waitFor();
      await drawer.getByLabel('Tên thông tin', { exact: true }).first().fill('Budget'); await drawer.getByLabel('Giá trị', { exact: true }).first().fill('$80'); await drawer.getByRole('button', { name: 'Thêm yêu cầu', exact: true }).click(); await drawer.getByLabel('Yêu cầu 2', { exact: true }).fill('Free breakfast');
      await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const stored = await service.detail(created.body._id); expect(stored.passage_metadata.data_cards[0].details).toEqual({ Budget: '$80', Location: 'Airport' }); expect(stored.passage_metadata.requirements[1].label).toBe('Free breakfast'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: adds matching paragraph and synchronizes choices for each question', async () => {
    const created = await http().post(base).send(published('INFO_MATCHING', 'DRAFT')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(3).click(); await page.locator('tbody tr').filter({ hasText: 'Test INFO_MATCHING' }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer');
      await drawer.getByRole('button', { name: 'Thêm đoạn thông tin', exact: true }).click(); await drawer.getByLabel('Tiêu đề đoạn', { exact: true }).nth(2).fill('Third'); await drawer.getByLabel('Nội dung đoạn', { exact: true }).nth(2).fill('Third paragraph text.');
      await drawer.getByRole('button', { name: 'Đồng bộ lựa chọn theo các đoạn', exact: true }).click(); await drawer.getByRole('button', { name: 'Chọn câu 2', exact: true }).click(); await drawer.getByRole('button', { name: 'Đồng bộ lựa chọn theo các đoạn', exact: true }).click();
      await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); const stored = await service.detail(created.body._id); expect(stored.passage_metadata.info_paragraphs[2].key).toBe('C'); expect(stored.questions.every(q => q.question_data.options.length === 3)).toBe(true); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: external/header filters agree, count filter persists, failed saves retain form, delete/restore work', async () => {
    await http().post(base).send(published()).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.locator('tbody tr').filter({ hasText: 'Test PART_7' }).waitFor(); await page.locator('[aria-label="Lọc trạng thái"]').click(); await page.getByRole('button', { name: 'Đã xuất bản', exact: true }).click(); await page.keyboard.press('Escape');
      await page.getByRole('columnheader', { name: /Trạng thái/ }).locator('.ant-table-filter-trigger').click(); await page.locator('.ant-table-filter-dropdown:visible').getByText('Đã xuất bản', { exact: true }).waitFor(); await page.keyboard.press('Escape');
      await page.getByRole('columnheader', { name: /Số câu/ }).locator('.ant-table-filter-trigger').click(); await page.locator('.ant-table-filter-dropdown:visible').getByLabel('Từ', { exact: true }).fill('2'); await page.locator('.ant-table-filter-dropdown:visible').getByLabel('Đến', { exact: true }).fill('2'); await page.locator('.ant-table-filter-dropdown:visible').filter({ has: page.getByLabel('Từ', { exact: true }) }).getByRole('button', { name: 'Áp dụng', exact: true }).click();
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Test PART_7' }).waitFor(); expect(new URL(page.url()).searchParams.get('filters')).toContain('question_count'); await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Test PART_7' }).getByRole('button', { name: 'Sửa', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Unsaved Reading'); test.failSaving(true); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await drawer.getByText('Lỗi lưu thử nghiệm', { exact: true }).waitFor(); expect(await drawer.getByLabel('Tiêu đề', { exact: true }).inputValue()).toBe('Unsaved Reading');
      test.failSaving(false); await drawer.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' }); await page.locator('tbody tr').filter({ hasText: 'Unsaved Reading' }).getByRole('button', { name: 'Xóa', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Xóa', exact: true }).click(); await page.getByText('Đã chuyển vào thùng rác', { exact: true }).waitFor(); await page.getByText('Thùng rác', { exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Unsaved Reading' }).getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.getByText('Đã khôi phục về nháp', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
    } catch (error) { mkdirSync(resolve('.tmp/reading-tests'), { recursive: true }); await test.page.screenshot({ path: resolve('.tmp/reading-tests/filter-failure.png'), animations: 'disabled' }); throw error; }
    finally { await test.browser.close(); }
  });
  for (const kind of ['IMAGE', 'VIDEO']) browserTest(`browser: ${kind} upload stores media ID/key; confirms with retry and fits narrow dark editor`, async () => {
    const test = await openBrowser(); try {
      const { page } = test; await page.setViewportSize({ width: 430, height: 900 }); await page.evaluate(() => localStorage.setItem('lingosphere-admin-theme', JSON.stringify('dark'))); await page.reload(); await page.getByRole('button', { name: 'Thêm bài đọc', exact: true }).click(); const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill(`Uploaded ${kind}`);
      await drawer.getByText('Tóm tắt, nguồn và media (tùy chọn)', { exact: true }).click(); await drawer.getByLabel('Loại media', { exact: true }).click(); await page.getByRole('button', { name: kind === 'IMAGE' ? 'Ảnh' : 'Video', exact: true }).click(); await drawer.locator('input[type="file"]').setInputFiles({ name: kind === 'IMAGE' ? 'image.png' : 'video.mp4', mimeType: kind === 'IMAGE' ? 'image/png' : 'video/mp4', buffer: kind === 'IMAGE' ? png : video });
      if (kind === 'VIDEO') await drawer.locator('video').evaluate(async (video: HTMLVideoElement) => { video.muted = true; await video.play(); });
      if (kind === 'IMAGE') await page.waitForFunction(() => Array.from(document.querySelectorAll('.ant-drawer img')).some(node => (node as HTMLImageElement).naturalWidth > 0)); else await page.waitForFunction(() => Array.from(document.querySelectorAll('.ant-drawer video')).some(node => (node as HTMLVideoElement).videoWidth > 0));
      expect((await page.locator('.ant-drawer-content-wrapper').boundingBox()).width).toBeLessThanOrEqual(430); expect(await page.locator('html').getAttribute('data-theme')).toBe('dark'); mkdirSync(resolve('.tmp/reading-tests'), { recursive: true }); await page.screenshot({ path: resolve(`.tmp/reading-tests/narrow-${kind.toLowerCase()}.png`), animations: 'disabled' });
      test.failConfirming(true); await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await drawer.getByText('Bài đã lưu; media upload chưa được xác nhận. Hãy thử lại để giữ tệp lâu dài.', { exact: true }).waitFor(); test.failConfirming(false); await drawer.getByRole('button', { name: 'Thử lại', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const row = await exercises.collection.findOne({ title: `Uploaded ${kind}` }); expect(row.media_id).toMatch(/^[a-f\d]{24}$/); const file = await files.collection.findOne({ _id: new Types.ObjectId(row.media_id) }); expect(file.status).toBe('CONFIRMED'); expect(file.storage_key).toMatch(new RegExp(`^practice/reading/${kind.toLowerCase()}/`)); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: instructor is denied the Reading management route', async () => { const test = await openBrowser('INSTRUCTOR'); try { await test.page.locator('.ant-result-403').waitFor(); } finally { await test.browser.close(); } });
});
