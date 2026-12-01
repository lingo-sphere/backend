import { Request, Response, NextFunction } from 'express';
import { runWithRequestBudget } from '@libs/common/src/utils/request-budget.util';

export function aiRequestBudget(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const now = Date.now();
  const header = Number(req.header('x-ai-deadline-at'));
  const deadlineAt =
    Number.isFinite(header) && header > 0
      ? Math.min(header, now + 300000)
      : now + 60000;
  const controller = new AbortController();
  const stop = () => controller.abort();
  const closed = () => {
    if (!res.writableEnded) stop();
    cleanup();
  };
  const timer = setTimeout(stop, Math.max(0, deadlineAt - now));
  const cleanup = () => {
    clearTimeout(timer);
    req.removeListener('aborted', stop);
    res.removeListener('close', closed);
    res.removeListener('finish', cleanup);
  };
  req.once('aborted', stop);
  res.once('close', closed);
  res.once('finish', cleanup);
  runWithRequestBudget(deadlineAt, next, controller.signal);
}
