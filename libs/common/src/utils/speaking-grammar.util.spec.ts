// Kiểm thử đơn vị cho tiện ích định tuyến ngữ pháp Speaking dựa trên bằng chứng
import { resolveSpeakingGrammarTarget as resolve, speakingGrammarIssueId } from './speaking-grammar.util';
const manifest: Array<{ slug: string; practice_links: Array<{ topic_code: string }> }> = (() => {
  try {
    return require('../../../../db/repairs/grammar-theory-practice-links.json');
  } catch {
    return [];
  }
})();

describe('Conservative, evidence-based Speaking grammar routing', () => {
  const cases = [
    ['ARTICLE', 'I have car', 'I have a car', 'ARTICLES_A_AN_THE'],
    ['ARTICLE', 'an university', 'a university', 'ARTICLES_A_AN_THE'],
    ['PRONOUN', 'Give it to I', 'Give it to me', 'PRONOUNS_AND_POSSESSIVES'],
    ['SUBJECT_VERB_AGREEMENT', 'He go to school', 'He goes to school', 'AGREEMENT_SUBJECT_VERB_BASIC'],
    ['SUBJECT_VERB_AGREEMENT', 'They is ready', 'They are ready', 'AGREEMENT_SUBJECT_VERB_BASIC'],
    ['SUBJECT_VERB_AGREEMENT', 'The number of students are growing', 'The number of students is growing', 'AGREEMENT_SUBJECT_VERB_ADVANCED'],
    ['PLURAL_SINGULAR', 'two book', 'two books', 'NOUNS_COUNTABLE_UNCOUNTABLE_BASIC'],
    ['PREPOSITION', 'on Monday in the morning at 8', 'on Monday in the morning at 9', null],
    ['PREPOSITION', 'I study in Monday', 'I study on Monday', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    ['PREPOSITION', 'I am interested on science', 'I am interested in science', 'DEPENDENT_PREPOSITIONS_ADJ'],
    ['PREPOSITION', 'I am interested in a class in Monday', 'I am interested in a class on Monday', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    ['PREPOSITION', 'I depend of my teacher', 'I depend on my teacher', 'DEPENDENT_PREPOSITIONS_VERB'],
    ['PREPOSITION', 'the solution for this problem', 'the solution to this problem', 'DEPENDENT_PREPOSITIONS_NOUN'],
    ['PREPOSITION', 'book on advance', 'book in advance', 'FIXED_PREPOSITIONAL_PHRASES'],
    ['TENSE', 'I go there yesterday', 'I went there yesterday', 'TENSES_PAST_SIMPLE'],
    ['TENSE', 'I study yesterday', 'I studied yesterday', 'TENSES_PAST_SIMPLE'],
    ['VERB_FORM', 'I am study now', 'I am studying now', 'TENSES_PRESENT_CONTINUOUS'],
    ['VERB_FORM', 'I was study yesterday', 'I was studying yesterday', 'TENSES_PAST_CONTINUOUS'],
    ['VERB_FORM', 'I have went home', 'I have gone home', 'TENSES_PRESENT_PERFECT'],
    ['VERB_FORM', 'I had went home', 'I had gone home', 'TENSES_PAST_PERFECT'],
    ['VERB_FORM', 'I have been study here', 'I have been studying here', 'TENSES_PRESENT_PERFECT_CONTINUOUS'],
    ['VERB_FORM', 'I had been study here', 'I had been studying here', 'TENSES_PAST_PERFECT_CONTINUOUS'],
    ['VERB_FORM', 'I will be study tomorrow', 'I will be studying tomorrow', 'TENSES_FUTURE_CONTINUOUS'],
    ['VERB_FORM', 'I will have finish it', 'I will have finished it', 'TENSES_FUTURE_PERFECT'],
    ['VERB_FORM', 'I will have been study for years', 'I will have been studying for years', 'TENSES_FUTURE_PERFECT_CONTINUOUS'],
    ['VERB_FORM', 'He can swims', 'He can swim', 'MODALS_ABILITY_PERMISSION_BASIC'],
    ['VERB_FORM', 'You should studies', 'You should study', 'MODALS_ADVICE_OBLIGATION'],
    ['VERB_FORM', 'I will goes', 'I will go', 'FUTURE_WILL_GOING_TO'],
    ['VERB_FORM', 'I enjoy read', 'I enjoy reading', 'GERUND_INFINITIVE_BASIC'],
    ['WORD_ORDER', 'She checks always her email', 'She always checks her email', 'ADVERBS_MANNER_FREQUENCY_DEGREE_BASIC'],
    ['SENTENCE_STRUCTURE', "She is ready, don't she?", "She is ready, isn't she?", 'TAG_QUESTIONS_BASIC'],
  ];
  it.each(cases)('%s: %s -> %s', (category, original, corrected, topic) => {
    const result = resolve({ category, original, corrected });
    expect(result?.topic_code || null).toBe(topic);
    if (result?.theory_slug && manifest.length) expect(manifest.find(t => t.slug === result.theory_slug)?.practice_links.some(l => l.topic_code === result.topic_code)).toBe(true);
  });
  it.each([
    ['SUBJECT_VERB_AGREEMENT', 'He is ready', 'He was ready'],
    ['TENSE', 'I have a car', 'I have two cars'],
    ['VERB_FORM', 'I have car', 'I have a car'],
    ['TENSE', 'I have worked for five year', 'I have worked for five years'],
    ['ARTICLE', 'I like apples', 'I love apples'],
    ['PREPOSITION', 'I am on good terms', 'I am in good terms'],
    ['SENTENCE_STRUCTURE', 'I like it', 'It is something I like'],
    ['WORD_ORDER', 'I often books read', 'I often read books'],
    ['UNKNOWN', 'he go', 'he goes'],
  ])('leaves ambiguous or unrelated changes unmapped', (category, original, corrected) => {
    expect(resolve({ category, original, corrected })).toBeNull();
  });
  it('stable issue IDs normalize punctuation but separate attempts and turns', () => {
    const issue = { turn_number: 2, category: 'ARTICLE', original: 'I have car.', corrected: 'I have a car.' };
    expect(speakingGrammarIssueId('one', issue)).toBe(speakingGrammarIssueId('one', { ...issue, original: 'I have car' }));
    expect(speakingGrammarIssueId('one', issue)).not.toBe(speakingGrammarIssueId('two', issue));
    expect(speakingGrammarIssueId('one', issue)).not.toBe(speakingGrammarIssueId('one', { ...issue, turn_number: 4 }));
  });
});
