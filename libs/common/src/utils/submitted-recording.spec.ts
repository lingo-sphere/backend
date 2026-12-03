import { archiveSubmittedInput, hydrateSubmittedInput, compactSpeakingInput, RECORDING_RETENTION_DAYS } from './submitted-recording.util';

describe('One durable submitted-audio reference', () => {
  const data = Buffer.alloc(400, 1).toString('base64');
  const ref = { media_id: 'file', storage_key: 'users/u/speaking/recordings/e/r/turn.webm', mime_type: 'audio/webm', turn_number: 0 };
  it('archives raw data without mutating the original before durable storage succeeds', async () => {
    const input = { audio_data: data, request_id: 'request' }, discovery = { callService: jest.fn(async () => ref) };
    const archived = await archiveSubmittedInput(discovery, 'PRACTICE', 'u', 'e', 'request-1', input);
    expect(input.audio_data).toBe(data); expect(archived.input.audio_data).toBeUndefined(); expect(archived.input.audio_url).toBe(ref.storage_key);
    expect(archived.refs).toEqual([ref]); expect(RECORDING_RETENTION_DAYS).toBe(60);
  });
  it('keeps the original payload untouched when storage is unavailable', async () => {
    const input = { audio_data: data }, discovery = { callService: jest.fn(async () => null) };
    await expect(archiveSubmittedInput(discovery, 'PRACTICE', 'u', 'e', 'request-1', input)).rejects.toThrow(); expect(input.audio_data).toBe(data);
  });
  it('stores each submitted dialogue turn once and never stores a bot turn without learner audio', async () => {
    const discovery = { callService: jest.fn(async (_s, _p, options) => ({ ...ref, turn_number: options.body.turn_number })) };
    const input = { audio_url: `data:audio/webm;base64,${data}`, dialogue_turns_results: [{ turn_number: 1, speaker: 'AI', audio_data: data, audio_url: `data:audio/webm;base64,${data}` }, { turn_number: 2, audio_data: data }, { turn_number: 4, audio_data: data }] };
    const archived = await archiveSubmittedInput(discovery, 'PRACTICE', 'u', 'e', 'request-1', input);
    expect(discovery.callService).toHaveBeenCalledTimes(2); expect(archived.refs.map(row => row.turn_number)).toEqual([2, 4]);
    expect(JSON.stringify(archived.input)).not.toContain(data);
  });
  it('hydrates bytes only for an active grading call, not into the stored reference', async () => {
    const input = { audio_url: ref.storage_key }, discovery = { callService: jest.fn(async () => ({ data, mime_type: 'audio/webm' })) };
    const hydrated = await hydrateSubmittedInput(discovery, 'u', input, [ref]); expect(hydrated.audio_data).toBe(data); expect((input as any).audio_data).toBeUndefined();
  });
  it('does not proceed to grading if the archived audio has expired', async () => {
    await expect(hydrateSubmittedInput({ callService: async () => null }, 'u', {}, [ref])).rejects.toThrow('Không còn bản thu');
  });
  it('compacts single and per-turn audio while preserving identity for retries', () => {
    const input = { audio_data: data, dialogue_turns_audio: [{ turn_number: 2, audio_data: `data:audio/webm;base64,${data}` }], task_prompt: 'Speak.' };
    const compact = compactSpeakingInput(input);
    expect(JSON.stringify(compact)).not.toContain(data); expect(compact.audio_sha256).toHaveLength(64);
    expect(compact.dialogue_turns_audio[0].audio_sha256).toBe(compact.audio_sha256);
    expect(compactSpeakingInput(compact)).toEqual(compact); expect(input.audio_data).toBe(data);
  });
});
