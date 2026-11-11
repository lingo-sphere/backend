import { validationException } from '@libs/common/src/utils/validation-error.util';
import 'reflect-metadata';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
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
import { WritingExercise, WritingExerciseModel, WritingExerciseSchema } from '@apps/practice-service/src/modules/core/schemas/writing-exercise.schema';
import { WritingAdminController } from '@apps/practice-service/src/modules/core/writing-admin.controller';
import { WritingPracticeService } from '@apps/practice-service/src/modules/core/services/writing-practice.service';
import { WritingAdminService } from '@apps/practice-service/src/modules/core/services/writing-admin.service';
import { ContextService } from '@apps/practice-service/src/modules/taxonomy/services/context.service';
import { WRITING_ADMIN_TYPES } from '@apps/practice-service/src/modules/core/dto/writing-admin.dto';

jest.setTimeout(180000);
describe('Writing Admin: real gateway, practice/media services, MongoDB; external upload fixture', () => {
  let mongo: MongoMemoryServer; let connection: Connection;
  let internal: INestApplication; let mediaApp: INestApplication; let gateway: INestApplication;
  let exercises: WritingExerciseModel; let files: MediaFileModel; let service: WritingAdminService; let storage: MediaStorageService;
  const root = new Types.ObjectId().toString(); const child = new Types.ObjectId().toString();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jSxkAAAAASUVORK5CYII=', 'base64');
  const base = '/practice/admin/writing';
  const http = (role = 'ADMIN') => { const agent = request(gateway.getHttpServer()); return { get: (path: string) => agent.get(path).set('x-test-role', role), post: (path: string) => agent.post(path).set('x-test-role', role), put: (path: string) => agent.put(path).set('x-test-role', role), delete: (path: string) => agent.delete(path).set('x-test-role', role) }; };
  const send = async (app: INestApplication, method: string, path: string, body?: object) => {
    const response = await request(app.getHttpServer())[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path).send(body);
    if (response.status >= 400) throw new HttpException(response.body, response.status); return response.body;
  };
  const draft = (type = 'EXPRESS_OPINION') => ({ title: `Test ${type}`, exercise_type: type });
  const image = async () => String((await files.create({ filename: 'picture.png', storage_key: `practice/writing/image/${new Types.ObjectId()}.png`, file_path: 'practice/writing/image/picture.png', mime_type: 'image/png', file_size_bytes: 10, media_owner_type: 'SYSTEM', content_type: 'IMAGE', status: 'CONFIRMED' }))._id);
  const published = async (type: string, status = 'PUBLISHED') => ({ ...draft(type), status, context_id: child, prompt_text: 'Please complete this writing task.', source_text: 'Dear team, please reply to this email.', reference_answer: 'A sample answer.', alternative_answers: ['Alternative one', 'Alternative two'], min_words: 0, max_words: 0, ...(type === 'DESCRIBE_PICTURE' ? { prompt_image_id: await image(), image_description: 'A person is sitting at a desk.' } : {}) });

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); connection = await createConnection(mongo.getUri()).asPromise();
    exercises = connection.model(WritingExercise.name, WritingExerciseSchema.clone()) as unknown as WritingExerciseModel;
    files = connection.model(MediaFile.name, MediaFileSchema.clone()) as unknown as MediaFileModel; await Promise.all([exercises.init(), files.init()]);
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
    service = new WritingAdminService(exercises, contexts, discovery);
    const practiceModule = await Test.createTestingModule({ controllers: [WritingAdminController], providers: [{ provide: WritingAdminService, useValue: service }] }).compile();
    internal = practiceModule.createNestApplication({ logger: false }); internal.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await internal.init();
    const gatewayModule = await Test.createTestingModule({ controllers: [PracticeGatewayController], providers: [{ provide: ApiGatewayService, useValue: { forwardRequest: (_target: string, method: string, path: string, body?: object) => send(internal, method, path, body) } }] }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-role'] !== 'ANONYMOUS') req.user = { user_id: 'admin-test', role: req.headers['x-test-role'] || 'ADMIN' }; next(); });
    gateway.useGlobalGuards(new RolesGuard(new Reflector())); await gateway.init();
  });
  afterAll(async () => { await gateway?.close(); await internal?.close(); await mediaApp?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await exercises.collection.deleteMany({}); await files.collection.deleteMany({}); await connection.collection('writing_submissions').deleteMany({}); await connection.collection('writing_ai_evaluations').deleteMany({});
  });
  it.each(WRITING_ADMIN_TYPES)('%s: draft, publish, edit, archive, trash and restore persist all content', async type => {
    const created = await http().post(base).send(draft(type)).expect(201); const id = created.body._id;
    const data = await published(type); await http().put(`${base}/${id}`).send({ ...data, expected_revision: 0 }).expect(200);
    expect(await service.detail(id)).toMatchObject({ min_words: 0, max_words: 0, reference_answer: data.reference_answer, alternative_answers: data.alternative_answers });
    await http().put(`${base}/${id}`).send({ ...data, status: 'ARCHIVED', expected_revision: 1 }).expect(200);
    await http().delete(`${base}/${id}?revision=2`).expect(200); await http().get(`${base}/${id}`).expect(404);
    expect((await http().get(`${base}?trash=true`)).body.pagination.total).toBe(1);
    await http().post(`${base}/${id}/restore`).send({ expected_revision: 3 }).expect(201);
    expect(await service.detail(id)).toMatchObject({ status: 'DRAFT', revision: 4, creator_id: 'admin-test' });
  });
  it.each(WRITING_ADMIN_TYPES)('%s: incomplete publication rejected', async type => { await http().post(base).send({ ...draft(type), status: 'PUBLISHED' }).expect(400); });
  it('validates type-specific picture, email and sentence requirements', async () => {
    const picture = await published('DESCRIBE_PICTURE'); await http().post(base).send({ ...picture, prompt_image_id: '' }).expect(400);
    await http().post(base).send({ ...await published('WRITE_EMAIL'), source_text: '' }).expect(400);
    await http().post(base).send({ ...await published('SENTENCE_COMPLETION'), reference_answer: '' }).expect(400);
  });
  it.each([{ min_words: -1 }, { max_words: 1.2 }, { min_words: 20, max_words: 10 }, { rubric: { grammar: 30 } }, { exercise_type: 'DIARY' }, { title: null }, { rubric: { grammar: -1 } }])('rejects invalid field payload %j', async invalid => { await http().post(base).send({ ...draft(), ...invalid }).expect(400); });
  it('accepts unlimited maximum with nonzero minimum, partial rubric defaults and preserves all arrays', async () => {
    const data = { ...draft(), min_words: 30, max_words: 0, rubric: { grammar: 100 }, word_pool: ['A', 'B'], keywords: ['hello'], target_grammar_structures: ['S + V'], word_pool_instruction: 'Choose words', grammar_knowledge_id: root };
    const result = await http().post(base).send(data).expect(201); expect(await service.detail(result.body._id)).toMatchObject(data);
    const options = await http().get(`${base}/grammar-options`).expect(200); expect(options.body[0]._id).toBe(root);
  });
  it('rejects URL/key IDs, wrong MIME/kind and unsafe storage keys even in drafts', async () => {
    for (const ref of ['https://r2.test/image.png', 'practice/writing/a.png', 'blob:bad']) await http().post(base).send({ ...draft(), prompt_image_id: ref }).expect(400);
    const ref = await image(); await files.collection.updateOne({ _id: new Types.ObjectId(ref) }, { $set: { mime_type: 'audio/mpeg' } });
    await http().post(base).send({ ...draft(), prompt_image_id: ref }).expect(400);
    await files.collection.updateOne({ _id: new Types.ObjectId(ref) }, { $set: { mime_type: 'image/png', storage_key: 'https://r2.test/a.png' } });
    await http().post(base).send({ ...draft(), prompt_image_id: ref }).expect(400);
    await http().post(base).send({ ...draft(), prompt_image_id: new Types.ObjectId().toString() }).expect(503);
  });
  it('enforces revision zero for legacy rows and resolves concurrent updates atomically', async () => {
    const created = await http().post(base).send(draft()).expect(201); const id = created.body._id;
    await exercises.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { revision: '' } });
    await http().put(`${base}/${id}`).send(draft()).expect(400);
    const results = await Promise.all(['First', 'Second'].map(title => http().put(`${base}/${id}`).send({ ...draft(), title, expected_revision: 0 })));
    expect(results.map(result => result.status).sort()).toEqual([200, 409]); await http().delete(`${base}/${id}?revision=0`).expect(409);
  });
  it('retains submissions/evaluations/media and blocks content edits once a submission exists', async () => {
    const data = await published('SENTENCE_COMPLETION'); const created = await http().post(base).send(data).expect(201); const id = created.body._id;
    const submission = await connection.collection('writing_submissions').insertOne({ exercise_id: new Types.ObjectId(id), content: 'Student answer' });
    await connection.collection('writing_ai_evaluations').insertOne({ submission_id: submission.insertedId, overall_score: 80 });
    await http().put(`${base}/${id}`).send({ ...data, reference_answer: 'Different answer', expected_revision: 0 }).expect(409);
    await http().put(`${base}/${id}`).send({ ...data, title: 'Metadata edit', expected_revision: 0 }).expect(200);
    await http().delete(`${base}/${id}?revision=1`).expect(200); await http().post(`${base}/${id}/restore`).send({ expected_revision: 2 }).expect(201);
    expect(await connection.collection('writing_submissions').countDocuments({})).toBe(1); expect(await connection.collection('writing_ai_evaluations').countDocuments({})).toBe(1);
  });
  it('uses learner defaults when protecting historical legacy rows without CEFR; title fallback remains protected', async () => {
    const created = await http().post(base).send(await published('EXPRESS_OPINION')).expect(201); const id = created.body._id;
    await exercises.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { cefr_level: '' }, $set: { total_attempts: 1 } });
    const data = await published('EXPRESS_OPINION'); await http().put(`${base}/${id}`).send({ ...data, title: 'Metadata edit', expected_revision: 0 }).expect(200);
    await http().put(`${base}/${id}`).send({ ...data, cefr_level: 'C1', expected_revision: 1 }).expect(409);
    await exercises.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { prompt_text: '' } });
    await http().put(`${base}/${id}`).send({ ...data, prompt_text: '', title: 'Changed grading fallback', expected_revision: 1 }).expect(400);
    await http().put(`${base}/${id}`).send({ ...data, prompt_text: '', status: 'DRAFT', title: 'Changed grading fallback', expected_revision: 1 }).expect(409);
  });
  it('filters whole bank by descendant context, text, type, numeric range with stable pagination', async () => {
    for (let i = 0; i < 12; i++) await http().post(base).send({ ...draft(), title: `Entry [${i}]`, context_id: child, min_words: i }).expect(201);
    const result = await http().get(base).query({ filters: JSON.stringify({ context_id: [root], min_words: ['9', '11'] }), limit: 2, page: 2, sort: 'min_words', order: 'asc' }).expect(200);
    expect(result.body.pagination.total).toBe(3); expect(result.body.items[0].min_words).toBe(11);
    expect((await http().get(base).query({ search: '[11]' })).body.pagination.total).toBe(1);
    expect((await http().get(base).query({ filters: JSON.stringify({ exercise_type: ['WRITE_EMAIL'] }) })).body.pagination.total).toBe(0);
    await http().get(base).query({ filters: JSON.stringify({ $where: ['bad'] }) }).expect(400);
  });
  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('denies %s all admin routes including grammar lookup', async role => {
    const id = new Types.ObjectId().toString(); await http(role).get(base).expect(403); await http(role).get(`${base}/${id}`).expect(403); await http(role).get(`${base}/grammar-options`).expect(403); await http(role).post(base).send(draft()).expect(403); await http(role).put(`${base}/${id}`).send(draft()).expect(403); await http(role).delete(`${base}/${id}?revision=0`).expect(403); await http(role).post(`${base}/${id}/restore`).send({ expected_revision: 0 }).expect(403);
  });
  it('invalid IDs, missing records and unknown taxonomy are client errors', async () => {
    await http().get(`${base}/invalid`).expect(400); await http().get(`${base}/${new Types.ObjectId()}`).expect(404);
    await http().post(base).send({ ...draft(), grammar_knowledge_id: new Types.ObjectId().toString() }).expect(400);
    await http().post(base).send({ ...draft(), context_id: new Types.ObjectId().toString() }).expect(400);
  });
  it('learner cannot read/submit drafts; legacy creation uses the same validated draft flow', async () => {
    const reader = Object.create(WritingPracticeService.prototype); reader.exerciseModel = exercises; reader.adminService = service; reader.gradingRequests = { findOne: async () => null }; reader.submissionModel = { findOne: async () => null };
    const created = await http().post(base).send(draft()).expect(201);
    await expect(reader.getWritingExerciseById(created.body._id)).rejects.toMatchObject({ status: 404 });
    await expect(reader.submitWritingSubmission('learner', { exercise_id: created.body._id, user_content: 'My answer' })).rejects.toMatchObject({ status: 404 });
    await expect(reader.createWritingExercise({ ...draft(), min_words: -10 }, 'legacy')).rejects.toMatchObject({ status: 400 });
    expect(await reader.createWritingExercise({ ...draft(), min_words: 0, max_words: 0 }, 'legacy')).toMatchObject({ status: 'DRAFT', min_words: 0, creator_id: 'legacy' });
  });
  it('stores six practical weights and validates TOEIC native task configuration', async () => {
    const rubric = { task_achievement: 30, grammar: 20, vocabulary: 15, coherence_cohesion: 15, naturalness: 10, register: 10 };
    const practical = await http().post(base).send({ ...draft('WRITE_EMAIL'), rubric }).expect(201);
    expect((await service.detail(practical.body._id)).rubric).toMatchObject(rubric);
    await http().post(base).send({ ...draft('SENTENCE_COMPLETION'), grading_standard: 'TOEIC' }).expect(400);
    await http().post(base).send({ ...draft(), grading_standard: 'TOEIC', rubric }).expect(400);
    const picture = { ...await published('DESCRIBE_PICTURE'), grading_standard: 'TOEIC', keywords: ['person', 'work'] };
    await http().post(base).send({ ...picture, image_description: '' }).expect(400);
    await http().post(base).send({ ...picture, keywords: ['person'] }).expect(400);
    await http().post(base).send(picture).expect(201);
    const email = { ...await published('WRITE_EMAIL'), grading_standard: 'TOEIC' };
    await http().post(base).send({ ...email, task_requirements: [] }).expect(400);
    const saved = await http().post(base).send({ ...email, task_requirements: ['Confirm the date.', 'Ask for the agenda.'] }).expect(201);
    expect(await service.detail(saved.body._id)).toMatchObject({ grading_standard: 'TOEIC', task_requirements: ['Confirm the date.', 'Ask for the agenda.'] });
  });
  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN') => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'writing-test'); localStorage.setItem('i18nextLng', 'vi'); });
    const page = await context.newPage(); page.setDefaultTimeout(15000); const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.error('Writing UI runtime:', error.message); });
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
        if (path.endsWith('/auth/me') || path.includes('/profile')) return json({ user_id: 'admin-test', email: 'admin@test.local', full_name: 'Writing Admin', role });
        if (path.endsWith('/practice/contexts')) return json([{ _id: root, name: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }, { _id: child, parent_id: root, name: 'Airport', name_vi: 'Sân bay', code: 'AIRPORT', level: 1 }]);
        if (path.endsWith('/media/presigned-url')) { const data = await send(mediaApp, 'POST', '/media/presigned-url', req.postDataJSON()); data.upload_url = 'https://writing-upload.test/file'; return json(data); }
        if (url.hostname === 'writing-upload.test') return route.fulfill({ status: 200, body: '' });
        if (failConfirm && path.endsWith('/media/confirm')) return json({ message: 'Media confirmation failed' }, 503);
        if (path.includes('/media/files/') || path.endsWith('/media/confirm')) return json(await send(mediaApp, req.method(), path.slice(path.indexOf('/media/')) + url.search, req.postDataJSON()));
        return json([]);
      } catch (cause) { return json({ message: cause.message }, cause.status || 500); }
    });
    await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/writing`); if (role === 'ADMIN') await page.getByRole('heading', { name: 'Quản lý Luyện viết', exact: true }).waitFor();
    return { browser, page, errors, failSaving: (value: boolean) => { failSave = value; }, failConfirming: (value: boolean) => { failConfirm = value; } };
  };
  browserTest('browser: missing verified picture facts block publication but still allow a draft', async () => {
    const test = await openBrowser();
    try {
      const { page } = test;
      await page.getByRole('tab').nth(0).click();
      await page.getByRole('button', { name: 'Thêm bài viết', exact: true }).click();
      const drawer = page.locator('.ant-drawer');
      await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Picture awaiting verified facts');
      await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click();
      await drawer.getByText('Cần mô tả dữ kiện ảnh đã kiểm tra để chấm nội dung chính xác', { exact: true }).waitFor();
      expect(await exercises.countDocuments({ title: 'Picture awaiting verified facts' })).toBe(0);
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
      await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect(await exercises.findOne({ title: 'Picture awaiting verified facts' })).toMatchObject({ status: 'DRAFT', image_description: '' });
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: switches practical six-criterion editor to TOEIC and persists the grading standard', async () => {
    const test = await openBrowser();
    try {
      const { page } = test;
      await page.getByRole('tab').nth(1).click(); await page.getByRole('button', { name: 'Thêm bài viết', exact: true }).click();
      const drawer = page.locator('.ant-drawer');
      await drawer.getByLabel('Tiêu đề', { exact: true }).fill('TOEIC editor fixture');
      await drawer.getByLabel('Diễn đạt tự nhiên (%)', { exact: true }).waitFor();
      await drawer.getByLabel('Văn phong phù hợp (%)', { exact: true }).waitFor();
      await drawer.getByLabel('Chuẩn chấm điểm', { exact: true }).click();
      await page.locator('button:visible').getByText('TOEIC Writing', { exact: true }).click();
      await drawer.getByText('Điểm tổng thể theo rubric TOEIC: 0–4', { exact: true }).waitFor();
      expect(await drawer.getByLabel('Diễn đạt tự nhiên (%)', { exact: true }).count()).toBe(0);
      await drawer.getByLabel('Các yêu cầu cần hoàn thành', { exact: true }).fill('Confirm the meeting.'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'TOEIC editor fixture' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await drawer.getByText('Điểm tổng thể theo rubric TOEIC: 0–4', { exact: true }).waitFor();
      const row = await exercises.collection.findOne({ title: 'TOEIC editor fixture' }); expect(row).toMatchObject({ grading_standard: 'TOEIC', task_requirements: ['Confirm the meeting.'] });
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: creates and edits drafts of all four types and persists after reload', async () => {
    const test = await openBrowser(); try {
      for (const [index, type] of WRITING_ADMIN_TYPES.entries()) {
        await test.page.getByRole('tab').nth(index).click(); await test.page.getByRole('button', { name: 'Thêm bài viết', exact: true }).click();
        await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`UI ${type}`); await test.page.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.locator('tbody tr').filter({ hasText: `UI ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click(); await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`Edited ${type}`); await test.page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.reload(); await test.page.locator('tbody tr').filter({ hasText: `Edited ${type}` }).waitFor();
      }
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const [index, type] of WRITING_ADMIN_TYPES.entries()) browserTest(`browser: publishes ${type} through its full editor`, async () => {
    const created = await http().post(base).send(await published(type, 'DRAFT')).expect(201); const test = await openBrowser(); try {
      await test.page.getByRole('tab').nth(index).click(); await test.page.locator('tbody tr').filter({ hasText: `Test ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await test.page.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect(await service.detail(created.body._id)).toMatchObject({ status: 'PUBLISHED', min_words: 0, max_words: 0, reference_answer: 'A sample answer.', alternative_answers: ['Alternative one', 'Alternative two'] }); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: validates word range and persists sentence answers, alternatives and zero limits', async () => {
    const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(3).click(); await page.getByRole('button', { name: 'Thêm bài viết', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Sentence answers');
      await drawer.getByLabel('Đáp án mẫu', { exact: true }).fill('I go to school.');
      await drawer.getByLabel('Đáp án thay thế', { exact: true }).fill('I attend school.'); await page.keyboard.press('Enter');
      await drawer.getByLabel('Số từ tối thiểu', { exact: true }).fill('20'); await drawer.getByLabel('Số từ tối đa', { exact: true }).fill('10');
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await drawer.getByText('Tối đa phải lớn hơn hoặc bằng tối thiểu', { exact: true }).waitFor(); expect(await exercises.countDocuments({})).toBe(0);
      await drawer.getByLabel('Số từ tối thiểu', { exact: true }).fill('0'); await drawer.getByLabel('Số từ tối đa', { exact: true }).fill('0');
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const row = await exercises.collection.findOne({ title: 'Sentence answers' }); expect(row).toMatchObject({ min_words: 0, max_words: 0, reference_answer: 'I go to school.', alternative_answers: ['I attend school.'] });
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: filters agree, reload retains filters, failed saves keep form, delete/restore retain data', async () => {
    await http().post(base).send(await published('EXPRESS_OPINION')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(2).click(); await page.locator('tbody tr').filter({ hasText: 'Test EXPRESS_OPINION' }).waitFor();
      await page.locator('[aria-label="Lọc trạng thái"]').click(); await page.locator('button:visible').getByText('Đã xuất bản', { exact: true }).click(); await page.keyboard.press('Escape');
      await page.getByRole('columnheader', { name: /Trạng thái/ }).locator('.ant-table-filter-trigger').click(); await page.locator('.ant-table-filter-dropdown:visible').getByText('Đã xuất bản', { exact: true }).waitFor(); await page.keyboard.press('Escape'); await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Test EXPRESS_OPINION' }).waitFor();
      await page.getByRole('button', { name: 'Đặt lại', exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Test EXPRESS_OPINION' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill('Unsaved edit'); test.failSaving(true); await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.getByText('Lỗi lưu thử nghiệm', { exact: true }).waitFor(); expect(await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).inputValue()).toBe('Unsaved edit');
      test.failSaving(false); await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      await page.locator('tbody tr').filter({ hasText: 'Unsaved edit' }).getByRole('button', { name: 'Xóa', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Xóa', exact: true }).click(); await page.getByText('Đã chuyển vào thùng rác', { exact: true }).waitFor(); await page.getByText('Thùng rác', { exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Unsaved edit' }).getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.getByText('Đã khôi phục về nháp', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
    } catch (cause) {
      mkdirSync(resolve('.tmp/writing-tests'), { recursive: true }); await test.page.screenshot({ path: resolve('.tmp/writing-tests/failed-save-debug.png'), animations: 'disabled' });
      throw cause;
    } finally { await test.browser.close(); }
  });
  browserTest('browser: image upload uses real media ID and key metadata; narrow dark editor; instructor denied', async () => {
    const test = await openBrowser(); try {
      const { page } = test; await page.setViewportSize({ width: 430, height: 900 }); await page.evaluate(() => localStorage.setItem('lingosphere-admin-theme', JSON.stringify('dark'))); await page.reload();
      await page.getByRole('tab').nth(0).click(); await page.getByRole('button', { name: 'Thêm bài viết', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Uploaded picture'); await drawer.locator('input[type="file"]').first().setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: png });
      await drawer.locator('img').first().waitFor(); await page.waitForFunction(() => Array.from(document.querySelectorAll('.ant-drawer img')).some(node => (node as HTMLImageElement).naturalWidth > 0));
      expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');
      mkdirSync(resolve('.tmp/writing-tests'), { recursive: true }); await page.screenshot({ path: resolve('.tmp/writing-tests/narrow-dark-editor.png'), animations: 'disabled' });
      const box = await page.locator('.ant-drawer-content-wrapper').boundingBox(); expect(box.width).toBeLessThanOrEqual(430);
      test.failConfirming(true); await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
      await drawer.getByText('Bài đã lưu; ảnh upload chưa được xác nhận. Hãy thử lại để giữ ảnh lâu dài.', { exact: true }).waitFor();
      test.failConfirming(false); await drawer.getByRole('button', { name: 'Thử lại', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const row = await exercises.collection.findOne({ title: 'Uploaded picture' }); expect(row.prompt_image_id).toMatch(/^[a-f\d]{24}$/); expect((await files.collection.findOne({ _id: new Types.ObjectId(row.prompt_image_id) })).status).toBe('CONFIRMED'); expect((await files.collection.findOne({ _id: new Types.ObjectId(row.prompt_image_id) })).storage_key).toMatch(/^practice\/writing\/image\//); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
    const instructor = await openBrowser('INSTRUCTOR'); try { await instructor.page.locator('.ant-result-403').waitFor(); } finally { await instructor.browser.close(); }
  });
});
