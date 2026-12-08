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
