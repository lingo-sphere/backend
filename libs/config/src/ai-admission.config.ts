import type { EnvVar } from './env.validator';
import { aiGradingCapacity } from './ai-capacity.config';

export interface AiAdmissionConfig {
  projectScope: string;
  maxConcurrent: number;
  maxWaiting: number;
  requestsPerMinute: number;
  inputTokensPerMinute: number;
}

const fields = [
  { suffix: 'MAX_CONCURRENT', key: 'maxConcurrent', min: 1, max: 100, fallback: 4 },
  { suffix: 'MAX_WAITING', key: 'maxWaiting', min: 1, max: 1000, fallback: 50 },
  { suffix: 'REQUESTS_PER_MINUTE', key: 'requestsPerMinute', min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 },
  { suffix: 'INPUT_TOKENS_PER_MINUTE', key: 'inputTokensPerMinute', min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 },
] as const;
const inRange = (value: string, min: number, max: number) => Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

export const AI_ADMISSION_ENV_VARS: EnvVar[] = ['GEMINI', 'GROQ'].flatMap(provider => [
  { name: `AI_${provider}_PROJECT_SCOPE`, required: false, description: 'Shared nonsecret provider project scope', validate: (value: string) => value.trim().length <= 200 },
  ...fields.map(field => ({ name: `AI_${provider}_${field.suffix}`, required: false, description: `${field.key}: integer ${field.min}–${field.max}; default ${field.fallback}`, validate: (value: string) => inRange(value, field.min, field.max) })),
]);

export function aiAdmissionConfig(provider: 'gemini' | 'groq', read: (name: string) => unknown = name => process.env[name]): AiAdmissionConfig {
  const prefix = `AI_${provider.toUpperCase()}_`;
  const scope = String(read(prefix + 'PROJECT_SCOPE') ?? '').trim() || 'shared-default-project';
  if (scope.length > 200) throw new Error(`Invalid environment variable: ${prefix}PROJECT_SCOPE`);
  const result: AiAdmissionConfig = { projectScope: scope, maxConcurrent: 4, maxWaiting: 50, requestsPerMinute: 0, inputTokensPerMinute: 0 };
  for (const field of fields) {
    const value = String(read(prefix + field.suffix) ?? '').trim();
    if (value && !inRange(value, field.min, field.max)) throw new Error(`Invalid environment variable: ${prefix}${field.suffix}`);
    result[field.key] = value ? Number(value) : field.fallback;
  }
  return result;
}

export function aiGradingProviderCapacity(provider: 'gemini' | 'groq', read: (name: string) => unknown = name => process.env[name]) {
  return Math.min(aiGradingCapacity(read), aiAdmissionConfig(provider, read).maxConcurrent);
}
