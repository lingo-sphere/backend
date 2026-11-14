import 'reflect-metadata';
import { createConnection, Connection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AzureSpeechUsageSchema } from '../schemas/azure-speech-usage.schema';
import { AzureSpeechUsageService } from './azure-speech-usage.service';
import { AzureSpeechService } from './azure-speech.service';

jest.setTimeout(120000);
function wav() { const data = Buffer.alloc(32000); const header = Buffer.alloc(44); header.write('RIFF'); header.writeUInt32LE(data.length + 36, 4); header.write('WAVEfmt ', 8); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22); header.writeUInt32LE(16000, 24); header.writeUInt32LE(32000, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(data.length, 40); return Buffer.concat([header, data]).toString('base64'); }
describe('Azure adapter audit, cache and provider boundary', () => {
  let mongo: MongoMemoryServer, db: Connection, service: AzureSpeechService, rows: any, cached: any;
  const input = () => ({ audio_data: wav(), user_id: 'learner', request_id: 'request-azure-integration', exercise_id: 'exercise', exercise_type: 'ANSWER_QUESTION', turn_number: 0, learner_quota_log_id: 'one-quota' });
  beforeAll(async () => { mongo = await MongoMemoryServer.create(); db = await createConnection(mongo.getUri()).asPromise(); rows = db.model('AzureAdapterUsage', AzureSpeechUsageSchema); await rows.init(); });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await rows.deleteMany({}); await db.collection('azure_speech_call_leases').deleteMany({}); cached = undefined;
    const values = { AZURE_SPEECH_ENABLED: 'true', AZURE_SPEECH_REGION: 'japanwest', AZURE_SPEECH_KEY: 'test-only', AZURE_SPEECH_LOCALE: 'en-US' };
    const config: any = { get: key => values[key], getOrThrow: key => values[key] };
    service = new AzureSpeechService(config, new AzureSpeechUsageService(rows, config), { getCachedResponse: async () => cached, setCachedResponse: async (_a, _b, result) => { cached = result; } } as any, rows);
    jest.spyOn(service, 'recognize').mockResolvedValue({ segments: [], ids: [] });
  });
  it('measures actual decoded seconds, logs a real dispatch and logs cache reuse separately', async () => {
    const result = await service.assess(input()); expect(result.duration_seconds).toBe(1);
    await service.assess(input());
    expect(service.recognize).toHaveBeenCalledTimes(1);
    const records = await rows.find({}).sort({ call_index: 1 }).lean();
    expect(records).toHaveLength(2); expect(records[0]).toMatchObject({ status: 'SUCCESS', audio_seconds_submitted: 1, learner_quota_log_id: 'one-quota', cost_usd_estimate: null });
    expect(records[1]).toMatchObject({ status: 'CACHE_HIT', audio_seconds_submitted: 0, cost_usd_estimate: 0 });
  });
  it('retains dispatched usage on provider failure and allows a separately logged retry', async () => {
    (service.recognize as jest.Mock).mockRejectedValueOnce(new Error('AZURE_CANCEL_1'));
    await expect(service.assess(input())).rejects.toThrow(); await service.assess(input());
    const records = await rows.find({}).sort({ call_index: 1 }).lean();
    expect(records[0]).toMatchObject({ status: 'FAILED', audio_seconds_submitted: 1, error_code: 'AZURE_CANCEL_1' }); expect(records[1].call_index).toBe(2);
  });
  it('logs decode failures without claiming provider usage or calling the SDK', async () => {
    await expect(service.assess({ ...input(), audio_data: Buffer.alloc(500, 1).toString('base64') })).rejects.toThrow('AUDIO_DECODE_FAILED');
    expect(service.recognize).not.toHaveBeenCalled(); expect(await rows.findOne().lean()).toMatchObject({ status: 'FAILED', provider_dispatched: false, audio_seconds_submitted: 0 });
  });
  it('enforces the shared resource concurrency limit before dispatch', async () => {
    await db.collection('azure_speech_call_leases').insertOne({ _id: 'japanwest:0' as any, owner: 'other-job', expires_at: new Date(Date.now() + 60000) });
    await expect(service.assess(input())).rejects.toThrow('AZURE_BUSY'); expect(service.recognize).not.toHaveBeenCalled(); expect(await rows.findOne().lean()).toMatchObject({ status: 'FAILED', error_code: 'AZURE_BUSY', audio_seconds_submitted: 0 });
  });
  it('records provider timeouts without turning them into a successful partial grade', async () => {
    (service.recognize as jest.Mock).mockRejectedValue(new Error('AZURE_TIMEOUT'));
    await expect(service.assess(input())).rejects.toThrow();
    expect(await rows.findOne().lean()).toMatchObject({ status: 'TIMED_OUT', audio_seconds_submitted: 1 });
  });
});
