// Hàm tiện ích phân trang với api-query-params dùng chung cho toàn bộ backend microservices.

import aqp from 'api-query-params';
import { FilterQuery, Model, PopulateOptions } from 'mongoose';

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
  maxLimit?: number;
  populate?: string | PopulateOptions | (string | PopulateOptions)[];
  defaultSort?: string | Record<string, 1 | -1>;
  extraFilter?: Record<string, unknown>;
  transform?: (item: unknown) => T;
  select?: string | Record<string, number | boolean>;
}

export async function paginateWithAqp<T, TDoc = Record<string, unknown>>(
  model: Model<TDoc>,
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

  delete filter.current;
  delete filter.pageSize;
  delete filter.page;
  delete filter.limit;

  const currentRaw = queryObj.current || queryObj.page;
  const pageSizeRaw = queryObj.pageSize || queryObj.limit;

  const maxLimit = options?.maxLimit && options.maxLimit > 0 ? options.maxLimit : 100;
  const page = currentRaw && Number(currentRaw) > 0 ? Number(currentRaw) : 1;
  const limit = pageSizeRaw && Number(pageSizeRaw) > 0 ? Math.min(maxLimit, Number(pageSizeRaw)) : (options?.defaultLimit || 10);
  const offset = (page - 1) * limit;

  const mergedFilter = { ...filter, ...(options?.extraFilter || {}) } as FilterQuery<TDoc>;
  const finalSort = (sort || options?.defaultSort || { created_at: -1 }) as string | Record<string, 1 | -1>;
  const finalPopulate = population || options?.populate;
  const finalSelect = (projection || options?.select) as string | Record<string, number | boolean>;

  const query = model
    .find(mergedFilter)
    .skip(offset)
    .limit(limit)
    .sort(finalSort);

  if (finalPopulate) {
    query.populate(finalPopulate as PopulateOptions);
  }

  if (finalSelect) {
    query.select(finalSelect);
  }

  const [totalItems, rawResult] = await Promise.all([
    model.countDocuments(mergedFilter),
    query.exec(),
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
