import { throwError, of } from 'rxjs';
import { ApiGatewayService } from './api-gateway.service';

describe('gateway retry safety', () => {
  const connectionError = () => Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' });
  function setup() {
    const request = jest.fn();
    const service = new ApiGatewayService({ request } as any, { getOrThrow: () => 'secret' } as any,
      {} as any, {} as any, { resolveService: async () => ({ host: '127.0.0.1', port: 3003 }) } as any,
      { sendLog: jest.fn() } as any);
    return { service, request };
  }
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'] as const)('does not repeat a failed %s write', async method => {
    const { service, request } = setup();
    request.mockReturnValue(throwError(() => connectionError()));
    await expect(service.forwardRequest('practice', method, '/practice/example')).rejects.toMatchObject({ status: 503 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('still retries a safe GET after a connection failure', async () => {
    const { service, request } = setup();
    request.mockReturnValueOnce(throwError(() => connectionError())).mockReturnValueOnce(of({ data: { ok: true } }));
    await expect(service.forwardRequest('practice', 'GET', '/practice/example')).resolves.toEqual({ ok: true });
    expect(request).toHaveBeenCalledTimes(2);
  }, 5000);
});
