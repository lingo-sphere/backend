import { AssessmentProgressService } from './assessment-progress.service';

describe('course mistake delivery retry', () => {
  it('keeps a failed delivery pending and marks only the acknowledged event complete', async () => {
    const pending = [{ _id: 'first', mistake_sync: { status: 'PENDING', event_id: 'course-test:one' } }, { _id: 'second', mistake_sync: { status: 'PENDING', event_id: 'course-test:two' } }];
    const sessionModel: any = { find: () => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => pending }) }) }) }), updateOne: jest.fn().mockResolvedValue({}) };
    const discovery: any = { callService: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ accepted: true, event_id: 'course-test:two' }) };
    const service: any = Object.create(AssessmentProgressService.prototype);
    Object.assign(service, { sessionModel, discoveryClientService: discovery });
    await service.syncPendingCourseMistakes();
    expect(sessionModel.updateOne).toHaveBeenCalledTimes(1);
    expect(sessionModel.updateOne).toHaveBeenCalledWith(expect.objectContaining({ _id: 'second', 'mistake_sync.event_id': 'course-test:two' }), expect.anything());
  });
});
