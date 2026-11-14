import { validatedWritingResult } from './writing-grading.util';
import { feedbackTask, feedbackOutput } from './writing-feedback.test-fixtures';

describe('Writing evidence metadata does not discard an otherwise valid grade', () => {
  it('retains three literal quotes, removes invented quotes and preserves every score and correction', () => {
    const raw = feedbackOutput();
    raw.criteria_feedback.grammatical_accuracy.evidence = [
      'The teacher explain',
      'Students is sitting',
      'They wants',
      'The room',
      'Books',
    ];
    raw.criteria_feedback.coherence.evidence = [
      'The essay transitions smoothly between all its ideas.',
    ];
    const saved = validatedWritingResult(raw, feedbackTask);
    expect(saved.overall_score).toBe(60);
    expect(saved.criteria_scores).toEqual(raw.criteria_scores);
    expect(saved.grammar_errors[0]).toMatchObject(raw.grammar_errors[0]);
    expect(saved.criteria_feedback.grammatical_accuracy.evidence).toHaveLength(
      3,
    );
    expect(saved.criteria_feedback.coherence.evidence).toEqual([]);
    expect(saved.feedback_metadata_status).toBe('SANITIZED');
    expect(saved.feedback_metadata_issues).toEqual([
      'grammatical_accuracy:EXCESS_EVIDENCE',
      'coherence:UNVERIFIED_EVIDENCE',
    ]);
    expect(raw.criteria_feedback.grammatical_accuracy.evidence).toHaveLength(5);
  });
  it('is idempotent across AI validation, Practice validation and cached replay', () => {
    const raw = feedbackOutput();
    raw.criteria_feedback.coherence.evidence = ['Invented evidence'];
    const saved = validatedWritingResult(raw, feedbackTask);
    expect(validatedWritingResult(saved, feedbackTask)).toEqual(saved);
  });
  it('drops malformed optional quotes rather than treating them as evidence', () => {
    const raw = feedbackOutput();
    raw.criteria_feedback.coherence.evidence = [null, 7, '', 'The room'];
    expect(
      validatedWritingResult(raw, feedbackTask).criteria_feedback.coherence
        .evidence,
    ).toEqual(['The room']);
  });
  it('keeps an already valid response unchanged and without a warning', () => {
    expect(
      validatedWritingResult(feedbackOutput(), feedbackTask)
        .feedback_metadata_status,
    ).toBe('VALID');
  });
  it.each([NaN, Infinity, -1, 101, '60', null])(
    'still rejects invalid criterion score %s',
    (value) => {
      const raw = feedbackOutput();
      raw.criteria_scores.grammatical_accuracy = value as any;
      expect(() => validatedWritingResult(raw, feedbackTask)).toThrow();
    },
  );
  it('still rejects an invented grammar correction source', () => {
    const raw = feedbackOutput();
    raw.grammar_errors[0].original = 'A sentence absent from the submission';
    expect(() => validatedWritingResult(raw, feedbackTask)).toThrow();
  });
  it('still rejects missing criterion feedback or malformed evidence structure', () => {
    for (const detail of [
      undefined,
      { comment: '', evidence: [] },
      { comment: 'Review', evidence: 'not an array' },
    ]) {
      const raw = feedbackOutput();
      raw.criteria_feedback.coherence = detail as any;
      expect(() => validatedWritingResult(raw, feedbackTask)).toThrow();
    }
  });
  it('does not credit invalid learning observations as successful SRS application', () => {
    const task = {
      ...feedbackTask,
      learning_targets: [
        {
          key: 'GRAMMAR:ARTICLE',
          kind: 'GRAMMAR' as const,
          label: 'Mạo từ',
          label_en: 'Articles',
        },
      ],
    };
    const raw: any = feedbackOutput(task);
    raw.learning_observations = [
      {
        key: 'GRAMMAR:ARTICLE',
        outcome: 'APPLIED',
        evidence: ['Invented application'],
        explanation: 'Unsupported',
      },
    ];
    const saved = validatedWritingResult(raw, task);
    expect(saved.learning_metadata_status).toBe('INVALID');
    expect(saved.learning_observations[0].outcome).toBe('NOT_OBSERVED');
  });
});
