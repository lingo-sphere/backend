import { validationException } from '@libs/common/src/utils/validation-error.util';
import 'reflect-metadata';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import { ListeningAdminController } from '../listening-admin.controller';
import { ListeningAdminService } from './listening-admin.service';
import { ListeningExercise, ListeningExerciseSchema } from '../schemas/listening-exercise.schema';
import { ListeningQuestionResponse, ListeningQuestionResponseSchema } from '../schemas/listening-question-response.schema';
import { ListeningConversation, ListeningConversationSchema } from '../schemas/listening-conversation.schema';
import { ListeningTalk, ListeningTalkSchema } from '../schemas/listening-talk.schema';
import { DEFAULT_DICTATION_DIFFICULTY, ListeningDictation, ListeningDictationSchema } from '../schemas/dictation.schema';
import { DictationSegment, DictationSegmentSchema } from '../schemas/dictation-segment.schema';
import { PracticeItem, PracticeItemSchema } from '../schemas/practice-item.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { LISTENING_ADMIN_TYPES, ListeningAdminType } from '../dto/listening-admin.dto';
import { ListeningPart1Service } from './listening-part1.service';
import { ListeningPart2Service } from './listening-part2.service';
import { ListeningPart3Service } from './listening-part3.service';
import { ListeningPart4Service } from './listening-part4.service';
import { ListeningDictationService } from './listening-dictation.service';

