// Kiểm thử tự động chu kỳ sắp xếp 2 trạng thái ASC và DESC và tích hợp truy vấn phân trang backend.

import { getNextTableSortOrder } from './table-sorting.util';
import { ipaListQuery } from './ipa-admin.util';

describe('Admin Table Sorting 2-State Cycle Specification', () => {
  it('Scenario 1: Nhấn cột A lần 1 -> ASC', () => {
    const nextOrder = getNextTableSortOrder(null, null, 'title');
    expect(nextOrder).toBe('asc');
  });

  it('Scenario 2: Nhấn cột A lần 2 trên cùng cột -> DESC', () => {
    const nextOrder = getNextTableSortOrder('title', 'asc', 'title');
    expect(nextOrder).toBe('desc');
  });

  it('Scenario 3: Nhấn cột A lần 3 trên cùng cột -> ASC (không bao giờ trả về NONE)', () => {
    const nextOrder = getNextTableSortOrder('title', 'desc', 'title');
    expect(nextOrder).toBe('asc');
  });

  it('Scenario 4: Nhấn cột B sau khi đang sort cột A -> bắt đầu lại từ ASC cho cột B', () => {
    const nextOrder = getNextTableSortOrder('title', 'desc', 'word_count');
    expect(nextOrder).toBe('asc');
  });

  it('Scenario 5: Nhấn nhanh liên tục vào tiêu đề cột luôn luân phiên ASC và DESC', () => {
    let currentKey = 'word_count';
    let currentOrder: 'asc' | 'desc' = 'asc';

    const sequence: ('asc' | 'desc')[] = [currentOrder];
    for (let i = 0; i < 5; i++) {
      currentOrder = getNextTableSortOrder(currentKey, currentOrder, currentKey);
      sequence.push(currentOrder);
    }

    expect(sequence).toEqual(['asc', 'desc', 'asc', 'desc', 'asc', 'desc']);
  });

  it('Scenario 6: Chuyển đổi giữa nhiều cột khác nhau luôn bắt đầu bằng ASC', () => {
    let activeKey: string | null = null;
    let activeOrder: 'asc' | 'desc' | null = null;

    activeOrder = getNextTableSortOrder(activeKey, activeOrder, 'colA');
    activeKey = 'colA';
    expect(activeOrder).toBe('asc');

    activeOrder = getNextTableSortOrder(activeKey, activeOrder, 'colA');
    expect(activeOrder).toBe('desc');

    activeOrder = getNextTableSortOrder(activeKey, activeOrder, 'colB');
    activeKey = 'colB';
    expect(activeOrder).toBe('asc');

    activeOrder = getNextTableSortOrder(activeKey, activeOrder, 'colB');
    expect(activeOrder).toBe('desc');

    activeOrder = getNextTableSortOrder(activeKey, activeOrder, 'colC');
    activeKey = 'colC';
    expect(activeOrder).toBe('asc');
  });

  it('Scenario 7: Kiểm tra tính bất biến - không bao giờ trả về undefined hoặc null hoặc none', () => {
    const possibleInputs: (['asc' | 'desc' | null | undefined, string])[] = [
      [undefined, 'title'],
      [null, 'title'],
      ['asc', 'title'],
      ['desc', 'title'],
    ];

    for (const [order, key] of possibleInputs) {
      const result = getNextTableSortOrder('title', order, key);
      expect(['asc', 'desc']).toContain(result);
    }
  });

  it('Scenario 8: Backend ipaListQuery tạo đúng cú pháp sort MongoDB khi sort ASC và DESC', () => {
    const readingFields = {
      word_count: 'number' as const,
      title: 'text' as const,
      created_at: 'date' as const,
    };

    const ascResult = ipaListQuery(
      {
        page: 1,
        limit: 10,
        sort: 'word_count',
        order: 'asc',
      },
      readingFields,
      ['title'],
    );

    expect(ascResult.sort).toEqual({ word_count: 1, _id: 1 });

    const descResult = ipaListQuery(
      {
        page: 1,
        limit: 10,
        sort: 'word_count',
        order: 'desc',
      },
      readingFields,
      ['title'],
    );

    expect(descResult.sort).toEqual({ word_count: -1, _id: 1 });
  });

  it('Scenario 9: Backend ipaListQuery từ chối các trường sort không nằm trong danh mục cho phép', () => {
    const readingFields = {
      word_count: 'number' as const,
      title: 'text' as const,
    };

    expect(() =>
      ipaListQuery(
        {
          page: 1,
          limit: 10,
          sort: 'malicious_field',
          order: 'asc',
        },
        readingFields,
        ['title'],
      ),
    ).toThrow('Cột sắp xếp không hợp lệ');
  });
});
