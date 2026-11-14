import {
  writingGrammarEvidence,
  writingCorrections,
  writingVocabularyPhrase,
} from './writing-remediation.util';
const submission = (
  errors: any[],
  content = 'He go to school. I bought a apple. I recieve a letter.',
) => ({
  _id: 'a'.repeat(24),
  exercise_id: 'b'.repeat(24),
  content,
  submitted_at: '2026-11-14T01:02:03.000Z',
  writing_source: { title: 'My writing' },
  ai_evaluation: { grammar_errors: errors },
});
const grammar = (original: string, corrected: string, rule_code?: string) => ({
  category: 'GRAMMAR',
  original,
  corrected,
  rule_code,
  explanation: 'Correction',
});
describe('Writing corrections use saved literal evidence and conservative curriculum mapping', () => {
  it.each([
    [
      'He go to school',
      'He goes to school',
      'SUBJECT_VERB_AGREEMENT',
      'AGREEMENT_SUBJECT_VERB_BASIC',
    ],
    ['a apple', 'an apple', 'ARTICLE', 'ARTICLES_A_AN_THE'],
    [
      'I go yesterday',
      'I went yesterday',
      'TENSES_PAST_SIMPLE',
      'TENSES_PAST_SIMPLE',
    ],
    [
      'He go to school',
      'He goes to school',
      undefined,
      'AGREEMENT_SUBJECT_VERB_BASIC',
    ],
    [
      'I have go',
      'I have gone',
      'TENSES_PRESENT_PERFECT',
      'TENSES_PRESENT_PERFECT',
    ],
  ])(
    'maps %s → %s from the correction, not supplied IDs',
    (original, corrected, rule, code) => {
      const source = writingGrammarEvidence(
        submission(
          [{ ...grammar(original, corrected, rule), topic_code: 'FORGED' }],
          original,
        ),
      );
      expect(source).toMatchObject({
        source_kind: 'WRITING',
        recorded_at: '2026-11-14T01:02:03.000Z',
      });
      expect(source.issues[0]).toMatchObject({
        mapping_status: 'MATCHED',
        target: { topic_code: code },
      });
    },
  );
  it('refuses a quote absent from the learner text', () => {
    const source = writingGrammarEvidence(
      submission([grammar('Invented a apple', 'Invented an apple', 'ARTICLE')]),
    );
    expect(source.issues[0]).toMatchObject({
      mapping_status: 'UNVERIFIED',
      target: null,
    });
  });
  it('does not infer a grammar lesson from style or an unrelated model rule label', () => {
    const source = writingGrammarEvidence(
      submission([
        { ...grammar('He go', 'He goes', 'ARTICLE') },
        { category: 'STYLE', original: 'He go', corrected: 'He travels' },
      ]),
    );
    expect(source.issues).toHaveLength(1);
    expect(source.issues[0].target).toBeNull();
  });
  it('leaves a broad rewritten sentence unmapped', () => {
    const source = writingGrammarEvidence(
      submission([
        grammar('He go to school', 'This person travelled to the university'),
      ]),
    );
    expect(source.issues[0].mapping_status).toBe('UNMAPPED');
  });
  it.each([
    ['recieve', 'receive', undefined, 'receive'],
    ['I recieve a letter.', 'I receive a letter.', undefined, 'receive'],
    ['make homework', 'do homework', 'do homework', 'do homework'],
  ])(
    'selects a corrected dictionary learning phrase for %s',
    (original, corrected, target_phrase, word) => {
      const row = writingCorrections(
        {
          grammar_errors: [
            { category: 'SPELLING', original, corrected, target_phrase },
          ],
        },
        original,
      )[0];
      expect(writingVocabularyPhrase(row)).toBe(word);
    },
  );
  it('rejects invented vocabulary evidence and empty/deletion-only corrections', () => {
    expect(
      writingVocabularyPhrase({
        grounded: false,
        category: 'SPELLING',
        corrected: 'receive',
        target_phrase: 'receive',
      }),
    ).toBeNull();
    expect(
      writingVocabularyPhrase({
        grounded: true,
        category: 'VOCABULARY',
        original: 'very good',
        corrected: 'good',
      }),
    ).toBeNull();
  });
  it('ignores a target_phrase that is absent from the correction', () => {
    expect(
      writingVocabularyPhrase({
        grounded: true,
        category: 'SPELLING',
        original: 'recieve',
        corrected: 'receive',
        target_phrase: 'invented',
      }),
    ).toBe('receive');
  });
  it.each([
    [
      'She is smiling and explain the lesson.',
      'explain',
      'explaining',
      'PARALLEL_STRUCTURE',
    ],
    ['They wants to answer.', 'wants', 'want', 'AGREEMENT_SUBJECT_VERB_BASIC'],
    [
      'Some students is sitting at their desks.',
      'students is sitting',
      'students are sitting',
      'AGREEMENT_SUBJECT_VERB_BASIC',
    ],
    [
      'The teacher encourage everyone.',
      'encourage',
      'encourages',
      'AGREEMENT_SUBJECT_VERB_BASIC',
    ],
    [
      'I have two apple.',
      'apple',
      'apples',
      'NOUNS_COUNTABLE_UNCOUNTABLE_BASIC',
    ],
  ])(
    'uses sentence context for legacy one-word correction in %s',
    (content, original, corrected, topic) => {
      expect(
        writingGrammarEvidence(
          submission([grammar(original, corrected)], content),
        ).issues[0].target?.topic_code,
      ).toBe(topic);
    },
  );
  it('does not infer a noun or verb rule for an isolated ambiguous -s correction', () => {
    expect(
      writingGrammarEvidence(submission([grammar('wants', 'want')], 'wants'))
        .issues[0].target,
    ).toBeNull();
  });
  it('does not route repeated quotes with conflicting noun and verb contexts', () => {
    expect(
      writingGrammarEvidence(
        submission([grammar('work', 'works')], 'He work. I have two work.'),
      ).issues[0].target,
    ).toBeNull();
  });
});
