import { ProgressAnalyticsService } from './progress-analytics.service';
import { of } from 'rxjs';

describe('Better Stack monitoring without a telemetry source', () => {
  it('does not fabricate service health, uptime, latency, incidents or log availability', async () => {
    const service = new ProgressAnalyticsService({} as any, { get: () => undefined } as any);
    const result = await service.getBetterStackMonitoring();
    expect(result.telemetry_available).toBe(false);
    expect(result.log_count_available).toBe(false);
    expect(result.health_source_verified).toBe(false);
    expect(result.incident_source_verified).toBe(false);
    expect(result.overall_status).toBe('UNKNOWN');
    expect(result.uptime_percentage).toBeNull();
    expect(result.average_latency_ms).toBeNull();
    expect(result.incident_count_last_30d).toBeNull();
    expect(result.services).toEqual([]);
    expect(result.recent_incidents).toEqual([]);
    expect(result.live_logs).toEqual([]);
  });

  it('preserves real log results without presenting them as service health', async () => {
    const post = jest.fn()
      .mockReturnValueOnce(of({ status: 200, data: '{"total":1}' }))
      .mockReturnValueOnce(of({ status: 200, data: JSON.stringify({ dt: '2026-11-22 12:04:51', raw: JSON.stringify({ level: 'error', message: 'Upstream unavailable', service: 'gateway' }) }) }));
    const config = { get: (key: string) => ({ BETTERSTACK_SQL_HOST: 'https://logs.example', BETTERSTACK_SQL_USER: 'user', BETTERSTACK_SQL_PASS: 'pass', BETTERSTACK_COLLECTION: 'test' } as Record<string, string>)[key] };
    const result = await new ProgressAnalyticsService({ post } as any, config as any).getBetterStackMonitoring();
    expect(result.telemetry_available).toBe(true);
    expect(result.log_count_available).toBe(true);
    expect(result.total_logs_count).toBe(1);
    expect(result.live_logs).toEqual([expect.objectContaining({ level: 'ERROR', message: 'Upstream unavailable', source: 'gateway' })]);
    expect(result.health_source_verified).toBe(false);
    expect(result.services).toEqual([]);
    expect(result.average_latency_ms).toBeNull();
  });
});
