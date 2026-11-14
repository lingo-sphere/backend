import { createHash } from 'crypto';
import type { SpeakingLearningIssue } from './azure-speaking.util';

export const SPEAKING_GRAMMAR_MAPPING_VERSION = 'speaking-grammar-v1';
export interface SpeakingGrammarTarget {
  rule_code: string;
  topic_code: string;
  theory_slug: string | null;
  // Existing banks cover a topic, not an independently tagged micro-rule.
  practice_scope: 'TOPIC';
}
export interface SpeakingGrammarSource {
  source_kind?: 'SPEAKING' | 'WRITING';
  attempt_id: string; exercise_id: string; exercise_title: string; issue_id: string;
  turn_number: number; original: string; corrected: string; category: string;
  explanation: string; recorded_at: string; mapping_version: string;
  rule_code: string; topic_code: string; theory_slug: string | null;
}
export interface SpeakingGrammarEvidence {
  vocabulary_targets?: Array<{ index: number; word: string; original: string; corrected: string }>;
  source_kind?: 'SPEAKING' | 'WRITING';
  attempt_id: string; exercise_id: string; exercise_title: string; recorded_at: string; mapping_version: string;
  issues: Array<{ issue_id: string; turn_number: number; original: string; corrected: string; category: string;
    explanation: string; mapping_status: 'MATCHED' | 'UNVERIFIED' | 'UNMAPPED'; target: SpeakingGrammarTarget | null }>;
}
export const speakingGrammarTokens = (text: string) => String(text || '').toLowerCase().replace(/[’‘]/g, "'").match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
export function speakingGrammarIssueId(attemptId: string, issue: Pick<SpeakingLearningIssue, 'turn_number' | 'category' | 'original' | 'corrected'>) {
  return createHash('sha256').update(JSON.stringify([attemptId, issue.turn_number, issue.category,
    speakingGrammarTokens(issue.original), speakingGrammarTokens(issue.corrected)])).digest('hex').slice(0, 24);
}
const target = (rule_code: string, topic_code: string, theory_slug: string | null): SpeakingGrammarTarget => ({ rule_code, topic_code, theory_slug, practice_scope: 'TOPIC' });
const pronouns = new Set('i me my mine myself you your yours yourself he him his himself she her hers herself it its itself we us our ours ourselves they them their theirs themselves'.split(' '));
const articles = new Set(['a', 'an', 'the']);
const pastPairs: Record<string, string> = { go: 'went', eat: 'ate', see: 'saw', take: 'took', make: 'made', come: 'came', buy: 'bought', bring: 'brought', teach: 'taught', think: 'thought', get: 'got', give: 'gave', write: 'wrote', speak: 'spoke', leave: 'left', lose: 'lost', find: 'found', meet: 'met', do: 'did', have: 'had', run: 'ran', drink: 'drank', know: 'knew' };

/** Conservative routing of an already grounded correction. Never route from a
 * broad category, model-generated ID, explanation prose, or a guessed title. */
