/** Daily learner AI buckets are independent and use the Vietnam calendar day. */
export const DAILY_AI_BUCKETS = ['chat', 'translation', 'speaking', 'writing', 'reading_explanation'] as const;
export type DailyAiBucket = typeof DAILY_AI_BUCKETS[number];
export const DAILY_PRACTICE_LIMIT_KEYS = ['listening', 'reading', 'grammar', 'ipa'] as const;
export type DailyPracticeLimitKey = typeof DAILY_PRACTICE_LIMIT_KEYS[number];
export const DAILY_AI_DEFAULT_LIMIT = 5;
export const DAILY_DIAGNOSIS_DEFAULT_FREE_LIMIT = 3;
export const DAILY_DIAGNOSIS_DEFAULT_PREMIUM_LIMIT = 20;

export function dailyAiLimitKey(bucket: DailyAiBucket) {
  return bucket === 'reading_explanation' ? 'reading_quota_daily' : (`${bucket}_quota_daily` as const);
}

export function dailyAiWindow(now = new Date()) {
  const day = new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  const start = new Date(`${day}T00:00:00+07:00`);
  return { day, starts_at: start.toISOString(), resets_at: new Date(start.getTime() + 86400000).toISOString() };
}

export function dailyAiBucket(feature: string, source: string, context?: Record<string, unknown>): DailyAiBucket | null {
  if (feature === 'CHAT' || feature === 'TUTOR') return 'chat';
  if (feature === 'TRANSLATION') return 'translation';
  if (feature !== 'EVALUATION') return null;
  if (source === 'EXPLAIN_ERRORS') return 'reading_explanation';
  if (!['PRACTICE', 'DIRECT'].includes(source)) return null;
  return context?.evaluation_type === 'SPEAKING' ? 'speaking' : context?.evaluation_type === 'WRITING' ? 'writing' : null;
}

export function dailyAiUsed(quota: Record<string, any>, bucket: DailyAiBucket, day = dailyAiWindow().day) {
  return quota.daily_quota_date === day ? Number(quota[`${bucket}_used_daily`] || 0) : 0;
}

/** Pipeline expressions are evaluated against the same pre-update document. */
export function dailyAiReservation(bucket: DailyAiBucket, limit: number | null, now = new Date()) {
  const { day } = dailyAiWindow(now);
  const used = (name: DailyAiBucket) => ({ $cond: [
    { $eq: ['$daily_quota_date', day] }, { $ifNull: [`$${name}_used_daily`, 0] }, 0,
  ] });
  const set: Record<string, any> = { daily_quota_date: day };
  for (const name of DAILY_AI_BUCKETS) set[`${name}_used_daily`] = name === bucket ? { $add: [used(name), 1] } : used(name);
  if (bucket === 'chat') set.chat_used_today = set.chat_used_daily;
  return { filter: limit === null ? {} : { $expr: { $lt: [used(bucket), limit] } }, set };
}
