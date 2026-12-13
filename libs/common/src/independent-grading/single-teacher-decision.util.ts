// Existing collection/summary field names remain readable for historical records.
// New decisions always contain exactly one teacher; no averaging or adjudication.
export function singleTeacherDecision(assessment: {
  reviewer_id: string; reviewer_name?: string | null; score: number; outcome: string; assessment: any; submitted_at: Date | string;
}) {
  // Ghi kèm tên giáo viên đã chấm để admin biết ai chốt điểm (label vẫn giữ để tương thích dữ liệu cũ)
  const reviewerName = assessment.reviewer_name && assessment.reviewer_name !== assessment.reviewer_id ? assessment.reviewer_name : null;
  return { version: 'single-teacher-v1', method: 'SINGLE_TEACHER', score: assessment.score, outcome: assessment.outcome,
    selected_reviewers: [assessment.reviewer_id], reviewer_id: assessment.reviewer_id, reviewer_name: reviewerName,
    ratings: [{ label: reviewerName || 'Giáo viên', reviewer_id: assessment.reviewer_id, reviewer_name: reviewerName,
      score: assessment.score, outcome: assessment.outcome, feedback: assessment.assessment.feedback }],
    feedback: assessment.assessment.feedback, finalized_at: assessment.submitted_at };
}