export function resolveSpeakingGrammarTarget(issue: Pick<SpeakingLearningIssue, 'category' | 'original' | 'corrected'>): SpeakingGrammarTarget | null {
  const before = speakingGrammarTokens(issue.original), after = speakingGrammarTokens(issue.corrected);
  if (!before.length || !after.length || before.join(' ') === after.join(' ')) return null;
  let start = 0, endBefore = before.length, endAfter = after.length;
  while (start < endBefore && start < endAfter && before[start] === after[start]) start++;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) { endBefore--; endAfter--; }
  const removed = before.slice(start, endBefore), added = after.slice(start, endAfter);
  const changed = [...removed, ...added], text = after.join(' '), category = issue.category;
  const small = removed.length <= 1 && added.length <= 1;
  const changeStart = after.slice(0, start).join(' ').length + (start ? 1 : 0);
  const changeEnd = changeStart + added.join(' ').length;
  const touches = (pattern: RegExp) => [...text.matchAll(new RegExp(pattern.source, 'g'))].some(m =>
    m.index <= changeStart && m.index + m[0].length >= changeEnd);
  if (['SENTENCE_STRUCTURE', 'WORD_ORDER'].includes(category) && issue.corrected.includes(',') && issue.original.includes(',') &&
    speakingGrammarTokens(issue.corrected.split(',').slice(0, -1).join(',')).join(' ') === speakingGrammarTokens(issue.original.split(',').slice(0, -1).join(',')).join(' ') &&
    /^(am|is|are|was|were|do|does|did|have|has|will|would|can|could|should|shall|isn't|aren't|wasn't|weren't|don't|doesn't|didn't|haven't|hasn't|won't|wouldn't|can't|couldn't|shouldn't) (i|you|he|she|it|we|they)$/.test(speakingGrammarTokens(issue.corrected.split(',').at(-1) || '').join(' ')))
    return target('TAG_QUESTION', 'TAG_QUESTIONS_BASIC', 'tag-questions');
  if (category === 'ARTICLE' && small && changed.length && changed.every(w => articles.has(w)))
    return target('ARTICLES', 'ARTICLES_A_AN_THE', 'articles-a-an-the-zero-article');
  if (category === 'PRONOUN' && small && removed.length === 1 && added.length === 1 && changed.every(w => pronouns.has(w)))
    return target('PRONOUN_CASE_POSSESSION', 'PRONOUNS_AND_POSSESSIVES', 'pronouns-personal-possessive-reflexive');
  if (category === 'SUBJECT_VERB_AGREEMENT' && small && removed.length === 1 && added.length === 1) {
    const be = new Set(['am', 'is', 'are', 'was', 'were']), have = new Set(['has', 'have']), doForms = new Set(['do', 'does']);
    const agreementPair = changed.every(w => be.has(w)) || changed.every(w => have.has(w)) || changed.every(w => doForms.has(w)) ||
      added[0] === `${removed[0]}s` || removed[0] === `${added[0]}s` || added[0] === `${removed[0]}es` || removed[0] === `${added[0]}es` ||
      added[0] === removed[0].replace(/y$/, 'ies') || removed[0] === added[0].replace(/y$/, 'ies');
    // A tense change (is -> was) is not subject-number agreement.
    const changesTime = (['was', 'were'].includes(removed[0])) !== (['was', 'were'].includes(added[0]));
    if (!agreementPair || changesTime) return null;
    return /\b(either|neither|number of|each of)\b/.test(after.slice(Math.max(0, start - 8), start).join(' '))
      ? target('AGREEMENT_EXTENDED', 'AGREEMENT_SUBJECT_VERB_ADVANCED', 'subject-verb-agreement-advanced')
      : target('AGREEMENT_BASIC', 'AGREEMENT_SUBJECT_VERB_BASIC', 'subject-verb-agreement-basic');
  }
  if (category === 'PLURAL_SINGULAR' && small && removed.length === 1 && added.length === 1 &&
    (added[0] === `${removed[0]}s` || removed[0] === `${added[0]}s` || added[0] === removed[0].replace(/y$/, 'ies') ||
      ['children', 'people', 'men', 'women', 'information', 'advice', 'furniture'].includes(added[0])))
    return target('NOUN_NUMBER_COUNTABILITY', 'NOUNS_COUNTABLE_UNCOUNTABLE_BASIC', 'countable-and-uncountable-nouns');
  if (category === 'PREPOSITION' && small && changed.length && changed.every(w => ['in', 'on', 'at', 'for', 'to', 'of', 'with', 'about', 'between', 'by', 'from'].includes(w))) {
    if (touches(/\b(interested in|good at|afraid of|responsible for|proud of|similar to|different from|familiar with)\b/))
      return target('ADJECTIVE_PREPOSITION', 'DEPENDENT_PREPOSITIONS_ADJ', null);
    if (touches(/\b(depend on|depends on|listen to|listening to|belong to|belongs to|apologize for|apologise for|wait for|waiting for)\b/))
      return target('VERB_PREPOSITION', 'DEPENDENT_PREPOSITIONS_VERB', null);
    if (touches(/\b(reason for|solution to|demand for|difference between)\b/))
      return target('NOUN_PREPOSITION', 'DEPENDENT_PREPOSITIONS_NOUN', null);
    if (touches(/\b(in advance|in charge of|on purpose|by accident|at risk)\b/))
      return target('FIXED_PREPOSITIONAL_PHRASE', 'FIXED_PREPOSITIONAL_PHRASES', 'prepositional-phrases-in-business-toeic');
    if (added.length === 1 && ['in', 'on', 'at'].includes(added[0]) &&
      touches(/\b(in (the (morning|afternoon|evening)|january|february|march|april|may|june|july|august|september|october|november|december|[12][0-9]{3}|the (room|classroom|office|kitchen))|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday|the (table|wall|desk))|at ([0-9]+|noon|night|midnight|home|school))\b/))
      return target('TIME_PLACE_PREPOSITION', 'PREPOSITIONS_PLACE_TIME_BASIC', 'prepositions-of-time-and-place');
  }
  if (['VERB_FORM', 'TENSE'].includes(category)) {
    const participle = '(?:[a-z]+(?:ed|en)|been|gone|done|seen|taken|made|written|spoken|given|known|read|bought|brought|taught|thought|lost|left|found|met|run|cut|put|got)';
    if (touches(/\bwill have been [a-z]+ing\b/)) return target('FUTURE_PERFECT_CONTINUOUS', 'TENSES_FUTURE_PERFECT_CONTINUOUS', null);
    if (touches(new RegExp(`\\bwill have ${participle}\\b`))) return target('FUTURE_PERFECT', 'TENSES_FUTURE_PERFECT', 'future-perfect-tense');
    if (touches(/\bwill be [a-z]+ing\b/)) return target('FUTURE_CONTINUOUS', 'TENSES_FUTURE_CONTINUOUS', 'future-continuous-tense');
    if (touches(/\b(have|has) been [a-z]+ing\b/))
      return target('PRESENT_PERFECT_CONTINUOUS', 'TENSES_PRESENT_PERFECT_CONTINUOUS', 'present-perfect-continuous');
    if (touches(/\bhad been [a-z]+ing\b/)) return target('PAST_PERFECT_CONTINUOUS', 'TENSES_PAST_PERFECT_CONTINUOUS', 'past-perfect-continuous');
    if (touches(/\b(am|is|are) [a-z]+ing\b/))
      return target('PRESENT_CONTINUOUS', 'TENSES_PRESENT_CONTINUOUS', 'present-continuous-tense');
    if (touches(/\b(was|were) [a-z]+ing\b/)) return target('PAST_CONTINUOUS', 'TENSES_PAST_CONTINUOUS', 'past-continuous-tense');
    if (touches(new RegExp(`\\b(have|has) (not )?${participle}\\b`)) && !/\b(will|would|could|should|must|might|may) have\b/.test(text))
      return target('PRESENT_PERFECT', 'TENSES_PRESENT_PERFECT', 'present-perfect-tense');
    if (touches(new RegExp(`\\bhad (not )?${participle}\\b`)))
      return target('PAST_PERFECT', 'TENSES_PAST_PERFECT', 'past-perfect-tense');
    if (small && removed.length === 1 && added.length === 1 && (pastPairs[removed[0]] === added[0] ||
      added[0] === `${removed[0]}ed` || (removed[0].endsWith('e') && added[0] === `${removed[0]}d`) ||
      (removed[0].endsWith('y') && added[0] === removed[0].replace(/y$/, 'ied'))))
      return target('PAST_SIMPLE', 'TENSES_PAST_SIMPLE', 'past-simple-tense');
    if (touches(/\b(can|could|may|might) (not )?[a-z]+\b/) && small)
      return target('MODAL_BASIC_FORMS', 'MODALS_ABILITY_PERMISSION_BASIC', 'modal-verbs-can-could-may-might');
    if (touches(/\b(should|must) (not )?[a-z]+\b/) && small)
      return target('MODAL_ADVICE_OBLIGATION', 'MODALS_ADVICE_OBLIGATION', 'modal-verbs-must-have-to-should');
    if (touches(/\bwill (not )?[a-z]+\b/) && small)
      return target('FUTURE_SIMPLE_FORM', 'FUTURE_WILL_GOING_TO', 'future-simple-and-be-going-to');
    if (touches(/\b(enjoy|enjoys|avoid|avoids|finish|finishes|mind) [a-z]+ing\b/) || touches(/\b(want|wants|decide|decided|hope|hopes|promise|promised) to [a-z]+\b/))
      return target('GERUND_INFINITIVE_BASIC', 'GERUND_INFINITIVE_BASIC', 'gerunds-and-infinitives');
  }
  const frequency = new Set(['always', 'often', 'never', 'usually', 'sometimes', 'already']);
  if (category === 'WORD_ORDER' && before.filter(w => frequency.has(w)).length === 1 &&
    before.filter(w => frequency.has(w)).join(' ') === after.filter(w => frequency.has(w)).join(' ') &&
    before.filter(w => !frequency.has(w)).join(' ') === after.filter(w => !frequency.has(w)).join(' '))
    return target('ADVERB_POSITION', 'ADVERBS_MANNER_FREQUENCY_DEGREE_BASIC', 'adverbs-manner-frequency-degree');
  return null;
}
