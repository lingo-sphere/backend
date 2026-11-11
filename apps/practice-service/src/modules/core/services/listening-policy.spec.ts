import {
  assertListeningTime,
  listeningPolicy,
  listeningPolicyView,
} from './listening-policy';

describe('Listening session policies', () => {
  it('uses each exercise budget, preserves zero replays, and scales practice presets', () => {
    const rows = [
      {
        settings: {
          time_per_question: 20,
          allow_replay: false,
          replay_limit: 0,
        },
      },
      { settings: { time_per_question: 40 } },
    ];
    expect(listeningPolicy(rows, 1).total_seconds).toBe(60);
    expect(listeningPolicy(rows, 1, 'quick').total_seconds).toBe(45);
    expect(listeningPolicy(rows, 3, 'intensive').total_seconds).toBe(270);
    expect(listeningPolicy(rows, 1).groups[0]).toMatchObject({
      allow_replay: false,
      replay_limit: 0,
    });
    expect(listeningPolicy([{}], 2).groups[0].allow_replay).toBe(false);
  });
  it('allocates an exact custom budget and rejects impossible allocations', () => {
    expect(listeningPolicy([{}, {}, {}], 1, 'standard', 10).total_seconds).toBe(
      10,
    );
    expect(
      listeningPolicy(
        [{ settings: { time_per_question: 1000 } }, {}, {}],
        1,
        'standard',
        3,
      ).total_seconds,
    ).toBe(3);
    expect(() => listeningPolicy([{}, {}], 1, 'standard', 1)).toThrow();
  });
  it('does not reveal dialogue or transcript before the first completed listen', () => {
    const policy = listeningPolicy(
      [
        {
          segments: [
            { start_time: 0, end_time: 2, text: 'Answer-bearing transcript' },
          ],
        },
      ],
      3,
    );
    const response = () => ({
      conversations: [{ transcript: 'Secret' }],
      settings: {},
      status: 'IN_PROGRESS',
    });
    expect(
      listeningPolicyView(response(), policy).conversations[0],
    ).toMatchObject({ segments: [], has_listened: false });
    expect(
      listeningPolicyView(response(), policy).conversations[0].transcript,
    ).toBeUndefined();
    expect(
      listeningPolicyView(response(), policy, {
        0: { starts: 1, completed: true },
      }).conversations[0].segments,
    ).toHaveLength(1);
    const replay = listeningPolicyView(response(), policy, {
      0: { starts: 2, completed: false },
    }).conversations[0];
    expect(replay.has_listened).toBe(true);
    expect(replay.playback_completed).toBe(false);
  });
  it('rejects changes to timed-out answers while allowing finalization of saved answers', () => {
    const session = {
      metadata: {
        listening_policy: { groups: [{ time_limit_seconds: 10 }] },
        listening_draft: { group_elapsed: { 0: 10 }, answers: { '0_1': 'A' } },
      },
    };
    expect(() => assertListeningTime(session, { '0_1': 'A' })).not.toThrow();
    expect(() => assertListeningTime(session, { '0_1': 'B' })).toThrow();
  });
});
