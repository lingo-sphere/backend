export interface TeacherReviewSummary {
  reviewed_at: string | null;
  skills: string[];
}

const SKILLS = ['LISTENING', 'READING', 'SPEAKING', 'WRITING'];

/** A claim/request or a score difference alone is not a completed teacher review. */
export function teacherReviewSummary(row: Record<string, any>, skills: string[] = []): TeacherReviewSummary | null {
  const finalized = row.is_score_manually_edited === true || row.is_teacher_reviewed === true ||
    row.status === 'TEACHER_REVIEWED' || row.practice_review?.status === 'RESOLVED' ||
    ['TEACHER_INDEPENDENT', 'TEACHER_CONSENSUS'].includes(row.score_source) ||
    (row.grading_origin === 'TEACHER' && row.status === 'COMPLETED') ||
    Boolean(row.teacher_id && row.reviewed_at);
  if (!finalized) return null;
  const dates = [row.score_edited_at, row.reviewed_at, row.practice_review?.reviewed_at,
    row.teacher_consensus_summary?.finalized_at].filter(Boolean).map(value => new Date(value).getTime()).filter(Number.isFinite);
  return { reviewed_at: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
    skills: SKILLS.filter(skill => skills.includes(skill)) };
}

export function mergeTeacherReviews(reviews: Array<TeacherReviewSummary | null>): TeacherReviewSummary | null {
  const completed = reviews.filter((review): review is TeacherReviewSummary => review !== null);
  if (!completed.length) return null;
  const dates = completed.map(review => review.reviewed_at).filter(Boolean).map(value => new Date(value!).getTime());
  return { reviewed_at: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
    skills: SKILLS.filter(skill => completed.some(review => review.skills.includes(skill))) };
}
