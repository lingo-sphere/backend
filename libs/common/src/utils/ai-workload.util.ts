import { AsyncLocalStorage } from 'async_hooks';

export type AiWorkload = 'GRADING' | 'LIGHT';
const workloads = new AsyncLocalStorage<AiWorkload>();
export const currentAiWorkload = (): AiWorkload => workloads.getStore() || 'LIGHT';
export const runWithAiWorkload = <T>(workload: AiWorkload, run: () => T): T => workloads.run(workload, run);
