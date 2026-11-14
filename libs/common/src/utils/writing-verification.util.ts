/** Detect a narrow class requiring semantic review, not automatic rejection:
 * converting a coordinated finite verb to a progressive solely for uniformity.
 * No student-specific vocabulary, answer or subject list is involved. */
export function writingAspectReviewCandidates(
  errors: any[],
  content: string,
): number[] {
  return errors.flatMap((error, index) => {
    if (error.category !== 'GRAMMAR') return [];
    const old = String(error.original).trim().toLowerCase(),
      replacement = String(error.corrected).trim().toLowerCase();
    const verb = old.replace(/^(and|but|or)\s+/, '');
    if (!/^[a-z]+$/.test(verb)) return [];
    const last = replacement.split(/\s+/).at(-1) || '';
    const progressive =
      last === verb + 'ing' ||
      (verb.endsWith('e') && last === verb.slice(0, -1) + 'ing') ||
      last === verb + verb.at(-1) + 'ing';
    if (!progressive) return [];
    const matches = error.locations || [];
    return matches.some((loc: { start: number }) => {
      const prefix =
        content
          .slice(Math.max(0, loc.start - 250), loc.start)
          .split(/[.!?;\n]/)
          .at(-1) || '';
      const context = prefix + (/^(and|but|or)\s+/.exec(old)?.[0] || '');
      return /\b(am|is|are|was|were)\s+[a-z]+ing\b[^.!?;]*\b(and|but|or)\s*$/i.test(
        context,
      );
    })
      ? [index]
      : [];
  });
}
