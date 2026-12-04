import {
  waitForPracticeGrade,
  PRACTICE_FOREGROUND_GRADING_MS,
  SPEAKING_FOREGROUND_GRADING_MS,
} from '../../../../../../../frontend-web/src/features/practice/lib/wait-for-practice-grade';

describe('one-minute foreground practice grading', () => {
  const pending = { status: 'PENDING', request_id: 'frozen-request' };
  beforeEach(() => jest.useFakeTimers({ now: 0 }));
  afterEach(() => jest.useRealTimers());
  it('returns an already-graded response without another request or delay', async () => {
    const result = { status: 'COMPLETED', _id: 'result', overall_score: 85 };
    const poll = jest.fn();
    expect(await waitForPracticeGrade(result, poll)).toBe(result);
    expect(poll).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
  it('returns the real grade as soon as it arrives within the first minute', async () => {
    const result = { status: 'COMPLETED', _id: 'result', overall_score: 85 };
    const poll = jest.fn(async () =>
      Date.now() >= 30000 ? result : { ...pending, status: 'PROCESSING' },
    );
    let completed = false;
    const waiting = waitForPracticeGrade(pending, poll).then((value) => {
      completed = true;
      return value;
    });
    await jest.advanceTimersByTimeAsync(29999);
    expect(completed).toBe(false);
    await jest.advanceTimersByTimeAsync(1500);
    expect(await waiting).toBe(result);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('continues in background at exactly 60 seconds without inventing a result or resubmitting', async () => {
    const poll = jest.fn(async () => ({ ...pending, status: 'PROCESSING' }));
    let finished = false;
    const waiting = waitForPracticeGrade(pending, poll).then((value) => {
      finished = true;
      return value;
    });
    await jest.advanceTimersByTimeAsync(PRACTICE_FOREGROUND_GRADING_MS - 1);
    expect(finished).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(await waiting).toEqual({ ...pending, status: 'PROCESSING' });
    expect((await waiting).overall_score).toBeUndefined();
    const calls = poll.mock.calls.length;
    await jest.advanceTimersByTimeAsync(10000);
    expect(poll).toHaveBeenCalledTimes(calls);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('leaves the waiting screen at one minute even when a status request hangs', async () => {
    let resolve!: (value: Record<string, unknown>) => void;
    const poll = jest.fn(
      () =>
        new Promise<Record<string, unknown>>((done) => {
          resolve = done;
        }),
    );
    const waiting = waitForPracticeGrade(pending, poll);
    await jest.advanceTimersByTimeAsync(60000);
    expect(await waiting).toBe(pending);
    resolve({ status: 'COMPLETED', overall_score: 90 });
    await jest.advanceTimersByTimeAsync(0);
    expect(await waiting).toBe(pending);
    expect(poll).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('tolerates a transient status error while the saved submission continues to be graded', async () => {
    const result = { status: 'COMPLETED', _id: 'result', overall_score: 85 };
    const poll = jest
      .fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce(result);
    const waiting = waitForPracticeGrade(pending, poll);
    await jest.advanceTimersByTimeAsync(1500);
    expect(await waiting).toBe(result);
    expect(poll).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('surfaces a known grading failure immediately without assigning zero or waiting out the minute', async () => {
    const failure = { ...pending, status: 'FAILED', error: 'Saved for retry' };
    expect(await waitForPracticeGrade(pending, async () => failure)).toBe(
      failure,
    );
    expect(jest.getTimerCount()).toBe(0);
  });
  it('ignores malformed completion data and still accepts an actual zero score', async () => {
    const result = { status: 'COMPLETED', _id: 'graded-result', overall_score: 0 };
    const poll = jest.fn().mockResolvedValueOnce({ status: 'COMPLETED' }).mockResolvedValueOnce(result);
    const waiting = waitForPracticeGrade(pending, poll);
    await jest.advanceTimersByTimeAsync(799); expect(poll).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1); expect(await waiting).toBe(result);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps Speaking polling at three-second intervals across temporary network failures and returns turn progress', async () => {
    const result = { status: 'COMPLETED', attempt: { _id: 'graded', overall_score: 0 } };
    const progress = { ...pending, status: 'PROCESSING', completed_turns: [2], pending_turns: [4] };
    const poll = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(progress).mockResolvedValueOnce(result);
    const onProgress = jest.fn();
    const waiting = waitForPracticeGrade(pending, poll, SPEAKING_FOREGROUND_GRADING_MS, { intervalMs: 3000, onProgress });
    await jest.advanceTimersByTimeAsync(2999); expect(poll).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1); expect(poll).toHaveBeenCalledTimes(2);
    expect(onProgress).toHaveBeenCalledWith(progress);
    await jest.advanceTimersByTimeAsync(3000); expect(await waiting).toBe(result);
    expect(jest.getTimerCount()).toBe(0);
  });
  it('returns saved Speaking at 240 seconds without repeated or overlapping submission requests', async () => {
    const poll = jest.fn(async () => ({ ...pending, status: 'PROCESSING' }));
    const waiting = waitForPracticeGrade(pending, poll, SPEAKING_FOREGROUND_GRADING_MS, { intervalMs: 3000 });
    let done = false; waiting.then(() => { done = true; });
    await jest.advanceTimersByTimeAsync(239999); expect(done).toBe(false);
    await jest.advanceTimersByTimeAsync(1); expect(await waiting).toEqual({ ...pending, status: 'PROCESSING' });
    expect(poll).toHaveBeenCalledTimes(80); expect(jest.getTimerCount()).toBe(0);
  });

});
