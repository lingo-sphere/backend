import type { EnvVar } from './env.validator';
import { aiGradingProviderCapacity } from './ai-admission.config';
import { aiGradingCapacity, azureSpeechCapacity, capacityInteger, CapacityReader } from './ai-capacity.config';

export function speakingCapacity(read: CapacityReader = name => process.env[name]) {
  const azure = azureSpeechCapacity(read);
  const gemini = aiGradingProviderCapacity('gemini', read);
  const requestedWorkers = capacityInteger(read, 'SPEAKING_GRADING_MAX_WORKERS', aiGradingCapacity(read));
  const workers = Math.min(azure, gemini, requestedWorkers);
  const defaultTurns = Math.min(azure, Math.max(3, Math.floor(azure / Math.max(1, workers))));
  const turns = Math.min(azure, capacityInteger(read, 'SPEAKING_AZURE_TURN_CONCURRENCY', defaultTurns, 10));
  return { workers, turns, azure, gemini };
}
export const SPEAKING_CAPACITY_ENV_VARS: EnvVar[] = ['SPEAKING_GRADING_MAX_WORKERS', 'SPEAKING_AZURE_TURN_CONCURRENCY'].map(name => ({
  name, required: false, description: 'Optional Speaking scheduling override; constrained by shared provider capacity',
  validate: value => { try { capacityInteger(() => value, name, 1, name.endsWith('TURN_CONCURRENCY') ? 10 : 100); return true; } catch { return false; } },
}));
