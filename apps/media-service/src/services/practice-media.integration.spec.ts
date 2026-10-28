import { ListeningExercise, ListeningExerciseSchema } from '@apps/practice-service/src/modules/core/schemas/listening-exercise.schema';
import { PracticeItem, PracticeItemSchema } from '@apps/practice-service/src/modules/core/schemas/practice-item.schema';
import 'reflect-metadata';
import { HttpException, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { createConnection, Connection, Model, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { MediaFile, MediaFileSchema } from '../schemas/media-file.schema';
import { MediaStorageService } from './media-storage.service';
import { PracticeAudioService } from './practice-audio.service';
import { MediaLibraryDto } from '../dto/media-library.dto';
import { MediaGatewayController } from '@apps/api-gateway/src/controllers/media-gateway.controller';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';
import { generatedPracticeKey, practiceMediaPayload } from '@libs/common/src/utils/practice-media.util';
import { generateTTS } from '@libs/common/src/utils/audio.util';
import { ListeningPart1Service } from '@apps/practice-service/src/modules/core/services/listening-part1.service';
import { ListeningPart2Service } from '@apps/practice-service/src/modules/core/services/listening-part2.service';
import { ListeningPart3Service } from '@apps/practice-service/src/modules/core/services/listening-part3.service';
import { ListeningPart4Service } from '@apps/practice-service/src/modules/core/services/listening-part4.service';
import { ListeningDictationService } from '@apps/practice-service/src/modules/core/services/listening-dictation.service';
import { ListeningPracticeService } from '@apps/practice-service/src/modules/core/services/listening-practice.service';

jest.mock('@libs/common/src/utils/audio.util', () => ({ generateTTS: jest.fn() }));
jest.setTimeout(120000);
describe('Practice media: key boundaries, shared library and reference reuse', () => {
  let exercises: Model<any>, items: Model<any>;
  let mongo: MongoMemoryServer, connection: Connection, model: Model<any>, storage: MediaStorageService, app: INestApplication;
  const config = new ConfigService({ r2: { accountId: 'test', accessKeyId: 'test', secretAccessKey: 'test', bucketName: 'test', publicUrl: 'https://example.invalid' } });
  const row = (extra: Record<string, unknown> = {}) => ({ filename: 'lesson.mp3', storage_key: `practice/${new Types.ObjectId()}.mp3`, file_path: 'unused', mime_type: 'audio/mpeg', file_size_bytes: 1024, media_owner_type: 'SYSTEM', content_type: 'AUDIO', status: 'CONFIRMED', is_active: true, ...extra });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); connection = await createConnection(mongo.getUri()).asPromise();
    model = connection.model(MediaFile.name, MediaFileSchema.clone()); await model.init(); exercises = connection.model(ListeningExercise.name, ListeningExerciseSchema.clone()); items = connection.model(PracticeItem.name, PracticeItemSchema.clone()); await Promise.all([exercises.init(), items.init()]);
    storage = new MediaStorageService(model as any, {} as any, {} as any, {} as any, config);
    const module = await Test.createTestingModule({ controllers: [MediaGatewayController], providers: [
      { provide: ConfigService, useValue: config },
      { provide: ApiGatewayService, useValue: { forwardRequest: async (service: string, method: string, path: string) => {
        expect(service).toBe('media'); expect(method).toBe('GET'); const url = new URL(path, 'http://test');
        try { return await storage.library(Object.fromEntries(url.searchParams) as unknown as MediaLibraryDto); }
        catch (error) { if (error instanceof HttpException) throw error; throw error; }
      } } },
    ] }).compile();
    app = module.createNestApplication({ logger: false });
    app.use((req: any, _res: unknown, next: () => void) => { const role = req.headers['x-test-role']; if (role && role !== 'ANONYMOUS') req.user = { role, user_id: 'admin' }; next(); });
    app.useGlobalGuards(new RolesGuard(new Reflector())); await app.init();
  });
  afterAll(async () => { await app?.close(); await connection?.close(); await mongo?.stop(); });
  beforeEach(async () => { await model.collection.deleteMany({}); await exercises.collection.deleteMany({}); await items.collection.deleteMany({}); jest.clearAllMocks(); });
  const get = (query = '', role = 'ADMIN') => request(app.getHttpServer()).get('/media/admin/library' + query).set('x-test-role', role);

  it.each(['USER', 'INSTRUCTOR', 'ANONYMOUS'])('blocks %s at the gateway', async role => { await get('', role).expect(403); });
  it.each(['?limit=51', '?page=0', '?kind=DOCUMENT', '?search=' + 'x'.repeat(151), '?sort=$where'])('rejects invalid query %s', async query => { await get(query).expect(400); });
  it('excludes user uploads, pending/deleted/inactive media and wrong MIME/type', async () => {
    await model.collection.insertMany([row(), ...['USER', 'USER_AVATAR', 'OTHER'].map(media_owner_type => row({ media_owner_type })), row({ status: 'TEMP' }), row({ isDeleted: true }), row({ is_active: false }), row({ is_marked_for_deletion: true }), row({ content_type: 'IMAGE' }), row({ storage_key: 'https://old.example/a.mp3' }), row({ storage_key: '../bad.mp3' }), row({ storage_key: 'courses/used-by-course.mp3' }), row({ mime_type: 'image/png', content_type: 'IMAGE' }), row({ mime_type: 'application/pdf', content_type: 'DOCUMENT' })]);
    const res = await get('?kind=AUDIO').expect(200); expect(res.body.items).toHaveLength(1); expect(res.body.pagination.total).toBe(1);
    expect(res.body.items[0]).not.toHaveProperty('user_id'); expect(res.body.items[0]).not.toHaveProperty('file_path'); expect(res.body.items[0].storage_key).toMatch(/^practice\//);
  });
  it('searches escaped text over the entire collection before sorting/count/pagination', async () => {
    await model.collection.insertMany(Array.from({ length: 16 }, (_, i) => row({ filename: `lesson-${i}.mp3`, created_at: new Date(2020, 0, i + 1) })));
    await model.collection.insertOne(row({ filename: 'literal[.*].mp3', created_at: new Date(2010, 0, 1) }));
    const filtered = await get('?kind=AUDIO&search=' + encodeURIComponent('[.*]')).expect(200); expect(filtered.body.pagination.total).toBe(1); expect(filtered.body.items[0].filename).toBe('literal[.*].mp3');
    const last = await get('?kind=AUDIO&page=2&limit=12').expect(200); expect(last.body.items).toHaveLength(5); expect(last.body.pagination).toMatchObject({ total: 17, totalPages: 2, page: 2 });
  });
  it.each(['IMAGE', 'AUDIO', 'VIDEO'])('supports legacy MIME-only %s rows', async kind => {
    const file = row({ mime_type: kind.toLowerCase() + '/test' }); delete file.content_type; await model.collection.insertOne(file);
    const res = await get('?kind=' + kind).expect(200); expect(res.body.items[0].content_type).toBe(kind);
  });
  it('confirms a temporary upload once and preserves its original association on reuse', async () => {
    const first = await model.create(row({ status: 'TEMP', content_id: 'initial' }));
    await storage.confirmMedia([first.storage_key], 'exercise-A'); await storage.confirmMedia([first.storage_key], 'exercise-B');
    expect(await model.collection.findOne({ _id: first._id })).toMatchObject({ status: 'CONFIRMED', content_id: 'exercise-A' });
    const deleted = await model.collection.insertOne(row({ status: 'TEMP', isDeleted: true }));
    await storage.confirmMedia([(await model.collection.findOne({ _id: deleted.insertedId })).storage_key], 'exercise-B');
    expect((await model.collection.findOne({ _id: deleted.insertedId })).status).toBe('TEMP');
  });
  it('confirms course assets when the stored key is supplied as a gateway URL', async () => {
    const file = await model.create(row({ storage_key: 'courses/test/part1_airport.jpg', file_path: 'courses/test/part1_airport.jpg', status: 'TEMP' }));
    const result = await storage.confirmMedia(['http://localhost:8080/api/media/stream/courses/test/part1_airport.jpg'], 'course-A');
    expect(result.modifiedCount).toBe(1);
    expect(await model.collection.findOne({ _id: file._id })).toMatchObject({ status: 'CONFIRMED', content_id: 'course-A' });
  });
  it('temporary cleanup deletes only known temporary uploads and preserves confirmed shared assets', async () => {
    const confirmed = await model.create(row()); const pending = await model.create(row({ status: 'TEMP' }));
    const send = jest.spyOn((storage as any).s3Client, 'send').mockResolvedValue({});
    try {
      const result = await storage.cleanupTempMedia([confirmed.storage_key, pending.storage_key, 'practice/unknown-key.mp3']);
      expect(result.deleted_count).toBe(1); expect(send).toHaveBeenCalledTimes(1); expect((send.mock.calls[0][0] as any).input.Key).toBe(pending.storage_key);
      expect(await model.collection.findOne({ _id: confirmed._id })).not.toBeNull(); expect(await model.collection.findOne({ _id: pending._id })).toBeNull();
    } finally { send.mockRestore(); }
  });
  it.each(['https://r2.example/a.mp3', 'https://youtube.com/a.mp3', 'blob:audio', 'data:audio/mpeg;base64,a', '../a.mp3', '/a.mp3', 'a.mp3?signature=x', 'a%2f..mp3'])('rejects runtime/unsafe reference %s', value => {
    expect(() => practiceMediaPayload({ questions: [{ options: [{ audio_url: value }] }] })).toThrow();
  });
  it('preserves IDs, empty/cleared keys and unrelated text while normalizing nested media', () => {
    const input = { audio_media_id: 'id', transcript: 'https://example.com', image_url: '', options: [{ audio_url: ' practice/a.mp3 ' }] };
    expect(practiceMediaPayload(input)).toEqual({ ...input, options: [{ audio_url: 'practice/a.mp3' }] }); expect(input.options[0].audio_url).toBe(' practice/a.mp3 ');
    expect(generatedPracticeKey({ storage_key: 'practice/a.mp3', url: 'https://r2.example/a.mp3' })).toBe('practice/a.mp3');
    expect(() => generatedPracticeKey({ url: 'https://r2.example/a.mp3' })).toThrow();
  });
  it.each([
    [ListeningPart1Service, 'createPart1'], [ListeningPart2Service, 'createQuestionResponse'], [ListeningPart3Service, 'createConversation'],
    [ListeningPart4Service, 'createTalk'], [ListeningDictationService, 'createDictation'], [ListeningPracticeService, 'createListeningExercise'], [ListeningPracticeService, 'createTranscriptSegment'],
  ])('%s.%s rejects URL payload before any model write', async (Type: any, method: string) => {
    const service = Object.create(Type.prototype); await expect(service[method]({ audio_url: 'https://r2.example/a.mp3' })).rejects.toThrow('storage key');
  });
  it.each([ListeningPart1Service, ListeningPart2Service, ListeningPart3Service, ListeningPart4Service])('%s TTS helper prefers key over playback URL', async (Type: any) => {
    const service = Object.create(Type.prototype); service.discoveryClient = { callService: jest.fn().mockResolvedValue({ storage_key: 'practice/tts.mp3', url: 'https://r2.example/tts.mp3', media_id: new Types.ObjectId().toString(), duration_seconds: 2 }) };
    expect(await service.generateAudio('hello')).toMatchObject({ url: 'practice/tts.mp3' });
  });
  it('writes only keys on generic TTS cache miss and returns keys on cache hit', async () => {
    const service = new PracticeAudioService(model as any, config); const upload = jest.spyOn(service as any, 'uploadToR2').mockResolvedValue({ url: 'https://r2.example/file' });
    (generateTTS as jest.Mock).mockResolvedValue({ audioBuffer: Buffer.from('test audio'), durationMs: 1500 });
    const miss = await service.generateAndUploadAudio('A test sentence'); expect(miss).toMatchObject({ cached: false }); expect(miss.url).toBe(miss.storage_key);
    const saved = await model.collection.findOne({ _id: new Types.ObjectId(miss.media_id) }); expect(saved.storage_key).toBe(miss.storage_key); expect(saved.file_path).toBe(miss.storage_key);
    const hit = await service.generateAndUploadAudio('A test sentence'); expect(hit).toMatchObject({ cached: true, storage_key: miss.storage_key, url: miss.storage_key }); expect(upload).toHaveBeenCalledTimes(1); expect(generateTTS).toHaveBeenCalledTimes(1);
  });
  it('legacy Part 1 stores the generated key and real media ID in MongoDB, never the response URL', async () => {
    const media = await model.create(row({ storage_key: 'practice/generated.mp3', file_path: 'practice/generated.mp3' }));
    const service = Object.create(ListeningPart1Service.prototype); service.exerciseModel = exercises; service.practiceItemModel = items;
    service.discoveryClient = { callService: jest.fn().mockResolvedValue({ storage_key: media.storage_key, url: 'https://r2.example/generated.mp3', media_id: String(media._id), duration_seconds: 2 }) };
    const dto = { title: 'Generated legacy question', transcript: 'Hello world', picture_type: 'SCENE', image_url: 'practice/image.png', options: 'ABCD'.split('').map(key => ({ key, text: `Option ${key}`, is_correct: key === 'A' })), correct_answer: 'A' };
    const result = await service.createPart1(dto); expect(await exercises.collection.findOne({ _id: new Types.ObjectId(result.id) })).toMatchObject({ audio_url: media.storage_key, media_id: String(media._id), image_url: 'practice/image.png' });
    expect(await items.collection.countDocuments({ listening_exercise_id: result.id })).toBe(1);
  });
  it('returns no reference or record when TTS/upload fails', async () => {
    const service = new PracticeAudioService(model as any, config); jest.spyOn(service as any, 'uploadToR2').mockResolvedValue(null);
    (generateTTS as jest.Mock).mockResolvedValue({ audioBuffer: Buffer.from('test'), durationMs: 1000 });
    expect(await service.generateAndUploadAudio('failure')).toBeNull(); expect(await model.collection.countDocuments({})).toBe(0);
  });
});
