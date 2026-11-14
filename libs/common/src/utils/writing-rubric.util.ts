import { BadRequestException } from '@nestjs/common';

const fields = [
  'task_achievement',
  'grammar',
  'vocabulary',
  'coherence_cohesion',
  'naturalness',
  'register',
] as const;
const legacy = {
  grammatical_accuracy: 'grammar',
  lexical_resource: 'vocabulary',
  coherence: 'coherence_cohesion',
} as const;
export const WRITING_DEFAULT_WEIGHTS = {
  DESCRIBE_PICTURE: [30, 20, 15, 15, 10, 10],
  WRITE_EMAIL: [35, 15, 10, 15, 10, 15],
  EXPRESS_OPINION: [30, 20, 15, 15, 10, 10],
  SENTENCE_COMPLETION: [45, 35, 10, 0, 10, 0],
} as const;

/** Canonical zeros are intentional. Conflicting aliases never override them. */
export function normalizeWritingRubric(value: unknown, type: string) {
  if (value === undefined) return { rubric: {}, policy: 'TYPE_DEFAULT_V3' };
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Rubric Writing không hợp lệ');
  const raw = value as Record<string, unknown>;
  const result: Record<string, number> = {};
  for (const [key, weight] of Object.entries(raw)) {
    if (
      ![...fields, ...Object.keys(legacy), 'organization_layout'].includes(key)
    )
      throw new BadRequestException(`Tiêu chí rubric chưa được hỗ trợ: ${key}`);
    if (
      typeof weight !== 'number' ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      weight > 100
    )
      throw new BadRequestException('Trọng số rubric không hợp lệ');
    if (key === 'organization_layout') continue;
    const canonical = legacy[key] || key;
    if (result[canonical] !== undefined && result[canonical] !== weight)
      throw new BadRequestException(
        `Rubric có trọng số xung đột: ${canonical}`,
      );
    result[canonical] = weight;
  }
  if (Object.prototype.hasOwnProperty.call(raw, 'organization_layout')) {
    // Approved audit policy: legacy email layout is not silently equated to coherence.
    if (
      type !== 'WRITE_EMAIL' ||
      Object.prototype.hasOwnProperty.call(raw, 'coherence_cohesion') ||
      Object.prototype.hasOwnProperty.call(raw, 'coherence')
    )
      throw new BadRequestException(
        'Rubric organization_layout cần được rà soát',
      );
    return {
      rubric: Object.fromEntries(
        fields.map((key, i) => [key, WRITING_DEFAULT_WEIGHTS.WRITE_EMAIL[i]]),
      ),
      policy: 'EMAIL_LEGACY_REVIEWED_V3',
    };
  }
  const sum = Object.values(result).reduce(
    (total, weight) => total + weight,
    0,
  );
  if (sum === 0) return { rubric: {}, policy: 'TYPE_DEFAULT_V3' };
  if (Math.abs(sum - 100) > 0.0001)
    throw new BadRequestException('Tổng trọng số rubric phải bằng 100');
  // A partial rubric allocating all 100 points is an intentional custom rubric
  // supported by the existing admin API. Missing fields then contribute zero.
  if (
    type === 'SENTENCE_COMPLETION' &&
    ((result.coherence_cohesion || 0) > 0 || (result.register || 0) > 0)
  )
    throw new BadRequestException(
      'Bài hoàn thành câu không chấm mạch lạc hoặc văn phong',
    );
  return {
    rubric: result,
    policy: Object.keys(raw).some((key) => key in legacy)
      ? 'LEGACY_ALIASES_V3'
      : 'CUSTOM_V3',
  };
}
