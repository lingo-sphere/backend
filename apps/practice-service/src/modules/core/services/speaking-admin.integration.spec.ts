import { validationException } from '@libs/common/src/utils/validation-error.util';
import 'reflect-metadata';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import request from 'supertest';
import { mkdirSync } from 'fs';
import { resolve } from 'path';
import { PracticeGatewayController } from '@apps/api-gateway/src/controllers/practice-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { MediaServiceController } from '@apps/media-service/src/media-service.controller';
import { MediaServiceService } from '@apps/media-service/src/media-service.service';
import { PracticeAudioService } from '@apps/media-service/src/services/practice-audio.service';
import { MediaStorageService } from '@apps/media-service/src/services/media-storage.service';
import { VocabularyAudioService } from '@apps/media-service/src/services/vocabulary-audio.service';
import { MediaFile, MediaFileModel, MediaFileSchema } from '@apps/media-service/src/schemas/media-file.schema';
import { DiscoveryClientService } from '@libs/config/src';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import * as ttsUtil from '@libs/common/src/utils/tts.util';
import { SPEAKING_TTS_VOICES, speakingTtsHash } from '@libs/common/src/utils/speaking-tts.util';
import { SpeakingExercise, SpeakingExerciseModel, SpeakingExerciseSchema } from '../schemas/speaking-exercise.schema';
import { SpeakingAdminController } from '../speaking-admin.controller';
import { SpeakingAdminService } from './speaking-admin.service';
import { SpeakingPracticeService } from './speaking-practice.service';
import { ContextService } from '../../taxonomy/services/context.service';
import { SPEAKING_ADMIN_TYPES } from '../dto/speaking-admin.dto';

