import type { EnvVar } from './env.validator';

export type CapacityReader = (name: string) => unknown;
export const capacityInteger = (read: CapacityReader, name: string, fallback: number, max = 100) => {
  const raw = String(read(name) ?? '').trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Invalid environment variable: ${name}`);
  return value;
};
export const aiGradingCapacity = (read: CapacityReader = name => process.env[name]) => capacityInteger(read, 'AI_GRADING_MAX_CONCURRENT', 4);
export const aiLightCapacity = (read: CapacityReader = name => process.env[name]) => capacityInteger(read, 'AI_LIGHT_MAX_CONCURRENT', 4);
export const azureSpeechCapacity = (read: CapacityReader = name => process.env[name]) => Math.min(10, capacityInteger(read, 'AZURE_SPEECH_MAX_CONCURRENT', aiGradingCapacity(read)));
export const AI_CAPACITY_ENV_VARS: EnvVar[] = [{ name: 'AI_GRADING_MAX_CONCURRENT', required: false,
  description: 'Speaking/Writing grading concurrency only (1–100); Azure remains capped at 10',
  validate: value => { try { capacityInteger(() => value, 'AI_GRADING_MAX_CONCURRENT', 4); return true; } catch { return false; } } },
  { name: 'AI_LIGHT_MAX_CONCURRENT', required: false, description: 'Independent concurrency for other AI tasks (1–100)',
    validate: value => { try { capacityInteger(() => value, 'AI_LIGHT_MAX_CONCURRENT', 4); return true; } catch { return false; } } }];
