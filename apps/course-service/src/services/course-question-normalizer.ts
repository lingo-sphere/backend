import { BadRequestException } from '@nestjs/common';
import { normalizeQuestionsArray } from '@libs/common/src';
import { courseSkillEvidence, resolveCourseQuestionSkill } from '@libs/common/src/utils/course-question-skill.util';

export function normalizeCourseQuestions(questions?: Array<Record<string, unknown>> | null) {
  return normalizeQuestionsArray(questions).map((question, index) => {
    const skill = resolveCourseQuestionSkill(question);
    if (!skill) throw new BadRequestException(`Câu ${index + 1} chưa có kỹ năng. Hãy chọn Listening, Reading, Speaking hoặc Writing.`);
    const evidence = courseSkillEvidence(question);
    if (evidence && evidence.source !== 'question_audio' && evidence.skill !== skill)
      throw new BadRequestException(`Kỹ năng câu ${index + 1} không khớp nhãn phần hoặc Part. Vui lòng kiểm tra lại.`);
    return { ...question, skill_type: skill };
  });
}

export function validateCourseQuestionPayload(payload: Record<string, unknown>) {
  if (Array.isArray(payload.final_test_questions)) normalizeCourseQuestions(payload.final_test_questions);
  if (Array.isArray(payload.modules)) for (const module of payload.modules as Array<Record<string, unknown>>) {
    for (const key of ['challenge_questions', 'post_mini_questions'])
      if (Array.isArray(module[key])) normalizeCourseQuestions(module[key] as Array<Record<string, unknown>>);
  }
}
