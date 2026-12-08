const COMPLEX_CLAUSE_RE =
  /\b(?:although|though|even though|whereas|while|because|since|unless|whenever|wherever|whether|provided that|assuming that|in order to|so that|despite|in spite of|rather than|not only|nevertheless|furthermore|moreover|consequently|therefore|however|which|whose|whom|if)\b/i;

const tokenizeWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter((w) => w.length > 0);

const buildNgrams = (tokens: string[], n = 3): string[] => {
  if (tokens.length < n) return [];
  const out: string[] = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    out.push(tokens.slice(i, i + n).join(' '));
  }
  return out;
};

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export interface WritingLengthFacts {
  word_count: number;
  min_words: number;
  max_words: number;
  length_status: 'BELOW_MINIMUM' | 'ABOVE_MAXIMUM' | 'WITHIN_RANGE';
  length_ratio: number;
  sentence_count: number;
  avg_words_per_sentence: number;
  unique_word_ratio: number;
  prompt_overlap_ratio: number;
  complex_sentence_ratio: number;
  missing_keywords: string[];
  excessive_length_for_short_task: boolean;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function keywordMatchesText(keyword: string, normalizedText: string, wordTokens: string[]): boolean {
  const kw = keyword.toLowerCase().trim().replace(/\s+/g, ' ');
  if (!kw) return true;
  // Multi-word phrase: check flexible phrase match (allowing simple inflection on the final word)
  if (kw.includes(' ')) {
    const parts = kw.split(' ');
    const last = parts[parts.length - 1];
    const stem = last.length >= 4 ? last.replace(/(?:e|y)$/, '') : last;
    const prefix = parts.slice(0, -1).map(escapeRe).join('\\s+');
    const re = new RegExp(`\\b${prefix}\\s+${escapeRe(stem)}[a-z']{0,4}\\b`, 'i');
    return re.test(normalizedText);
  }
  if (wordTokens.includes(kw)) return true;
  // Simple English morphological inflection check (plurals, -ed, -ing, -es, -ies, -ier)
  const stem = kw.length >= 4 ? kw.replace(/(?:e|y)$/, '') : kw;
  return wordTokens.some((tok) => {
    if (tok === kw) return true;
    if (kw.length < 3) return false;
    return tok.startsWith(stem) && tok.length <= kw.length + 4;
  });
}

export function writingLengthFacts(task: {
  student_submission: string;
  min_words?: number;
  max_words?: number;
  task_prompt?: string;
  source_text?: string;
  keywords?: string[];
}): WritingLengthFacts {
  const raw = (task.student_submission || '').trim();
  const rawWords = raw ? raw.split(/\s+/).filter(Boolean) : [];
  const count = rawWords.length;
  const minimum = task.min_words || 0;
  const maximum = task.max_words || 0;

  const sentences = raw
    ? raw
        .split(/(?<=[.!?])\s+|\n+/)
        .map((s) => s.trim())
        .filter((s) => /[a-zA-Z]/.test(s))
    : [];
  const sentenceCount = Math.max(count > 0 ? 1 : 0, sentences.length);
  const avgWordsPerSentence = sentenceCount > 0 ? Math.round((count / sentenceCount) * 10) / 10 : 0;

  const tokens = tokenizeWords(raw);
  const uniqueWordRatio = tokens.length > 0 ? round3(new Set(tokens).size / tokens.length) : 0;

  // 3-gram overlap against task prompt & source text (detects prompt-parroting)
  const promptCombined = `${task.task_prompt || ''} ${task.source_text || ''}`
    .replace(/---[\s\S]*?---/g, ' ')
    .replace(/\[DIRECTIONS\s*\/\s*REQUIREMENTS\]/gi, ' ');
  const promptTokens = tokenizeWords(promptCombined);
  const promptSet = new Set(buildNgrams(promptTokens, 3));
  const studentNgrams = buildNgrams(tokens, 3);
  const promptOverlapRatio =
    studentNgrams.length >= 6 && promptSet.size >= 4
      ? round3(studentNgrams.filter((g) => promptSet.has(g)).length / studentNgrams.length)
      : 0;

  // Complex clause density (supports level-aware Range vs Accuracy evaluation)
  const complexCount = sentences.filter((s) => COMPLEX_CLAUSE_RE.test(s) && tokenizeWords(s).length >= 10).length;
  const complexSentenceRatio = sentenceCount > 0 ? round3(complexCount / sentenceCount) : 0;

  // Deterministic 0ms check for omitted mandatory keywords
  const normalizedText = raw.toLowerCase().replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ');
  const missingKeywords = Array.isArray(task.keywords)
    ? task.keywords
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .filter((k) => !keywordMatchesText(k, normalizedText, tokens))
    : [];

  const excessiveLengthForShortTask =
    maximum > 0 && maximum <= 150 && count > Math.max(Math.round(maximum * 2.5), 220);

  return {
    word_count: count,
    min_words: minimum,
    max_words: maximum,
    length_status:
      minimum > 0 && count < minimum
        ? 'BELOW_MINIMUM'
        : maximum > 0 && count > maximum
          ? 'ABOVE_MAXIMUM'
          : 'WITHIN_RANGE',
    length_ratio: minimum > 0 ? round3(count / minimum) : 1,
    sentence_count: sentenceCount,
    avg_words_per_sentence: avgWordsPerSentence,
    unique_word_ratio: uniqueWordRatio,
    prompt_overlap_ratio: promptOverlapRatio,
    complex_sentence_ratio: complexSentenceRatio,
    missing_keywords: missingKeywords,
    excessive_length_for_short_task: excessiveLengthForShortTask,
  };
}

/** Guard explicit numerical-length claims; do not confuse language quality with word count. */
export function writingLengthClaimConflict(task: Parameters<typeof writingLengthFacts>[0], comments: string[]) {
  if (writingLengthFacts(task).length_status !== 'WITHIN_RANGE') return false;
  const text = comments.join('\n').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase();
  return /(?:chua|khong)\s+(?:dat|du)\s+(?:do dai|so tu|muc toi thieu)|(?:chua du|khong du|thieu)\s+(?:so luong\s+)?\d+\s*tu|duoi\s+(?:muc\s+)?(?:toi thieu|\d+\s*tu)|(?:vuot qua|qua)\s+(?:do dai|so tu|gioi han)\s+(?:toi da|cho phep)/u.test(text);
}
