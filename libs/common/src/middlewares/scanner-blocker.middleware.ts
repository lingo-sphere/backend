// Middleware ngăn chặn và vô hiệu hóa các request rà quét lỗ hổng bảo mật tự động.

import { Request, Response, NextFunction } from 'express';

const BLOCKED_PATH_PATTERNS = [
  /\/\.(?!well-known)/i,
  /\.env(\.|$)/i,
  /\.git(\/|$)/i,
  /\.php(\.|$|~)/i,
  /phpinfo/i,
  /service-account/i,
  /application_default_credentials/i,
  /firebase-(adminsdk|key)/i,
  /gcp-(credentials|key|sa)/i,
  /google-(credentials|key)/i,
  /credentials\.json/i,
  /_profiler/i,
  /_environment/i,
  /server-status/i,
  /server-info/i,
  /wp-admin/i,
  /geoserver/i,
];

export function scannerBlockerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const rawUrl = req.originalUrl || req.url;
  const pathname = rawUrl.split('?')[0].toLowerCase();

  for (const pattern of BLOCKED_PATH_PATTERNS) {
    if (pattern.test(pathname)) {
      res.status(403).json({
        statusCode: 403,
        message: 'Forbidden',
      });
      return;
    }
  }

  next();
}
