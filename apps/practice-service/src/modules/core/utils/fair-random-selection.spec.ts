import {
  cryptoShuffle,
  loadAttemptStatsByExerciseId,
  loadAttemptStatsByQuestionId,
  selectFairRandom,
  FairRandomAttemptStat,
} from './fair-random-selection';

describe('fair-random-selection', () => {
  it('covers 100% of 100 items across 10 sessions of 10 with zero repeats and zero omissions', () => {
    const pool = Array.from({ length: 100 }, (_, i) => ({ _id: `q_${i}` }));
    const stats = new Map<string, FairRandomAttemptStat>();
    const seen = new Set<string>();

    for (let session = 0; session < 10; session++) {
      const picked = selectFairRandom(pool, 10, (x) => x._id, stats);
      expect(picked).toHaveLength(10);
      for (const item of picked) {
        expect(seen.has(item._id)).toBe(false);
        seen.add(item._id);
        const prev = stats.get(item._id);
        stats.set(item._id, { count: (prev?.count || 0) + 1, lastWrong: false });
      }
    }

    expect(seen.size).toBe(100);
  });

  it('prioritizes previously wrong items within the same attempt tier on subsequent rounds', () => {
    const pool = Array.from({ length: 10 }, (_, i) => ({ _id: `q_${i}` }));
    const stats = new Map<string, FairRandomAttemptStat>(
      pool.map((item, i) => [item._id, { count: 1, lastWrong: i < 3 }]),
    );

    const picked = selectFairRandom(pool, 5, (x) => x._id, stats);
    expect(picked).toHaveLength(5);
    const firstThreeIds = new Set(picked.slice(0, 3).map((x) => x._id));
    expect(firstThreeIds).toEqual(new Set(['q_0', 'q_1', 'q_2']));
  });

  it('returns empty map safely when userId is missing or aggregate is unavailable', async () => {
    expect((await loadAttemptStatsByQuestionId({}, undefined, ['a'])).size).toBe(0);
    expect((await loadAttemptStatsByExerciseId({}, 'u1', ['a'])).size).toBe(0);
  });

  it('matches both ObjectId and string representations when aggregating question attempts', async () => {
    const aggregate = jest.fn().mockResolvedValue([
      { _id: '6ab2784d09c68d0055902287', count: 2, latestCorrect: false },
    ]);
    const stats = await loadAttemptStatsByQuestionId(
      { aggregate },
      'user-1',
      ['6ab2784d09c68d0055902287'],
      'GRAMMAR',
    );
    expect(aggregate).toHaveBeenCalledTimes(1);
    const matchStage = aggregate.mock.calls[0][0][0].$match;
    expect(matchStage.question_id.$in).toHaveLength(2); // string + ObjectId
    expect(stats.get('6ab2784d09c68d0055902287')).toEqual({ count: 2, lastWrong: true });
  });

  it('cryptoShuffle preserves exact multiset of elements', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuffled = cryptoShuffle(items);
    expect(shuffled).toHaveLength(items.length);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
  });
});
