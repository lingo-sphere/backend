/** Shared by administration validation and learner grading. Preserve punctuation. */
export const grammarAnswer = (value: string) => (value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
export function grammarOrder(items: string[], answer: string): number[] | null {
  const tokens = grammarAnswer(answer).split(' ');
  if (!answer.trim() || tokens.length !== items.length) return null;
  const used = new Set<number>(); const order: number[] = [];
  for (const token of tokens) { const index = items.findIndex((item, i) => !used.has(i) && grammarAnswer(item) === token); if (index < 0) return null; used.add(index); order.push(index); }
  return order;
}
