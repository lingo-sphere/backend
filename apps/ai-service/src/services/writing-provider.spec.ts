import { AiEngineService } from './ai-engine.service';
import { estimateProviderCost } from '@libs/common/src/utils/ai-provider-usage.util';

describe('Writing structured provider response and actual usage', () => {
  const config: any = {
    getOrThrow: (key: string) =>
      ({
        'gemini.apiKey': 'fixture-not-a-key',
        'gemini.model': 'gemini-3.1-flash-lite',
        'gemini.provider': 'gemini',
        'groq.apiKey': '',
        'groq.model': 'fixture',
      })[key],
  };
  let fetchMock: jest.SpyInstance;
  afterEach(() => fetchMock?.mockRestore());
  function fixture(reason = 'STOP') {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue({
        ok: true,
        json: async () => ({
          modelVersion: 'provider-exact-version',
          candidates: [
            {
              finishReason: reason,
              content: {
                parts: [
                  { text: 'private thought', thought: true },
                  { text: '{"ok":' },
                  { text: 'true}' },
                ],
              },
            },
          ],
          usageMetadata: {
            promptTokenCount: 1000,
            candidatesTokenCount: 100,
            thoughtsTokenCount: 20,
            totalTokenCount: 1120,
            cachedContentTokenCount: 200,
          },
        }),
      } as any);
    return new AiEngineService(
      config,
      { get: async () => 'gemini' } as any,
      {} as any,
      {} as any,
    );
  }
  it('separates system instructions, sends native JSON Schema and accounts for thought/cached tokens', async () => {
    const service = fixture();
    const schema = {
      type: 'object',
      properties: { ok: { type: 'boolean' } },
      required: ['ok'],
    };
    const result = await service.generateCompletion(
      'learner content',
      'trusted instructions',
      undefined,
      { response_schema: schema, max_tokens: 5000, temperature: 0.2 },
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      systemInstruction: { parts: [{ text: 'trusted instructions' }] },
      contents: [{ parts: [{ text: 'learner content' }] }],
      generationConfig: {
        responseJsonSchema: schema,
        responseMimeType: 'application/json',
        maxOutputTokens: 5000,
      },
    });
    expect(result).toMatchObject({
      success: true,
      json: { ok: true },
      input_tokens: 1000,
      output_tokens: 120,
      tokens_used: 1120,
      cached_input_tokens: 200,
      thinking_tokens: 20,
      metrics_estimated: false,
      cost_estimated: true,
      finish_reason: 'STOP',
      provider_model_version: 'provider-exact-version',
    });
    expect(result.cost_usd).toBeCloseTo(
      (800 * 0.25 + 200 * 0.025 + 120 * 1.5) / 1e6,
    );
  });
  it('rejects a truncated response even if its visible text happens to parse as JSON', async () => {
    const result = await fixture('MAX_TOKENS').generateCompletion(
      'input',
      'system',
      undefined,
      { response_schema: { type: 'object' } },
    );
    expect(result).toMatchObject({
      success: false,
      error: 'AI_OUTPUT_TRUNCATED',
      tokens_used: 1120,
    });
  });
  it('keeps legacy text call contracts and does not silently treat estimated tokens as actual usage', async () => {
    const result = await fixture().generateCompletion('input');
    expect(result.metrics_estimated).toBe(true);
    expect(
      JSON.parse(fetchMock.mock.calls[0][1].body).generationConfig
        .responseJsonSchema,
    ).toBeUndefined();
  });
  it('labels an unknown model price as an unverified estimate rather than a verified rate', () => {
    expect(
      estimateProviderCost('unknown-model', 1000, 100).pricing_source,
    ).toBe('LEGACY_ESTIMATE');
  });
});
