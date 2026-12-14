// Kiểm tra thời gian thi và đồng bộ trường thời gian với cấu hình đánh giá hiện có.
import { BadRequestException } from '@nestjs/common';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateMinutes(value: unknown) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 240) {
    throw new BadRequestException('Thời gian thi phải là số nguyên từ 1 đến 240 phút');
  }
}

export function validateCourseTestDurations(input: unknown, storedConfig?: unknown): void {
  if (!isRecord(input)) return;
  for (const field of ['final_test_duration_minutes', 'challenge_duration_minutes']) {
    if (input[field] === undefined) continue;
    validateMinutes(input[field]);
    if (!isRecord(input.assessment_config) && isRecord(storedConfig) && storedConfig.duration_minutes !== undefined) {
      input.assessment_config = { ...storedConfig };
    }
    if (isRecord(input.assessment_config) && input.assessment_config.duration_minutes !== undefined) {
      input.assessment_config.duration_minutes = input[field];
    }
  }
  if (isRecord(input.assessment_config) && input.assessment_config.duration_minutes !== undefined) validateMinutes(input.assessment_config.duration_minutes);
  if (Array.isArray(input.modules)) input.modules.forEach(module => validateCourseTestDurations(module));
}
