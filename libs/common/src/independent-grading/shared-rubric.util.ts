import { BadRequestException } from '@nestjs/common';
import { assessmentRubricSnapshot } from '../utils/assessment-rubric.util';
import { gradeByTeacher, teacherRubric } from '../utils/teacher-grading.util';

/** Only authored grading rules cross the blind-review boundary, never AI judgments. */
export function sharedIndependentRubric(skill: string, task: any, ai: any = {}) {
  // Unfinished/failed submissions can use the frozen task, but never a live edited exercise.
  return teacherRubric(skill, task, ai);
}

export function gradeSharedIndependentRubric(skill: string, task: any, input: any, rubric: ReturnType<typeof assessmentRubricSnapshot>) {
  if (!rubric?.version?.startsWith('assessment-rubric-v1:')) throw new BadRequestException('Cần mở lại phiếu theo rubric snapshot dùng chung');
  if (Object.keys(input?.reviewed_ai_feedback || {}).length) throw new BadRequestException('Không sử dụng nhận xét AI trong phiếu chấm độc lập');
  // Reading completion has one meaning in both flows: the task-achievement diagnostic is coverage.
  if (rubric.task_policy?.coverage_mode === 'REFERENCE_COVERAGE' && input?.reference_coverage != null &&
    input.reference_coverage !== input.criteria_scores?.task_achievement)
    throw new BadRequestException('Độ bao phủ phải trùng điểm đáp ứng văn bản mẫu');
  return { ...gradeByTeacher(skill, task, input, 'TEACHER_AUDIO_REVIEW', rubric),
    ...(input?.ungradable_reason ? { ungradable_reason: input.ungradable_reason } : {}) };
}
