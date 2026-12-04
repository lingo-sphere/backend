import { AsyncLocalStorage } from 'async_hooks';

export const DEFAULT_MULTIMODAL_BUDGET_MS = 120_000;
export const PROVIDER_HTTP_TIMEOUT_MS = 60_000;

export interface RequestBudget {
  deadlineAt: number;
  signal?: AbortSignal;
  providerAttempts: number;
  providerQueueWaitMs: number;
}
const budgets = new AsyncLocalStorage<RequestBudget>();
export const currentRequestBudget = () => budgets.getStore();
export const runWithRequestBudget = <T>(
  deadlineAt: number,
  run: () => T,
  signal?: AbortSignal,
): T =>
  budgets.run(
    { deadlineAt, signal, providerAttempts: 0, providerQueueWaitMs: 0 },
    run,
  );
export function budgetSignal(
  timeoutMs: number,
  parent?: AbortSignal,
  deadlineAt = Infinity,
) {
  const context = currentRequestBudget();
  const end = Math.min(
    Date.now() + timeoutMs,
    deadlineAt,
    context?.deadlineAt ?? Infinity,
  );
  const controller = new AbortController();
  const signals = [
    ...new Set(
      [parent, context?.signal].filter((value): value is AbortSignal =>
        Boolean(value),
      ),
    ),
  ];
  const abort = () => controller.abort(new Error('REQUEST_BUDGET_EXHAUSTED'));
  for (const signal of signals) {
    if (signal.aborted) abort();
    else signal.addEventListener('abort', abort, { once: true });
  }
  const timer = setTimeout(abort, Math.max(0, end - Date.now()));
  if (end <= Date.now()) abort();
  return {
    signal: controller.signal,
    deadlineAt: end,
    dispose: () => {
      clearTimeout(timer);
      for (const signal of signals) signal.removeEventListener('abort', abort);
    },
  };
}
export function budgetDelay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('REQUEST_BUDGET_EXHAUSTED'));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(new Error('REQUEST_BUDGET_EXHAUSTED'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}
export function throwIfBudgetExpired() {
  const context = currentRequestBudget();
  if (context && (context.deadlineAt <= Date.now() || context.signal?.aborted))
    throw new Error('REQUEST_BUDGET_EXHAUSTED');
}
