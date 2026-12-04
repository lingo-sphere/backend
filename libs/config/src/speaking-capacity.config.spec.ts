import { aiAdmissionConfig, aiGradingProviderCapacity } from './ai-admission.config';
import { azureSpeechCapacity, aiLightCapacity } from './ai-capacity.config';
import { speakingCapacity } from './speaking-capacity.config';
import { AI_SERVICE_ENV, PRACTICE_SERVICE_ENV } from './env.validator';

describe('shared environment capacity and Speaking scheduling', () => {
  const read = (values: Record<string, string> = {}) => (key: string) => values[key];
  it.each([1, 4, 8, 16])('applies grading capacity %s without changing physical provider or light limits', capacity => {
    const r = read({ AI_GRADING_MAX_CONCURRENT: String(capacity) });
    expect(aiAdmissionConfig('gemini', r).maxConcurrent).toBe(4);
    expect(aiGradingProviderCapacity('gemini', r)).toBe(Math.min(capacity, 4));
    expect(aiLightCapacity(r)).toBe(4);
    expect(aiAdmissionConfig('groq', r).maxConcurrent).toBe(4);
    expect(azureSpeechCapacity(r)).toBe(Math.min(10, capacity));
    const workers = Math.min(4, capacity), azure = Math.min(10, capacity);
    expect(speakingCapacity(r)).toEqual({ workers, turns: Math.max(1, Math.floor(azure / workers)), azure, gemini: Math.min(4, capacity) });
  });
  it('defaults to four workers sharing four Azure slots without a sixteen-turn burst', () => {
    expect(speakingCapacity(read())).toEqual({ workers: 4, turns: 1, azure: 4, gemini: 4 });
  });
  it('honors a lower real Gemini quota instead of increasing it to match Azure', () => {
    const r = read({ AI_GRADING_MAX_CONCURRENT: '8', AI_GEMINI_MAX_CONCURRENT: '2' });
    expect(speakingCapacity(r)).toEqual({ workers: 2, turns: 4, azure: 8, gemini: 2 });
  });
  it('caps job concurrency by a lower Azure quota', () => {
    expect(speakingCapacity(read({ AI_GRADING_MAX_CONCURRENT: '8', AZURE_SPEECH_MAX_CONCURRENT: '1' })))
      .toEqual({ workers: 1, turns: 1, azure: 1, gemini: 4 });
  });
  it('permits a single dialogue to use four turns when workers are explicitly limited to one', () => {
    expect(speakingCapacity(read({ SPEAKING_GRADING_MAX_WORKERS: '1' }))).toEqual({ workers: 1, turns: 4, azure: 4, gemini: 4 });
  });
  it('constrains per-job overrides to avoid exceeding the acoustic slot budget', () => {
    const c = speakingCapacity(read({ AI_GRADING_MAX_CONCURRENT: '8', SPEAKING_GRADING_MAX_WORKERS: '2', SPEAKING_AZURE_TURN_CONCURRENCY: '10' }));
    expect(c.turns).toBe(4); expect(c.workers * c.turns).toBeLessThanOrEqual(c.azure);
  });
  it.each(['0', '-1', '1.5', '101', 'Infinity', 'private-invalid-value'])('rejects an invalid shared value without exposing it: %s', value => {
    expect(() => speakingCapacity(read({ AI_GRADING_MAX_CONCURRENT: value }))).toThrow('Invalid environment variable: AI_GRADING_MAX_CONCURRENT');
  });
  it.each(['AI_GRADING_MAX_CONCURRENT', 'AI_LIGHT_MAX_CONCURRENT', 'SPEAKING_GRADING_MAX_WORKERS', 'SPEAKING_AZURE_TURN_CONCURRENCY'])('declares %s once for both services', name => {
    for (const service of [AI_SERVICE_ENV, PRACTICE_SERVICE_ENV]) expect(service.variables.filter(v => v.name === name)).toHaveLength(1);
  });
  it('changes light limits independently of grading and caps Writing by the real provider', () => {
    const r = read({ AI_GRADING_MAX_CONCURRENT: '2', AI_LIGHT_MAX_CONCURRENT: '7', AI_GEMINI_MAX_CONCURRENT: '8' });
    expect(aiLightCapacity(r)).toBe(7); expect(aiGradingProviderCapacity('gemini', r)).toBe(2);
    expect(speakingCapacity(r).workers).toBe(2); expect(aiAdmissionConfig('gemini', r).maxConcurrent).toBe(8);
  });

});
