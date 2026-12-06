// Tiện ích chuẩn hóa truy vấn lọc, phân trang và khóa lưu trữ media cho khu vực quản trị IPA và kỹ năng.

import { validationException } from './validation-error.util';
import { BadRequestException } from '@nestjs/common';
import { Type, plainToInstance, ClassConstructor } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, validateSync } from 'class-validator';

export const IPA_PRACTICE_TYPES = ['MINIMAL_PAIR_LISTEN', 'PHONEME_LISTEN', 'WORD_TRANSCRIPTION'] as const;
export const IPA_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export class IpaAdminQueryDto {
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsString() @MaxLength(8000) filters?: string;
  @IsOptional() @IsString() sort?: string;
  @IsOptional() @IsIn(['asc', 'desc']) order?: 'asc' | 'desc';
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 10;
  @IsOptional() @IsIn(['true', 'false']) trash?: string;
}

export class IpaRevisionDto {
  @IsInt() @Min(0) expected_revision: number;
}

export function validatedInput<T extends object>(type: ClassConstructor<T>, input: unknown): T {
  const value = plainToInstance(type, input);
  const errors = validateSync(value, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw validationException(errors);
  return value;
}

export function ipaMediaKey(value: unknown): string {
  if (typeof value !== 'string') throw new BadRequestException('Media phải là storage key');
  const key = value.trim();
  if (key.length > 2048 || /[:?#\\\s\u0000-\u001f%]/u.test(key) || key.startsWith('/') || key.split('/').some(p => p === '.' || p === '..' || (!p && key !== ''))) {
    throw new BadRequestException('Chỉ lưu storage key tương đối, không lưu URL hoặc đường dẫn tạm');
  }
  return key;
}

export type IpaFilterKind = 'text' | 'enum' | 'media' | 'date' | 'number';
export function ipaListQuery(dto: IpaAdminQueryDto, fields: Record<string, IpaFilterKind>, searchFields: string[]) {
  const query = validatedInput(IpaAdminQueryDto, dto);
  let filters: Record<string, unknown> = {};
  try { filters = query.filters ? JSON.parse(query.filters) : {}; } catch { throw new BadRequestException('Bộ lọc không hợp lệ'); }
  if (!filters || Array.isArray(filters) || typeof filters !== 'object') throw new BadRequestException('Bộ lọc không hợp lệ');
  const clauses: Record<string, unknown>[] = [];
  const regex = (s: string) => ({ $regex: s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' });
  if (query.search?.trim()) clauses.push({ $or: searchFields.map(field => ({ [field]: regex(query.search.trim()) })) });
  for (const [field, raw] of Object.entries(filters)) {
    if (!Object.prototype.hasOwnProperty.call(fields, field)) throw new BadRequestException(`Không hỗ trợ lọc ${field}`);
    const values = Array.isArray(raw) ? raw : [raw];
    if (values.length > 50 || values.some(v => typeof v !== 'string' || v.length > 200)) throw new BadRequestException('Giá trị bộ lọc không hợp lệ');
    if (!values.length || values.every(v => v === '')) continue;
    if (fields[field] === 'date') {
      const [from, to] = values;
      if (values.length !== 2 || !from || !to || !Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to)) || Date.parse(from) > Date.parse(to)) throw new BadRequestException('Khoảng ngày không hợp lệ');
      clauses.push({ [field]: { $gte: new Date(from), $lte: new Date(to) } });
    } else if (fields[field] === 'number') {
      if (values.length !== 2 || values.some(v => v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0)) || (values[0] !== '' && values[1] !== '' && Number(values[0]) > Number(values[1]))) throw new BadRequestException('Khoảng số không hợp lệ');
      clauses.push({ [field]: { ...(values[0] !== '' ? { $gte: Number(values[0]) } : {}), ...(values[1] !== '' ? { $lte: Number(values[1]) } : {}) } });
    } else if (fields[field] === 'media') {
      const mediaValues = Array.from(new Set(values.filter(Boolean)));
      if (!mediaValues.length) continue;
      if (mediaValues.some(v => !['present', 'missing'].includes(v))) throw new BadRequestException('Bộ lọc media không hợp lệ');
      if (mediaValues.length === 1) {
        clauses.push({ [field]: mediaValues[0] === 'present' ? { $exists: true, $nin: ['', null] } : { $in: ['', null] } });
      }
    } else if (fields[field] === 'enum') {
      const enumValues = Array.from(new Set(values.filter(Boolean)));
      if (enumValues.length) clauses.push({ [field]: { $in: enumValues } });
    } else {
      const textValues = Array.from(new Set(values.filter(Boolean)));
      if (textValues.length === 1) clauses.push({ [field]: regex(textValues[0]) });
      else if (textValues.length > 1) clauses.push({ $or: textValues.map(v => ({ [field]: regex(v) })) });
    }
  }
  if (query.sort && !Object.prototype.hasOwnProperty.call(fields, query.sort)) throw new BadRequestException('Cột sắp xếp không hợp lệ');
  return {
    query,
    filter: clauses.length ? { $and: clauses } : {},
    sort: { [query.sort || 'created_at']: query.order === 'asc' ? 1 : -1, _id: 1 } as Record<string, 1 | -1>,
  };
}

export function revisionFilter(revision: number | undefined) {
  if (revision === undefined) return {};
  if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Phiên bản không hợp lệ');
  return revision === 0 ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] } : { revision };
}
