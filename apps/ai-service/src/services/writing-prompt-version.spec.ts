import { AiEvaluationService } from './ai-evaluation.service';
import { WritingTask, writingPrompts, writingProfile, WRITING_GRADING_VERSION, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';
import { feedbackTask, feedbackOutput } from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { createHash } from 'crypto';

describe('Single active Writing prompt', () => {
  const dto = { source_service: 'PRACTICE', source_type: 'WRITING_SUBMISSION', source_id: 'same-request', evaluation_type: 'WRITING' };
  const task: WritingTask = { ...feedbackTask, grading_version: WRITING_GRADING_VERSION, prompt_version: WRITING_PROMPT_VERSION };
  function serviceWith(prior: any) {
    const model = { findOne: jest.fn(() => ({ sort: () => ({ lean: async () => prior }) })) };
    const engine = { generateCompletion: jest.fn(), generateMultimodalCompletion: jest.fn() };
    return { model, engine, service: new AiEvaluationService(model as any, {} as any, engine as any, {} as any, {} as any) };
  }
  it.each(['writing-v2', 'writing-v3', 'writing-v4', undefined] as const)('always builds the latest prompt for input tagged %s', grading_version => {
    const prompt = writingPrompts({ ...feedbackTask, grading_version });
    const payload = JSON.parse(prompt.user);
    expect(prompt.profile.version).toBe(WRITING_GRADING_VERSION);
    expect(payload.task.prompt_version).toBe(WRITING_PROMPT_VERSION);
    expect(payload.task.grading_version).toBe(WRITING_GRADING_VERSION);
    expect(prompt.system).toContain('visual_assessment');
    expect(writingProfile({ ...feedbackTask, grading_version }).version).toBe(WRITING_GRADING_VERSION);
  });
  it('never recovers an older prompt even if its owner, source and input match', async () => {
    const f = serviceWith({ prompt_id: 'retired-writing-prompt-fixture', input_data: task, status: 'COMPLETED' });
    expect(await (f.service as any).recoverWritingEvaluation(dto, 'owner', task, 'prompt')).toBeNull();
    expect(f.model.findOne).toHaveBeenCalledWith(expect.objectContaining({ prompt_id: WRITING_PROMPT_VERSION, user_id: 'owner', source_id: dto.source_id }));
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('recovers a current valid response without another provider call', async () => {
    const output = feedbackOutput(task);
    output.improved_version = task.student_submission.replace('Students is sitting', 'Students are sitting');
    const f = serviceWith({ _id: 'saved', prompt_id: WRITING_PROMPT_VERSION, input_data: task, status: 'COMPLETED', output_data: output });
    const recovered = await (f.service as any).recoverWritingEvaluation(dto, 'owner', task, 'prompt');
    expect(recovered._id).toBe('saved');
    expect(recovered.prompt_id).toBe(WRITING_PROMPT_VERSION);
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('rejects a stale caller version before quota or provider work', async () => {
    const f = serviceWith(null);
    await expect((f.service as any).evaluateWriting({ ...dto, input_data: { ...task, prompt_version: 'retired-writing-prompt-fixture' } }, 'owner')).rejects.toThrow('WRITING_PROMPT_VERSION_MISMATCH');
    expect(f.model.findOne).not.toHaveBeenCalled();
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('normalizes old task version hints instead of selecting another prompt implementation', async () => {
    const f = serviceWith(null);
    const execute = jest.spyOn(f.service as any, 'evaluateWritingOnce').mockResolvedValue({ status: 'fixture' });
    await (f.service as any).evaluateWriting({ ...dto, input_data: { ...feedbackTask, grading_version: 'writing-v2' } }, 'owner');
    expect(execute.mock.calls[0][0]).toEqual(expect.objectContaining({ input_data: expect.objectContaining({ grading_version: WRITING_GRADING_VERSION, prompt_version: WRITING_PROMPT_VERSION }) }));
  });

  describe('saved request retries', () => {
    const canonical = (value: any): any => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, canonical(value[k])])) : value;
    const hash = (value: any) => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
    function retryService(inputHash: string) {
      const row = { input_hash: inputHash, status: 'FAILED', attempts: 1, provider_attempts: 1, quota_state: 'RESERVED' };
      const requests = { collection: { createIndex: jest.fn(async () => '') },
        create: jest.fn(async () => { throw { code: 11000 }; }),
        findOne: jest.fn(() => ({ lean: async () => row })),
        findOneAndUpdate: jest.fn(async () => row), updateOne: jest.fn(async () => ({})) };
      const service = new AiEvaluationService({} as any, {} as any, {} as any, {} as any, {} as any, undefined, requests as any);
      jest.spyOn(service as any, 'recoverWritingEvaluation').mockResolvedValue(null);
      const execute = jest.spyOn(service as any, 'evaluateWritingOnce').mockResolvedValue({ status: 'COMPLETED', _id: 'result' });
      return { service, requests, execute };
    }
    it.each([false, true])('reuses the failed reservation with prompt metadata in hash: %s', legacy => {
      const { prompt_version, ...logical } = task;
      const f = retryService(hash(legacy ? task : logical));
      return (f.service as any).evaluateWriting({ ...dto, input_data: JSON.parse(JSON.stringify(task)) }, 'owner').then(result => {
        expect(result.status).toBe('COMPLETED');
        expect(f.execute).toHaveBeenCalledTimes(1);
        expect(f.execute.mock.calls[0][2]).toEqual(expect.objectContaining({ quota_state: 'RESERVED' }));
        expect(f.requests.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'FAILED', attempts: 1 }), expect.anything(), { new: true });
      });
    });
    it('rejects changed student content before another execution', async () => {
      const { prompt_version, ...logical } = task;
      const f = retryService(hash(logical));
      await expect((f.service as any).evaluateWriting({ ...dto, input_data: { ...task, student_submission: 'Different response.' } }, 'owner')).rejects.toThrow('nội dung hoặc rubric khác');
      expect(f.execute).not.toHaveBeenCalled();
      expect(f.requests.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });
});
