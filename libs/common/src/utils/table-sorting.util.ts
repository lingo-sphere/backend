// Hàm tiện ích tính toán chu kỳ sắp xếp 2 trạng thái (ASC và DESC) cho toàn bộ bảng Admin.

export function getNextTableSortOrder(
  currentColKey: string | null | undefined,
  currentOrder: 'asc' | 'desc' | null | undefined,
  targetColKey: string,
): 'asc' | 'desc' {
  const isSameColumn = Boolean(currentColKey && currentColKey === targetColKey);
  if (!isSameColumn) {
    return 'asc';
  }
  return currentOrder === 'asc' ? 'desc' : 'asc';
}
