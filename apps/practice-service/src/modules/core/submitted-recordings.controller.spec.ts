import { SubmittedRecordingsController } from './submitted-recordings.controller';

describe('Practice recording retention protection', () => {
  const input = { user_id: 'learner', exercise_id: 'exercise', source_id: 'current-request', media_id: 'media' };
  function fixture(patch: any = {}) {
    const controller = new SubmittedRecordingsController({} as any, {} as any, {} as any);
    jest.spyOn(controller as any, 'context').mockResolvedValue({ request: { request_id: input.source_id, status: 'COMPLETED' },
      first: { request_id: 'first-request' }, best: { request_id: 'best-request' }, attempt: {}, ...patch });
    return controller;
  }
  it.each([
    { first: { request_id: input.source_id } }, { best: { request_id: input.source_id } },
    { attempt: { practice_review: { status: 'REQUESTED' } } }, { attempt: { practice_review: { status: 'CLAIMED' } } },
    { request: { status: 'FAILED', support_review: { status: 'REQUESTED' } } },
    { request: { status: 'PROCESSING', started_at: new Date() } },
  ])('protects baseline, best and live grading/review: %#', async patch => {
    expect((await fixture(patch).policy(input)).allow_deletion).toBe(false);
  });
  it('allows an ordinary failed or non-best submission to expire after the media-side 60-day gate', async () => {
    expect((await fixture({ request: { status: 'FAILED' } }).policy(input)).allow_deletion).toBe(true);
  });
  it('does not protect an obsolete best flag after the actual best score changes', async () => {
    expect((await fixture({ attempt: { is_best_attempt: true }, best: { request_id: 'new-best' } }).policy(input)).allow_deletion).toBe(true);
  });
  it('fails closed when the origin cannot establish ownership/reference', async () => {
    const c = fixture(); jest.spyOn(c as any, 'context').mockResolvedValue(null);
    expect((await c.policy(input)).allow_deletion).toBe(false);
  });
});
