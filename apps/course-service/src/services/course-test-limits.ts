/**
 * @file course-test-limits.ts
 * @description Số câu hỏi bắt buộc theo kỹ năng (vừa tối thiểu vừa tối đa) cho đề cuối chương / cuối khóa.
 * Bảng giới hạn phải khớp với frontend-admin (features/courses/data/course.test.limits.ts).
 */

import { BadRequestException } from '@nestjs/common';
import {
  resolveCourseQuestionSkill,
  type CourseQuestionSkill,
  type CourseSkillQuestion,
} from '@libs/common/src/utils/course-question-skill.util';

export type CourseTestKind = 'CHAPTER' | 'FINAL';

export interface CourseTestLimits {
  LISTENING: number;
  READING: number;
  SPEAKING: number;
  WRITING: number;
  TOTAL: number;
}

export const COURSE_TEST_LIMITS: Record<CourseTestKind, Record<'2SKILLS' | '4SKILLS', CourseTestLimits>> = {
  CHAPTER: {
    '2SKILLS': { LISTENING: 10, READING: 10, SPEAKING: 0, WRITING: 0, TOTAL: 20 },
    '4SKILLS': { LISTENING: 10, READING: 10, SPEAKING: 3, WRITING: 2, TOTAL: 25 },
  },
  FINAL: {
    '2SKILLS': { LISTENING: 30, READING: 30, SPEAKING: 0, WRITING: 0, TOTAL: 60 },
    '4SKILLS': { LISTENING: 30, READING: 30, SPEAKING: 6, WRITING: 4, TOTAL: 70 },
  },
};

const SKILL_LABELS: Record<CourseQuestionSkill, string> = {
  LISTENING: 'Listening',
  READING: 'Reading',
  SPEAKING: 'Speaking',
  WRITING: 'Writing',
};

export function isFourSkillsCategory(category: unknown): boolean {
  return String(category || '').toUpperCase() === 'TOEIC_4_SKILLS';
}

export function countCourseQuestionsBySkill(questions?: unknown[] | null): Record<CourseQuestionSkill, number> & { TOTAL: number } {
  const counts = { LISTENING: 0, READING: 0, SPEAKING: 0, WRITING: 0, TOTAL: 0 };
  for (const q of Array.isArray(questions) ? questions : []) {
    if (!q || typeof q !== 'object') continue;
    counts.TOTAL += 1;
    const skill = resolveCourseQuestionSkill(q as CourseSkillQuestion) || 'READING';
    counts[skill] += 1;
  }
  return counts;
}

/**
 * Ném lỗi nếu bộ câu hỏi mới vượt giới hạn. Đề cũ đã vượt từ trước vẫn được lưu
 * miễn là không thêm câu cho kỹ năng (hoặc tổng) đang vượt.
 */
export function assertCourseTestLimits(
  kind: CourseTestKind,
  category: unknown,
  nextQuestions: unknown[] | null | undefined,
  previousQuestions?: unknown[] | null,
  label?: string,
): void {
  if (!Array.isArray(nextQuestions)) return;
  const limits = COURSE_TEST_LIMITS[kind][isFourSkillsCategory(category) ? '4SKILLS' : '2SKILLS'];
  const next = countCourseQuestionsBySkill(nextQuestions);
  const prev = countCourseQuestionsBySkill(previousQuestions);
  const testName = label || (kind === 'FINAL' ? 'Đề thi cuối khóa' : 'Đề kiểm tra cuối chương');
  const courseType = isFourSkillsCategory(category) ? 'khóa 4 kỹ năng' : 'khóa 2 kỹ năng';

  for (const skill of Object.keys(SKILL_LABELS) as CourseQuestionSkill[]) {
    const max = limits[skill];
    if (next[skill] > max && next[skill] > prev[skill]) {
      throw new BadRequestException(
        max === 0
          ? `${testName}: ${courseType} không dùng câu hỏi ${SKILL_LABELS[skill]}.`
          : `${testName}: tối đa ${max} câu ${SKILL_LABELS[skill]} cho ${courseType} (hiện có ${next[skill]}).`,
      );
    }
  }
  if (next.TOTAL > limits.TOTAL && next.TOTAL > prev.TOTAL) {
    throw new BadRequestException(
      `${testName}: tối đa ${limits.TOTAL} câu hỏi cho ${courseType} (hiện có ${next.TOTAL}).`,
    );
  }

  // Số câu yêu cầu vừa là tối thiểu: đề đã có câu thì phải đủ. Đề trống (chưa tạo) hoặc
  // đề cũ không đổi số câu thì bỏ qua để không chặn việc lưu các phần khác của khóa học.
  const skills = Object.keys(SKILL_LABELS) as CourseQuestionSkill[];
  const unchanged = skills.every((skill) => next[skill] === prev[skill]);
  if (next.TOTAL === 0 || unchanged) return;
  const missing = skills
    .filter((skill) => next[skill] < limits[skill])
    .map((skill) => `${limits[skill] - next[skill]} câu ${SKILL_LABELS[skill]}`);
  if (missing.length > 0) {
    throw new BadRequestException(`${testName}: chưa đủ số câu yêu cầu, cần thêm ${missing.join(', ')}.`);
  }
}

export function moduleTestQuestions(mod: Record<string, unknown> | null | undefined): unknown[] | undefined {
  if (!mod) return undefined;
  if (Array.isArray(mod.challenge_questions)) return mod.challenge_questions as unknown[];
  if (Array.isArray(mod.post_mini_questions)) return mod.post_mini_questions as unknown[];
  return undefined;
}
