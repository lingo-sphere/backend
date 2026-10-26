import { validateWritingObservations } from './writing-learning.util';
import { calculateSrsReview } from './srs-scheduling.util';
const targets = [
  {
    key: 'GRAMMAR:SUBJECT_VERB_AGREEMENT',
    kind: 'GRAMMAR' as const,
    label: 'Hòa hợp',
    label_en: 'Agreement',
  },
];
const observation = {
  key: targets[0].key,
  outcome: 'APPLIED',
  evidence: ['She goes'],
  explanation: 'Dùng đúng.',
};
describe('Writing learning evidence contract', () => {
  it('accepts grounded evidence and unknown/NOT_OBSERVED without manufacturing success', () => {
    expect(
      validateWritingObservations([observation], targets, 'She goes to work.'),
    ).toHaveLength(1);
    expect(
      validateWritingObservations(undefined, targets, 'Unrelated.'),
    ).toEqual([]);
    expect(
      validateWritingObservations(
        [{ ...observation, outcome: 'NOT_OBSERVED', evidence: [] }],
        targets,
        'Unrelated.',
      )[0].outcome,
    ).toBe('NOT_OBSERVED');
  });
  it.each([
    { key: 'FORGED' },
    { evidence: ['Invented quote'] },
    { evidence: [] },
    { outcome: 'MASTERED' },
    { explanation: '' },
  ])('rejects unsupported learning evidence %j', (patch) => {
    expect(() =>
      validateWritingObservations(
        [{ ...observation, ...patch }],
        targets,
        'She goes to work.',
      ),
    ).toThrow();
  });
  it('rejects duplicate keys', () => {
    expect(() =>
      validateWritingObservations(
        [observation, observation],
        targets,
        'She goes to work.',
      ),
    ).toThrow();
  });
});
describe('Shared SM-2 transition', () => {
  const initial = {
    interval_days: 1,
    repetitions: 0,
    ease_factor: 2.5,
    lapses: 0,
    total_reviews: 0,
    correct_reviews: 0,
  };
  it.each([0, 1, 2])('grade %s relearns tomorrow', (grade) => {
    const next = calculateSrsReview(initial, grade, new Date(0));
    expect(next.interval_days).toBe(1);
    expect(next.repetitions).toBe(0);
    expect(next.lapses).toBe(1);
    expect(next.due_at.getTime()).toBe(86400000);
  });
  it.each([3, 4, 5])(
    'grade %s keeps 1/6 day learning steps and grows later intervals',
    (grade) => {
      const one = calculateSrsReview(initial, grade);
      const two = calculateSrsReview(one, grade);
      const three = calculateSrsReview(two, grade);
      expect(one.interval_days).toBe(1);
      expect(two.interval_days).toBe(6);
      expect(three.interval_days).toBeGreaterThan(6);
    },
  );
  it.each([-1, 6, 2.5, NaN])('rejects unsupported grade %s', (grade) => {
    expect(() => calculateSrsReview(initial, grade)).toThrow();
  });
});
