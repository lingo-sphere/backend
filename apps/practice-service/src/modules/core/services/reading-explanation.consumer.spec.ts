import { NotFoundException } from '@nestjs/common';
import { ReadingExplanationConsumer } from './reading-explanation.consumer';

describe('ReadingExplanationConsumer', () => {
  const job = { user_id: 'learner', attempt_id: '111111111111111111111111' };
  let consumer: ReadingExplanationConsumer;
  let handle: (value: typeof job) => Promise<void>;
  let process: jest.Mock;

  beforeEach(async () => {
    process = jest.fn().mockResolvedValue(undefined);
    const rabbit = {
      consume: jest.fn(async (_queue, callback) => { handle = callback; }),
    };
    consumer = new ReadingExplanationConsumer(rabbit as any, {
      process,
      recoverStale: jest.fn().mockResolvedValue(undefined),
    } as any);
    await consumer.onModuleInit();
  });

  afterEach(() => consumer.onApplicationShutdown());

  it('acknowledges obsolete jobs whose owned attempt cannot be found', async () => {
    process.mockRejectedValue(new NotFoundException('Không tìm thấy kết quả của bạn'));
    await expect(handle(job)).resolves.toBeUndefined();
    expect(process).toHaveBeenCalledWith(job);
  });

  it('propagates temporary failures so RabbitMQ can retry', async () => {
    const error = new Error('MongoDB connection interrupted');
    process.mockRejectedValue(error);
    await expect(handle(job)).rejects.toBe(error);
  });

  it('processes valid jobs and ignores malformed identifiers', async () => {
    await handle(job);
    await handle({ ...job, attempt_id: 'invalid' });
    expect(process).toHaveBeenCalledTimes(1);
  });
});
