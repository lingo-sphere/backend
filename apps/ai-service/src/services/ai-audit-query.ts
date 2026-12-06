// Tiện ích phân tích tham số truy vấn nhật ký sử dụng AI hỗ trợ lọc đa giá trị.

import { BadRequestException } from '@nestjs/common';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';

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
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(query[key]) || !Number.isFinite(Date.parse(query[key])))
      throw new BadRequestException('Thời gian phải là ISO 8601 có múi giờ');
    const day = query[key].slice(0, 10);
    if (new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) throw new BadRequestException('Ngày không tồn tại');
    dates[op] = new Date(query[key]);
  }
  if (dates.$gte && dates.$lte && dates.$gte > dates.$lte)
    throw new BadRequestException('Ngày bắt đầu phải trước ngày kết thúc');
  if (Object.keys(dates).length) match.created_at = dates;
  const features = parseCsvFilter(query.feature);
  if (features.length > 0) {
    if (features.some((f) => !['EVALUATION', 'TRANSLATION', 'CHAT', 'TUTOR', 'RAG'].includes(f))) {
      throw new BadRequestException('Chức năng không hợp lệ');
    }
    match.feature_type = toMongoStringFilter(features);
  }
  const statuses = parseCsvFilter(query.status);
  const andClauses: Record<string, unknown>[] = [];
  if (statuses.length > 0) {
    const statusClauses: Record<string, unknown>[] = [];
    for (const statusItem of statuses) {
      switch (statusItem) {
        case 'DENIED': statusClauses.push({ access_granted: false }); break;
        case 'SUCCESS': case 'FAILED': statusClauses.push({ 'execution.status': statusItem }); break;
        case 'UNRESOLVED': statusClauses.push({ access_granted: true, 'execution.status': { $in: [null, ''] } }); break;
        default: throw new BadRequestException('Trạng thái không hợp lệ');
      }
    }
    if (statusClauses.length === 1) {
      Object.assign(match, statusClauses[0]);
    } else if (statusClauses.length > 1) {
      andClauses.push({ $or: statusClauses });
    }
  }
  if (query.q?.trim()) {
    if (query.q.length > 200) throw new BadRequestException('Từ khóa tối đa 200 ký tự');
    const literal = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    andClauses.push({
      $or: ['user_id', 'source_id', 'source_service', 'exercise_context.exercise_id', 'exercise_context.exercise_title', 'exercise_context.evaluation_type', 'execution.model'].map(field => ({ [field]: { $regex: literal, $options: 'i' } })),
    });
  }
  if (andClauses.length > 0) {
    match.$and = andClauses;
  }
  return { match, page, pageSize };
}
