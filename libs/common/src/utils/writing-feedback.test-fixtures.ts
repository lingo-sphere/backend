import {
  writingProfile,
  WRITING_CRITERIA,
  WritingTask,
} from './writing-grading.util';

export const feedbackTask: WritingTask = {
  exercise_type: 'EXPRESS_OPINION',
  grading_standard: 'PRACTICAL',
  task_prompt: 'Explain your opinion about classroom learning.',
  student_submission:
    'The teacher explain a lesson. Students is sitting at their desks. They wants to answer. The room is bright. Books are useful.',
};
export function feedbackOutput(task = feedbackTask) {
  const profile = writingProfile(task);
  return {
    task_assessment: { outcome: 'PARTIAL', reason: 'Bài đề cập chủ đề nhưng chưa phát triển đầy đủ nhiệm vụ.', requirements: [{ requirement_id: 'R0', status: 'PARTIAL', evidence: [task.student_submission] }, ...(task.task_requirements || []).map((_, i) => ({ requirement_id: `R${i + 1}`, status: 'MISSING', evidence: [] as string[] }))] },
    raw_score: null,
    score_reason: 'The response addresses the topic but has agreement errors.',
    criteria_scores: Object.fromEntries(
      WRITING_CRITERIA.map((key) => [
        key,
        profile.applicable.includes(key) ? 60 : null,
      ]),
    ),
    criteria_feedback: Object.fromEntries(
      WRITING_CRITERIA.map((key) => [
        key,
        { comment: 'Reviewed against the task.', evidence: [] as unknown[] },
      ]),
    ),
    strengths: ['Clear classroom context.'],
    weaknesses: ['Subject–verb agreement needs work.'],
    actionable_tips: ['Check singular and plural subjects.'],
    grammar_errors: [
      {
        category: 'GRAMMAR',
        original: 'Students is sitting',
        corrected: 'Students are sitting',
        explanation: 'Plural agreement.',
      },
    ],
    improved_version: task.student_submission,
    learning_observations: [],
  };
}
