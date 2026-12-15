import { gradingComparison } from './grading-comparison.util';
import { courseResultUrl } from './course-result-url.util';

/** Snapshot the review before updating the submission, so notification retries keep the same facts. */
export function courseGradeAdjustmentNotification(submission: Record<string, any>, teacherScore: number, revision: number, feedback?: string) {
  const comparison = gradingComparison(submission.original_ai_score ?? submission.ai_score, teacherScore);
  if (!submission.user_id || !submission.course_id || !Number.isFinite(teacherScore)) return null;
  const eventId = `course-grade-adjusted:${submission._id}:r${revision}`;
  return {
    event_id: eventId,
    payload: {
      event: 'COURSE_GRADE_ADJUSTED', event_id: eventId, idempotency_key: eventId,
      user_id: submission.user_id, course_id: submission.course_id, module_id: submission.module_id,
      session_id: submission.session_id, submission_id: String(submission._id), skill: submission.skill,
      ai_score: comparison.ai_score, previous_score: submission.final_score, teacher_score: teacherScore,
      delta_points: comparison.delta_points, threshold_points: comparison.threshold_points, review_revision: revision,
      teacher_feedback: (feedback || '').slice(0, 1000), opened_chapters_preserved: true,
      action_url: courseResultUrl(submission.course_id, submission.session_id),
    },
  };
}
