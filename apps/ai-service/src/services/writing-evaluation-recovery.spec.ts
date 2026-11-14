import { AiEvaluationService } from './ai-evaluation.service';
import {
  feedbackTask,
  feedbackOutput,
} from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { writingPrompts } from '@libs/common/src/utils/writing-grading.util';

describe('Writing retry revalidates the same paid response without a new model call or quota deduction', () => {
  function fixture() {
    const dto: any = {
      evaluation_type: 'WRITING',
      source_service: 'PRACTICE',
      source_type: 'WRITING_SUBMISSION',
      source_id: 'same-request',
      input_data: feedbackTask,
    };
    const at = new Date('2026-11-14T02:34:54Z');
    const prior: any = {
      _id: 'evaluation-id',
      status: 'FAILED',
      user_id: 'owner',
      model_id: 'fixture-model',
      input_data: JSON.parse(JSON.stringify(feedbackTask)),
      created_at: at,
      cost_usd: 0.001,
      tokens_used: 900,
    };
    const raw = feedbackOutput();
    raw.criteria_feedback.coherence.evidence = ['Ungrounded summary'];
    let logs: any[] = [{ response_text: JSON.stringify(raw) }];
    const evaluations: any = {
      findOne: jest.fn(() => ({ sort: () => ({ lean: async () => prior }) })),
      findOneAndUpdate: jest.fn(async (_filter, update) => ({
        ...prior,
        ...update.$set,
      })),
    };
    const usage: any = {
      find: jest.fn(() => ({ limit: () => ({ lean: async () => logs }) })),
      create: jest.fn(),
    };
    const engine: any = {
      generateCompletion: jest.fn(),
      getProviderConfig: jest.fn(),
    };
    const quota: any = { checkAndDeductQuota: jest.fn() };
    const service = new AiEvaluationService(
      evaluations,
      usage,
      engine,
      quota,
      {} as any,
    );
    const recover = () =>
      (service as any).recoverWritingEvaluation(
        dto,
        'owner',
        dto.input_data,
        writingPrompts(dto.input_data).user,
      );
    return {
      service,
      dto,
      recover,
      prior,
      raw,
      evaluations,
      usage,
      engine,
      quota,
      setLogs: (next: any[]) => {
        logs = next;
      },
    };
  }
  it('recovers through the public evaluation path and preserves original provider usage', async () => {
    const f = fixture(),
      result = await f.service.evaluateSubmission(f.dto, 'owner');
    expect(result).toMatchObject({
      status: 'COMPLETED',
      recovered_at: expect.any(Date),
      recovery_reason: 'REVALIDATED_SAVED_RESPONSE',
      cost_usd: 0.001,
      tokens_used: 900,
      output_data: {
        overall_score: 60,
        feedback_metadata_status: 'SANITIZED',
        criteria_feedback: { coherence: { evidence: [] } },
      },
    });
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
    expect(f.quota.checkAndDeductQuota).not.toHaveBeenCalled();
    expect(f.usage.create).not.toHaveBeenCalled();
    expect(f.evaluations.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'owner',
        source_id: 'same-request',
        source_type: 'WRITING_SUBMISSION',
      }),
    );
    expect(f.usage.find).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'owner',
        model_id: 'fixture-model',
        request_prompt: (() => { const value = JSON.parse(writingPrompts({ ...feedbackTask, grading_version: 'writing-v2' }).user); delete value.task.grading_version; return JSON.stringify(value) })(),
        created_at: expect.any(Object),
      }),
    );
  });
  it('replays a completed result idempotently without charging again', async () => {
    const f = fixture();
    f.prior.status = 'COMPLETED';
    f.prior.output_data = f.raw;
    expect((await f.service.evaluateSubmission(f.dto, 'owner'))._id).toBe(
      'evaluation-id',
    );
    expect(f.usage.find).not.toHaveBeenCalled();
    expect(f.quota.checkAndDeductQuota).not.toHaveBeenCalled();
  });
  it('does not recover another input from a reused source identifier', async () => {
    const f = fixture();
    f.prior.input_data.student_submission = 'Another submission';
    expect(await f.recover()).toBeNull();
    expect(f.usage.find).not.toHaveBeenCalled();
  });
  it.each([
    { logs: [] },
    { logs: [{ response_text: '{}' }, { response_text: '{}' }] },
  ])('requires exactly one matching usage record', async ({ logs }) => {
    const f = fixture();
    f.setLogs(logs);
    expect(await f.recover()).toBeNull();
    expect(f.evaluations.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it.each(['{"unfinished":', '{}'])(
    'never repairs truncated or incomplete assessment JSON',
    async (raw) => {
      const f = fixture();
      f.setLogs([{ response_text: raw }]);
      expect(await f.recover()).toBeNull();
      expect(f.evaluations.findOneAndUpdate).not.toHaveBeenCalled();
    },
  );
  it('never recovers out-of-range scores even when evidence can be sanitized', async () => {
    const f = fixture();
    f.raw.criteria_scores.grammatical_accuracy = 999;
    f.setLogs([{ response_text: JSON.stringify(f.raw) }]);
    expect(await f.recover()).toBeNull();
    expect(f.evaluations.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
