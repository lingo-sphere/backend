/**
 * @file pagination.util.ts
 * @description Hàm tiện ích dùng chung cho toàn bộ backend microservices
 */

import aqp from 'api-query-params';
import { Model } from 'mongoose';

export interface PaginationMeta {
  current: number;
  pageSize: number;
  pages: number;
  total: number;
}

export interface PaginatedResponse<T> {
  meta: PaginationMeta;
  result: T[];
}

export interface PaginateOptions<T> {
  defaultLimit?: number;
  populate?: any;
  defaultSort?: any;
  extraFilter?: Record<string, unknown>;
  transform?: (item: any) => T;
  select?: any;
}

/**
 * Utility helper to paginate Mongoose models using api-query-params (aqp)
 */
export async function paginateWithAqp<T>(
  model: Model<any>,
  queryString: string | Record<string, unknown> = '',
  options?: PaginateOptions<T>,
): Promise<PaginatedResponse<T>> {
  let qs = '';
  let queryObj: Record<string, unknown> = {};

  if (typeof queryString === 'object' && queryString !== null) {
    queryObj = queryString;
    qs = new URLSearchParams(queryString as Record<string, string>).toString();
  } else if (typeof queryString === 'string') {
    qs = queryString.startsWith('?') ? queryString.substring(1) : queryString;
    queryObj = Object.fromEntries(new URLSearchParams(qs).entries());
  }

  const { filter, sort, population, projection } = aqp(qs);

  // Remove pagination-specific parameters from Mongo filter
  delete filter.current;
  delete filter.pageSize;
  delete filter.page;
  delete filter.limit;

  const currentRaw = queryObj.current || queryObj.page;
  const pageSizeRaw = queryObj.pageSize || queryObj.limit;

  const page = currentRaw && Number(currentRaw) > 0 ? Number(currentRaw) : 1;
  const limit = pageSizeRaw && Number(pageSizeRaw) > 0 ? Math.min(100, Number(pageSizeRaw)) : (options?.defaultLimit || 10);
  const offset = (page - 1) * limit;

  const mergedFilter = { ...filter, ...(options?.extraFilter || {}) };
  const finalSort = sort || options?.defaultSort || { created_at: -1 };
  const finalPopulate = population || options?.populate;
  const finalSelect = projection || options?.select;

  let queryBuilder = model
    .find(mergedFilter)
    .skip(offset)
    .limit(limit)
    .sort(finalSort as any);

  if (finalPopulate) {
    queryBuilder = queryBuilder.populate(finalPopulate as any);
  }

  if (finalSelect) {
    queryBuilder = queryBuilder.select(finalSelect);
  }

  const [totalItems, rawResult] = await Promise.all([
    model.countDocuments(mergedFilter),
    queryBuilder.exec(),
  ]);

  const totalPages = Math.ceil(totalItems / limit) || 1;
  const result: T[] = options?.transform
    ? rawResult.map((item) => options.transform!(item))
    : (rawResult as unknown as T[]);

  return {
    meta: {
      current: page,
      pageSize: limit,
      pages: totalPages,
      total: totalItems,
    },
    result,
  };
}
