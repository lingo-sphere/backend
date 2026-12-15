import { ConfigService } from '@nestjs/config';
import { DiscoveryClientService } from './discovery-client.service';
import { runWithRequestBudget } from '@libs/common/src/utils/request-budget.util';

const start = new Date('2026-12-14T12:32:00Z').getTime();
const reply = (data: unknown, ok = true) => ({ ok, json: async () => data }) as Response;

function fixture() {
  const values = {
    'discovery.url': 'http://discovery.test', 'discovery.ttl': 30,
    'progress.name': 'progress-service', 'progress.host': '127.0.0.1', 'progress.port': 3006,
    'course.host': '127.0.0.1', 'course.port': 3002,
    INTERNAL_GATEWAY_SECRET: 'unit-test-secret',
  };
  const config = { get: (key: string) => values[key], getOrThrow: (key: string) => values[key] };
  const client = new DiscoveryClientService(config as unknown as ConfigService, 'progress');
  jest.spyOn((client as any).logger, 'warn').mockImplementation(() => {});
  const fetchMock = jest.spyOn(global, 'fetch');
  return { client, fetchMock };
}

function waitForAbort(options?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = options?.signal;
    if (signal?.aborted) reject(signal.reason);
    else signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

describe('discovery resolution within an inter-service request budget', () => {
  beforeEach(() => jest.useFakeTimers({ now: start }));
  afterEach(() => { jest.restoreAllMocks(); jest.clearAllTimers(); jest.useRealTimers(); });

  it('uses the configured course address when discovery hangs, before the overall call expires', async () => {
    const { client, fetchMock } = fixture();
    fetchMock.mockImplementation(async (url, options) => String(url).startsWith('http://discovery.test')
      ? waitForAbort(options) : reply({ is_enrolled: true }));
    const completed = jest.fn();
    const request = client.callService('course-service', '/courses/course-1/enrollment-status', { timeout: 3000 });
    void request.then(completed);
    await jest.advanceTimersByTimeAsync(1000);
    expect(completed).toHaveBeenCalledWith({ is_enrolled: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('http://127.0.0.1:3002/courses/course-1/enrollment-status');
    const options = fetchMock.mock.calls[1][1]!;
    expect(options.signal?.aborted).toBe(false);
    expect((options.headers as any)['x-ai-deadline-at']).toBe(String(start + 3000));
    expect(jest.getTimerCount()).toBe(0);
    await request;
  });

  it('preserves the overall timeout when the configured service also hangs', async () => {
    const { client, fetchMock } = fixture();
    fetchMock.mockImplementation((_url, options) => waitForAbort(options));
    const completed = jest.fn();
    const request = client.callService('course-service', '/courses/course-1/curriculum', { timeout: 3000 });
    void request.then(completed);
    await jest.advanceTimersByTimeAsync(2999);
    expect(completed).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    await expect(request).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each(['explicit', 'inherited'])('respects an earlier %s deadline for resolution and the destination request', async kind => {
    const { client, fetchMock } = fixture();
    fetchMock.mockImplementation((_url, options) => waitForAbort(options));
    const run = () => client.callService('course-service', '/courses/course-1/curriculum', {
      timeout: 5000, ...(kind === 'explicit' ? { deadlineAt: start + 600 } : {}),
    });
    const request = kind === 'inherited' ? runWithRequestBudget(start + 600, run) : run();
    await jest.advanceTimersByTimeAsync(300);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect((fetchMock.mock.calls[1][1]!.headers as any)['x-ai-deadline-at']).toBe(String(start + 600));
    await jest.advanceTimersByTimeAsync(300);
    await expect(request).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('cancels the destination request when the caller cancels, including after discovery fallback', async () => {
    const { client, fetchMock } = fixture();
    fetchMock.mockImplementation((_url, options) => waitForAbort(options));
    const controller = new AbortController();
    const request = client.callService('course-service', '/courses/course-1/curriculum', { timeout: 5000, signal: controller.signal });
    await jest.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    controller.abort();
    await expect(request).resolves.toBeNull();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('still resolves both aliases and reuses a healthy discovery result from the cache', async () => {
    const { client, fetchMock } = fixture();
    fetchMock.mockImplementation(async url => String(url).endsWith('/services/course-service') ? reply([], false)
      : String(url).endsWith('/services/course') ? reply([{ name: 'course', host: '0.0.0.0', port: 4002 }])
      : reply({ ready: true }));
    await expect(client.callService('course', '/ready')).resolves.toEqual({ ready: true });
    await expect(client.callService('course', '/ready')).resolves.toEqual({ ready: true });
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      'http://discovery.test/services/course-service', 'http://discovery.test/services/course',
      'http://127.0.0.1:4002/ready',
      'http://discovery.test/services/course-service', 'http://127.0.0.1:4002/ready',
    ]);
    expect(jest.getTimerCount()).toBe(0);
  });
});
