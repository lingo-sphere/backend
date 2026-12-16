/**
 * Shared helpers for detecting AI quota denial errors and computing
 * the next monthly reset timestamp in Vietnam timezone (Asia/Ho_Chi_Minh).
 */
export function nextMonthlyAiResetIso(now: Date = new Date()): string {
  const vnNow = new Date(now.getTime() + 7 * 3600 * 1000);
  const year = vnNow.getUTCFullYear();
  const month = vnNow.getUTCMonth();
  const nextYear = month === 11 ? year + 1 : year;
  const nextMonth = month === 11 ? 0 : month + 1;
  const mm = String(nextMonth + 1).padStart(2, '0');
  return new Date(`${nextYear}-${mm}-01T00:00:00+07:00`).toISOString();
}

export function nextDailyAiResetIso(now: Date = new Date()): string {
  const day = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  return new Date(new Date(`${day}T00:00:00+07:00`).getTime() + 86400000).toISOString();
}

export function isAiQuotaExceededText(message?: unknown): boolean {
  if (typeof message !== 'string') return false;
  return /hết.*(lượt|quota)|sử dụng hết|quota.exceeded|nâng cấp vip/i.test(
    message,
  );
}
