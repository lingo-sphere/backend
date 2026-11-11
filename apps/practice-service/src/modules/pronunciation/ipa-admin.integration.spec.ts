/// <reference types="jest" />
import { VocabularyPackageService } from '@apps/vocabulary-service/src/services/vocabulary-package.service';
import { ToeicTipService } from '@apps/vocabulary-service/src/services/toeic-tip.service';
import { GrammarService } from '@apps/vocabulary-service/src/services/grammar.service';
import 'reflect-metadata';
import {
  HttpException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { IpaService } from '@apps/vocabulary-service/src/services/ipa.service';
import {
  IpaSymbol,
  IpaSymbolDocument,
  IpaSymbolSchema,
} from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import { VocabularyServiceController } from '@apps/vocabulary-service/src/vocabulary-service.controller';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';
import { DiscoveryClientService } from '@libs/config/src';
import { UserVocabularyItemService } from '@apps/vocabulary-service/src/services/user-vocabulary-item.service';
import { LearningEngineService } from '@apps/vocabulary-service/src/services/learning-engine.service';
import { UserWrongWordService } from '@apps/vocabulary-service/src/services/user-wrong-word.service';
import { VocabularyDashboardService } from '@apps/vocabulary-service/src/services/vocabulary-dashboard.service';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { VocabularyGatewayController } from '@apps/api-gateway/src/controllers/vocabulary-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import {
  PronunciationExercise,
  PronunciationExerciseSchema,
  PronunciationExerciseModel,
} from '@apps/practice-service/src/modules/pronunciation/schemas/pronunciation-exercise.schema';
import { IpaAdminService } from '@apps/practice-service/src/modules/pronunciation/services/ipa-admin.service';
import { IpaAdminController } from '@apps/practice-service/src/modules/pronunciation/ipa-admin.controller';
import { ContextService } from '@apps/practice-service/src/modules/taxonomy/services/context.service';
import { mkdirSync } from 'fs';
import { resolve } from 'path';

jest.setTimeout(180000);