jest.setTimeout(180000);
describe('Listening Admin: gateway, validation, real MongoDB transactions and UI', () => {
  let mongo: MongoMemoryReplSet;
  let connection: Connection;
  let internal: INestApplication;
  let gateway: INestApplication;
  let service: ListeningAdminService;
  let models: Model<any>[];
  const root = new Types.ObjectId().toString();
  const child = new Types.ObjectId().toString();
  const base = '/practice/admin/listening';
  const options = (count = 4) => 'ABCD'.slice(0, count).split('').map((key, index) => ({ key, text: `Option ${index + 1}`, is_correct: key === 'A' }));
  const payload = (type: string, status = 'PUBLISHED') => ({ title: `Test ${type}`, status, context_id: child, cefr_level: 'B1', difficulty_level: 'MEDIUM', audio_url: 'practice/listening/a.mp3', image_url: type === 'part1' ? 'practice/listening/a.png' : '', transcript: 'Hello world', duration_seconds: 10, ...(type === 'part1' || type === 'part2' ? { options: options(type === 'part2' ? 3 : 4), correct_answer: 'A' } : {}), ...(type === 'part3' || type === 'part4' ? { questions: [0, 1, 2].map(question_index => ({ question_index, question_text: `Question ${question_index}`, question_type: 'DETAIL', options: options(), correct_answer: 'A' })) } : {}), ...(type === 'dictation' ? { segments: [{ segment_index: 0, start_time: 0, end_time: 5, text: 'Hello world', blanks: [{ start_char: 0, end_char: 5, correct_answer: 'Hello', alternative_answers: ['Hi'] }] }] } : {}) });
  const http = (role = 'ADMIN') => {
    const agent = request(gateway.getHttpServer());
    return { get: (path: string) => agent.get(path).set('x-test-role', role), post: (path: string) => agent.post(path).set('x-test-role', role), put: (path: string) => agent.put(path).set('x-test-role', role), delete: (path: string) => agent.delete(path).set('x-test-role', role) };
  };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    connection = await createConnection(mongo.getUri()).asPromise();
    models = [[ListeningExercise, ListeningExerciseSchema], [ListeningQuestionResponse, ListeningQuestionResponseSchema], [ListeningConversation, ListeningConversationSchema], [ListeningTalk, ListeningTalkSchema], [ListeningDictation, ListeningDictationSchema], [DictationSegment, DictationSegmentSchema], [PracticeItem, PracticeItemSchema]].map(([entity, schema]: any[]) => connection.model(entity.name, schema.clone()));
    await Promise.all(models.map(model => model.init()));
    const contexts = { getContextById: async (id: string) => [root, child].includes(id) ? { _id: id } : null, getContextDescendantIds: async (id: string) => id === root ? [root, child] : [id] } as ContextService;
    service = new ListeningAdminService(connection, models[0], models[1], models[2], models[3], models[4], models[5], models[6], contexts);
    const module = await Test.createTestingModule({ controllers: [ListeningAdminController], providers: [{ provide: ListeningAdminService, useValue: service }] }).compile();
    internal = module.createNestApplication({ logger: false }); internal.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, whitelist: true, transform: true })); await internal.init();
    const gatewayModule = await Test.createTestingModule({ controllers: [PracticeGatewayController], providers: [{ provide: ApiGatewayService, useValue: { forwardRequest: async (_service: string, method: string, path: string, body?: object) => {
      const response = await request(internal.getHttpServer())[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path).send(body);
      if (response.status >= 400) throw new HttpException(response.body, response.status); return response.body;
    } } }] }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-role'] !== 'ANONYMOUS') req.user = { user_id: 'test-admin', role: req.headers['x-test-role'] || 'ADMIN' }; next(); });
    gateway.useGlobalGuards(new RolesGuard(new Reflector())); await gateway.init();
  });
  afterAll(async () => { await gateway?.close(); await internal?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    for (const model of models) await model.collection.deleteMany({});
    for (const name of ['practice_attempts', 'listening_attempts', 'listening_part_attempts', 'dictation_attempts']) await connection.collection(name).deleteMany({});
  });

  it.each(LISTENING_ADMIN_TYPES)('%s: creates title-only draft, updates, publishes, reloads, deletes and restores', async type => {
    const created = await http().post(`${base}/${type}`).send({ title: `Draft ${type}` }).expect(201);
    const id = created.body._id;
    const published = await http().put(`${base}/${type}/${id}`).send({ ...payload(type), expected_revision: 0 }).expect(200);
    expect(published.body).toMatchObject({ status: 'PUBLISHED', revision: 1, creator_id: 'test-admin' });
    expect((await http().get(`${base}/${type}/${id}`)).body.audio_url).toBe('practice/listening/a.mp3');
    if (type !== 'dictation') expect(await models[6].countDocuments({ listening_exercise_id: id, status: 'PUBLISHED' })).toBe(type === 'part3' || type === 'part4' ? 3 : 1);
    await http().delete(`${base}/${type}/${id}?revision=1`).expect(200);
    expect((await http().get(`${base}/${type}`)).body.pagination.total).toBe(0);
    expect((await http().get(`${base}/${type}?trash=true`)).body.pagination.total).toBe(1);
    await http().get(`${base}/${type}/${id}`).expect(404);
    await http().post(`${base}/${type}/${id}/restore`).send({ expected_revision: 2 }).expect(201);
    expect((await http().get(`${base}/${type}/${id}`)).body).toMatchObject({ status: 'DRAFT', revision: 3 });
  });
  it.each(LISTENING_ADMIN_TYPES)('%s: blocks incomplete publication', async type => {
    await http().post(`${base}/${type}`).send({ title: 'Incomplete', status: 'PUBLISHED' }).expect(400);
    expect(await models[LISTENING_ADMIN_TYPES.indexOf(type)].countDocuments({})).toBe(0);
  });
  it('enforces option counts, keys, distinct texts and answer membership', async () => {
    for (const type of ['part1', 'part2']) {
      await http().post(`${base}/${type}`).send({ ...payload(type), options: options(2) }).expect(400);
      await http().post(`${base}/${type}`).send({ ...payload(type), correct_answer: 'D', options: options(3) }).expect(400);
      await http().post(`${base}/${type}`).send({ ...payload(type), options: options(type === 'part1' ? 4 : 3).map(option => ({ ...option, text: 'same' })) }).expect(400);
    }
  });
  it('requires exactly three questions, keeps child IDs and synchronizes answers and metadata', async () => {
    await http().post(`${base}/part3`).send({ ...payload('part3'), questions: [] }).expect(400);
    const created = await http().post(`${base}/part3`).send(payload('part3')).expect(201);
    const id = created.body._id;
    const before = await models[6].find({ listening_exercise_id: id }).sort({ question_number: 1 }).lean();
    const body: any = payload('part3'); body.questions[0].correct_answer = 'B'; body.context_id = root;
    await http().put(`${base}/part3/${id}`).send({ ...body, expected_revision: 0 }).expect(200);
    const after = await models[6].find({ listening_exercise_id: id }).sort({ question_number: 1 }).lean();
    expect(after.map(row => String(row._id))).toEqual(before.map(row => String(row._id)));
    expect(after[0]).toMatchObject({ context_id: root, question_data: { correct_answer: 'B' } });
    expect(after[0].question_data.options.filter(option => option.is_correct).map(option => option.key)).toEqual(['B']);
  });
  it('keeps old PracticeItem IDs using legacy nested conversation references', async () => {
    const item = await http().post(`${base}/part3`).send(payload('part3')).expect(201);
    await models[6].collection.updateMany({ listening_exercise_id: item.body._id }, { $unset: { listening_exercise_id: '', question_number: '' } });
    const ids = (await models[6].find().lean()).map(row => String(row._id)).sort();
    await http().put(`${base}/part3/${item.body._id}`).send({ ...payload('part3'), title: 'Legacy', expected_revision: 0 }).expect(200);
    expect((await models[6].find().lean()).map(row => String(row._id)).sort()).toEqual(ids);
  });
  it('rolls back parent and children when a child write fails midway', async () => {
    const created = await http().post(`${base}/part3`).send(payload('part3')).expect(201);
    const spy = jest.spyOn(models[6].collection, 'updateOne').mockRejectedValueOnce(new Error('Injected child write failure'));
    await http().put(`${base}/part3/${created.body._id}`).send({ ...payload('part3'), title: 'Must rollback', expected_revision: 0 }).expect(500);
    spy.mockRestore();
    expect((await service.detail('part3', created.body._id)).title).toBe('Test part3');
    expect((await service.detail('part3', created.body._id)).revision).toBe(0);
    expect(await models[6].countDocuments({ listening_exercise_id: created.body._id })).toBe(3);
  });
  it('dictation: derives exact positions, counts and previews; keeps IDs through reorder/removal', async () => {
    const data: any = payload('dictation');
    data.segments.push({ start_time: 5, end_time: 10, segment_index: 1, text: 'Hello again', blanks: [] });
    const created = await http().post(`${base}/dictation`).send(data).expect(201);
    const segments = created.body.segments;
    expect(created.body).toMatchObject({ total_segments: 2, total_words: 4 });
    expect(segments[0].blanks[0]).toMatchObject({ blank_index: 0, global_index: 0, start_word: 0, end_word: 0 });
    expect(segments[0].difficulty_preview.easy.preview_text).toBe('[_____] world');
    const changed = { ...data, expected_revision: 0, segments: [{ ...data.segments[1], _id: segments[1]._id, start_time: 0, end_time: 5, segment_index: 0 }, { ...data.segments[0], _id: segments[0]._id, start_time: 5, end_time: 10, segment_index: 1 }] };
    const edited = await http().put(`${base}/dictation/${created.body._id}`).send(changed).expect(200);
    expect(edited.body.segments.map(segment => segment._id)).toEqual([segments[1]._id, segments[0]._id]);
    await http().put(`${base}/dictation/${created.body._id}`).send({ ...changed, status: 'DRAFT', expected_revision: 1, segments: [changed.segments[0]] }).expect(200);
    // Repeat a save after removal; a retained tombstone cannot cause a unique-index collision.
    await http().put(`${base}/dictation/${created.body._id}`).send({ ...changed, status: 'DRAFT', expected_revision: 2, segments: [changed.segments[0]] }).expect(200);
    await http().delete(`${base}/dictation/${created.body._id}?revision=3`).expect(200);
    await http().post(`${base}/dictation/${created.body._id}/restore`).send({ expected_revision: 4 }).expect(201);
    expect((await service.detail('dictation', created.body._id)).segments.map(segment => String(segment._id))).toEqual([segments[1]._id]);
  });
  it('rejects invalid/out-of-duration/overlapping segments, blank positions and foreign segment IDs', async () => {
    const data: any = payload('dictation');
    for (const invalid of [{ ...data.segments[0], end_time: 11 }, { ...data.segments[0], end_time: 0 }, { ...data.segments[0], blanks: [{ start_char: 1, end_char: 5, correct_answer: 'ello' }] }, { ...data.segments[0], blanks: [{ start_char: 0, end_char: 5, correct_answer: 'Wrong' }] }]) await http().post(`${base}/dictation`).send({ ...data, segments: [invalid] }).expect(400);
    await http().post(`${base}/dictation`).send({ ...data, segments: [{ ...data.segments[0], _id: new Types.ObjectId().toString() }] }).expect(400);
    expect(await models[4].countDocuments({})).toBe(0);
  });
  it('rolls back dictation when saving a segment fails', async () => {
    const spy = jest.spyOn(models[5].collection, 'updateOne').mockRejectedValueOnce(new Error('Injected segment failure'));
    await http().post(`${base}/dictation`).send(payload('dictation')).expect(500);
    spy.mockRestore();
    expect(await models[4].countDocuments({})).toBe(0);
    expect(await models[5].countDocuments({})).toBe(0);
  });
  it('requires revisions, supports legacy records and prevents stale/concurrent writes', async () => {
    const created = await http().post(`${base}/part1`).send(payload('part1')).expect(201);
    await models[0].collection.updateOne({ _id: new Types.ObjectId(created.body._id) }, { $unset: { revision: '' } });
    await http().put(`${base}/part1/${created.body._id}`).send(payload('part1')).expect(400);
    const responses = await Promise.all(['First', 'Second'].map(title => http().put(`${base}/part1/${created.body._id}`).send({ ...payload('part1'), title, expected_revision: 0 })));
    expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
    await http().delete(`${base}/part1/${created.body._id}?revision=0`).expect(409);
  });
  it.each(['practice_attempts', 'dictation_attempts'])('preserves %s and prevents grading changes after attempts', async collection => {
    const type = collection === 'dictation_attempts' ? 'dictation' : 'part1';
    const created = await http().post(`${base}/${type}`).send(payload(type)).expect(201);
    await connection.collection(collection).insertOne({ exercise_id: created.body._id, dictation_id: new Types.ObjectId(created.body._id), score: 100 });
    await http().put(`${base}/${type}/${created.body._id}`).send({ ...payload(type), transcript: 'Changed answer', expected_revision: 0 }).expect(409);
    const body = payload(type) as any;
    if (type === 'dictation') body.segments[0]._id = created.body.segments[0]._id;
    await http().put(`${base}/${type}/${created.body._id}`).send({ ...body, title: 'Metadata only', expected_revision: 0 }).expect(200);
    await http().delete(`${base}/${type}/${created.body._id}?revision=1`).expect(200);
    await http().post(`${base}/${type}/${created.body._id}/restore`).send({ expected_revision: 2 }).expect(201);
    expect(await connection.collection(collection).countDocuments({})).toBe(1);
  });
  it('filters the whole bank by descendants, enum, numeric range, literal search and paginates stable totals', async () => {
    for (let index = 0; index < 12; index++) await http().post(`${base}/part1`).send({ ...payload('part1'), title: index === 11 ? 'Last [literal]' : `Earlier ${index}`, duration_seconds: index + 1 }).expect(201);
    const list = await http().get(`${base}/part1`).query({ filters: JSON.stringify({ context_id: [root], duration_seconds: ['10', '12'] }), limit: 2, page: 2, sort: 'duration_seconds', order: 'asc' }).expect(200);
    expect(list.body.pagination).toMatchObject({ total: 3, totalPages: 2 }); expect(list.body.items[0].duration_seconds).toBe(12);
    const exact = await http().get(`${base}/part1`).query({ search: '[literal]' }).expect(200); expect(exact.body.pagination.total).toBe(1);
    await http().get(`${base}/part1`).query({ filters: JSON.stringify({ duration_seconds: ['20', '1'] }) }).expect(400);
    await http().get(`${base}/part1`).query({ filters: JSON.stringify({ $where: ['x'] }) }).expect(400);
  });
  it('stores key-only media, rejects URLs/traversal and clears references explicitly', async () => {
    for (const key of ['https://r2.test/a.mp3', 'blob:a', 'data:audio/wav,x', '../a.mp3', 'a.mp3?sig=x']) await http().post(`${base}/part1`).send({ ...payload('part1'), audio_url: key }).expect(400);
    const created = await http().post(`${base}/part1`).send(payload('part1')).expect(201);
    await http().put(`${base}/part1/${created.body._id}`).send({ ...payload('part1'), status: 'DRAFT', audio_url: '', image_url: '', expected_revision: 0 }).expect(200);
    expect(await service.detail('part1', created.body._id)).toMatchObject({ audio_url: '', image_url: '' });
  });
  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('denies %s every management operation', async role => {
    const id = new Types.ObjectId().toString();
    await http(role).get(`${base}/part1`).expect(403); await http(role).get(`${base}/part1/${id}`).expect(403);
    await http(role).post(`${base}/part1`).send(payload('part1')).expect(403); await http(role).put(`${base}/part1/${id}`).send(payload('part1')).expect(403);
    await http(role).delete(`${base}/part1/${id}?revision=0`).expect(403); await http(role).post(`${base}/part1/${id}/restore`).send({ expected_revision: 0 }).expect(403);
  });
  it('rejects unsupported types, nulls, missing context and malformed IDs', async () => {
    await http().get(`${base}/topic`).expect(400); await http().get(`${base}/part1/bad`).expect(400);
    await http().get(`${base}/part1/${new Types.ObjectId()}`).expect(404);
    await http().post(`${base}/part1`).send({ ...payload('part1'), context_id: new Types.ObjectId().toString() }).expect(400);
    await http().post(`${base}/part1`).send({ ...payload('part1'), settings: null }).expect(400);
  });
  it('validates all dictation difficulty levels and recalculates previews after settings change', async () => {
    await http().post(`${base}/dictation`).send({ ...payload('dictation'), difficulty_settings: { easy: DEFAULT_DICTATION_DIFFICULTY.easy } }).expect(400);
    const created = await http().post(`${base}/dictation`).send({ ...payload('dictation'), difficulty_settings: { ...DEFAULT_DICTATION_DIFFICULTY, easy: { ...DEFAULT_DICTATION_DIFFICULTY.easy, hide_ratio: 0 } } }).expect(201);
    expect(created.body.segments[0].difficulty_preview.easy.preview_text).toBe('Hello world');
    expect(created.body.segments[0].difficulty_preview.hard.preview_text).toBe('[_____] world');
  });
  it('fails safely before writes if MongoDB rejects transactions', async () => {
    const session = { withTransaction: jest.fn().mockRejectedValue(Object.assign(new Error('Transaction numbers are only allowed'), { code: 20 })), endSession: jest.fn() };
    const spy = jest.spyOn(connection, 'startSession').mockResolvedValueOnce(session as any);
    await http().post(`${base}/part1`).send(payload('part1')).expect(503);
    spy.mockRestore(); expect(await models[0].countDocuments({})).toBe(0); expect(session.endSession).toHaveBeenCalled();
  });
  it('protects grading when only an active session or PracticeItem attempt references the exercise', async () => {
    const created = await http().post(`${base}/part1`).send(payload('part1')).expect(201);
    const question = await models[6].collection.findOne({ listening_exercise_id: created.body._id });
    await connection.collection('practice_attempts').insertOne({ question_id: question._id });
    await http().put(`${base}/part1/${created.body._id}`).send({ ...payload('part1'), correct_answer: 'B', expected_revision: 0 }).expect(409);
    await connection.collection('practice_attempts').deleteMany({});
    await connection.collection('practice_sessions').insertOne({ exercise_ids: [created.body._id], status: 'IN_PROGRESS' });
    await http().put(`${base}/part1/${created.body._id}`).send({ ...payload('part1'), correct_answer: 'B', expected_revision: 0 }).expect(409);
    await connection.collection('practice_sessions').deleteMany({});
  });
  it('learner detail readers do not return drafts or trash created by Admin', async () => {
    const readers = [ListeningPart1Service, ListeningPart2Service, ListeningPart3Service, ListeningPart4Service, ListeningDictationService];
    const methods = ['getPart1ById', 'getQuestionResponseById', 'getConversationById', 'getTalkById', 'getDictationById'];
    const fields = ['exerciseModel', 'questionResponseModel', 'conversationModel', 'talkModel', 'dictationModel'];
    for (let index = 0; index < readers.length; index++) {
      const created = await http().post(`${base}/${LISTENING_ADMIN_TYPES[index]}`).send({ title: 'Private draft' }).expect(201);
      const reader = Object.create(readers[index].prototype); reader[fields[index]] = models[index]; reader.segmentModel = models[5];
      await expect(reader[methods[index]](created.body._id)).rejects.toMatchObject({ status: 404 });
    }
  });

  it('dictation blank counts filter and sort the entire collection before pagination, including legacy rows', async () => {
    for (let i = 0; i < 12; i++) await http().post(`${base}/dictation`).send({ title: `Empty ${i}` }).expect(201);
    const created = await http().post(`${base}/dictation`).send(payload('dictation', 'DRAFT')).expect(201);
    // An inconsistent cached count and deleted child must never affect the derived total.
    await models[5].collection.updateOne({ dictation_id: new Types.ObjectId(created.body._id) }, { $set: { total_blanks: 999 } });
    await models[5].collection.insertOne({ dictation_id: new Types.ObjectId(created.body._id), isDeleted: true, blanks: [{}, {}, {}] });
    const filters = encodeURIComponent(JSON.stringify({ total_blanks: ['1', '1'] }));
    const filtered = await http().get(`${base}/dictation?filters=${filters}&limit=5&sort=total_blanks&order=desc`).expect(200);
    expect(filtered.body.pagination).toMatchObject({ total: 1, totalPages: 1 });
    expect(filtered.body.items[0]).toMatchObject({ _id: created.body._id, total_blanks: 1 });
    const sorted = await http().get(`${base}/dictation?sort=total_blanks&order=desc&limit=5`).expect(200);
    expect(sorted.body.items[0]._id).toBe(created.body._id); expect(sorted.body.pagination.total).toBe(13);
    const zero = await http().get(`${base}/dictation?filters=${encodeURIComponent(JSON.stringify({ total_blanks: ['0', '0'] }))}&limit=5&page=2`).expect(200);
    expect(zero.body.pagination.total).toBe(12); expect(zero.body.items).toHaveLength(5);
    expect(zero.body.items.every(row => row.total_blanks === 0)).toBe(true);
  });

  it('reads and counts Dictation segments with both legacy string and ObjectId references', async () => {
    const created = await http().post(base + '/dictation').send(payload('dictation')).expect(201);
    await models[5].collection.updateMany({ dictation_id: new Types.ObjectId(created.body._id) }, { $set: { dictation_id: created.body._id } });
    expect((await service.detail('dictation', created.body._id)).segments).toHaveLength(1);
    const list = await http().get(base + '/dictation').expect(200);
    expect(list.body.items[0].total_blanks).toBe(1);
    const saved = await http().put(base + '/dictation/' + created.body._id).send({ ...payload('dictation'), segments: [{ ...payload('dictation').segments[0], _id: created.body.segments[0]._id }], expected_revision: 0 }).expect(200);
    expect(saved.body.segments).toHaveLength(1);
  });

  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN') => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'listening-test'); localStorage.setItem('i18nextLng', 'vi'); });
    const page = await context.newPage(); page.setDefaultTimeout(15000); const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.error('Listening UI runtime:', error.message); });
    let failSave = false; let failConfirm = false;
    await page.route('**/*', async route => {
      const req = route.request();
      if (new URL(req.url()).pathname.includes('/media/stream/')) {
        if (/\.(png|jpe?g|webp)$/.test(new URL(req.url()).pathname)) return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64') });
        const wav = Buffer.alloc(44 + 16000 * (new URL(req.url()).pathname.endsWith('/library.mp3') ? 90 : 10));
        wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
        return route.fulfill({ contentType: 'audio/wav', body: wav });
      }
      if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      const url = new URL(req.url()); const path = url.pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (path.includes(base)) {
        if (failSave && ['POST', 'PUT'].includes(req.method())) return json({ message: 'Lỗi lưu kiểm thử', field_errors: [{ path: ['title'], messages: ['Tiêu đề bị từ chối tại máy chủ'] }] }, 400);
        const response = await http(role)[req.method().toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path.slice(path.indexOf(base)) + url.search).send(req.postDataJSON());
        return json(response.body, response.status);
      }
      if (path.endsWith('/auth/me') || path.includes('/profile')) return json({ user_id: 'test-admin', email: 'admin@test.local', full_name: 'Listening Admin', role });
      if (path.endsWith('/practice/contexts')) return json([{ _id: root, name: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }, { _id: child, parent_id: root, name: 'Airport', name_vi: 'Sân bay', code: 'AIRPORT', level: 1 }]);
      if (path.endsWith('/media/admin/library')) return json({ items: [{ _id: '507f1f77bcf86cd799439011', filename: 'library-listening.mp3', storage_key: 'practice/listening/library.mp3', content_type: 'AUDIO', mime_type: 'audio/mpeg', file_size_bytes: 1024 }], pagination: { total: 1 } });
      if (path.endsWith('/media/presigned-url')) return json({ storage_key: req.postDataJSON().mime_type.startsWith('image/') ? 'practice/listening/browser.png' : 'practice/listening/browser.wav', upload_url: 'https://listening-upload.test/file', public_url: '', file_url: '', url: '', expires_in_seconds: 60 });
      if (url.hostname === 'listening-upload.test') return route.fulfill({ status: 200, body: '' });
      if (path.endsWith('/media/confirm')) { if (failConfirm) { failConfirm = false; return json({ message: 'Confirm failed' }, 503); } return json({ modifiedCount: 1 }); }
      return json([]);
    });
    await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/listening`);
    if (role === 'ADMIN') await page.getByRole('heading', { name: 'Quản lý Luyện nghe', exact: true }).waitFor();
    return { browser, page, errors, failSaving: (value: boolean) => { failSave = value; }, failConfirmation: () => { failConfirm = true; } };
  };
  browserTest('browser: selects an existing media key and preserves the saved reference after reload', async () => {
    const test = await openBrowser();
    try {
      const { page } = test; await page.getByRole('button', { name: 'Thêm bài nghe', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Library key draft');
      await drawer.getByRole('button', { name: 'Chọn từ thư viện', exact: true }).first().click();
      await page.locator('.ant-modal').getByText('library-listening.mp3', { exact: true }).waitFor(); await page.locator('.ant-modal').getByRole('button', { name: 'Chọn', exact: true }).click();
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect((await models[0].collection.findOne({ title: 'Library key draft' })).audio_url).toBe('practice/listening/library.mp3');
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Library key draft' }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.locator('audio[src*="practice/listening/library.mp3"]').waitFor({ state: 'attached' }); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });

  browserTest('browser: creates and edits drafts in every tab, preserving them after reload', async () => {
    const test = await openBrowser();
    try {
      for (const [index, type] of LISTENING_ADMIN_TYPES.entries()) {
        await test.page.getByRole('tab').nth(index).click();
        await test.page.getByRole('button', { name: 'Thêm bài nghe', exact: true }).click();
        await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`UI ${type}`);
        await test.page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
        await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.locator('tbody tr').filter({ hasText: `UI ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click();
        await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`UI edited ${type}`);
        await test.page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
        await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.reload(); await test.page.locator('tbody tr').filter({ hasText: `UI edited ${type}` }).waitFor();
        expect(await models[index].countDocuments({ title: `UI edited ${type}` })).toBe(1);
      }
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: filters, reloads, deletes and restores; keeps context across tabs', async () => {
    await http().post(`${base}/part1`).send(payload('part1')).expect(201);
    const test = await openBrowser();
    try {
      const { page } = test;
      await page.locator('tbody tr').filter({ hasText: 'Test part1' }).waitFor();
      await page.locator('[aria-label="Lọc trạng thái"]').click(); await page.getByRole('button', { name: 'Đã xuất bản', exact: true }).click(); await page.keyboard.press('Escape');
      await page.getByRole('columnheader', { name: /Trạng thái/ }).locator('.ant-table-filter-trigger').click();
      await page.locator('.ant-table-filter-dropdown:visible').getByText('Đã xuất bản', { exact: true }).waitFor(); await page.keyboard.press('Escape');
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Test part1' }).waitFor(); expect(page.url()).toContain('PUBLISHED');
      await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Test part1' }).getByRole('button', { name: 'Xóa', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Xóa', exact: true }).click();
      await page.getByText('Đã chuyển vào thùng rác', { exact: true }).waitFor(); await page.getByText('Thùng rác', { exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Test part1' }).getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Khôi phục', exact: true }).click();
      await page.getByText('Đã khôi phục về nháp', { exact: true }).waitFor(); await page.getByText('Bài nghe', { exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Test part1' }).waitFor();
      await page.locator('[aria-label="Lọc chủ đề"]').click(); await page.getByRole('button', { name: 'Du lịch (Tất cả)', exact: true }).click(); await page.keyboard.press('Escape');
      await page.getByRole('tab').nth(1).click(); await page.waitForFunction(value => new URL(location.href).searchParams.get('filters')?.includes(value), root);
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: uploads keys, keeps failed form, retries confirmation and blocks instructor', async () => {
    const test = await openBrowser();
    try {
      const { page } = test; await page.getByRole('button', { name: 'Thêm bài nghe', exact: true }).click();
      await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill('Media draft');
      await page.locator('.ant-drawer input[type="file"]').first().setInputFiles({ name: 'a.wav', mimeType: 'audio/wav', buffer: Buffer.from('RIFFtest') });
      await page.locator('audio[src*="practice/listening/browser.wav"]').waitFor({ state: 'attached' });
      test.failSaving(true); await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.getByText('Lỗi lưu kiểm thử', { exact: true }).waitFor();
      expect(await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).inputValue()).toBe('Media draft');
      await page.locator('.ant-form-item-explain-error').getByText('Tiêu đề bị từ chối tại máy chủ', { exact: true }).waitFor();
      test.failSaving(false); test.failConfirmation(); await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
      await page.getByText('Bài đã lưu; media chưa được xác nhận lưu trữ.', { exact: true }).waitFor();
      await page.locator('.ant-drawer').getByRole('button', { name: 'Thử lại', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect((await models[0].collection.findOne({ title: 'Media draft' })).audio_url).toBe('practice/listening/browser.wav'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
    const instructor = await openBrowser('INSTRUCTOR'); try { await instructor.page.locator('.ant-result-403').waitFor(); } finally { await instructor.browser.close(); }
  });
  browserTest('browser: creates a dictation segment and blank from selected text, preserves it after reload', async () => {
    const test = await openBrowser();
    try {
      const { page } = test; await page.getByRole('tab', { name: 'Dictation', exact: true }).click(); await page.getByRole('button', { name: 'Thêm bài nghe', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('UI dictation blank');
      await drawer.getByRole('button', { name: 'Thêm đoạn nghe', exact: true }).click();
      const text = drawer.getByLabel('Transcript đoạn (bôi đen từ để tạo chỗ trống)', { exact: true }); await text.fill('Hello world');
      await text.press('Home'); await text.press('Shift+ArrowRight'); await text.press('Shift+ArrowRight'); await text.press('Shift+ArrowRight'); await text.press('Shift+ArrowRight'); await text.press('Shift+ArrowRight');
      await drawer.getByRole('button', { name: 'Tạo chỗ trống từ vùng chọn', exact: true }).click(); await drawer.getByText('Hello', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const row = await models[4].collection.findOne({ title: 'UI dictation blank' }); const detail = await service.detail('dictation', String(row._id));
      expect(detail.segments[0].blanks[0].correct_answer).toBe('Hello');
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'UI dictation blank' }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.getByText('Hello', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
      mkdirSync(resolve('.tmp/listening-tests'), { recursive: true }); await page.screenshot({ path: resolve('.tmp/listening-tests/dictation-editor.png'), fullPage: true, animations: 'disabled' });
    } finally { await test.browser.close(); }
  });
  browserTest('browser: dark and narrow view keeps editor and table usable', async () => {
    const test = await openBrowser();
    try {
      await test.page.setViewportSize({ width: 430, height: 900 });
      await test.page.evaluate(() => localStorage.setItem('lingosphere-admin-theme', JSON.stringify('dark'))); await test.page.reload();
      await test.page.getByRole('button', { name: 'Thêm bài nghe', exact: true }).click();
      const box = await test.page.locator('.ant-drawer-content-wrapper').boundingBox(); expect(box.width).toBeLessThanOrEqual(430);
      await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill('Narrow draft');
      await test.page.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect(await models[0].countDocuments({ title: 'Narrow draft' })).toBe(1); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const [index, type] of LISTENING_ADMIN_TYPES.entries()) browserTest(`browser: ${type} saves and publishes a complete form without losing hidden fields`, async () => {
    const created = await http().post(`${base}/${type}`).send(payload(type, 'DRAFT')).expect(201);
    const test = await openBrowser();
    try {
      const { page } = test; await page.getByRole('tab').nth(index).click();
      await page.locator('tbody tr').filter({ hasText: `Test ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await page.locator('.ant-drawer').getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const detail = await service.detail(type, created.body._id); expect(detail.status).toBe('PUBLISHED');
      if (type === 'part1' || type === 'part2') expect(detail.options.map(option => option.key)).toEqual('ABCD'.slice(0, type === 'part2' ? 3 : 4).split(''));
      if (type === 'dictation') expect(detail.segments[0]._id.toString()).toBe(created.body.segments[0]._id);
      await page.reload(); await page.locator('tbody tr').filter({ hasText: `Test ${type}` }).getByRole('switch', {checked: true}).waitFor(); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser AUDIT: view-only mode disables all editable dropdowns',async()=>{
    await http().post(base+'/part1').send(payload('part1')).expect(201);
    const test=await openBrowser();
    try{
      const row=test.page.locator('tbody tr').filter({hasText:'Test part1'});
      await row.getByRole('button',{name:'Test part1',exact:true}).click();
      const drawer=test.page.locator('.ant-drawer');
      expect(await drawer.getByLabel('Tiêu đề',{exact:true}).isDisabled()).toBe(true);
      expect(await drawer.getByLabel('Trạng thái',{exact:true}).isDisabled()).toBe(true);
    }finally{await test.browser.close()}
  });
  browserTest('browser AUDIT: audio replacement refreshes detected duration',async()=>{
    const created=await http().post(base+'/part1').send(payload('part1')).expect(201);
    const test=await openBrowser();
    try{
      const page=test.page;await page.locator('tbody tr').filter({hasText:'Test part1'}).locator('td').last().locator('button').nth(1).click();
      const drawer=page.locator('.ant-drawer');
      await drawer.getByRole('button',{name:'Chọn từ thư viện',exact:true}).first().click();
      await page.locator('.ant-modal').getByRole('button',{name:'Chọn',exact:true}).click();
      const audio=drawer.locator('audio[src*="library.mp3"]');await audio.waitFor({state:'attached'});
      await page.waitForFunction(() => Array.from(document.querySelectorAll('input')).some(input => input.id.endsWith('duration_seconds') && Number(input.value) === 90));
      expect(Number(await drawer.getByLabel('Thời lượng audio (giây)',{exact:true}).inputValue())).toBe(90);
    }finally{await test.browser.close()}
  });
});
