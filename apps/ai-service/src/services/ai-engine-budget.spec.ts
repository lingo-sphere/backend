import { AiEngineService } from './ai-engine.service';
import { runWithRequestBudget } from '@libs/common/src/utils/request-budget.util';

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
});
