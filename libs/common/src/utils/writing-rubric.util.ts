import { BadRequestException } from '@nestjs/common';

const fields = [
  'task_achievement', // Đáp ứng yêu cầu đề bài.
  'grammar', // Độ chính xác ngữ pháp.
  'vocabulary', // Vốn từ và cách dùng từ phù hợp.
  'coherence_cohesion', // Mạch lạc và liên kết ý.
  'naturalness', // Mức độ tự nhiên trong diễn đạt.
  'register', // Văn phong, mức trang trọng phù hợp ngữ cảnh.
] as const;
const legacy = {
  grammatical_accuracy: 'grammar',
  lexical_resource: 'vocabulary',
  coherence: 'coherence_cohesion',
} as const;
// Trọng số mặc định (%), theo đúng thứ tự của fields ở trên:
// [Đáp ứng đề, Ngữ pháp, Từ vựng, Mạch lạc/liên kết, Tự nhiên, Văn phong].
// Mỗi hàng có tổng 100%; rubric riêng hợp lệ của đề được ưu tiên hơn mặc định.
export const WRITING_DEFAULT_WEIGHTS = {
  DESCRIBE_PICTURE: [30, 20, 15, 15, 10, 10], // Mô tả tranh.
  WRITE_EMAIL: [30, 25, 15, 12, 8, 10], // Viết email: tăng trọng số ngữ pháp lên 25%.
  EXPRESS_OPINION: [30, 20, 15, 15, 10, 10], // Trình bày quan điểm.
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
  return {
    rubric: result,
    policy: Object.keys(raw).some((key) => key in legacy)
      ? 'LEGACY_ALIASES_V3'
      : 'CUSTOM_V3',
  };
}
