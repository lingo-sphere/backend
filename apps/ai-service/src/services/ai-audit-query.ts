import { BadRequestException } from '@nestjs/common';

export function aiAuditQuery(query: Record<string, string>) {
  if (Object.values(query).some(value => typeof value !== 'string')) throw new BadRequestException('Tham số bộ lọc phải là chuỗi');
  const integer = (key: string, fallback: number, max: number) => {
    if (!query[key]) return fallback;
    const value = Number(query[key]);
    if (!Number.isSafeInteger(value) || value < 1 || value > max)
      throw new BadRequestException(`${key} không hợp lệ`);
    return value;
  };
  const page = integer('page', 1, 100000);
  const pageSize = integer('page_size', 20, 100);
  const match: Record<string, any> = { isDeleted: { $ne: true } };
  const dates: Record<string, Date> = {};
  for (const [key, op] of [['from', '$gte'], ['to', '$lte']]) {
    if (!query[key]) continue;
    // Require a timezone: an evidence export must not depend on server timezone.
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(query[key]) || !Number.isFinite(Date.parse(query[key])))
      throw new BadRequestException('Thời gian phải là ISO 8601 có múi giờ');
    const day = query[key].slice(0, 10);
    if (new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) throw new BadRequestException('Ngày không tồn tại');
    dates[op] = new Date(query[key]);
  }
  if (dates.$gte && dates.$lte && dates.$gte > dates.$lte)
    throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
  if (Object.keys(dates).length) match.created_at = dates;
  if (query.feature) {
    if (!['EVALUATION', 'TRANSLATION', 'CHAT', 'TUTOR', 'RAG'].includes(query.feature)) throw new BadRequestException('Chức năng không hợp lệ');
    match.feature_type = query.feature;
  }
  if (query.status) {
    switch (query.status) {
      case 'DENIED': match.access_granted = false; break;
      case 'SUCCESS': case 'FAILED': match['execution.status'] = query.status; break;
      case 'UNRESOLVED': match.access_granted = true; match['execution.status'] = { $exists: false }; break;
      default: throw new BadRequestException('Trạng thái không hợp lệ');
    }
  }
  if (query.q?.trim()) {
    if (query.q.length > 200) throw new BadRequestException('Từ khóa tối đa 200 ký tự');
    const literal = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    match.$or = ['user_id', 'source_id', 'source_service', 'exercise_context.exercise_id', 'exercise_context.exercise_title', 'exercise_context.evaluation_type', 'execution.model'].map(field => ({ [field]: { $regex: literal, $options: 'i' } }));
  }
  return { match, page, pageSize };
}
