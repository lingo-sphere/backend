// Existing collection/summary field names remain readable for historical records.
// New decisions always contain exactly one teacher; no averaging or adjudication.
export function singleTeacherDecision(assessment: {
  reviewer_id: string; score: number; outcome: string; assessment: any; submitted_at: Date | string;
}) {
  return { version: 'single-teacher-v1', method: 'SINGLE_TEACHER', score: assessment.score, outcome: assessment.outcome,
    selected_reviewers: [assessment.reviewer_id], ratings: [{ label: 'Giáo viên', reviewer_id: assessment.reviewer_id,
      score: assessment.score, outcome: assessment.outcome, feedback: assessment.assessment.feedback }],
    feedback: assessment.assessment.feedback, finalized_at: assessment.submitted_at };
}
