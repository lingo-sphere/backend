export type WritingGecProvider = 'harper' | 'none';

export interface WritingGrammarHint {
  span_start: number;
  span_end: number;
  original: string;
  context_snippet: string;
  suggestions: string[];
  rule_id: string;
  category: string;
  message: string;
  source: 'HARPER';
}

export interface RawWritingGrammarHint {
  span_start: number;
  span_end: number;
  suggestions: string[];
  rule_id: string;
  category: string;
  message: string;
  source: 'HARPER';
}

export interface WritingGecCheckResult {
  provider: WritingGecProvider;
  hints: WritingGrammarHint[];
  latency_ms: number;
  fallback_reason?: string;
}

export const DEFAULT_WRITING_GEC_MAX_HINTS = 15;

const IGNORED_RULE_IDS = new Set([
  'Spaces',
  'Formatting',
  'Style',
  'Readability',
  'Redundancy',
  'Enhancement',
  'WordChoice',
]);

const IGNORED_CATEGORY_PATTERNS = [
  /^TYPOGRAPHY$/i,
  /^STYLE$/i,
  /^REDUNDANCY$/i,
  /^FORMATTING$/i,
  /^READABILITY$/i,
  /^ENHANCEMENT$/i,
];

const SPELLING_RULE_PATTERNS = [/SPELLING/i, /TYPO/i];

function hintPriority(category: string, ruleId: string): number {
  const c = `${category} ${ruleId}`.toUpperCase();
  if (/GRAMMAR|AGREEMENT|TENSE|VERB|ARTICLE|PREPOSITION|SYNTAX|PLURAL|CONFUSED/.test(c)) return 3;
  if (/SPELL|TYPO|MISCELLANEOUS/.test(c)) return 2;
  return 1;
}

function buildAllowedTermsSet(allowedTerms?: string[]): Set<string> {
  const set = new Set<string>();
  if (!Array.isArray(allowedTerms)) return set;
  for (const term of allowedTerms) {
    if (typeof term !== 'string') continue;
    const tokens = term.match(/[A-Za-z0-9][A-Za-z0-9'-]*/g) || [];
    for (const token of tokens) {
      if (token.length >= 2) set.add(token.toLowerCase());
    }
  }
  return set;
}

function extractContainingSentence(text: string, start: number, end: number): string {
  let left = start;
  while (left > 0 && !/[.!?\n]/.test(text[left - 1])) left -= 1;
  let right = end;
  while (right < text.length && !/[.!?\n]/.test(text[right])) right += 1;
  if (right < text.length && /[.!?]/.test(text[right])) right += 1;
  const sentence = text.slice(left, right).replace(/\s+/g, ' ').trim();
  if (sentence.length >= 10 && sentence.length <= 260) return sentence;
  return extractContextSnippet(text, start, end);
}

function extractContextSnippet(text: string, start: number, end: number): string {
  const left = Math.max(0, start - 24);
  const right = Math.min(text.length, end + 24);
  const prefix = left > 0 ? '...' : '';
  const suffix = right < text.length ? '...' : '';
  return `${prefix}${text.slice(left, right).replace(/\s+/g, ' ').trim()}${suffix}`;
}

function isLikelyProperNounOrAcronym(original: string, spanStart: number, text: string): boolean {
  const trimmed = original.trim();
  if (!trimmed) return false;
  if (/^[A-Z]{2,8}$/.test(trimmed)) return true;
  if (spanStart > 0 && /^[A-Z][a-z]+$/.test(trimmed)) {
    const before = text.slice(Math.max(0, spanStart - 3), spanStart);
    if (!/[.!?\n]\s*$/.test(before)) return true;
  }
  return false;
}

/**
 * Filter noisy style/formatting hints, skip task keywords & proper nouns,
 * validate literal bounds against studentText, deduplicate overlaps, and cap count.
 */
export function normalizeWritingGrammarHints(
  rawHints: RawWritingGrammarHint[],
  studentText: string,
  options?: { maxHints?: number; allowedTerms?: string[] },
): WritingGrammarHint[] {
  if (!studentText || !Array.isArray(rawHints) || !rawHints.length) return [];
  const maxHints = Math.max(1, Math.min(30, options?.maxHints ?? DEFAULT_WRITING_GEC_MAX_HINTS));
  const allowedSet = buildAllowedTermsSet(options?.allowedTerms);

  const candidates: Array<WritingGrammarHint & { _priority: number }> = [];

  for (const raw of rawHints) {
    if (!raw || typeof raw.span_start !== 'number' || typeof raw.span_end !== 'number') continue;
    if (!Number.isInteger(raw.span_start) || !Number.isInteger(raw.span_end)) continue;
    if (raw.span_start < 0 || raw.span_end <= raw.span_start || raw.span_end > studentText.length) continue;

    const ruleId = String(raw.rule_id || 'UNKNOWN').trim().slice(0, 80);
    const category = String(raw.category || 'GRAMMAR').trim().slice(0, 60);
    const message = String(raw.message || '').replace(/\s+/g, ' ').trim().slice(0, 220);

    if (!message) continue;
    if (IGNORED_RULE_IDS.has(ruleId) || IGNORED_RULE_IDS.has(category)) continue;
    if (IGNORED_CATEGORY_PATTERNS.some((pattern) => pattern.test(category))) continue;

    const original = studentText.slice(raw.span_start, raw.span_end);
    if (!original.trim() || original.length > 120) continue;

    const isSpelling = SPELLING_RULE_PATTERNS.some((p) => p.test(ruleId) || p.test(category));
    if (isSpelling) {
      if (allowedSet.has(original.trim().toLowerCase())) continue;
      if (isLikelyProperNounOrAcronym(original, raw.span_start, studentText)) continue;
    }

    const suggestions = Array.isArray(raw.suggestions)
      ? Array.from(
          new Set(
            raw.suggestions
              .filter((s): s is string => typeof s === 'string')
              .map((s) => s.trim())
              .filter((s) => s.length > 0 && s.length <= 120 && s !== original),
          ),
        ).slice(0, 3)
      : [];

    candidates.push({
      span_start: raw.span_start,
      span_end: raw.span_end,
      original,
      context_snippet: extractContainingSentence(studentText, raw.span_start, raw.span_end),
      suggestions,
      rule_id: ruleId,
      category: category.toUpperCase().replace(/\s+/g, '_'),
      message,
      source: 'HARPER',
      _priority: hintPriority(category, ruleId),
    });
  }

  candidates.sort((a, b) => b._priority - a._priority || a.span_start - b.span_start || a.span_end - b.span_end);

  const accepted: WritingGrammarHint[] = [];
  for (const item of candidates) {
    const overlaps = accepted.some(
      (existing) => item.span_start < existing.span_end && item.span_end > existing.span_start,
    );
    if (overlaps) continue;
    const { _priority: _ignored, ...clean } = item;
    accepted.push(clean);
    if (accepted.length >= maxHints) break;
  }

  accepted.sort((a, b) => a.span_start - b.span_start);
  return accepted;
}

export function formatWritingGrammarHintsForPrompt(hints?: WritingGrammarHint[]) {
  if (!Array.isArray(hints) || !hints.length) return [];
  return hints.slice(0, DEFAULT_WRITING_GEC_MAX_HINTS).map((h) => ({
    flagged_token: h.original,
    sentence: h.context_snippet,
    suggestions: h.suggestions.slice(0, 3),
    category: h.category,
    rule_id: h.rule_id,
    message: h.message,
  }));
}
