import { AiEngineService } from './ai-engine.service';
import { runWithRequestBudget, currentRequestBudget } from '@libs/common/src/utils/request-budget.util';

describe('AI engine deadlines, verification routing and provider metadata', () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });
  const engine = (extra: Record<string, string> = {}) =>
    new AiEngineService(
      {
        getOrThrow: (key: string) =>
          ({
            'gemini.apiKey': 'fixture-primary',
            'gemini.model': 'gemini-fixture',
            'gemini.provider': 'gemini',
            'groq.apiKey': '',
            'groq.model': 'groq-fixture',
          })[key],
        get: (key: string) => extra[key],
      } as any,
      { get: jest.fn(async () => 'gemini') } as any,
      {} as any,
      {} as any,
    );
  it('bounds schema-free calls instead of leaving a hung provider request running', async () => {
    const fetcher = jest.fn(
      (_url, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) =>
          init.signal!.addEventListener(
            'abort',
            () => reject(new Error('cancelled')),
            { once: true },
          ),
        ),
    );
    global.fetch = fetcher as any;
    const result = await runWithRequestBudget(Date.now() + 100, () =>
      engine().generateCompletion('translate', 'instructions'),
    );
    expect(result.success).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][1].signal!.aborted).toBe(true);
  });
  it('attempts the verification cascade once instead of routing through it twice', async () => {
    const fetcher = jest.fn(
      async () => new Response('unavailable', { status: 503 }),
    );
    global.fetch = fetcher as any;
    await engine({
      AI_VERIFICATION_MODEL: 'gemini-review',
      AI_VERIFICATION_API_KEY: 'fixture-review',
    }).generateCompletion('review', 'instructions', undefined, {
      use_verification_model: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('keeps multimodal usage, model version and truncation instead of returning bare text', async () => {
    global.fetch = jest.fn(
      async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                finishReason: 'MAX_TOKENS',
                content: { parts: [{ text: '{"partial":true}' }] },
              },
            ],
            modelVersion: 'fixture-version',
            usageMetadata: {
              promptTokenCount: 12,
              candidatesTokenCount: 8,
              totalTokenCount: 20,
            },
          }),
        ),
    ) as any;
    const result = await engine().generateMultimodalCompletion([
      { text: 'assessment' },
    ]);
    expect(result.success).toBe(false);
    expect(result.error).toBe('AI_OUTPUT_TRUNCATED');
    expect(result.input_tokens).toBe(12);
    expect(result.output_tokens).toBe(8);
    expect(result.provider_model_version).toBe('fixture-version');
    expect(result.metrics_estimated).toBe(false);
  });
  it('uses a 120-second multimodal default and preserves a shorter caller deadline', async () => {
    const service = engine(); const remaining: number[] = [];
    jest.spyOn(service as any, 'executeGeminiMultimodal').mockImplementation(async () => {
      remaining.push(currentRequestBudget()!.deadlineAt - Date.now()); return { response: null };
    });
    await service.generateMultimodalCompletion([{ text: 'original audio' }]);
    await runWithRequestBudget(Date.now() + 5000, () => service.generateMultimodalCompletion([{ text: 'original audio' }]));
    expect(remaining[0]).toBeGreaterThan(119000); expect(remaining[0]).toBeLessThanOrEqual(120000);
    expect(remaining[1]).toBeGreaterThan(4000); expect(remaining[1]).toBeLessThanOrEqual(5000);
  });
  it('does not consume the provider execution timeout while waiting for queue admission', async () => {
    jest.useFakeTimers();
    try {
      const service: any = engine(); const release = jest.fn(async () => {});
      service.limiter = { acquire: jest.fn(async () => { await new Promise(resolve => setTimeout(resolve, 55000)); return { release, waitMs: 55000 }; }) };
      global.fetch = jest.fn(async (_url, init: RequestInit) => {
        await new Promise(resolve => setTimeout(resolve, 20000));
        expect(init.signal!.aborted).toBe(false); return new Response('{}');
      }) as any;
      const response = runWithRequestBudget(Date.now() + 120000, () => service.providerFetch('https://generativelanguage.googleapis.com/models/test:generateContent', { body: '{}' }));
      await jest.advanceTimersByTimeAsync(75000);
      expect((await response).status).toBe(200); expect(release).toHaveBeenCalledTimes(1);
      expect(jest.getTimerCount()).toBe(0);
    } finally { jest.useRealTimers(); }
  });

});
