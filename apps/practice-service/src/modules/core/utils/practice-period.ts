import { BadRequestException } from '@nestjs/common';
export const PRACTICE_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DAY = 86400000,
  OFFSET = 7 * 3600000;
export type PracticePeriod = 'today' | '7d' | '30d' | '90d' | 'all';
export function practiceDay(date: Date | string | number = new Date()): string {
  return new Date(new Date(date).getTime() + OFFSET).toISOString().slice(0, 10);
}
export function practiceDayStart(day: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day))
    throw new BadRequestException('Ngày thống kê không hợp lệ');
  const date = new Date(`${day}T00:00:00+07:00`);
  if (!Number.isFinite(date.getTime()) || practiceDay(date) !== day)
    throw new BadRequestException('Ngày thống kê không hợp lệ');
  return date;
}
export function practiceRange(period: string = '7d', now = new Date()) {
  if (!['today', '7d', '30d', '90d', 'all'].includes(period))
    throw new BadRequestException('Khoảng thống kê không hợp lệ');
  const days = period === 'all' ? 0 : period === 'today' ? 1 : parseInt(period, 10);
  const today = practiceDayStart(practiceDay(now));
  const gte = days ? new Date(today.getTime() - (days - 1) * DAY) : new Date(0);
  return {
    period: period as PracticePeriod,
    days,
    gte,
    lte: now,
    today,
    previousGte: days ? new Date(gte.getTime() - days * DAY) : null,
    previousLte: days ? new Date(gte.getTime() - 1) : null,
    timezone: PRACTICE_TIMEZONE,
  };
}
export function percentage(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 10000) / 100 : 0;
}
