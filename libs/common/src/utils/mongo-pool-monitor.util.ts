import { Logger } from '@nestjs/common';
import { Connection } from 'mongoose';

/** Logs pool symptoms, not database commands or connection credentials. */
export function attachMongoPoolMonitor(connection: Connection, service: string) {
  const logger = new Logger('MongoPool');
  const last = new Map<string, number>();
  const log = (event: string, details: Record<string, unknown> = {}) => {
    const now = Date.now();
    if (now - (last.get(event) ?? 0) < 10000) return;
    last.set(event, now);
    logger.warn(JSON.stringify({ service, event, ...details, sampled: true }));
  };
  connection.on('disconnected', () => log('disconnected'));
  connection.on('reconnected', () => log('reconnected'));
  const client = connection.getClient();
  // The driver version in this project does not expose checkout duration.
  // Count observed concurrent checkout attempts instead of inventing timings.
  let pending = 0;
  client.on('connectionCheckOutStarted', () => {
    pending++;
    if (pending >= 10) log('checkout_backlog', { pending_observed: pending });
  });
  client.on('connectionCheckOutFailed', (event) => {
    pending = Math.max(0, pending - 1);
    log('checkout_failed', { reason: event.reason, pending_observed: pending });
  });
  client.on('connectionCheckedOut', () => { pending = Math.max(0, pending - 1); });
}
