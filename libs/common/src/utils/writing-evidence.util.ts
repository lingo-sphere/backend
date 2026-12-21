export interface WritingLocation {
  start: number;
  end: number;
}
/** Equivalent wide/narrow quotations of the same edit are one correction event.
 * Distinct edits remain distinct even when their quotation spans overlap. */
export function deduplicateWritingCorrections<
  T extends {
    original: string;
    corrected: string;
    category: string;
    position?: WritingLocation;
  },
>(errors: T[]): T[] {
  const seen = new Set<string>();
  return errors.filter((error) => {
    let start = 0,
      end = error.original.length,
      correctedEnd = error.corrected.length;
    while (
      start < end &&
      start < correctedEnd &&
      error.original[start] === error.corrected[start]
    )
      start++;
    while (
      end > start &&
      correctedEnd > start &&
      error.original[end - 1] === error.corrected[correctedEnd - 1]
    ) {
      end--;
      correctedEnd--;
    }
    const key = error.position
      ? JSON.stringify([
          error.position.start + start,
          error.position.start + end,
          error.corrected.slice(start, correctedEnd),
        ])
      : JSON.stringify([error.original, error.corrected, error.category]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export function locateWritingEvidence(
  content: string,
  quote: unknown,
): {
  status: 'EXACT' | 'NORMALIZED' | 'AMBIGUOUS' | 'INVALID';
  original: string;
  locations: WritingLocation[];
} {
  const invalid = { status: 'INVALID' as const, original: '', locations: [] };
  if (typeof quote !== 'string' || !quote.trim() || quote.length > 2000)
    return invalid;
  const find = (text: string, needle: string) => {
    const result: WritingLocation[] = [];
    let offset = 0;
    while (offset < text.length && result.length < 100) {
      const start = text.indexOf(needle, offset);
      if (start < 0) break;
      result.push({ start, end: start + needle.length });
      offset = start + 1;
    }
    return result;
  };
  const isWordChar = (ch?: string) => Boolean(ch && /[\p{L}\p{N}]/u.test(ch));
  const filterWordBoundaries = (text: string, needle: string, matches: WritingLocation[]) => {
    if (matches.length <= 1) return matches;
    const startsWord = isWordChar(needle[0]);
    const endsWord = isWordChar(needle[needle.length - 1]);
    if (!startsWord && !endsWord) return matches;
    const bounded = matches.filter(
      (loc) =>
        (!startsWord || !isWordChar(text[loc.start - 1])) &&
        (!endsWord || !isWordChar(text[loc.end])),
    );
    return bounded.length ? bounded : matches;
  };
  const exact = filterWordBoundaries(content, quote, find(content, quote));
  if (exact.length)
    return {
      status: exact.length > 1 ? 'AMBIGUOUS' : 'EXACT',
      original: quote,
      locations: exact,
    };
  const normalize = (text: string) => {
    let normalized = '';
    const starts: number[] = [],
      ends: number[] = [];
    for (const match of text.matchAll(/\s+|[^\s]\p{M}*/gu)) {
      const value = /^\s/u.test(match[0]) ? ' ' : match[0].normalize('NFC');
      normalized += value;
      for (let i = 0; i < value.length; i++) {
        starts.push(match.index!);
        ends.push(match.index! + match[0].length);
      }
    }
    return { normalized, starts, ends };
  };
  const source = normalize(content),
    needle = normalize(quote).normalized;
  const locations = find(source.normalized, needle).map((loc) => ({
    start: source.starts[loc.start],
    end: source.ends[loc.end - 1],
  }));
  if (!locations.length) return invalid;
  // Preserve the learner's actual text; equivalent normalized occurrences can differ in spacing.
  const originals = locations.map((loc) => content.slice(loc.start, loc.end));
  if (new Set(originals).size > 1) return invalid;
  return {
    status: locations.length > 1 ? 'AMBIGUOUS' : 'NORMALIZED',
    original: originals[0],
    locations,
  };
}

/** Expand an LLM-abbreviated "prefix... suffix" error span into the learner's exact contiguous substring. */
export function resolveEllipsisWritingError(
  content: string,
  original: unknown,
  corrected: unknown,
): { original: string; corrected: string } | null {
  if (typeof original !== 'string' || typeof corrected !== 'string') return null;
  if (!/\.{3}|…/.test(original)) return null;
  const origParts = original.split(/\s*(?:\.{3}|…)\s*/).map((s) => s.trim()).filter(Boolean);
  if (origParts.length !== 2) return null;
  const [left, right] = origParts;
  let searchFrom = 0;
  while (searchFrom < content.length) {
    const leftIdx = content.indexOf(left, searchFrom);
    if (leftIdx < 0) break;
    const afterLeft = leftIdx + left.length;
    const rightIdx = content.indexOf(right, afterLeft);
    if (rightIdx >= 0 && rightIdx - afterLeft <= 120) {
      const middle = content.slice(afterLeft, rightIdx);
      if (!/[.!?\n]/.test(middle)) {
        const expandedOriginal = content.slice(leftIdx, rightIdx + right.length);
        let expandedCorrected = corrected;
        if (/\.{3}|…/.test(corrected)) {
          const corrParts = corrected.split(/\s*(?:\.{3}|…)\s*/).map((s) => s.trim());
          if (corrParts.length === 2 && corrParts[0] && corrParts[1]) {
            expandedCorrected = `${corrParts[0]}${middle}${corrParts[1]}`;
          }
        }
        return { original: expandedOriginal, corrected: expandedCorrected };
      }
    }
    searchFrom = leftIdx + 1;
  }
  return null;
}
