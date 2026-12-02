/** Comparison to the original AI score, in points on the normalized 0–100 scale. */
export const AI_TEACHER_TOLERANCE_POINTS = 5;
export function gradingComparison(aiScore: unknown, teacherScore: unknown) {
  const valid = (score: unknown): score is number => typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 100;
  const available = valid(aiScore) && valid(teacherScore);
  const delta = available ? Math.round((teacherScore - aiScore) * 1e6) / 1e6 : null;
  return { version: 'ai-teacher-delta-v2', threshold_points: AI_TEACHER_TOLERANCE_POINTS,
    ai_score: valid(aiScore) ? aiScore : null, teacher_score: valid(teacherScore) ? teacherScore : null,
    delta_points: delta, absolute_delta_points: delta === null ? null : Math.abs(delta),
    status: delta === null ? 'UNAVAILABLE' : Math.abs(delta) > AI_TEACHER_TOLERANCE_POINTS ? 'REVIEW_REQUIRED' : 'WITHIN_TOLERANCE' };
}