describe('IPA admin: gateway → validation → services → isolated MongoDB', () => {
  let mongo: MongoMemoryServer;
  let connection: Connection;
  let symbols: Model<IpaSymbolDocument>;
  let exercises: PronunciationExerciseModel;
  let internal: INestApplication;
  let gateway: INestApplication;
  let symbolId: string;
  const rootContext = new Types.ObjectId().toString();
  const childContext = new Types.ObjectId().toString();
  const base = '/practice/admin/ipa-exercises';
  const symbolBase = '/vocabulary/admin/ipa-symbols';

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    connection = await createConnection(mongo.getUri()).asPromise();
    symbols = connection.model(IpaSymbol.name, IpaSymbolSchema.clone());
    exercises = connection.model(
      PronunciationExercise.name,
      PronunciationExerciseSchema.clone(),
    ) as unknown as PronunciationExerciseModel;
    await symbols.init();
    const symbolService = new IpaService(symbols);
    const contexts = {
      getContextById: async (id: string) =>
        [rootContext, childContext].includes(id) ? { _id: id } : null,
      getContextDescendantIds: async (id: string) =>
        id === rootContext ? [rootContext, childContext] : [id],
    } as ContextService;
    const exerciseService = new IpaAdminService(exercises, contexts);
    const module = await Test.createTestingModule({
      controllers: [IpaAdminController, VocabularyServiceController],
      providers: [
        { provide: IpaService, useValue: symbolService },
        { provide: IpaAdminService, useValue: exerciseService },
        {
          provide: VocabularyServiceService,
          useValue: {
            getAllIpaSymbols: (type?: string) =>
              symbolService.getAllIpaSymbols(type),
            getIpaSymbolById: (id: string) =>
              symbolService.getIpaSymbolById(id),
            updateIpaSymbol: (id: string, dto: never) =>
              symbolService.updateIpaSymbol(id, dto),
          },
        },
        ...[
          GrammarService,
          ToeicTipService,
          VocabularyPackageService,
          DiscoveryClientService,
          UserVocabularyItemService,
          LearningEngineService,
          UserWrongWordService,
          VocabularyDashboardService,
        ].map((provide) => ({ provide, useValue: {} })),
      ],
    }).compile();
    internal = module.createNestApplication();
    internal.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await internal.init();
    const gatewayModule = await Test.createTestingModule({
      controllers: [PracticeGatewayController, VocabularyGatewayController],
      providers: [
        {
          provide: ApiGatewayService,
          useValue: {
            forwardRequest: async (
              _service: string,
              method: string,
              path: string,
              body?: unknown,
            ) => {
              const agent = request(internal.getHttpServer());
              const verb = method.toLowerCase() as
                | 'get'
                | 'post'
                | 'put'
                | 'delete';
              const response = await agent[verb](path).send(body as object);
              if (response.status >= 400)
                throw new HttpException(response.body, response.status);
              return response.body;
            },
          },
        },
      ],
    }).compile();
    gateway = gatewayModule.createNestApplication();
    gateway.use(
      (
        req: { headers: Record<string, string>; user?: object },
        _res: unknown,
        next: () => void,
      ) => {
        if (req.headers['x-test-role'] !== 'ANONYMOUS')
          req.user = {
            user_id: 'admin-test',
            role: req.headers['x-test-role'] || 'ADMIN',
          };
        next();
      },
    );
    gateway.useGlobalGuards(new RolesGuard(new Reflector()));
    await gateway.init();
  });
  afterAll(async () => {
    await gateway?.close();
    await internal?.close();
    await connection?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await symbols.deleteMany({});
    await exercises.deleteMany({});
    const symbol = await symbols.create({
      symbol: 'ɪ',
      symbol_type: 'VOWEL',
      example_word: 'sit',
      example_word_ipa: '/sɪt/',
      audio_url: 'ipa/audio/general.mp3',
      audio_url_us: '',
      status: 'ACTIVE',
    });
    symbolId = String(symbol._id);
    await symbols.create({
      symbol: 'iː',
      symbol_type: 'VOWEL',
      example_word: 'seat',
      example_word_ipa: '/siːt/',
      status: 'INACTIVE',
    });
  });
  const http = () => request(gateway.getHttpServer());
  const draft = (type = 'PHONEME_LISTEN') => ({
    title: 'Identify /ɪ/',
    exercise_type: type,
    status: 'DRAFT',
    cefr_level: 'A1',
    difficulty_level: 'EASY',
  });
  const published = () => ({
    ...draft(),
    status: 'PUBLISHED',
    target_words: ['sit'],
    target_phonemes: ['ɪ'],
    target_ipa: '/ɪ/',
    options: ['/ɪ/', '/iː/'],
    correct_answer: '/ɪ/',
    audio_id: 'ipa/audio/sit.mp3',
    context_id: childContext,
  });

  it('lists inactive symbols for admin but keeps the public list ACTIVE only', async () => {
    const admin = await http().get(symbolBase).expect(200);
    expect(admin.body.pagination.total).toBe(2);
    const publicList = await http().get('/vocabulary/ipa-symbols').expect(200);
    expect(publicList.body).toHaveLength(1);
  });
  it('returns raw audio fields, never replaces an empty US field with fallback audio', async () => {
    const detail = await http().get(`${symbolBase}/${symbolId}`).expect(200);
    expect(detail.body.audio_url_us).toBe('');
    expect(detail.body.audio_url).toBe('ipa/audio/general.mp3');
  });
  it('edits all symbol content, clears audio and persists only keys', async () => {
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({
        expected_revision: 0,
        symbol_type: 'DIPHTHONG',
        description_en: 'description',
        description_vi: 'mô tả',
        example_word: 'bit',
        example_word_ipa: '/bɪt/',
        related_symbols: ['iː'],
        cefr_min_level: 'B1',
        status: 'INACTIVE',
        audio_url: '',
        audio_url_us: 'ipa/audio/us.mp3',
        audio_url_uk: 'ipa/audio/uk.mp3',
        example_audio_url: 'vocabulary/audio/example.mp3',
        example_audio_url_us: '',
        example_audio_url_uk: 'vocabulary/audio/example-uk.mp3',
      })
      .expect(200);
    const stored = await symbols.findById(symbolId).lean();
    expect(stored).toMatchObject({
      symbol: 'ɪ',
      symbol_type: 'DIPHTHONG',
      audio_url: '',
      related_symbols: ['iː'],
      revision: 1,
    });
    expect(JSON.stringify(stored)).not.toMatch(/https?:\/\//);
    expect((await http().get(symbolBase)).body.pagination.total).toBe(2);
  });
  it('rejects changing the fixed symbol in both admin and legacy update routes', async () => {
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ symbol: 'x', expected_revision: 0 })
      .expect(400);
    await http()
      .put(`/vocabulary/ipa-symbols/${symbolId}`)
      .send({ symbol: 'x' })
      .expect(400);
    expect((await symbols.findById(symbolId)).symbol).toBe('ɪ');
  });
  it.each([
    'https://bucket.r2.dev/ipa/a.mp3',
    'blob:test',
    'data:audio/mp3,test',
    '../a.mp3',
    'ipa/a.mp3?signature=abc',
    'ipa/%2e%2e/a.mp3',
  ])('rejects non-key media reference %s', async (value) => {
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, audio_url: value })
      .expect(400);
  });
  it('validates enums and related symbols, and prevents stale symbol writes', async () => {
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, symbol_type: 'INVALID' })
      .expect(400);
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, related_symbols: ['missing'] })
      .expect(400);
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, description_vi: 'First admin' })
      .expect(200);
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, description_vi: 'Stale edit' })
      .expect(409);
    expect((await symbols.findById(symbolId)).description_vi).toBe(
      'First admin',
    );
  });
  it('edits legacy seeded records that have no revision without requiring a destructive migration', async () => {
    await symbols.collection.updateOne(
      { _id: new Types.ObjectId(symbolId) },
      { $unset: { revision: '' } },
    );
    expect((await http().get(`${symbolBase}/${symbolId}`)).body.revision).toBe(
      0,
    );
    await http()
      .put(`${symbolBase}/${symbolId}`)
      .send({ expected_revision: 0, description_vi: 'Legacy preserved' })
      .expect(200);
    expect((await symbols.findById(symbolId)).revision).toBe(1);
    const item = await http().post(base).send(draft()).expect(201);
    await exercises.collection.updateOne(
      { _id: new Types.ObjectId(item.body._id) },
      { $unset: { revision: '' } },
    );
    await http()
      .put(`${base}/${item.body._id}`)
      .send({ ...draft(), title: 'Legacy exercise', expected_revision: 0 })
      .expect(200);
    expect((await http().get(`${base}/${item.body._id}`)).body.revision).toBe(
      1,
    );
  });
  it('has no create/delete endpoint for fixed symbols', async () => {
    await http()
      .post('/vocabulary/ipa-symbols')
      .send({ symbol: 'x' })
      .expect(404);
    await http().delete(`${symbolBase}/${symbolId}`).expect(404);
  });
  it('rejects null enums, invalid related arrays and whitespace examples instead of corrupting fixed data', async () => {
    for (const invalid of [
      { status: null },
      { symbol_type: null },
      { cefr_min_level: null },
      { related_symbols: null },
      { related_symbols: ['ɪ', 'ɪ'] },
      { example_word: '   ' },
    ]) {
      await http()
        .put(`${symbolBase}/${symbolId}`)
        .send({ expected_revision: 0, ...invalid })
        .expect(400);
    }
    expect((await symbols.findById(symbolId)).revision).toBe(0);
  });
  it.each(['MINIMAL_PAIR_LISTEN', 'PHONEME_LISTEN', 'WORD_TRANSCRIPTION'])(
    'creates and edits a draft for %s',
    async (type) => {
      const created = await http().post(base).send(draft(type)).expect(201);
      await http()
        .put(`${base}/${created.body._id}`)
        .send({ ...draft(type), title: 'Edited', expected_revision: 0 })
        .expect(200);
      expect(
        (await http().get(`${base}/${created.body._id}`)).body,
      ).toMatchObject({
        title: 'Edited',
        revision: 1,
        creator_id: 'admin-test',
      });
    },
  );
  it('publishes valid content and stores media keys including minimal pair audio', async () => {
    const item = await http().post(base).send(published()).expect(201);
    const pair = {
      word_a: 'sit',
      word_b: 'seat',
      ipa_a: '/sɪt/',
      ipa_b: '/siːt/',
      phoneme_contrast: '/ɪ/ – /iː/',
      audio_a: 'ipa/audio/sit.mp3',
      audio_b: 'ipa/audio/seat.mp3',
    };
    await http()
      .post(base)
      .send({
        ...published(),
        exercise_type: 'MINIMAL_PAIR_LISTEN',
        minimal_pair: pair,
        correct_answer: 'sit',
        target_ipa: '/sɪt/',
      })
      .expect(201);
    const stored = await exercises.findById(item.body._id).lean();
    expect(stored.audio_id).toBe('ipa/audio/sit.mp3');
    expect(stored.status).toBe('PUBLISHED');
  });
  it('allows an unfinished minimal pair as a draft, but not as published content', async () => {
    const payload = {
      ...draft('MINIMAL_PAIR_LISTEN'),
      minimal_pair: { word_a: 'sit' },
    };
    const created = await http().post(base).send(payload).expect(201);
    expect(created.body.minimal_pair).toMatchObject({
      word_a: 'sit',
      word_b: '',
      ipa_a: '',
      ipa_b: '',
    });
    await http()
      .put(`${base}/${created.body._id}`)
      .send({ ...payload, status: 'PUBLISHED', expected_revision: 0 })
      .expect(400);
  });
  it('rejects incomplete publication, unsupported types, duplicate choices and a wrong answer', async () => {
    await http()
      .post(base)
      .send({ ...draft(), status: 'PUBLISHED' })
      .expect(400);
    await http().post(base).send(draft('WORD_RECORD')).expect(400);
    await http()
      .post(base)
      .send({ ...published(), options: ['/ɪ/', ' /ɪ/ '] })
      .expect(400);
    await http()
      .post(base)
      .send({ ...published(), correct_answer: 'missing' })
      .expect(400);
    await http()
      .post(base)
      .send({ ...published(), exercise_type: 'MINIMAL_PAIR_LISTEN' })
      .expect(400);
    await http()
      .post(base)
      .send({ ...published(), audio_id: 'https://r2.example/audio.mp3' })
      .expect(400);
    await http()
      .post(base)
      .send({ ...published(), context_id: new Types.ObjectId().toString() })
      .expect(400);
  });
  it('rejects two independently accepted correct choices in the learner contract', async () => {
    await http()
      .post(base)
      .send({ ...published(), target_ipa: '/iː/' })
      .expect(400);
  });
  it('soft-deletes and restores without deleting attempts, and restores to DRAFT', async () => {
    const created = await http().post(base).send(published()).expect(201);
    await connection
      .collection('pronunciation_attempts')
      .insertOne({ exercise_id: created.body._id, score: 100 });
    await http().delete(`${base}/${created.body._id}?revision=0`).expect(200);
    expect((await http().get(base)).body.pagination.total).toBe(0);
    expect((await http().get(`${base}?trash=true`)).body.pagination.total).toBe(
      1,
    );
    await http().get(`${base}/${created.body._id}`).expect(404);
    await http()
      .post(`${base}/${created.body._id}/restore`)
      .send({ expected_revision: 1 })
      .expect(201);
    expect(
      (await http().get(`${base}/${created.body._id}`)).body,
    ).toMatchObject({ status: 'DRAFT', isDeleted: false, revision: 2 });
    expect(
      await connection
        .collection('pronunciation_attempts')
        .countDocuments({ exercise_id: created.body._id }),
    ).toBe(1);
  });
  it('requires matching revisions for update/delete/restore', async () => {
    const item = await http().post(base).send(draft()).expect(201);
    await http().put(`${base}/${item.body._id}`).send(draft()).expect(400);
    await http().delete(`${base}/${item.body._id}?revision=9`).expect(409);
    await http().delete(`${base}/${item.body._id}`).expect(400);
    await http().delete(`${base}/${item.body._id}?revision=0`).expect(200);
    await http()
      .post(`${base}/${item.body._id}/restore`)
      .send({ expected_revision: 0 })
      .expect(409);
  });
  it('filters and counts all pages with literal text, enum and descendant contexts', async () => {
    await http().post(base).send(published()).expect(201);
    await http()
      .post(base)
      .send({ ...published(), title: 'Second', cefr_level: 'B1' })
      .expect(201);
    const filters = JSON.stringify({
      context_id: [rootContext],
      cefr_level: ['A1'],
    });
    const filtered = await http()
      .get(base)
      .query({ filters, limit: 1, page: 1 })
      .expect(200);
    expect(filtered.body.pagination.total).toBe(1);
    const escaped = await http().get(base).query({ search: '.*' }).expect(200);
    expect(escaped.body.pagination.total).toBe(0);
    const secondPage = await http()
      .get(base)
      .query({ limit: 1, page: 2, sort: 'title', order: 'asc' })
      .expect(200);
    expect(secondPage.body.items).toHaveLength(1);
    expect(secondPage.body.pagination.total).toBe(2);
  });
  it('supports field media/date filters and rejects arbitrary operators or invalid ranges', async () => {
    const filtered = await http()
      .get(symbolBase)
      .query({ filters: JSON.stringify({ audio_url: ['missing'] }) })
      .expect(200);
    expect(filtered.body.pagination.total).toBe(1);
    await http().get(base).query({ filters: '{broken' }).expect(400);
    await http()
      .get(base)
      .query({ filters: JSON.stringify({ $where: ['evil'] }) })
      .expect(400);
    await http()
      .get(base)
      .query({
        filters: JSON.stringify({ created_at: ['2026-12-31', '2026-01-01'] }),
      })
      .expect(400);
    await http().get(base).query({ sort: '$where' }).expect(400);
    await http().get(base).query({ limit: 1000 }).expect(400);
  });
  it.each(['ANONYMOUS', 'USER', 'INSTRUCTOR'])(
    'denies %s all new admin routes via the real RolesGuard',
    async (role) => {
      for (const path of [base, symbolBase])
        await http().get(path).set('x-test-role', role).expect(403);
      await http()
        .post(base)
        .set('x-test-role', role)
        .send(draft())
        .expect(403);
      await http()
        .put(`${symbolBase}/${symbolId}`)
        .set('x-test-role', role)
        .send({ expected_revision: 0 })
        .expect(403);
    },
  );
  it('handles bad and missing IDs without leaking internal errors', async () => {
    await http().get(`${base}/invalid`).expect(400);
    await http().get(`${base}/${new Types.ObjectId()}`).expect(404);
    await http().get(`${symbolBase}/invalid`).expect(400);
    await http().get(`${symbolBase}/invalid-business-id`).expect(400);
  });

  // Opt in with IPA_ADMIN_WEB_URL and IPA_PLAYWRIGHT_MODULE. Auth identity and object storage
  // are fixtures; every IPA request still traverses the real gateway/controllers/services/DB.
  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN', failFirstConfirmation = false) => {
    const { chromium } = await import(
      process.env.IPA_PLAYWRIGHT_MODULE || 'playwright'
    );
    const browser = await chromium.launch({
      executablePath: process.env.IPA_BROWSER_EXECUTABLE,
      headless: true,
    });
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    await context.addInitScript(() => {
      localStorage.setItem('lingosphere_access_token', 'ipa-test-token');
      localStorage.setItem('i18nextLng', 'vi');
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    let failConfirmation = failFirstConfirmation;
    let failSave = false;
    let failList = false;
    const writes: object[] = [];
    await page.route('**/*', async (route) => {
      const req = route.request();
      if (!['xhr', 'fetch'].includes(req.resourceType()))
        return route.continue();
      const url = new URL(req.url());
      const path = url.pathname;
      const json = (body: unknown, status = 200) =>
        route.fulfill({
          status,
          contentType: 'application/json',
          body: JSON.stringify(body),
          headers: {
            'access-control-allow-origin': new URL(
              process.env.IPA_ADMIN_WEB_URL,
            ).origin,
            'access-control-allow-credentials': 'true',
          },
        });
      const adminPath = path.includes(symbolBase)
        ? path.slice(path.indexOf(symbolBase))
        : path.includes(base)
          ? path.slice(path.indexOf(base))
          : null;
      if (adminPath) {
        if (failList && req.method() === 'GET' && adminPath === symbolBase)
          return json({ message: 'Lỗi tải danh sách thử nghiệm' }, 503);
        if (failSave && req.method() === 'PUT')
          return json({ message: 'Lỗi lưu thử nghiệm' }, 400);
        const body = req.postDataJSON();
        if (body) writes.push(body);
        const response = await http()
        [req.method().toLowerCase() as 'get' | 'put' | 'post' | 'delete'](
          adminPath + url.search,
        )
          .send(body);
        return json(response.body, response.status);
      }
      if (
        path.endsWith('/auth/me') ||
        path.endsWith('/users/me/profile') ||
        path.includes('/profile')
      )
        return json({
          user_id: 'admin-test',
          email: 'admin@example.test',
          full_name: 'IPA Test Admin',
          role,
        });
      if (path.endsWith('/practice/contexts'))
        return json([
          {
            _id: rootContext,
            name: 'Travel',
            name_vi: 'Du lịch',
            code: 'TRAVEL',
            level: 0,
          },
          {
            _id: childContext,
            name: 'Airport',
            name_vi: 'Sân bay',
            code: 'AIRPORT',
            parent_id: rootContext,
            level: 1,
          },
        ]);
      if (path.endsWith('/media/presigned-url'))
        return json({
          storage_key: 'ipa/audio/browser-upload.wav',
          upload_url: 'https://ipa-upload.test/file',
          public_url: '',
          file_url: '',
          url: '',
          expires_in_seconds: 60,
        });
      if (url.hostname === 'ipa-upload.test')
        return route.fulfill({ status: 200, body: '' });
      if (path.endsWith('/media/confirm')) {
        if (failConfirmation) {
          failConfirmation = false;
          return json({ message: 'Xác nhận media thất bại' }, 503);
        }
        return json({ modifiedCount: 1 });
      }
      return json([]);
    });
    await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/ipa`);
    if (role === 'ADMIN')
      await page
        .getByRole('heading', { name: 'Ngữ âm & IPA', exact: true })
        .waitFor();
    return {
      browser,
      page,
      errors,
      writes,
      failSaving: (value: boolean) => {
        failSave = value;
      },
      failListing: (value: boolean) => {
        failList = value;
      },
    };
  };

  browserTest(
    'browser: column filters and external filters share state; reload keeps the filters',
    async () => {
      const test = await openBrowser();
      try {
        const { page } = test;
        await page.locator('tbody tr').filter({ hasText: 'seat' }).waitFor();
        await page.locator('[aria-label="Lọc trạng thái"]').click();
        await page
          .locator('button:visible')
          .getByText('Tạm ẩn', { exact: true })
          .click();
        await page.keyboard.press('Escape');
        await page.waitForFunction(
          () =>
            new URL(location.href).searchParams
              .get('filters')
              ?.includes('INACTIVE'),
        );
        await page.locator('tbody tr').filter({ hasText: 'seat' }).waitFor();
        expect(
          await page.locator('tbody tr').filter({ hasText: 'sit' }).count(),
        ).toBe(0);
        await page
          .getByRole('columnheader', { name: /Trạng thái/ })
          .locator('.ant-table-filter-trigger')
          .click();
        await page
          .locator('.ant-table-filter-dropdown:visible')
          .getByText('Tạm ẩn', { exact: true })
          .waitFor();
        await page.keyboard.press('Escape');
        await page.reload();
        await page.locator('tbody tr').filter({ hasText: 'seat' }).waitFor();
        expect(page.url()).toContain('INACTIVE');
        await page
          .getByRole('button', { name: 'Đặt lại', exact: true })
          .click();
        await page.locator('tbody tr').filter({ hasText: 'sit' }).waitFor();
        expect(test.errors).toEqual([]);
      } finally {
        await test.browser.close();
      }
    },
  );

  browserTest(
    'browser: edit full symbol, upload relative key, retry confirmation and verify after reload',
    async () => {
      const test = await openBrowser('ADMIN', true);
      try {
        const { page } = test;
        await page
          .locator('tbody tr')
          .filter({ hasText: 'sit' })
          .getByRole('button', { name: 'Sửa', exact: true })
          .click();
        await page
          .locator('.ant-drawer')
          .getByLabel('Từ ví dụ', { exact: true })
          .fill('bit');
        await page
          .locator('.ant-drawer')
          .getByLabel('Mô tả tiếng Việt', { exact: true })
          .fill('Đã cập nhật từ trình duyệt');
        await page
          .locator('.ant-drawer input[type="file"]')
          .nth(1)
          .setInputFiles({
            name: 'example.wav',
            mimeType: 'audio/wav',
            buffer: Buffer.from('RIFFtestdata'),
          });
        await page
          .locator('input[value="ipa/audio/browser-upload.wav"]')
          .waitFor();
        await page
          .getByRole('button', { name: 'Lưu thay đổi', exact: true })
          .click();
        await page
          .getByText(
            'Đã lưu dữ liệu, nhưng audio chưa được xác nhận lưu trữ. Hãy thử lại.',
            { exact: true },
          )
          .waitFor();
        expect((await symbols.findById(symbolId)).audio_url_us).toBe(
          'ipa/audio/browser-upload.wav',
        );
        await page
          .locator('.ant-drawer')
          .getByRole('button', { name: 'Thử lại', exact: true })
          .click();
        await page.locator('.ant-drawer-content').waitFor({ state: 'hidden' });
        await page.reload();
        await page.locator('tbody tr').filter({ hasText: 'bit' }).waitFor();
        const stored = await symbols.findById(symbolId).lean();
        expect(stored.symbol).toBe('ɪ');
        expect(stored.description_vi).toBe('Đã cập nhật từ trình duyệt');
        expect(stored.audio_url_us).not.toContain('http');
        expect(
          test.writes.every(
            (body) => !Object.prototype.hasOwnProperty.call(body, 'symbol'),
          ),
        ).toBe(true);
        expect(test.errors).toEqual([]);
        mkdirSync(resolve('.tmp/ipa-tests'), { recursive: true });
        await page.locator('.ant-spin-spinning').waitFor({ state: 'hidden' });
        await page.screenshot({
          path: resolve('.tmp/ipa-tests/ipa-symbols.png'),
          fullPage: true,
          animations: 'disabled',
        });
      } finally {
        await test.browser.close();
      }
    },
  );

  browserTest(
    'browser: create draft, edit, delete, restore and retain data after reload',
    async () => {
      const test = await openBrowser();
      try {
        const { page } = test;
        await page
          .getByRole('tab', { name: 'Bài tập IPA', exact: true })
          .click();
        await page
          .getByRole('button', { name: 'Thêm bài tập', exact: true })
          .click();
        await page
          .locator('.ant-drawer')
          .getByLabel('Tiêu đề', { exact: true })
          .fill('Browser IPA draft');
        await page
          .getByRole('button', { name: 'Lưu nháp', exact: true })
          .click();
        await page.locator('.ant-drawer-content').waitFor({ state: 'hidden' });
        await page
          .locator('tbody tr')
          .filter({ hasText: 'Browser IPA draft' })
          .getByRole('button', { name: 'Sửa', exact: true })
          .click();
        await page
          .locator('.ant-drawer')
          .getByLabel('Tiêu đề', { exact: true })
          .fill('Browser IPA edited');
        await page
          .getByRole('button', { name: 'Lưu thay đổi', exact: true })
          .click();
        await page.locator('.ant-drawer-content').waitFor({ state: 'hidden' });
        await page
          .locator('tbody tr')
          .filter({ hasText: 'Browser IPA edited' })
          .getByRole('button', { name: 'Xóa', exact: true })
          .click();
        await page
          .locator('.ant-popconfirm:visible')
          .getByRole('button', { name: 'Xóa', exact: true })
          .click();
        await page
          .getByText('Đã chuyển bài tập vào thùng rác', { exact: true })
          .waitFor();
        await page.getByText('Thùng rác', { exact: true }).click();
        await page
          .locator('tbody tr')
          .filter({ hasText: 'Browser IPA edited' })
          .getByRole('button', { name: 'Khôi phục', exact: true })
          .click();
        await page
          .locator('.ant-popconfirm:visible')
          .getByRole('button', { name: 'Khôi phục', exact: true })
          .click();
        await page
          .getByText('Đã khôi phục bài tập về nháp', { exact: true })
          .waitFor();
        await page.reload();
        await page.getByText('Bài tập', { exact: true }).click();
        await page
          .locator('tbody tr')
          .filter({ hasText: 'Browser IPA edited' })
          .waitFor();
        const stored = await exercises
          .findOne({ title: 'Browser IPA edited' })
          .lean();
        expect(stored).toMatchObject({ status: 'DRAFT', isDeleted: false });
        expect(test.errors).toEqual([]);
        await page.screenshot({
          path: resolve('.tmp/ipa-tests/ipa-exercises.png'),
          fullPage: true,
          animations: 'disabled',
        });
      } finally {
        await test.browser.close();
      }
    },
  );

  browserTest(
    'browser: failed writes retain the form; failed list shows retry; instructor cannot open IPA',
    async () => {
      const test = await openBrowser();
      try {
        const { page } = test;
        await page
          .locator('tbody tr')
          .filter({ hasText: 'sit' })
          .getByRole('button', { name: 'Sửa', exact: true })
          .click();
        await page
          .locator('.ant-drawer')
          .getByLabel('Mô tả tiếng Việt', { exact: true })
          .fill('Unsaved description');
        test.failSaving(true);
        await page
          .getByRole('button', { name: 'Lưu thay đổi', exact: true })
          .click();
        await page.getByText('Lỗi lưu thử nghiệm', { exact: true }).waitFor();
        expect(
          await page
            .locator('.ant-drawer')
            .getByLabel('Mô tả tiếng Việt', { exact: true })
            .inputValue(),
        ).toBe('Unsaved description');
        expect((await symbols.findById(symbolId)).description_vi).not.toBe(
          'Unsaved description',
        );
        await page
          .locator('.ant-drawer-footer')
          .getByRole('button', { name: 'Đóng', exact: true })
          .click();
        await page
          .getByRole('button', { name: 'Bỏ thay đổi', exact: true })
          .click();
        test.failListing(true);
        await page
          .getByRole('button', { name: 'Làm mới', exact: true })
          .click();
        await page
          .getByText('Không tải được dữ liệu', { exact: true })
          .waitFor();
        test.failListing(false);
        await page
          .getByRole('button', { name: 'Thử lại', exact: true })
          .click();
        await page.locator('tbody tr').filter({ hasText: 'sit' }).waitFor();
        expect(test.errors).toEqual([]);
      } finally {
        await test.browser.close();
      }
      const instructor = await openBrowser('INSTRUCTOR');
      try {
        await instructor.page.locator('.ant-result-403').waitFor();
        expect(
          await instructor.page
            .getByRole('heading', { name: 'Ngữ âm & IPA', exact: true })
            .count(),
        ).toBe(0);
      } finally {
        await instructor.browser.close();
      }
    },
  );

  for (const [type, label] of [
    ['PHONEME_LISTEN', 'Nghe chọn âm'],
    ['WORD_TRANSCRIPTION', 'Chọn phiên âm'],
  ]) {
    browserTest(
      `browser: publish ${type} using the form and change its status`,
      async () => {
        const test = await openBrowser();
        try {
          const { page } = test;
          await page
            .getByRole('tab', { name: 'Bài tập IPA', exact: true })
            .click();
          await page
            .getByRole('button', { name: 'Thêm bài tập', exact: true })
            .click();
          const drawer = page.locator('.ant-drawer');
          await drawer
            .getByLabel('Tiêu đề', { exact: true })
            .fill(`Published ${type}`);
          await drawer.getByLabel('Dạng bài', { exact: true }).click();
          await page
            .locator('button:visible')
            .getByText(label, { exact: true })
            .click();
          for (const [field, values] of [
            ['target_words', ['sit']],
            ['target_phonemes', ['/ɪ/']],
            ['options', ['/ɪ/', '/iː/']],
          ] as const) {
            for (const value of values) {
              await drawer.locator(`#${field}`).fill(value);
              await drawer.locator(`#${field}`).press('Enter');
            }
          }
          await drawer
            .getByLabel('Phiên âm mục tiêu', { exact: true })
            .fill('/ɪ/');
          const answerSelect = drawer.getByLabel('Đáp án đúng', {
            exact: true,
          });
          await answerSelect.click();
          await page
            .locator('button:visible')
            .getByText('/ɪ/', { exact: true })
            .click();
          await page
            .getByRole('button', { name: 'Lưu & xuất bản', exact: true })
            .click();
          await page
            .locator('.ant-drawer-content')
            .waitFor({ state: 'hidden' });
          const row = page
            .locator('tbody tr')
            .filter({ hasText: `Published ${type}` });
          await row.waitFor();
          expect(
            (await exercises.findOne({ title: `Published ${type}` })).status,
          ).toBe('PUBLISHED');
          await row.getByRole('switch').click();
          await row
            .getByRole('switch')
            .getByText('Ẩn', { exact: true })
            .waitFor();
          expect(
            (await exercises.findOne({ title: `Published ${type}` })).status,
          ).toBe('DRAFT');
          expect(test.errors).toEqual([]);
        } finally {
          await test.browser.close();
        }
      },
    );
  }

  browserTest(
    'browser: dark theme and narrow viewport keep the table and editor usable',
    async () => {
      const test = await openBrowser();
      try {
        const { page } = test;
        await page.evaluate(() =>
          localStorage.setItem('lingosphere-admin-theme', 'dark'),
        );
        await page.setViewportSize({ width: 430, height: 900 });
        await page.reload();
        await page.locator('tbody tr').filter({ hasText: 'sit' }).waitFor();
        expect(await page.locator('html').getAttribute('data-theme')).toBe(
          'dark',
        );
        await page
          .locator('tbody tr')
          .filter({ hasText: 'sit' })
          .getByRole('button', { name: 'Sửa', exact: true })
          .click();
        await page
          .locator('.ant-drawer')
          .getByLabel('Từ ví dụ', { exact: true })
          .waitFor();
        const box = await page
          .locator('.ant-drawer-content-wrapper')
          .boundingBox();
        expect(box.width).toBeLessThanOrEqual(430);
        expect(test.errors).toEqual([]);
        await page.screenshot({
          path: resolve('.tmp/ipa-tests/ipa-editor-dark-narrow.png'),
          fullPage: true,
          animations: 'disabled',
        });
      } finally {
        await test.browser.close();
      }
    },
  );
});
