import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { AiGatewayController } from './ai-gateway.controller';
import { RolesGuard } from '@libs/common/src/guards/roles.guard';

describe('AI usage audit administrator boundary', () => {
  const handler = AiGatewayController.prototype.usageLogs;
  const context = (role?: string) => ({ getHandler: () => handler, getClass: () => AiGatewayController,
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }) } as any);
  const guard = new RolesGuard(new Reflector(), {} as any);
  it('blocks anonymous and student/instructor access while allowing administrators', async () => {
    expect(await guard.canActivate(context())).toBe(false);
    for (const role of ['STUDENT', 'INSTRUCTOR']) await expect(guard.canActivate(context(role))).rejects.toThrow();
    expect(await guard.canActivate(context('ADMIN'))).toBe(true);
  });
  it('preserves encoded timezones and filters when forwarding to the internal service', async () => {
    const forwardRequest = jest.fn().mockResolvedValue({ items: [], total: 0 });
    const controller = new AiGatewayController({ forwardRequest } as any);
    await controller.usageLogs({ from: '2026-11-13T00:00:00+07:00', q: 'exercise&one' }, {});
    const url = new URL(forwardRequest.mock.calls[0][2], 'http://internal');
    expect(url.searchParams.get('from')).toBe('2026-11-13T00:00:00+07:00');
    expect(url.searchParams.get('q')).toBe('exercise&one');
  });
  it('protects the separate Azure log and forwards its filters without changing the timezone', async () => {
    const azureContext = (role?: string) => ({ ...context(role), getHandler: () => AiGatewayController.prototype.azureSpeechUsageLogs });
    expect(await guard.canActivate(azureContext())).toBe(false);
    await expect(guard.canActivate(azureContext('STUDENT'))).rejects.toThrow();
    expect(await guard.canActivate(azureContext('ADMIN'))).toBe(true);
    const forwardRequest = jest.fn().mockResolvedValue({ items: [], total: 0 });
    await new AiGatewayController({ forwardRequest } as any).azureSpeechUsageLogs({ from: '2026-11-13T00:00:00+07:00', q: 'request&turn' }, {});
    const url = new URL(forwardRequest.mock.calls[0][2], 'http://internal');
    expect(url.pathname).toBe('/ai/admin/azure-speech/usage-logs'); expect(url.searchParams.get('q')).toBe('request&turn');
    expect(url.searchParams.get('from')).toBe('2026-11-13T00:00:00+07:00');
  });
});
