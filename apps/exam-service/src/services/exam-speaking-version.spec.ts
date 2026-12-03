import { ExamAttemptService } from './exam-attempt.service';
import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION } from '@libs/common/src/utils/speaking-calibration.util';

describe('Exam Speaking uses the only active grader', () => {
  it('sends current grading metadata with the original prompt and audio', async () => {
    const service: any = Object.create(ExamAttemptService.prototype);
    service.discoveryClientService = { callService: jest.fn(async () => ({ status: 'COMPLETED', output_data: { overall_score: 75, transcript: 'My answer.' } })) };
    const audio = Buffer.alloc(300).toString('base64');
    await service.evaluateSpeakingAnswer(audio, 'Describe your job.', 'learner', 'request-0001');
    expect(service.discoveryClientService.callService.mock.calls[0][2].body.input_data).toMatchObject({
      grading_version: SPEAKING_CALIBRATED_GRADING_VERSION, speaking_prompt_version: SPEAKING_PROMPT_VERSION,
      task_policy_version: 'speaking-task-gate-v1', audio_data: audio, task_prompt: 'Describe your job.',
    });
  });
});
