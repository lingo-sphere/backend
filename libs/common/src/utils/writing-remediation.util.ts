import { WRITING_GRAMMAR_RULES } from './writing-learning.util';
import {
  resolveSpeakingGrammarTarget,
  speakingGrammarIssueId,
  speakingGrammarTokens,
  SpeakingGrammarEvidence,
  SpeakingGrammarTarget,
} from './speaking-grammar.util';

/** Route only saved, literal corrections. Model-generated IDs are never trusted. */
export function writingCorrections(evaluation: any, content: string) {
  const rows = Array.isArray(evaluation?.grammar_errors)
    ? evaluation.grammar_errors
    : [];
  return rows.slice(0, 40).map((raw: any, index: number) => {
    const row = raw && typeof raw === 'object' ? raw : {};
    return {
      ...row,
      index,
      grounded:
        typeof row.original === 'string' &&
        !!row.original.trim() &&
        content.includes(row.original) &&
        typeof row.corrected === 'string' &&
        !!row.corrected.trim() &&
        row.corrected !== row.original,
    };
  });
}
/** Reconstruct sentence context because legacy assessments often quote only one word.
 * Repeated quotes must lead to the same topic in every occurrence. */
export function resolveWritingGrammarTarget(
  row: any,
  content: string,
): SpeakingGrammarTarget | null {
  const aliases: Record<string, string> = {
    PLURAL_COUNTABILITY: 'PLURAL_SINGULAR',
    MODAL: 'VERB_FORM',
    ...Object.fromEntries(
      Object.keys(WRITING_GRAMMAR_RULES)
        .filter((key) => key.startsWith('TENSES_'))
        .map((key) => [key, 'TENSE']),
    ),
  };
  const hasRule =
    row.rule_code &&
    Object.prototype.hasOwnProperty.call(WRITING_GRAMMAR_RULES, row.rule_code);
  const outcomes: SpeakingGrammarTarget[] = [];
  let offset = 0,
    occurrences = 0;
  while (offset < content.length) {
    const at = content.indexOf(row.original, offset);
    if (at < 0) break;
    if (++occurrences > 10) return null;
    offset = at + row.original.length;
    const prefix =
      content
        .slice(Math.max(0, at - 240), at)
        .split(/[.!?\n]/)
        .at(-1) || '';
    const suffix = content.slice(offset, offset + 240).split(/[.!?\n]/)[0];
    const original = prefix + row.original + suffix,
      corrected = prefix + row.corrected + suffix;
    const before = speakingGrammarTokens(row.original),
      after = speakingGrammarTokens(row.corrected);
    const candidates = hasRule
      ? [row.rule_code]
      : Object.keys(WRITING_GRAMMAR_RULES);
    let matches = candidates
      .map((category) =>
        resolveSpeakingGrammarTarget({
          category: aliases[category] || category,
          original,
          corrected,
        }),
      )
      .filter(Boolean);
    if (row.rule_code === 'PARALLEL_STRUCTURE' && before.length === 1 && after.length === 1 &&
      after[0] === before[0] + 'ing' && /\b(am|is|are|was|were) [a-z]+ing and $/i.test(prefix)) {
      matches = [{ rule_code: 'PARALLEL_STRUCTURE', topic_code: 'PARALLEL_STRUCTURE', theory_slug: 'parallel-structure', practice_scope: 'TOPIC' }];
    }
    if (!hasRule) {
      let start = 0;
      while (
        start < before.length &&
        start < after.length &&
        before[start] === after[start]
      )
        start++;
      const lead = [
        ...speakingGrammarTokens(prefix),
        ...before.slice(0, start),
      ].join(' ');
      const subject =
        /(?:^| )(?:i|you|we|they|he|she|it|teacher|student|students|children|people|man|woman|team|company)(?: (?:always|usually|often|never|sometimes))?$/.test(
          lead,
        );
      const pair = [before[start], after[start]];
      const agreementPair = [
        ['am', 'is', 'are'],
        ['was', 'were'],
        ['has', 'have'],
        ['do', 'does'],
      ].some((forms) => pair.every((word) => forms.includes(word)));
      // A third-person -s and a plural noun -s look alike without a subject or quantifier.
      matches = matches.filter(
        (target) =>
          !target!.topic_code.startsWith('AGREEMENT_') ||
          subject ||
          agreementPair,
      );
      matches = matches.filter(
        (target) =>
          target!.topic_code !== 'NOUNS_COUNTABLE_UNCOUNTABLE_BASIC' ||
          /(?:^| )(?:many|several|some|these|those|two|three|four|five|a|an)$/.test(
            lead,
          ),
      );
      if (
        (agreementPair || subject) &&
        matches.some((target) => target!.topic_code.startsWith('AGREEMENT_'))
      )
        matches = matches.filter((target) =>
          target!.topic_code.startsWith('AGREEMENT_'),
        );
      else if (agreementPair)
        matches = matches.filter(
          (target) => !target!.topic_code.startsWith('TENSES_'),
        );
      if (
        before.length === 1 &&
        after.length === 1 &&
        after[0] === before[0] + 'ing' &&
        /\b(am|is|are|was|were) [a-z]+ing and $/i.test(prefix)
      ) {
        matches = [
          {
            rule_code: 'PARALLEL_STRUCTURE',
            topic_code: 'PARALLEL_STRUCTURE',
            theory_slug: 'parallel-structure',
            practice_scope: 'TOPIC',
          },
        ];
      }
    }
    const unique = new Map(
      matches.map((target) => [target!.topic_code, target!]),
    );
    if (unique.size !== 1) return null;
    outcomes.push([...unique.values()][0]);
  }
  return outcomes.length &&
    outcomes.every((target) => target.topic_code === outcomes[0].topic_code)
    ? outcomes[0]
    : null;
}
export function writingGrammarEvidence(
  submission: any,
): SpeakingGrammarEvidence {
  const id = String(submission._id);
  return {
    vocabulary_targets: writingCorrections(
      submission.ai_evaluation,
      submission.content || '',
    ).flatMap((row) => {
      const word = writingVocabularyPhrase(row);
      return word
        ? [
            {
              index: row.index,
              word,
              original: row.original,
              corrected: row.corrected,
            },
          ]
        : [];
    }),
    source_kind: 'WRITING',
    attempt_id: id,
    exercise_id: String(submission.exercise_id),
    exercise_title: String(submission.writing_source?.title || 'Writing').slice(
      0,
      300,
    ),
    recorded_at: new Date(
      submission.submitted_at || submission.created_at,
    ).toISOString(),
    mapping_version: 'writing-grammar-v1',
    issues: writingCorrections(
      submission.ai_evaluation,
      submission.content || '',
    )
      .filter((row) => row.category === 'GRAMMAR')
      .map((row) => {
        const target = row.grounded
          ? resolveWritingGrammarTarget(row, submission.content || '')
          : null;
        const issue = {
          turn_number: 0,
          original: String(row.original || ''),
          corrected: String(row.corrected || ''),
          category: 'GRAMMAR',
          explanation: String(row.explanation || ''),
        };
        return {
          ...issue,
          issue_id: speakingGrammarIssueId(id, issue),
          target,
          mapping_status: !row.grounded
            ? ('UNVERIFIED' as const)
            : target
            ? ('MATCHED' as const)
            : ('UNMAPPED' as const),
        };
      }),
  };
}
/** A corrected phrase is the learning target; never save a misspelling as a dictionary entry. */
export function writingVocabularyPhrase(row: any): string | null {
  if (!row.grounded || !['VOCABULARY', 'SPELLING'].includes(row.category))
    return null;
  if (
    typeof row.target_phrase === 'string' &&
    row.target_phrase.trim() &&
    row.target_phrase.length <= 80 &&
    row.corrected.includes(row.target_phrase)
  )
    return row.target_phrase.trim();
  const before = row.original.split(/\s+/),
    after = row.corrected.split(/\s+/);
  let start = 0,
    endBefore = before.length,
    endAfter = after.length;
  while (
    start < endBefore &&
    start < endAfter &&
    before[start] === after[start]
  )
    start++;
  while (
    endBefore > start &&
    endAfter > start &&
    before[endBefore - 1] === after[endAfter - 1]
  ) {
    endBefore--;
    endAfter--;
  }
  const phrase = after
    .slice(start, endAfter)
    .join(' ')
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '');
  return phrase &&
    phrase.length <= 80 &&
    /^[a-zA-Z]+(?:['’-][a-zA-Z]+)*(?: [a-zA-Z]+(?:['’-][a-zA-Z]+)*)*$/.test(
      phrase,
    )
    ? phrase
    : null;
}
