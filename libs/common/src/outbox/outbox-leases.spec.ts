import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, Connection, Model } from 'mongoose';
import { OutboxService } from './outbox.service';
import { OutboxEventSchema } from './schemas/outbox-event.schema';

describe('outbox atomic claims and restart recovery', () => {
  let mongo: MongoMemoryServer, db: Connection, events: Model<any>;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    events = db.model('LeaseOutbox', OutboxEventSchema);
    await events.init();
  });
  afterAll(async () => {
    await db.close();
    await mongo.stop();
  });
  beforeEach(async () => {
    await events.deleteMany({});
  });
  const make = (publish: jest.Mock) =>
    new OutboxService(events as any, { publish } as any);
  const pending = (extra: Record<string, unknown> = {}) =>
    events.create({
      queue_name: 'grading',
      event_type: 'fixture',
      event_id: 'fixed-id',
      payload: { event_id: 'fixed-id' },
      ...extra,
    });
  it('publishes once when two service instances race to claim the same pending event', async () => {
    await pending();
    const publish = jest.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return true;
    });
    await Promise.all([
      make(publish).processPendingEvents(),
      make(publish).processPendingEvents(),
    ]);
    expect(publish).toHaveBeenCalledTimes(1);
    expect((await events.findOne()).status).toBe('PROCESSED');
  });
  it('recovers an expired PROCESSING lease after a worker disappears', async () => {
    await pending({
      status: 'PROCESSING',
      processing_token: 'dead-worker',
      lease_expires_at: new Date(Date.now() - 1),
    });
    const publish = jest.fn(async () => true);
    await make(publish).processPendingEvents();
    expect(publish).toHaveBeenCalledTimes(1);
    const saved = await events.findOne();
    expect(saved.status).toBe('PROCESSED');
    expect(saved.processing_token).toBeUndefined();
  });
  it('keeps an active owner and defers failed publication without busy-loop retries', async () => {
    const row = await pending();
    const publish = jest.fn(async () => false);
    await make(publish).processPendingEvents();
    const saved = await events.findById(row._id);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(saved.status).toBe('PENDING');
    expect(saved.retry_count).toBe(1);
    expect(saved.next_attempt_at.getTime()).toBeGreaterThan(Date.now());
    await make(publish).processPendingEvents();
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
