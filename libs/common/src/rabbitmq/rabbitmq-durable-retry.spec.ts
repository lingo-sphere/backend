import { RabbitMQService } from './rabbitmq.service';

describe('broker-confirmed durable retries', () => {
  const message = {
    content: Buffer.from('{"event_id":"fixture"}'),
    properties: { headers: {} },
  };
  const setup = () => {
    let handler: (value: unknown) => Promise<void>;
    const callbacks: Array<(error?: Error) => void> = [];
    const channel = {
      assertQueue: jest.fn(async () => {}),
      assertExchange: jest.fn(async () => {}),
      ack: jest.fn(),
      nack: jest.fn(),
      consume: jest.fn(async (_queue: string, callback: typeof handler) => {
        handler = callback;
      }),
      sendToQueue: jest.fn((_queue, _data, _options, callback) => {
        callbacks.push(callback);
        return false;
      }),
    };
    const service = new RabbitMQService({} as any);
    (service as any).channel = channel;
    return {
      service,
      channel,
      callbacks,
      delivery: async () => handler(message),
    };
  };
  it('persists a delayed retry and waits for confirmation before acking the original', async () => {
    const fixture = setup();
    await fixture.service.consume('grading', async () => {
      throw new Error('temporary');
    });
    const delivery = fixture.delivery();
    await new Promise((resolve) => setImmediate(resolve));
    expect(fixture.channel.assertQueue).toHaveBeenCalledWith(
      'grading.retry.1',
      {
        durable: true,
        arguments: {
          'x-message-ttl': 2000,
          'x-dead-letter-exchange': '',
          'x-dead-letter-routing-key': 'grading',
        },
      },
    );
    expect(fixture.channel.ack).not.toHaveBeenCalled();
    fixture.callbacks[0]();
    await delivery;
    expect(fixture.channel.ack).toHaveBeenCalledWith(message);
  });
  it('requeues the original if its replacement is not confirmed', async () => {
    const fixture = setup();
    await fixture.service.consume('grading', async () => {
      throw new Error('temporary');
    });
    const delivery = fixture.delivery();
    await new Promise((resolve) => setImmediate(resolve));
    fixture.callbacks[0](new Error('broker refused'));
    await delivery;
    expect(fixture.channel.ack).not.toHaveBeenCalled();
    expect(fixture.channel.nack).toHaveBeenCalledWith(message, false, true);
  });
  it('treats the channel backpressure boolean separately from broker acknowledgement', async () => {
    const fixture = setup();
    const published = fixture.service.publish('grading', {
      event_id: 'fixture',
    });
    await new Promise((resolve) => setImmediate(resolve));
    fixture.callbacks[0]();
    expect(await published).toBe(true);
  });
});
