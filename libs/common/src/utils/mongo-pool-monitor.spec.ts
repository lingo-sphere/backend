import { EventEmitter } from 'events';
import { Logger } from '@nestjs/common';
import { attachMongoPoolMonitor } from './mongo-pool-monitor.util';

describe('Mongo pool monitor', () => {
  afterEach(() => jest.restoreAllMocks());
  it('reports checkout failures without logging connection details', () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const client = new EventEmitter();
    const connection = Object.assign(new EventEmitter(), { getClient: () => client });
    attachMongoPoolMonitor(connection as any, 'practice-service');
    client.emit('connectionCheckOutStarted');
    client.emit('connectionCheckOutFailed', { reason: 'timeout', address: 'private-mongo-host' });
    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0][0]);
    expect(message).toContain('checkout_failed');
    expect(message).not.toContain('private-mongo-host');
  });
});
