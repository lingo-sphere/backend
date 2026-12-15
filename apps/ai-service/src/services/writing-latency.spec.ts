import { AiEngineService } from './ai-engine.service';
import { AiEvaluationService } from './ai-evaluation.service';
import { currentRequestBudget, runWithRequestBudget } from '@libs/common/src/utils/request-budget.util';
import { createAiTrace, inAiTrace, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';

jest.mock('./calibration-anchor.service', () => ({ CalibrationAnchorService: class {} }));

function engine() {
  const service: any = Object.create(AiEngineService.prototype);
  Object.assign(service, { geminiApiKey: 'unit-primary', verificationGeminiApiKey: 'unit-backup',
    geminiModel: 'unit-vision', verificationGeminiModel: 'unit-vision',
    geminiCooldownUntil: new Map(), logger: { warn: jest.fn() } });
  return service;
}

describe('interactive Writing latency policy', () => {
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it('tries the second credential, then returns on 503 without a second retry round', async () => {
    jest.useFakeTimers();
    const service = engine();
    const runner = jest.fn(async () => ({ response: null, status: 503 }));
    const result = await service.executeGeminiCascade(runner,
      { max_provider_attempts: 2, retry_transient_errors: false });
    expect(result).toBeNull();
    expect(runner.mock.calls.map((call: any) => call[0].apiKey)).toEqual(['unit-primary', 'unit-backup']);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps a successful response from the backup credential', async () => {
    const runner = jest.fn().mockResolvedValueOnce({ response: null, status: 503 })
      .mockResolvedValueOnce({ response: 'valid-grade' });
    await expect(engine().executeGeminiCascade(runner,
      { max_provider_attempts: 2, retry_transient_errors: false })).resolves.toMatchObject({
        response: 'valid-grade', credentialFallbackUsed: true, fallbackUsed: false,
      });
    expect(runner).toHaveBeenCalledTimes(2);
  });

  it('preserves the existing retry round for other workloads', async () => {
    jest.useFakeTimers();
    const runner = jest.fn().mockResolvedValueOnce({ response: null, status: 503 })
      .mockResolvedValueOnce({ response: null, status: 503 }).mockResolvedValueOnce({ response: 'recovered' });
    const pending = engine().executeGeminiCascade(runner);
    await jest.advanceTimersByTimeAsync(2500);
    await expect(pending).resolves.toMatchObject({ response: 'recovered' });
    expect(runner).toHaveBeenCalledTimes(3);
  });

  it('caps Practice Writing at 25 seconds and respects a shorter parent deadline', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.evaluateWritingWithinBudget = jest.fn(async () => ({ ...currentRequestBudget() }));
    const before = Date.now();
    const result = await service.evaluateWriting({ source_service: 'PRACTICE' }, 'learner');
    expect(result.deadlineAt).toBeGreaterThanOrEqual(before + 25_000);
    expect(result.deadlineAt).toBeLessThanOrEqual(Date.now() + 25_000);
    const deadline = Date.now() + 4000;
    await expect(runWithRequestBudget(deadline,
      () => service.evaluateWriting({ source_service: 'PRACTICE' }, 'learner'))).resolves.toMatchObject({ deadlineAt: deadline });
  });

  it('leaves Course grading on its existing request budget', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.evaluateWritingWithinBudget = jest.fn(async () => ({ ...currentRequestBudget() }));
    const deadline = Date.now() + 120_000;
    await expect(runWithRequestBudget(deadline,
      () => service.evaluateWriting({ source_service: 'COURSE' }, 'learner'))).resolves.toMatchObject({ deadlineAt: deadline });
  });

  it('aborts a hung provider HTTP call at the Writing deadline and releases its permit', async () => {
    jest.useFakeTimers();
    const service = engine();
    const release = jest.fn(async () => {});
    service.limiter = { acquire: jest.fn(async () => ({ waitMs: 0, release })) };
    const http = jest.spyOn(global, 'fetch').mockImplementation(async (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('provider aborted')), { once: true });
    }));
    const pending = runWithRequestBudget(Date.now() + 25_000, () => service.providerFetch('https://unit.invalid',
      { method: 'POST', body: '{}' }, { provider: 'gemini', model: 'unit-vision', inputTokens: 10, timeoutMs: 60_000 }));
    const rejected = expect(pending).rejects.toThrow('provider aborted');
    await jest.advanceTimersByTimeAsync(25_000);
    await rejected;
    expect(http).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('reuses the existing quota receipt for a retry instead of deducting another learner slot', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.aiQuotaService = { recordEvaluationRetry: jest.fn(async () => 'retry-log'), checkAndDeductQuota: jest.fn() };
    const quota = await service.reserveWritingQuota({ quota_state: 'RESERVED', quota_receipt: { accessLogId: 'original', isPremium: true } },
      'learner', { source_service: 'PRACTICE', source_id: 'same-request', input_data: {} }, false);
    expect(quota).toMatchObject({ accessLogId: 'retry-log', isPremium: true });
    expect(service.aiQuotaService.checkAndDeductQuota).not.toHaveBeenCalled();
  });

  it.each([200, 429, 503])('records provider HTTP %s with the right outcome', async status => {
    const trace: any = createAiTrace({ scope: 'AI_REQUEST', source_service: 'PRACTICE', skill: 'WRITING', operation: 'GRADING' });
    await inAiTrace(trace, () => measureAiStage('PROVIDER_HTTP', async () => ({ status, text: '' }), 'PROVIDER_HTTP'));
    expect(trace.stages[0]).toMatchObject({ http_status: status, status: status === 200 ? 'SUCCESS' : 'FAILED' });
  });
});
