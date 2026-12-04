import { currentAiWorkload, runWithAiWorkload } from '@libs/common/src/utils/ai-workload.util';
import { AiEvaluationService } from './ai-evaluation.service';
import { WritingPracticeService } from '../../../practice-service/src/modules/core/services/writing-practice.service';

describe('Speaking/Writing-only grading workload', () => {
  it.each(['SPEAKING', 'WRITING'])('routes %s grading and its async provider stages through GRADING', async evaluation_type => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.evaluateSpeaking = service.evaluateWriting = async () => { await Promise.resolve(); return currentAiWorkload(); };
    expect(await service.evaluateSubmission({ evaluation_type, source_service: 'PRACTICE', input_data: { student_submission: 'I enjoy learning English because it helps me communicate with people from other countries. '.repeat(4) } }, 'learner')).toBe('GRADING');
    expect(currentAiWorkload()).toBe('LIGHT');
  });
  it('keeps concurrent light and grading requests isolated across awaits', async () => {
    expect(await Promise.all([
      runWithAiWorkload('GRADING', async () => { await new Promise(r => setTimeout(r, 5)); return currentAiWorkload(); }),
      (async () => { await Promise.resolve(); return currentAiWorkload(); })(),
    ])).toEqual(['GRADING', 'LIGHT']);
  });
  it('routes other evaluation types through their independent LIGHT limit', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    let observed: string;
    service.aiQuotaService = { checkAndDeductQuota: async () => { observed = currentAiWorkload(); throw new Error('STOP_BEFORE_PROVIDER'); } };
    await expect(service.evaluateSubmission({ evaluation_type: 'GRAMMAR', source_service: 'PRACTICE', input_data: {} }, 'learner')).rejects.toThrow('STOP_BEFORE_PROVIDER');
    expect(observed!).toBe('LIGHT');
  });
  it('uses grading configuration for Writing workers instead of a fixed six-worker count', () => {
    const service: any = Object.create(WritingPracticeService.prototype);
    service.configService = { get: (key: string) => ({ AI_GRADING_MAX_CONCURRENT: '2', AI_LIGHT_MAX_CONCURRENT: '8', AI_GEMINI_MAX_CONCURRENT: '4' })[key] };
    expect(service.maxGradingWorkers).toBe(2);
  });
});
