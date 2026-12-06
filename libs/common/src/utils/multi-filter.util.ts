// Hàm tiện ích phân tích tham số bộ lọc đa giá trị phân tách bằng dấu phẩy cho MongoDB.

export function parseCsvFilter(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const unique = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.toUpperCase() === 'ALL') continue;
    unique.add(trimmed);
  }
  return Array.from(unique);
}

export function toMongoStringFilter(
  values: string[],
): string | { $in: string[] } | undefined {
  if (values.length === 0) return undefined;
  return values.length === 1 ? values[0] : { $in: values };
}

export function parseCsvScoreBrackets(
  raw?: string | null,
): Array<{ $gte?: number; $lte?: number }> {
  const tokens = parseCsvFilter(raw);
  const ranges: Array<{ $gte?: number; $lte?: number }> = [];
  for (const token of tokens) {
    if (token.includes('-')) {
      const [minRaw, maxRaw] = token.split('-');
      const min = minRaw.trim() !== '' ? Number(minRaw) : undefined;
      const max = maxRaw.trim() !== '' ? Number(maxRaw) : undefined;
      const range: { $gte?: number; $lte?: number } = {};
      if (min !== undefined && !Number.isNaN(min)) range.$gte = min;
      if (max !== undefined && !Number.isNaN(max)) range.$lte = max;
      if (range.$gte !== undefined || range.$lte !== undefined) {
        ranges.push(range);
      }
    } else if (token.endsWith('+')) {
      const min = Number(token.slice(0, -1));
      if (!Number.isNaN(min)) {
        ranges.push({ $gte: min });
      }
    }
  }
  return ranges;
}
