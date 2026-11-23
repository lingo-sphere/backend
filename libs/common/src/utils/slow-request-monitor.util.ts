import { Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/** Sample slow requests without logging URLs, queries, bodies or credentials. */
export function createSlowRequestMonitor(service: string, slowMs = 2000) {
  const logger = new Logger('SlowRequest');
  const lastLog = new Map<string, number>();
  return (req: Request, res: Response, next: NextFunction) => {
    const start = process.hrtime.bigint();
    let recorded = false;
    const record = (aborted: boolean) => {
      if (recorded) return;
      recorded = true;
      const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
      if (elapsed < slowMs) return;
      const route = typeof req.route?.path === 'string' ? req.route.path : '[unmatched]';
      const key = `${req.method} ${route}`;
      const now = Date.now();
      if (now - (lastLog.get(key) ?? 0) < 10000) return;
      if (lastLog.size >= 500 && !lastLog.has(key)) lastLog.clear();
      lastLog.set(key, now);
      const memory = process.memoryUsage();
      const trace = req.header('x-correlation-id');
      const safeTrace = trace && /^[a-zA-Z0-9_-]{1,100}$/.test(trace) ? trace : undefined;
      logger.warn(JSON.stringify({ service, method: req.method, route, status: res.statusCode,
        elapsed_ms: Math.round(elapsed), aborted, rss_bytes: memory.rss,
        heap_used_bytes: memory.heapUsed, trace_id: safeTrace, sampled: true }));
    };
    res.once('finish', () => record(false));
    res.once('close', () => { if (!res.writableFinished) record(true); });
    next();
  };
}
