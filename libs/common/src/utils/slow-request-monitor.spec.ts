import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import { createSlowRequestMonitor } from './slow-request-monitor.util';

describe('slow request monitor', () => {
  afterEach(() => jest.restoreAllMocks());
  it('logs sampled route timings without URLs, queries or invalid trace IDs', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const clock = jest.spyOn(process.hrtime, 'bigint');
    clock.mockReturnValueOnce(0n).mockReturnValueOnce(2500000000n)
      .mockReturnValueOnce(3000000000n).mockReturnValueOnce(5500000000n);
    const monitor = createSlowRequestMonitor('test-service');
    const request = { method: 'GET', route: { path: '/example/:id' }, header: () => 'unsafe trace/token', url: '/example/private?token=secret' };
    for (let i = 0; i < 2; i++) {
      const response = Object.assign(new EventEmitter(), { statusCode: 200, writableFinished: true });
      monitor(request as any, response as any, jest.fn());
      response.emit('finish');
    }
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = String(warn.mock.calls[0][0]);
    expect(logged).toContain('/example/:id');
    expect(logged).not.toContain('secret');
    expect(logged).not.toContain('unsafe trace');
  });
});
