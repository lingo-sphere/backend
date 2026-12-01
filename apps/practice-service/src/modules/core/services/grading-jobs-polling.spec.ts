import { gradingJobsRefreshInterval } from '../../../../../../../frontend-web/src/features/practice/lib/grading-jobs-polling';

describe('background grading status polling', () => {
  it('stops idle polling once no jobs need updates', () => {
    expect(gradingJobsRefreshInterval([])).toBe(false);
    expect(gradingJobsRefreshInterval([{ status: 'COMPLETED' }])).toBe(false);
    expect(gradingJobsRefreshInterval([{ status: 'FAILED' }])).toBe(false);
  });
  it('keeps polling active jobs and explicitly requested teacher support', () => {
    for (const row of [{ status: 'PENDING' }, { status: 'PROCESSING' }, { status: 'FAILED', support_status: 'REQUESTED' }, { status: 'FAILED', support_status: 'CLAIMED' }]) expect(gradingJobsRefreshInterval([row])).toBe(5000);
    expect(gradingJobsRefreshInterval([{ status: 'COMPLETED' }, { status: 'PENDING' }])).toBe(5000);
  });
  it('can retry the initial status read without resubmitting a saved job', () => {
    expect(gradingJobsRefreshInterval(undefined)).toBe(5000);
  });
});
