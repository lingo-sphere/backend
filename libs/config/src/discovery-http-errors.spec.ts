import { DiscoveryClientService, DiscoveryHttpError } from './discovery-client.service';

describe('Opt-in inter-service HTTP error propagation', () => {
  let service: DiscoveryClientService;
  const originalFetch = global.fetch;
  beforeEach(() => {
    const values = { 'discovery.url': 'http://127.0.0.1:3000', 'discovery.ttl': 60, 'practice.name': 'practice', 'practice.host': '127.0.0.1', 'practice.port': 3001, INTERNAL_GATEWAY_SECRET: 'test-only' };
    service = new DiscoveryClientService({ getOrThrow: key => values[key] } as any, 'practice');
    jest.spyOn(service as any, 'resolveService').mockResolvedValue({ host: '127.0.0.1', port: 3007 });
  });
  afterEach(() => { global.fetch = originalFetch; jest.restoreAllMocks(); });
  it('keeps the existing null fallback unless explicitly requested', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 403 })) as any;
    expect(await service.callService('ai-service', '/evaluate')).toBeNull();
  });
  it('preserves status and structured denial for opted-in grading calls', async () => {
    const body = { statusCode: 403, message: 'Bạn đã hết lượt chấm AI trong tháng.' };
    global.fetch = jest.fn(async () => ({ ok: false, status: 403, json: async () => body })) as any;
    await expect(service.callService('ai-service', '/evaluate', { throwOnHttpError: true })).rejects.toMatchObject({ status: 403, responseBody: body });
    await expect(service.callService('ai-service', '/evaluate', { throwOnHttpError: true })).rejects.toBeInstanceOf(DiscoveryHttpError);
  });
  it('does not disguise a non-JSON rejection or turn a network error into a quota denial', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 502, json: async () => { throw Error('not JSON'); } })) as any;
    await expect(service.callService('ai-service', '/evaluate', { throwOnHttpError: true })).rejects.toMatchObject({ status: 502, responseBody: null });
    global.fetch = jest.fn(async () => { throw Error('network unavailable'); }) as any;
    expect(await service.callService('ai-service', '/evaluate', { throwOnHttpError: true })).toBeNull();
  });
});
