import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { DiscoveryClientService } from './discovery-client.service';
import {
  budgetDelay,
  budgetSignal,
  runWithRequestBudget,
} from '@libs/common/src/utils/request-budget.util';

describe('request budget through discovery and response body', () => {
  let server: Server;
  let port: number;
  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url?.startsWith('/services/')) {
        if (req.url.includes('slow')) return;
        res.end(JSON.stringify([{ host: '127.0.0.1', port, name: 'target' }]));
      } else {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('{"unfinished":');
      }
    });
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    port = (server.address() as AddressInfo).port;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const client = () =>
    new DiscoveryClientService(
      {
        getOrThrow: (key: string) =>
          ({
            'discovery.url': `http://127.0.0.1:${port}`,
            'discovery.ttl': 10,
            'test.name': 'test',
            'test.host': '127.0.0.1',
            'test.port': 1,
            INTERNAL_GATEWAY_SECRET: 'fixture',
          })[key],
        get: () => undefined,
      } as any,
      'test',
    );
  it('bounds a discovery endpoint that never sends headers', async () => {
    const start = Date.now();
    expect(
      await client().callService('slow', '/', { timeout: 100 }),
    ).toBeNull();
    expect(Date.now() - start).toBeLessThan(1500);
  });
  it('keeps the timeout active while reading an unfinished JSON body', async () => {
    const start = Date.now();
    expect(
      await client().callService('target', '/body', { timeout: 150 }),
    ).toBeNull();
    expect(Date.now() - start).toBeLessThan(1500);
  });
  it('uses the parent deadline even when the child RPC permits more time', async () => {
    const start = Date.now();
    await runWithRequestBudget(Date.now() + 100, () =>
      client().callService('target', '/body', { timeout: 2000 }),
    );
    expect(Date.now() - start).toBeLessThan(1500);
  });
  it('interrupts queue delays on caller cancellation and disposes timers', async () => {
    const parent = new AbortController();
    const budget = budgetSignal(5000, parent.signal);
    const waiting = budgetDelay(5000, budget.signal);
    parent.abort();
    await expect(waiting).rejects.toThrow('REQUEST_BUDGET_EXHAUSTED');
    budget.dispose();
  });
});
