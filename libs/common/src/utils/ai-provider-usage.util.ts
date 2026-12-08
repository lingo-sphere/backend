export interface ProviderTextResponse {
  text: string;
  finish_reason?: string;
  provider_model_version?: string;
  usage?: {
    input_tokens: number;
    output_tokens: number;
    total_tokens: number;
    cached_input_tokens: number;
    thinking_tokens: number;
  };
}
const count = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
export function geminiTextResponse(data: any): ProviderTextResponse {
  const candidate = data?.candidates?.[0],
    usage = data?.usageMetadata;
  const result: ProviderTextResponse = {
    text: (candidate?.content?.parts || [])
      .filter((part: any) => typeof part.text === 'string' && !part.thought)
      .map((part: any) => part.text)
      .join(''),
    finish_reason: candidate?.finishReason,
    provider_model_version: data?.modelVersion,
  };
  if (
    usage &&
    ['promptTokenCount', 'candidatesTokenCount', 'totalTokenCount'].every(
      (key) => count(usage[key]),
    ) &&
    (usage.thoughtsTokenCount === undefined ||
      count(usage.thoughtsTokenCount)) &&
    (usage.cachedContentTokenCount === undefined ||
      count(usage.cachedContentTokenCount))
  ) {
    result.usage = {
      input_tokens: usage.promptTokenCount,
      output_tokens:
        usage.candidatesTokenCount + (usage.thoughtsTokenCount || 0),
      total_tokens: usage.totalTokenCount,
      cached_input_tokens: usage.cachedContentTokenCount || 0,
      thinking_tokens: usage.thoughtsTokenCount || 0,
    };
  }
  return result;
}

/** Versioned public Standard rate card, verified 2026-11-14. Calculated cost is
 * an estimate from tokens and rates, never a claim about the provider invoice. */
export function estimateProviderCost(
  model: string,
  input: number,
  output: number,
  cached = 0,
) {
  if (/^gemini-3\.\d+-flash-lite/.test(model))
    return {
      cost_usd:
        (Math.max(0, input - cached) * 0.25 +
          Math.min(input, cached) * 0.025 +
          output * 1.5) /
        1_000_000,
      pricing_source: 'MODEL_RATE_CARD' as const,
      pricing_version: 'google-standard-2026-11-14',
    };
  return {
    cost_usd: (input * 1.5 + output * 2) / 1_000_000,
    pricing_source: 'LEGACY_ESTIMATE' as const,
    pricing_version: 'unverified-fallback',
  };
}
