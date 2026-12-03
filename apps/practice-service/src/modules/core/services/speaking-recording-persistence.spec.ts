import { ServiceUnavailableException } from '@nestjs/common';
import { SpeakingPracticeService } from './speaking-practice.service';

describe('Speaking archives before AI and retries from the original file', () => {
  const data = Buffer.alloc(400, 1).toString('base64');
  function fixture(storageDown = false, gradingDown = false) {
    const request: any = { _id: 'request-db', user_id: 'learner', exercise_id: 'exercise', request_id: 'request-0001',
      input: { exercise_id: 'exercise', request_id: 'request-0001', audio_data: data, mime_type: 'audio/webm' }, exercise_snapshot: { exercise_type: 'OPINION_RESPONSE' }, status: 'FAILED' };
    const ref = { media_id: 'media', storage_key: 'users/learner/speaking/recordings/exercise/request/turn_0.webm', mime_type: 'audio/webm', turn_number: 0 };
    const mutate = async (_filter: any, change: any) => { Object.assign(request, change.$set); for (const field of Object.keys(change.$unset || {})) delete request[field]; return { modifiedCount: 1 }; };
    const requests = { findOne: async () => request, findOneAndUpdate: async () => { request.status = 'PROCESSING'; return request; },
      exists: async () => true, updateOne: jest.fn(mutate), collection: { updateOne: jest.fn(mutate) } };
    const attempts = { findOne: () => ({ then: (resolve: any) => resolve(null), select: () => ({ lean: async () => null }) }) };
    const discovery = { callService: jest.fn(async (_target, path) => {
      if (path.endsWith('/store')) { if (storageDown) return null; return ref; }
      if (path.endsWith('/read')) return { data, mime_type: 'audio/webm' };
      if (path.endsWith('/compact')) return { compacted: true };
      throw Error('Unexpected provider call');
    }) };
    const service: any = Object.create(SpeakingPracticeService.prototype);
    service.gradingRequests = requests; service.speakingAttemptModel = attempts; service.discoveryClientService = discovery;
    service.logger = { warn: jest.fn() };
    const grade = jest.spyOn(service, 'gradeSpeakingAttempt').mockImplementation(async () => {
      if (gradingDown) throw Error('Provider unavailable');
      return { attempt: { _id: 'attempt' } };
    });
    return { service, request, grade, discovery, setGradingAvailable: () => { gradingDown = false; } };
  }
  it('does not call AI or discard original bytes if archival upload fails', async () => {
    const f = fixture(true);
    await expect(f.service.submitSpeakingAttempt('learner', { ...f.request.input }, undefined, true)).rejects.toThrow('Chưa lưu được');
    expect(f.grade).not.toHaveBeenCalled(); expect(f.request.input.audio_data).toBe(data); expect(f.request.status).toBe('PENDING');
  });
  it('retains only file references after upload even if AI fails', async () => {
    const f = fixture(false, true);
    await expect(f.service.submitSpeakingAttempt('learner', { ...f.request.input }, undefined, true)).rejects.toThrow();
    expect(f.request.recordings).toHaveLength(1); expect(f.request.input.audio_data).toBeUndefined(); expect(f.request.status).toBe('PENDING');
    expect(f.grade.mock.calls[0][1]).toEqual(expect.objectContaining({ audio_data: data }));
  });
  it('reuses the same archived file on a later successful retry and removes temporary job input', async () => {
    const f = fixture(false, true);
    await expect(f.service.submitSpeakingAttempt('learner', { ...f.request.input }, undefined, true)).rejects.toThrow();
    f.setGradingAvailable(); await f.service.submitSpeakingAttempt('learner', { ...f.request.input }, undefined, true);
    expect(f.discovery.callService.mock.calls.filter(call => call[1].endsWith('/store'))).toHaveLength(1);
    expect(f.discovery.callService.mock.calls.filter(call => call[1].endsWith('/read'))).toHaveLength(2);
    expect(f.request.status).toBe('COMPLETED'); expect(f.request.input).toBeUndefined(); expect(f.request.recordings).toHaveLength(1);
  });
  it.each([1, 3])('keeps structural retry executable until the final background attempt (%s)', async attempt => {
    const f = fixture(); f.request.grading_attempts = attempt;
    f.grade.mockRejectedValue(new ServiceUnavailableException({ error_code: 'SPEAKING_LANGUAGE_EVIDENCE_INVALID', speaking_progress: { completed_turns: [2], pending_turns: [4] } }));
    await expect(f.service.submitSpeakingAttempt('learner', { ...f.request.input }, undefined, true)).rejects.toThrow();
    expect(f.request.recordings).toHaveLength(1);
    expect(f.request.completed_turns).toEqual([2]); expect(f.request.pending_turns).toEqual([4]);
    if (attempt === 1) {
      expect(f.request.status).toBe('PENDING'); expect(f.request.next_grading_at).toBeInstanceOf(Date);
      expect(f.request.support_review).toBeUndefined();
    } else {
      expect(f.request.status).toBe('FAILED'); expect(f.request.support_review.status).toBe('REQUESTED');
      expect(f.request.next_grading_at).toBeUndefined();
    }
  });

});
