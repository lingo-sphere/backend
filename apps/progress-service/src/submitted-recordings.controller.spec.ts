import { CourseSubmittedRecordingsController } from './submitted-recordings.controller';

describe('Course Speaking recording retention', () => {
  const input = { source_id: 'current' };
  function fixture(patch: any = {}) {
    const controller = new CourseSubmittedRecordingsController({} as any, {} as any);
    jest.spyOn(controller as any, 'context').mockResolvedValue({ row: { status: 'GRADED' }, first: { _id: 'first' }, best: { _id: 'best' }, ...patch });
    return controller;
  }
  it.each([
    { first: { _id: 'current' } }, { best: { _id: 'current' } },
    { row: { status: 'WAITING_TEACHER' } }, { row: { status: 'TEACHER_GRADING' } },
    { row: { status: 'REVIEW_REQUIRED' } }, { row: { status: 'PROCESSING', grading_started_at: new Date() } },
  ])('keeps baseline, best and active grading/review: %#', async patch => {
    expect((await fixture(patch).policy(input)).allow_deletion).toBe(false);
  });
  it('permits ordinary failed audio to expire after the media-side deadline', async () => {
    expect((await fixture({ row: { status: 'GRADING_FAILED' } }).policy(input)).allow_deletion).toBe(true);
  });
  it('retains audio when ownership cannot be established', async () => {
    const controller = fixture(); jest.spyOn(controller as any, 'context').mockResolvedValue(null);
    expect((await controller.policy(input)).allow_deletion).toBe(false);
  });
});
