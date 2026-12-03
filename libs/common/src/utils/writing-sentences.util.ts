/** Stable source offsets, including abbreviations/decimals; never split at every period. */
export function writingSentences(content: string) {
  const Segmenter = (Intl as unknown as { Segmenter: new (locale: string, options: { granularity: string }) => {
    segment(text: string): Iterable<{ segment: string; index: number }>;
  } }).Segmenter;
  return Array.from(new Segmenter('en', { granularity: 'sentence' }).segment(content))
    .filter(row => row.segment.trim())
    .map((row, index) => {
      const original = row.segment.trim();
      const start = row.index + row.segment.indexOf(original);
      return { id: `S${index + 1}`, original, start, end: start + original.length };
    });
}
