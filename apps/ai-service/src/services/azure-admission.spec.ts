import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, Connection, Model } from 'mongoose';
import { AzureSpeechService } from './azure-speech.service';
import { AzureSpeechUsageService } from './azure-speech-usage.service';
import { AzureSpeechUsageSchema } from '../schemas/azure-speech-usage.schema';
import { AZURE_SPEAKING_VERSION } from '@libs/common/src/utils/azure-speaking.util';
import { runWithRequestBudget } from '@libs/common/src/utils/request-budget.util';

describe('Azure queued admission and cache-before-decode', () => {
  let mongo: MongoMemoryServer, db: Connection, logs: Model<any>;
  const config = {
    get: (key: string) =>
      ({
        AZURE_SPEECH_ENABLED: 'true',
        AZURE_SPEECH_KEY: 'fixture',
        AZURE_SPEECH_MAX_CONCURRENT: '1',
        AZURE_SPEECH_REGION: 'eastus',
      })[key],
    getOrThrow: (key: string) =>
      ({ AZURE_SPEECH_KEY: 'fixture', AZURE_SPEECH_REGION: 'eastus' })[key],
  };
  const input = {
    audio_data: Buffer.alloc(150).toString('base64'),
    user_id: 'learner',
    request_id: 'saved-request',
    exercise_id: 'exercise',
    exercise_type: 'OPINION_RESPONSE',
    turn_number: 0,
  };
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    logs = db.model('AdmissionAzureLogs', AzureSpeechUsageSchema);
    await logs.init();
  });
  afterAll(async () => {
    await db.close();
    await mongo.stop();
  });
  beforeEach(async () => {
    await logs.deleteMany({});
    await db.db.collection('azure_speech_call_leases').deleteMany({});
  });
  const make = (cached?: unknown) =>
    new AzureSpeechService(
      config as any,
      new AzureSpeechUsageService(logs as any, config as any),
      {
        getCachedResponse: jest.fn(async () => cached),
        setCachedResponse: jest.fn(async () => {}),
      } as any,
      logs as any,
    );
  it('waits for a busy shared slot and serializes audio decode and recognition', async () => {
    const a = make(),
      b = make();
    jest.spyOn(a as any, 'decodeAudio').mockResolvedValue(Buffer.alloc(32000));
    jest.spyOn(b as any, 'decodeAudio').mockResolvedValue(Buffer.alloc(32000));
    let active = 0,
      maximum = 0;
    const recognize = async () => {
      maximum = Math.max(maximum, ++active);
      await new Promise((resolve) => setTimeout(resolve, 80));
      active--;
      return { segments: [], ids: [] };
    };
    jest.spyOn(a, 'recognize').mockImplementation(recognize);
    jest.spyOn(b, 'recognize').mockImplementation(recognize);
    await Promise.all([
      runWithRequestBudget(Date.now() + 3000, () => a.assess(input)),
      runWithRequestBudget(Date.now() + 3000, () =>
        b.assess({ ...input, request_id: 'second-request' }),
      ),
    ]);
    expect(maximum).toBe(1);
    expect(await logs.countDocuments({ status: 'SUCCESS' })).toBe(2);
    expect(
      await db.db.collection('azure_speech_call_leases').countDocuments(),
    ).toBe(0);
  });
  it('returns a versioned cached assessment without ffmpeg or a provider call', async () => {
    const cached = { version: AZURE_SPEAKING_VERSION, duration_seconds: 1 };
    const service = make(cached);
    const decode = jest.spyOn(service as any, 'decodeAudio');
    const recognize = jest.spyOn(service, 'recognize');
    expect(await service.assess(input)).toEqual(cached);
    expect(decode).not.toHaveBeenCalled();
    expect(recognize).not.toHaveBeenCalled();
    expect(await logs.countDocuments({ status: 'CACHE_HIT' })).toBe(1);
  });
  it('honors the request deadline while waiting instead of immediately failing AZURE_BUSY', async () => {
    await db.db
      .collection<any>('azure_speech_call_leases')
      .insertOne({
        _id: 'eastus:0',
        owner: 'another-worker',
        expires_at: new Date(Date.now() + 5000),
      });
    const service = make();
    const decode = jest.spyOn(service as any, 'decodeAudio');
    await expect(
      runWithRequestBudget(Date.now() + 100, () => service.assess(input)),
    ).rejects.toThrow();
    expect(decode).not.toHaveBeenCalled();
    expect(await logs.countDocuments({ status: 'TIMED_OUT' })).toBe(1);
    expect(
      (
        await db.db
          .collection<any>('azure_speech_call_leases')
          .findOne({ _id: 'eastus:0' })
      ).owner,
    ).toBe('another-worker');
  });
  it.each([[undefined, 4], ['100', 10]])('uses a bounded shared concurrency limit for configuration %s', async (configured, expected) => {
    const settings = { ...config, get: (key: string) => key === 'AZURE_SPEECH_MAX_CONCURRENT' ? configured : config.get(key) };
    const service = new AzureSpeechService(settings as any, new AzureSpeechUsageService(logs as any, settings as any), { getCachedResponse: async () => null, setCachedResponse: async () => {} } as any, logs as any);
    jest.spyOn(service as any, 'decodeAudio').mockResolvedValue(Buffer.alloc(32000));
    let active = 0, maximum = 0;
    jest.spyOn(service, 'recognize').mockImplementation(async () => {
      maximum = Math.max(maximum, ++active);
      await new Promise(resolve => setTimeout(resolve, 120)); active--; return { segments: [], ids: [] };
    });
    await Promise.all(Array.from({ length: 12 }, (_, i) => runWithRequestBudget(Date.now() + 5000, () => service.assess({ ...input, request_id: `limit-${i}` }))));
    expect(maximum).toBe(expected); expect(await logs.countDocuments({ status: 'SUCCESS' })).toBe(12);
    expect(await db.db.collection('azure_speech_call_leases').countDocuments()).toBe(0);
  });

});
