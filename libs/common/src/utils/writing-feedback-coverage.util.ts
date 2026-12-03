interface Correction {
  original: string;
  corrected: string;
  position?: { start: number; end: number };
  locations?: Array<{ start: number; end: number }>;
}
const normalized = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim();

/** Reconstruct the reference from sourced edits; unexplained changes need a review. */
export function writingFeedbackCoverage(content: string, errors: Correction[], improved: string) {
  const edits: Array<{ start: number; end: number; text: string }> = [];
  for (const error of errors) {
    let location = error.position || (error.locations?.length === 1 ? error.locations[0] : undefined);
    if (!location) {
      const start = content.indexOf(error.original);
      if (!error.original || start < 0 || content.indexOf(error.original, start + 1) >= 0)
        return { complete: false, reason: 'AMBIGUOUS_CORRECTIONS' as const };
      location = { start, end: start + error.original.length };
    }
    if (content.slice(location.start, location.end) !== error.original)
      return { complete: false, reason: 'AMBIGUOUS_CORRECTIONS' as const };
    let start = 0, oldEnd = error.original.length, newEnd = error.corrected.length;
    while (start < oldEnd && start < newEnd && error.original[start] === error.corrected[start]) start++;
    while (oldEnd > start && newEnd > start && error.original[oldEnd - 1] === error.corrected[newEnd - 1]) { oldEnd--; newEnd--; }
    if (start === oldEnd && start === newEnd) continue;
    const edit = { start: location.start + start, end: location.start + oldEnd, text: error.corrected.slice(start, newEnd) };
    if (!edits.some(row => row.start === edit.start && row.end === edit.end && row.text === edit.text)) edits.push(edit);
  }
  edits.sort((a, b) => a.start - b.start || a.end - b.end);
  if (edits.some((edit, index) => index > 0 && (edit.start < edits[index - 1].end || edit.start === edits[index - 1].start)))
    return { complete: false, reason: 'AMBIGUOUS_CORRECTIONS' as const };
  let expected = content;
  for (const edit of [...edits].reverse()) expected = expected.slice(0, edit.start) + edit.text + expected.slice(edit.end);
  const complete = normalized(expected) === normalized(improved);
  return { complete, reason: complete ? 'COMPLETE' as const : 'UNEXPLAINED_REWRITE' as const, reconstructed: expected };
}
