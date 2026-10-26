/** Pure SM-2 transition, shared by ordinary reviews and evidence-based Writing reviews. */
export function calculateSrsReview(
  item: {
    interval_days: number;
    repetitions: number;
    ease_factor: number;
    lapses: number;
    total_reviews: number;
    correct_reviews: number;
  },
  grade: number,
  now = new Date(),
) {
  if (!Number.isInteger(grade) || grade < 0 || grade > 5)
    throw new Error('Invalid SRS grade');
  let {
    interval_days,
    repetitions,
    ease_factor,
    lapses,
    total_reviews,
    correct_reviews,
  } = item;
  if (grade >= 3) {
    interval_days =
      repetitions === 0
        ? 1
        : repetitions === 1
        ? 6
        : Math.max(1, Math.round(interval_days * ease_factor));
    repetitions++;
    correct_reviews++;
  } else {
    repetitions = 0;
    interval_days = 1;
    lapses++;
  }
  total_reviews++;
  ease_factor = Math.max(
    1.3,
    ease_factor + (0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02)),
  );
  return {
    interval_days,
    repetitions,
    ease_factor: Number(ease_factor.toFixed(2)),
    lapses,
    total_reviews,
    correct_reviews,
    last_interval_days: interval_days,
    due_at: new Date(now.getTime() + interval_days * 86400000),
    due_type:
      grade >= 3
        ? repetitions > 2
          ? 'REVIEW'
          : 'LEARNING'
        : lapses > 2
        ? 'RELEARNING'
        : 'LEARNING',
    status: 'PENDING',
    completed_at: now,
  };
}