jest.setTimeout(180000);
describe('Speaking Admin: real gateway, practice/media services, MongoDB; external TTS/R2 fixtures', () => {
  let mongo: MongoMemoryServer; let connection: Connection;
  let internal: INestApplication; let mediaApp: INestApplication; let gateway: INestApplication;
  let exercises: SpeakingExerciseModel; let files: MediaFileModel; let service: SpeakingAdminService; let audio: PracticeAudioService; let storage: MediaStorageService;
  let ttsSpy: jest.SpyInstance; let s3Spy: jest.SpyInstance;
  const root = new Types.ObjectId().toString(); const child = new Types.ObjectId().toString();
  const base = '/practice/admin/speaking';
  const http = (role = 'ADMIN') => { const agent = request(gateway.getHttpServer()); return { get: (path: string) => agent.get(path).set('x-test-role', role), post: (path: string) => agent.post(path).set('x-test-role', role), put: (path: string) => agent.put(path).set('x-test-role', role), delete: (path: string) => agent.delete(path).set('x-test-role', role) }; };
  const send = async (app: INestApplication, method: string, path: string, body?: object) => {
    const response = await request(app.getHttpServer())[method.toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path).send(body);
    if (response.status >= 400) throw new HttpException(response.body, response.status); return response.body;
  };
  const draft = (type = 'READ_ALOUD') => ({ title: `Test ${type}`, exercise_type: type });
  const scenario = (asset = '') => ({ setting: 'Hotel front desk', setting_vi: 'Quầy lễ tân', ai_role: 'Receptionist', user_role: 'Guest', overall_goals_vi: ['Đặt phòng'], turns: [
    { turn_number: 1, speaker: 'AI', speaker_name: 'Receptionist', text_en: 'How can I help you?', text_vi: '', prompt_audio_id: asset, tts_voice: SPEAKING_TTS_VOICES[0], user_guidance: null },
    { turn_number: 2, speaker: 'USER', speaker_name: 'Guest', text_en: 'I would like a room.', text_vi: '', user_guidance: { goal_vi: 'Yêu cầu đặt phòng', turn_goal_vi: '', suggested_phrases: ['I would like'], expected_keywords: ['room'] } },
  ] });
  const tts = async (text = 'How can I help you?', voice: string = SPEAKING_TTS_VOICES[0]) => (await http().post(`${base}/tts`).send({ text, voice }).expect(201)).body;
  const image = async () => String((await files.create({ filename: 'picture.png', storage_key: `practice/speaking/image/${new Types.ObjectId()}.png`, file_path: 'practice/speaking/image/picture.png', mime_type: 'image/png', file_size_bytes: 10, media_owner_type: 'SYSTEM', content_type: 'IMAGE', status: 'CONFIRMED' }))._id);
  const published = async (type: string, status = 'PUBLISHED') => ({ ...draft(type), status, context_id: child, preparation_time_seconds: 0, response_time_seconds: 45, prompt_text_en: 'Please complete the task.', source_text: type === 'READ_ALOUD' ? 'Read this text aloud.' : '', ...(type === 'DESCRIBE_PICTURE' ? { prompt_media_id: await image() } : {}), ...(type === 'SHORT_DIALOGUE' ? { dialogue_scenario: scenario((await tts()).media_id) } : {}) });

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); connection = await createConnection(mongo.getUri()).asPromise();
    exercises = connection.model(SpeakingExercise.name, SpeakingExerciseSchema.clone()) as unknown as SpeakingExerciseModel;
    files = connection.model(MediaFile.name, MediaFileSchema.clone()) as unknown as MediaFileModel; await Promise.all([exercises.init(), files.init()]);
    const config = new ConfigService({ r2: { accountId: 'test', accessKeyId: 'test', secretAccessKey: 'test-secret', bucketName: 'test', publicUrl: 'https://r2.test' }, gatewayUrl: 'http://gateway.test' });
    audio = new PracticeAudioService(files, config);
    storage = new MediaStorageService(files, { create: jest.fn() } as any, { create: jest.fn() } as any, { checkStorageQuota: jest.fn(), updateUserQuotaUsage: jest.fn() } as any, config);
    const mediaModule = await Test.createTestingModule({ controllers: [MediaServiceController], providers: [
      { provide: VocabularyAudioService, useValue: {} }, { provide: MediaServiceService, useValue: { library: (query: any) => storage.library(query),
        generateSpeakingDialogueAudio: (dto: any) => audio.generateSpeakingDialogue(dto), getFileById: (id: string) => storage.getFileById(id), confirmMedia: (keys: string[], id: string) => storage.confirmMedia(keys, id), getPresignedUploadUrl: (dto: any) => storage.getPresignedUploadUrl(dto, 'admin-test', 'ADMIN'),
      } },
    ] }).compile();
    mediaApp = mediaModule.createNestApplication({ logger: false }); mediaApp.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await mediaApp.init();
    const discovery = { callService: async (_target: string, path: string, options: any = {}) => { try { return await send(mediaApp, options.method || 'GET', path, options.body); } catch { return null; } } } as DiscoveryClientService;
    const contexts = { getContextById: async (id: string) => [root, child].includes(id) ? { _id: id, path: ['Travel'] } : null, getContextDescendantIds: async (id: string) => id === root ? [root, child] : [id] } as ContextService;
    service = new SpeakingAdminService(exercises, contexts, discovery);
    const practiceModule = await Test.createTestingModule({ controllers: [SpeakingAdminController], providers: [{ provide: SpeakingAdminService, useValue: service }] }).compile();
    internal = practiceModule.createNestApplication({ logger: false }); internal.useGlobalPipes(new ValidationPipe({ exceptionFactory: validationException, transform: true, whitelist: true })); await internal.init();
    const gatewayModule = await Test.createTestingModule({ controllers: [PracticeGatewayController], providers: [{ provide: ApiGatewayService, useValue: { forwardRequest: (_target: string, method: string, path: string, body?: object) => send(internal, method, path, body) } }] }).compile();
    gateway = gatewayModule.createNestApplication({ logger: false });
    gateway.use((req: any, _res: unknown, next: () => void) => { if (req.headers['x-test-role'] !== 'ANONYMOUS') req.user = { user_id: 'admin-test', role: req.headers['x-test-role'] || 'ADMIN' }; next(); });
    gateway.useGlobalGuards(new RolesGuard(new Reflector())); await gateway.init();
    ttsSpy = jest.spyOn(ttsUtil, 'generateEdgeTTS'); s3Spy = jest.spyOn(S3Client.prototype, 'send');
  });
  afterAll(async () => { ttsSpy?.mockRestore(); s3Spy?.mockRestore(); await gateway?.close(); await internal?.close(); await mediaApp?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await exercises.collection.deleteMany({}); await files.collection.deleteMany({}); await connection.collection('speaking_attempts').deleteMany({}); await connection.collection('grammar_knowledge').deleteMany({}); await connection.collection('phonetics_knowledge').deleteMany({});
    ttsSpy.mockReset().mockResolvedValue({ audioBuffer: Buffer.from('fixture-mp3-bytes'), durationMs: 2500, format: 'mp3' }); s3Spy.mockReset().mockResolvedValue({});
  });
  it.each(SPEAKING_ADMIN_TYPES)('%s: creates, edits, publishes, reads, archives, deletes and restores', async type => {
    const created = await http().post(base).send(draft(type)).expect(201); const id = created.body._id;
    const data = await published(type); await http().put(`${base}/${id}`).send({ ...data, expected_revision: 0 }).expect(200);
    expect((await service.detail(id)).preparation_time_seconds).toBe(0);
    await http().put(`${base}/${id}`).send({ ...data, status: 'ARCHIVED', expected_revision: 1 }).expect(200);
    await http().delete(`${base}/${id}?revision=2`).expect(200); await http().get(`${base}/${id}`).expect(404);
    expect((await http().get(`${base}?trash=true`)).body.pagination.total).toBe(1);
    await http().post(`${base}/${id}/restore`).send({ expected_revision: 3 }).expect(201);
    expect(await service.detail(id)).toMatchObject({ status: 'DRAFT', revision: 4, creator_id: 'admin-test' });
  });
  it.each(SPEAKING_ADMIN_TYPES)('%s: refuses incomplete publication', async type => { await http().post(base).send({ ...draft(type), status: 'PUBLISHED' }).expect(400); expect(await exercises.countDocuments({})).toBe(0); });
  it('rejects unassessable READ_ALOUD rubric and resolves real legacy IPA aliases', async () => {
    await http().post(base).send({ ...draft(), rubric: { pronunciation: 0, fluency: 0, vocabulary: 0, grammar: 100, coherence: 0, content: 0 } }).expect(400);
    const id = new Types.ObjectId(); await connection.collection('phonetics_knowledge').insertOne({ _id: id, status: 'ACTIVE', ipa_symbol: '/i/', name_en: 'Short i' });
    const options = await http().get(`${base}/target-options/phonetics?ids=${encodeURIComponent('/i/')}`).expect(200);
    expect(options.body.items).toContainEqual(expect.objectContaining({ value: '/i/', label_en: 'Short i', unavailable: false }));
  });
  it('loads actual confirmed image bytes for assessment and rejects unavailable media', async () => {
    const id = await image();
    s3Spy.mockResolvedValueOnce({ ContentLength: 10, Body: (await import('stream')).Readable.from([Buffer.from('real-image')]) });
    expect(await storage.assessmentImage(id)).toEqual({ mime_type: 'image/png', data: Buffer.from('real-image').toString('base64') });
    await files.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { status: 'TEMP' } });
    await expect(storage.assessmentImage(id)).rejects.toThrow();
  });
  it('TTS writes MP3 bytes to R2 and key-only confirmed metadata; cache does not synthesize twice', async () => {
    const first = await tts(); const second = await tts(' How can I help you? ');
    expect(first).toMatchObject({ cached: false, duration_seconds: 2.5 }); expect(second).toMatchObject({ media_id: first.media_id, cached: true });
    expect(ttsSpy).toHaveBeenCalledTimes(1); expect(s3Spy.mock.calls.filter(call => call[0] instanceof PutObjectCommand)).toHaveLength(1);
    const command = s3Spy.mock.calls[0][0]; expect(command).toBeInstanceOf(PutObjectCommand); expect(command.input.Key).toBe(first.storage_key); expect(command.input.Body).toEqual(Buffer.from('fixture-mp3-bytes'));
    expect(await files.collection.findOne({ _id: new Types.ObjectId(first.media_id) })).toMatchObject({ status: 'CONFIRMED', source: 'SPEAKING_DIALOGUE_TTS', storage_key: first.storage_key, tts_text_hash: speakingTtsHash('How can I help you?') });
    expect(JSON.stringify(first)).not.toContain('http');
  });
  it('TTS differentiates text case, punctuation and voice; coalesces simultaneous identical calls', async () => {
    const [a, b] = await Promise.all([tts('Hello.'), tts('Hello.')]); expect(a.media_id).toBe(b.media_id); expect(ttsSpy).toHaveBeenCalledTimes(1);
    expect((await tts('hello.')).media_id).not.toBe(a.media_id); expect((await tts('Hello!')).media_id).not.toBe(a.media_id); expect((await tts('Hello.', SPEAKING_TTS_VOICES[1])).media_id).not.toBe(a.media_id);
  });
  it('TTS failure and R2 failure do not create metadata or change an exercise; retry succeeds', async () => {
    const created = await http().post(base).send(draft('SHORT_DIALOGUE')).expect(201);
    ttsSpy.mockResolvedValueOnce(null); await http().post(`${base}/tts`).send({ text: 'First' }).expect(503); expect(await files.countDocuments({})).toBe(0);
    s3Spy.mockRejectedValueOnce(new Error('R2 unavailable')); await http().post(`${base}/tts`).send({ text: 'Second' }).expect(503); expect(await files.countDocuments({})).toBe(0);
    const dbFailure = jest.spyOn(files, 'create').mockRejectedValueOnce(new Error('Media DB unavailable') as never);
    await http().post(`${base}/tts`).send({ text: 'Third' }).expect(503); dbFailure.mockRestore(); expect(await files.countDocuments({})).toBe(0);
    await tts('Second'); expect((await service.detail(created.body._id)).revision).toBe(0);
  });
  it('presigned uploads return a real media ID separate from storage key; DB failure stops the upload flow', async () => {
    const dto = { filename: 'picture.png', mime_type: 'image/png', file_size_bytes: 10, folder: 'practice/speaking/image', media_owner_type: 'SYSTEM' };
    const result = await send(mediaApp, 'POST', '/media/presigned-url', dto);
    expect(result.media_id).toMatch(/^[a-f\d]{24}$/); expect(result.media_id).not.toBe(result.storage_key); expect((await files.collection.findOne({ _id: new Types.ObjectId(result.media_id) })).status).toBe('TEMP');
    const spy = jest.spyOn(files, 'findOneAndUpdate').mockReturnValueOnce({ exec: () => Promise.reject(new Error('DB failure')) } as any);
    await request(mediaApp.getHttpServer()).post('/media/presigned-url').send(dto).expect(400); spy.mockRestore();
  });
  it('cannot publish dialogue without TTS or with a forged hash, wrong voice, wrong text or deleted audio', async () => {
    const asset = await tts(); const data = await published('ANSWER_QUESTION');
    await http().post(base).send({ ...data, exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: scenario() }).expect(400);
    const stale = scenario(asset.media_id); stale.turns[0].text_en = 'Different text'; (stale.turns[0] as any).tts_text_hash = speakingTtsHash('Different text');
    await http().post(base).send({ ...data, exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: stale }).expect(400);
    const wrongVoice: any = scenario(asset.media_id); wrongVoice.turns[0].tts_voice = SPEAKING_TTS_VOICES[1];
    await http().post(base).send({ ...data, exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: wrongVoice }).expect(400);
    await files.collection.updateOne({ _id: new Types.ObjectId(asset.media_id) }, { $set: { isDeleted: true } });
    await http().post(base).send({ ...data, exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: scenario(asset.media_id) }).expect(503);
  });
  it('keeps turn IDs through reorder, derives hashes server-side and rejects foreign/duplicate turn IDs', async () => {
    const data: any = await published('SHORT_DIALOGUE', 'DRAFT'); const created = await http().post(base).send(data).expect(201);
    const turns = created.body.dialogue_scenario.turns; expect(turns[0].tts_text_hash).toBe(speakingTtsHash(turns[0].text_en));
    data.dialogue_scenario.turns = [...turns].reverse().map((turn, index) => ({ ...turn, turn_number: index + 1 }));
    await http().put(`${base}/${created.body._id}`).send({ ...data, expected_revision: 0 }).expect(200);
    expect((await service.detail(created.body._id)).dialogue_scenario.turns.map(turn => turn.turn_id)).toEqual(turns.map(turn => turn.turn_id).reverse());
    data.dialogue_scenario.turns[0].turn_id = new Types.ObjectId().toString(); await http().put(`${base}/${created.body._id}`).send({ ...data, expected_revision: 1 }).expect(400);
  });
  it('validates dialogue order/goals, rubric totals, tier times, media kinds and supported exercise types', async () => {
    await http().post(base).send({ ...draft(), exercise_type: 'SHADOW_SPEAKING' }).expect(400);
    await http().post(base).send({ ...draft(), rubric: { pronunciation: 40 } }).expect(400);
    await http().post(base).send({ ...draft(), tiered_time_limits: { easy: { preparation_time_seconds: -1, response_time_seconds: 0 } } }).expect(400);
    await http().post(base).send({ ...draft(), prompt_media_id: 'https://r2.test/file.png' }).expect(400);
    const data: any = await published('SHORT_DIALOGUE'); data.dialogue_scenario.turns[1].user_guidance.goal_vi = ''; await http().post(base).send(data).expect(400);
    const picture = await published('DESCRIBE_PICTURE'); await http().post(base).send({ ...picture, prompt_media_id: (await tts()).media_id }).expect(400);
    await http().post(base).send({ ...draft(), title: null }).expect(400);
  });
  it('enforces revisions and legacy revision 0; only one simultaneous edit succeeds', async () => {
    const created = await http().post(base).send(draft()).expect(201); const id = created.body._id;
    await exercises.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { revision: '' } });
    await http().put(`${base}/${id}`).send(draft()).expect(400);
    await http().put(`${base}/${id}`).send({ ...draft(), expected_revision: null }).expect(400);
    const results = await Promise.all(['First', 'Second'].map(title => http().put(`${base}/${id}`).send({ ...draft(), title, expected_revision: 0 })));
    expect(results.map(result => result.status).sort()).toEqual([200, 409]); await http().delete(`${base}/${id}?revision=0`).expect(409);
  });
  it('retains attempts/media on delete/restore and refuses content edits once attempts exist', async () => {
    const data = await published('READ_ALOUD'); const created = await http().post(base).send(data).expect(201); const id = created.body._id;
    await connection.collection('speaking_attempts').insertOne({ exercise_id: new Types.ObjectId(id), score: 100 });
    await http().put(`${base}/${id}`).send({ ...data, source_text: 'Different grading text', expected_revision: 0 }).expect(409);
    await http().put(`${base}/${id}`).send({ ...data, title: 'Metadata only', expected_revision: 0 }).expect(200);
    await http().delete(`${base}/${id}?revision=1`).expect(200); await http().post(`${base}/${id}/restore`).send({ expected_revision: 2 }).expect(201);
    expect(await connection.collection('speaking_attempts').countDocuments({})).toBe(1);
  });
  it('applies descendant/text/number/date/media filters across the whole bank with stable pagination', async () => {
    for (let index = 0; index < 12; index++) await http().post(base).send({ ...draft(), title: index === 11 ? 'Late [literal]' : `Earlier ${index}`, context_id: child, preparation_time_seconds: index }).expect(201);
    const result = await http().get(base).query({ filters: JSON.stringify({ context_id: [root], preparation_time_seconds: ['9', '11'] }), limit: 2, page: 2, sort: 'preparation_time_seconds', order: 'asc' }).expect(200);
    expect(result.body.pagination.total).toBe(3); expect(result.body.items[0].preparation_time_seconds).toBe(11);
    expect((await http().get(base).query({ search: '[literal]' })).body.pagination.total).toBe(1);
    await http().get(base).query({ filters: JSON.stringify({ $where: ['x'] }) }).expect(400);
  });
  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('denies %s every admin CRUD and TTS route', async role => {
    const id = new Types.ObjectId().toString(); await http(role).get(base).expect(403); await http(role).get(`${base}/${id}`).expect(403); await http(role).post(base).send(draft()).expect(403); await http(role).put(`${base}/${id}`).send(draft()).expect(403); await http(role).delete(`${base}/${id}?revision=0`).expect(403); await http(role).post(`${base}/${id}/restore`).send({ expected_revision: 0 }).expect(403); await http(role).post(`${base}/tts`).send({ text: 'Forbidden' }).expect(403);
  });
  it('invalid IDs, unknown context, blank TTS and unsupported voice are client errors; learner cannot read drafts', async () => {
    await http().get(`${base}/invalid`).expect(400); await http().get(`${base}/${new Types.ObjectId()}`).expect(404);
    await http().post(base).send({ ...draft(), context_id: new Types.ObjectId().toString() }).expect(400);
    await http().post(`${base}/tts`).send({ text: '   ' }).expect(400); await http().post(`${base}/tts`).send({ text: 'Hello', voice: 'unknown' }).expect(400);
    const created = await http().post(base).send(draft()).expect(201); const reader = Object.create(SpeakingPracticeService.prototype); reader.speakingModel = exercises;
    await expect(reader.getSpeakingExerciseById(created.body._id)).rejects.toMatchObject({ status: 404 });
  });
  it('legacy creation uses the same validation and cannot bypass required dialogue TTS', async () => {
    const writer = Object.create(SpeakingPracticeService.prototype); writer.speakingAdminService = service;
    await expect(writer.createSpeakingExercise({ ...draft('SHORT_DIALOGUE'), context_id: child, prompt_text_en: 'Talk', dialogue_scenario: scenario() }, 'legacy-admin')).rejects.toMatchObject({ status: 400 });
    const valid = await published('READ_ALOUD'); const { status, ...content } = valid;
    expect(await writer.createSpeakingExercise(content, 'legacy-admin')).toMatchObject({ preparation_time_seconds: 0, creator_id: 'legacy-admin' });
  });
  it('checks cached R2 objects, restores a missing one, and reports storage errors instead of fake success', async () => {
    const asset = await tts();
    s3Spy.mockRejectedValueOnce(Object.assign(new Error('Missing'), { name: 'NotFound' }));
    expect((await tts()).media_id).toBe(asset.media_id); expect(ttsSpy).toHaveBeenCalledTimes(2); expect(await files.countDocuments({})).toBe(1);
    s3Spy.mockRejectedValueOnce(new Error('R2 auth failure')); await http().post(`${base}/tts`).send({ text: 'How can I help you?' }).expect(503);
  });

  it('targets: searches active knowledge, resolves selected labels and rejects invalid/new stale links', async () => {
    const id = new Types.ObjectId(), inactive = new Types.ObjectId();
    await connection.collection('grammar_knowledge').insertMany([{ _id: id, status: 'ACTIVE', name_en: 'Present simple', name_vi: 'Hiện tại đơn' }, { _id: inactive, status: 'INACTIVE', name_en: 'Hidden' }]);
    const options = await http().get(`${base}/target-options/grammar?search=Present`).expect(200);
    expect(options.body.items).toEqual([expect.objectContaining({ value: String(id), label_vi: 'Hiện tại đơn' })]);
    const selected = await http().get(`${base}/target-options/grammar?search=unmatched&ids=${id},${inactive}`).expect(200);
    expect(selected.body.items).toHaveLength(2); expect(selected.body.items.find(row => row.value === String(inactive)).unavailable).toBe(true);
    const created = await http().post(base).send({ ...draft(), target_grammar_knowledge_ids: [String(id)] }).expect(201);
    expect((await http().get(`${base}/${created.body._id}`)).body.target_grammar_knowledge_ids).toEqual([String(id)]);
    await http().post(base).send({ ...draft(), target_grammar_knowledge_ids: [String(inactive)] }).expect(400);
    await http().post(base).send({ ...draft(), target_grammar_knowledge_ids: ['invalid'] }).expect(400);
    await http().post(base).send({ ...draft(), target_grammar_knowledge_ids: [String(id), String(id)] }).expect(400);
    await http('USER').get(`${base}/target-options/grammar`).expect(403); await http().get(`${base}/target-options/unknown`).expect(400);
    await http().get(`${base}/target-options/grammar?ids=bad`).expect(400);
  });
  it('targets: preserves existing unavailable links, allows removing them, and protects attempted content', async () => {
    const id = new Types.ObjectId(); await connection.collection('phonetics_knowledge').insertOne({ _id: id, status: 'ACTIVE', name_en: 'Short vowels' });
    const created = (await http().post(base).send({ ...draft(), target_phonetics_knowledge_ids: [String(id)] }).expect(201)).body;
    await connection.collection('phonetics_knowledge').updateOne({ _id: id }, { $set: { status: 'INACTIVE' } });
    await http().put(`${base}/${created._id}`).send({ ...draft(), title: 'Metadata update', target_phonetics_knowledge_ids: [String(id)], expected_revision: 0 }).expect(200);
    await http().put(`${base}/${created._id}`).send({ ...draft(), target_phonetics_knowledge_ids: [], expected_revision: 1 }).expect(200);
    await exercises.collection.updateOne({ _id: new Types.ObjectId(created._id) }, { $set: { total_attempts: 1 } });
    await connection.collection('phonetics_knowledge').updateOne({ _id: id }, { $set: { status: 'ACTIVE' } });
    await http().put(`${base}/${created._id}`).send({ ...draft(), target_phonetics_knowledge_ids: [String(id)], expected_revision: 2 }).expect(409);
  });
  it('targets: resolves vocabulary exclusively through the vocabulary service', async () => {
    const id = new Types.ObjectId().toString(), discovery = (service as any).discovery;
    const spy = jest.spyOn(discovery, 'callService').mockImplementation(async (target, path: string) => {
      expect(target).toBe('vocabulary');
      if (path.startsWith('/vocabulary/lookup?')) return { results: [{ id, word: 'airport' }] };
      if (path === `/vocabulary/lexical-items/${id}`) return { _id: id, word: 'airport', is_active: true };
      return null;
    });
    try {
      const result = await http().get(`${base}/target-options/lexical?search=air&ids=${id}`).expect(200);
      expect(result.body.items).toEqual([{ value: id, label_en: 'airport', label_vi: 'airport', unavailable: false }]);
      await http().post(base).send({ ...draft(), target_lexical_item_ids: [id] }).expect(201);
      await http().post(base).send({ ...draft(), target_lexical_item_ids: [new Types.ObjectId().toString()] }).expect(400);
    } finally { spy.mockRestore(); }
  });
  it('returns nested DTO field paths through the gateway without echoing submitted values', async () => {
    const result = await http().post(base).send({ ...draft('SHORT_DIALOGUE'), dialogue_scenario: { ...scenario(), turns: [{ ...scenario().turns[0], turn_number: -1 }] } }).expect(400);
    expect(result.body.field_errors).toContainEqual(expect.objectContaining({ path: ['dialogue_scenario', 'turns', 0, 'turn_number'] }));
    expect(JSON.stringify(result.body.field_errors)).not.toContain('How can I help you');
  });

  const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
  const openBrowser = async (role = 'ADMIN') => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true }); const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'speaking-test'); localStorage.setItem('i18nextLng', 'vi'); });
    const page = await context.newPage(); page.setDefaultTimeout(15000); const errors: string[] = []; page.on('pageerror', error => { errors.push(error.message); console.error('Speaking UI runtime:', error.message); });
    let failSave = false;
    await page.route('**/*', async route => {
      const req = route.request(); if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      const url = new URL(req.url()); const path = url.pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      try {
        if (path.includes(base)) {
          if (failSave && req.method() === 'PUT') return json({ message: 'Lỗi lưu thử nghiệm' }, 400);
          const response = await http(role)[req.method().toLowerCase() as 'get' | 'post' | 'put' | 'delete'](path.slice(path.indexOf(base)) + url.search).send(req.postDataJSON()); return json(response.body, response.status);
        }
        if (path.endsWith('/auth/me') || path.includes('/profile')) return json({ user_id: 'admin-test', email: 'admin@test.local', full_name: 'Speaking Admin', role });
        if (path.endsWith('/practice/contexts')) return json([{ _id: root, name: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }, { _id: child, parent_id: root, name: 'Airport', name_vi: 'Sân bay', code: 'AIRPORT', level: 1 }]);
        if (path.endsWith('/media/presigned-url')) { const data = await send(mediaApp, 'POST', '/media/presigned-url', req.postDataJSON()); data.upload_url = 'https://speaking-upload.test/file'; return json(data); }
        if (url.hostname === 'speaking-upload.test') return route.fulfill({ status: 200, body: '' });
        if (path.endsWith('/media/admin/library') || path.includes('/media/files/') || path.endsWith('/media/confirm')) return json(await send(mediaApp, req.method(), path.slice(path.indexOf('/media/')) + url.search, req.postDataJSON()));
        return json([]);
      } catch (cause) { return json({ message: cause.message }, cause.status || 500); }
    });
    await page.goto(`${process.env.IPA_ADMIN_WEB_URL}/practice/speaking`); if (role === 'ADMIN') await page.getByRole('heading', { name: 'Quản lý Luyện nói', exact: true }).waitFor();
    return { browser, page, errors, failSaving: (value: boolean) => { failSave = value; } };
  };
  browserTest('browser: selects existing image IDs and knowledge targets, preserving both after reload', async () => {
    const mediaId = await image(), target = new Types.ObjectId();
    await connection.collection('grammar_knowledge').insertOne({ _id: target, status: 'ACTIVE', name_en: 'Present simple', name_vi: 'Hiện tại đơn' });
    const test = await openBrowser();
    try {
      const { page } = test; await page.getByRole('tab').nth(1).click(); await page.getByRole('button', { name: 'Thêm bài nói', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Library targets draft');
      await drawer.getByRole('button', { name: 'Chọn từ thư viện', exact: true }).first().click();
      await page.locator('.ant-modal').getByText('picture.png', { exact: true }).waitFor(); await page.locator('.ant-modal').getByRole('button', { name: 'Chọn', exact: true }).click();
      await drawer.getByLabel('Ngữ pháp mục tiêu', { exact: true }).click(); await page.getByRole('button', { name: 'Hiện tại đơn', exact: true }).click(); await page.keyboard.press('Escape');
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const saved = await exercises.collection.findOne({ title: 'Library targets draft' }); expect(saved.prompt_media_id).toBe(mediaId); expect(saved.target_grammar_knowledge_ids).toEqual([String(target)]);
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Library targets draft' }).getByRole('button', { name: 'Sửa', exact: true }).click(); await drawer.getByText('Hiện tại đơn', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });

  browserTest('browser: removes an unavailable existing target without retyping IDs', async () => {
    const target = new Types.ObjectId(); await connection.collection('grammar_knowledge').insertOne({ _id: target, status: 'ACTIVE', name_en: 'Old topic' });
    const created = (await http().post(base).send({ ...draft(), title: 'Unavailable target draft', target_grammar_knowledge_ids: [String(target)] }).expect(201)).body;
    await connection.collection('grammar_knowledge').updateOne({ _id: target }, { $set: { status: 'INACTIVE' } });
    const test = await openBrowser();
    try {
      const { page } = test; await page.locator('tbody tr').filter({ hasText: 'Unavailable target draft' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByText('Liên kết cũ không còn khả dụng', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Xóa Liên kết cũ không còn khả dụng', exact: true }).click();
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect((await service.detail(created._id)).target_grammar_knowledge_ids).toEqual([]); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });

  browserTest('browser: creates and edits drafts of all five types and persists after reload', async () => {
    const test = await openBrowser(); try {
      for (const [index, type] of SPEAKING_ADMIN_TYPES.entries()) {
        await test.page.getByRole('tab').nth(index).click(); await test.page.getByRole('button', { name: 'Thêm bài nói', exact: true }).click();
        await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`UI ${type}`); await test.page.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.locator('tbody tr').filter({ hasText: `UI ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click(); await test.page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill(`Edited ${type}`); await test.page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
        await test.page.reload(); await test.page.locator('tbody tr').filter({ hasText: `Edited ${type}` }).waitFor();
      }
      expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const [index, type] of SPEAKING_ADMIN_TYPES.entries()) browserTest(`browser: publishes ${type} through its full editor`, async () => {
    const created = await http().post(base).send(await published(type, 'DRAFT')).expect(201); const test = await openBrowser(); try {
      await test.page.getByRole('tab').nth(index).click(); await test.page.locator('tbody tr').filter({ hasText: `Test ${type}` }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await test.page.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await test.page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      expect((await service.detail(created.body._id)).status).toBe('PUBLISHED'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('browser: generates real-service TTS, previews, changes text, regenerates, saves and reloads', async () => {
    const data: any = await published('ANSWER_QUESTION', 'DRAFT'); data.exercise_type = 'SHORT_DIALOGUE'; data.dialogue_scenario = scenario();
    const created = await http().post(base).send(data).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.getByRole('tab').nth(2).click(); await page.locator('tbody tr').filter({ hasText: 'Test ANSWER_QUESTION' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByRole('button', { name: 'Tạo audio các lượt AI còn thiếu', exact: true }).click(); await drawer.getByText('Đã tạo TTS', { exact: true }).waitFor();
      await drawer.locator('audio').waitFor();
      await drawer.getByLabel('Lời thoại AI (Anh)', { exact: true }).fill('Welcome to our hotel.'); await drawer.getByText('Cần tạo TTS', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Tạo audio AI', exact: true }).click(); await drawer.getByText('Đã tạo TTS', { exact: true }).waitFor();
      await drawer.getByRole('button', { name: 'Lưu & xuất bản', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const stored = await service.detail(created.body._id); const turn = stored.dialogue_scenario.turns[0]; expect(turn.tts_text_hash).toBe(speakingTtsHash('Welcome to our hotel.')); expect((await files.collection.findOne({ _id: new Types.ObjectId(turn.prompt_audio_id) })).status).toBe('CONFIRMED');
      await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Test ANSWER_QUESTION' }).getByRole('button', { name: 'Xem', exact: true }).click(); await drawer.getByText('Đã tạo TTS', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
      mkdirSync(resolve('.tmp/speaking-tests'), { recursive: true }); await page.screenshot({ path: resolve('.tmp/speaking-tests/dialogue-editor.png'), fullPage: true, animations: 'disabled' });
    } finally { await test.browser.close(); }
  });
  browserTest('browser: filters agree, reload retains filters, failed saves keep form, delete/restore retain data', async () => {
    await http().post(base).send(await published('READ_ALOUD')).expect(201); const test = await openBrowser(); try {
      const { page } = test; await page.locator('tbody tr').filter({ hasText: 'Test READ_ALOUD' }).waitFor();
      await page.locator('[aria-label="Lọc trạng thái"]').click(); await page.getByRole('button', { name: 'Đã xuất bản', exact: true }).click(); await page.keyboard.press('Escape');
      await page.getByRole('columnheader', { name: /Trạng thái/ }).locator('.ant-table-filter-trigger').click(); await page.locator('.ant-table-filter-dropdown:visible').getByText('Đã xuất bản', { exact: true }).waitFor(); await page.keyboard.press('Escape'); await page.reload(); await page.locator('tbody tr').filter({ hasText: 'Test READ_ALOUD' }).waitFor();
      await page.getByRole('button', { name: 'Đặt lại', exact: true }).click(); await page.locator('tbody tr').filter({ hasText: 'Test READ_ALOUD' }).getByRole('button', { name: 'Sửa', exact: true }).click();
      await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).fill('Unsaved edit'); test.failSaving(true); await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.getByText('Lỗi lưu thử nghiệm', { exact: true }).waitFor(); expect(await page.locator('.ant-drawer').getByLabel('Tiêu đề', { exact: true }).inputValue()).toBe('Unsaved edit');
      test.failSaving(false); await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      await page.locator('tbody tr').filter({ hasText: 'Unsaved edit' }).getByRole('button', { name: 'Xóa', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Xóa', exact: true }).click(); await page.getByText('Đã chuyển vào thùng rác', { exact: true }).waitFor(); await page.getByText('Thùng rác', { exact: true }).click();
      await page.locator('tbody tr').filter({ hasText: 'Unsaved edit' }).getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.locator('.ant-popconfirm:visible').getByRole('button', { name: 'Khôi phục', exact: true }).click(); await page.getByText('Đã khôi phục về nháp', { exact: true }).waitFor(); expect(test.errors).toEqual([]);
    } catch (cause) {
      mkdirSync(resolve('.tmp/speaking-tests'), { recursive: true }); await test.page.screenshot({ path: resolve('.tmp/speaking-tests/failed-save-debug.png'), animations: 'disabled' });
      throw cause;
    } finally { await test.browser.close(); }
  });
  browserTest('browser: image upload uses real media ID and key metadata; narrow dark editor; instructor denied', async () => {
    const test = await openBrowser(); try {
      const { page } = test; await page.setViewportSize({ width: 430, height: 900 }); await page.evaluate(() => localStorage.setItem('lingosphere-admin-theme', JSON.stringify('dark'))); await page.reload();
      await page.getByRole('tab').nth(1).click(); await page.getByRole('button', { name: 'Thêm bài nói', exact: true }).click();
      const drawer = page.locator('.ant-drawer'); await drawer.getByLabel('Tiêu đề', { exact: true }).fill('Uploaded picture'); await drawer.locator('input[type="file"]').first().setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: Buffer.from('fixture-image') });
      await drawer.locator('img').first().waitFor(); const box = await page.locator('.ant-drawer-content-wrapper').boundingBox(); expect(box.width).toBeLessThanOrEqual(430);
      await drawer.getByRole('button', { name: 'Lưu nháp', exact: true }).click(); await page.locator('.ant-drawer-body').waitFor({ state: 'hidden' });
      const row = await exercises.collection.findOne({ title: 'Uploaded picture' }); expect(row.prompt_media_id).toMatch(/^[a-f\d]{24}$/); expect((await files.collection.findOne({ _id: new Types.ObjectId(row.prompt_media_id) })).storage_key).toMatch(/^practice\/speaking\/image\//); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
    const instructor = await openBrowser('INSTRUCTOR'); try { await instructor.page.locator('.ant-result-403').waitFor(); } finally { await instructor.browser.close(); }
  });
});
