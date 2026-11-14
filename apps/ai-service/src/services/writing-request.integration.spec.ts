import { ForbiddenException } from '@nestjs/common';
import 'reflect-metadata';
import { Connection, createConnection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AiEvaluationService } from './ai-evaluation.service';
import { AiWritingRequestSchema } from '../schemas/ai-writing-request.schema';
import { AiEvaluationResultSchema } from '../schemas/ai-evaluation-result.schema';
import { AiUsageLogSchema } from '../schemas/ai-usage.schema';
import {
  feedbackTask,
  feedbackOutput,
} from '@libs/common/src/utils/writing-feedback.test-fixtures';

jest.setTimeout(120000);
describe('Writing request reservation in real isolated MongoDB', () => {
  let mongo: MongoMemoryServer,
    db: Connection,
    requests: any,
    evaluations: any,
    usage: any;
  let engine: any, quota: any, cache: any, generationFails: boolean;
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    requests = db.model('AiWritingRequest', AiWritingRequestSchema);
    evaluations = db.model('AiEvaluationResult', AiEvaluationResultSchema);
    usage = db.model('AiUsageLog', AiUsageLogSchema);
    await Promise.all(
      [requests, evaluations, usage].map((model) => model.init()),
    );
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await Promise.all(
      [requests, evaluations, usage].map((model) =>
        model.collection.deleteMany({}),
      ),
    );
    generationFails = false;
    engine = {
      getProviderConfig: jest.fn(async () => ({
        primary_provider: 'fixture',
        gemini_model: 'fixture',
        groq_model: 'fixture',
      })),
      generateCompletion: jest.fn(async () => {
        await new Promise((resolve) => setTimeout(resolve, 60));
        return {
          success: !generationFails,
          json: generationFails ? null : feedbackOutput(),
          text: generationFails ? '{broken' : JSON.stringify(feedbackOutput()),
          model: 'fixture',
          input_tokens: 100,
          output_tokens: 50,
          tokens_used: 150,
          cost_usd: 0.001,
          processing_time_ms: 60,
        };
      }),
    };
    quota = {
      checkAndDeductQuota: jest.fn(async () => ({
        accessLogId: 'first-access',
        isAllowed: true,
        isPremium: false,
        planType: 'FREE',
        remainingQuota: 14,
        contextTokenLimit: 1000,
        limit: 15,
      })),
      recordExecution: jest.fn(async () => undefined),
      recordEvaluationRetry: jest.fn(async () => 'retry-no-deduction'),
    };
    cache = {
      getCachedResponse: jest.fn(async () => null),
      setCachedResponse: jest.fn(async () => undefined),
    };
  });
  const dto = (source_id = 'stable-source-id'): any => ({
    evaluation_type: 'WRITING',
    source_service: 'PRACTICE',
    source_type: 'WRITING_SUBMISSION',
    source_id,
    input_data: { ...feedbackTask, grading_version: 'writing-v3' },
  });
  const service = () =>
    new AiEvaluationService(
      evaluations,
      usage,
      engine,
      quota,
      cache,
      undefined,
      requests,
    );
  it('verifies contradictory v4 task scores once, logs both calls and charges one quota', async () => {
    const request = dto('v4-task-verification');
    request.input_data = { ...feedbackTask, grading_version: 'writing-v4', task_prompt: 'Describe the statue.', exercise_type: 'DESCRIBE_PICTURE', image_description: 'A bronze statue in a plaza.' };
    const assessment = { outcome: 'OFF_TOPIC', reason: 'Bài nói về lớp học thay vì mô tả bức tượng theo đề.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] };
    const primary = { ...feedbackOutput(), task_assessment: assessment };
    const result = (json: any) => ({ success: true, json, text: JSON.stringify(json), model: 'fixture', input_tokens: 100, output_tokens: 50, tokens_used: 150, cost_usd: 0.001, processing_time_ms: 60, tokens_estimated: false, metrics_estimated: false });
    engine.generateCompletion.mockReset().mockResolvedValueOnce(result(primary)).mockResolvedValueOnce(result({ task_assessment: assessment, task_achievement: 0, raw_score: null }));
    const grade = await service().evaluateSubmission(request, 'owner');
    expect(grade.status).toBe('COMPLETED');
    expect(grade.output_data.overall_score).toBe(0);
    expect(grade.provider_metrics.provider_calls).toBe(2);
    expect(grade.input_tokens).toBe(200);
    expect(grade.output_tokens).toBe(100);
    expect(grade.cost_usd).toBeCloseTo(0.002);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(await usage.countDocuments()).toBe(2);
    expect(await usage.countDocuments({ 'context_data.stage': 'TASK_FULFILLMENT_VERIFICATION' })).toBe(1);
    const replay = await service().evaluateSubmission(request, 'owner');
    expect(String(replay._id)).toBe(String(grade._id));
    expect(engine.generateCompletion).toHaveBeenCalledTimes(2);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
  });
  it('publishes no grade when the one task verification remains contradictory', async () => {
    const request = dto('v4-task-unresolved');
    request.input_data.grading_version = 'writing-v4';
    const assessment = { outcome: 'UNCERTAIN', reason: 'Chưa đủ bằng chứng để xác nhận đáp ứng nhiệm vụ.', requirements: [{ requirement_id: 'R0', status: 'UNKNOWN', evidence: [] }] };
    const result = (json: any) => ({ success: true, json, text: JSON.stringify(json), model: 'fixture', input_tokens: 100, output_tokens: 50, tokens_used: 150, cost_usd: 0.001, processing_time_ms: 60 });
    engine.generateCompletion.mockReset().mockResolvedValueOnce(result({ ...feedbackOutput(), task_assessment: assessment })).mockResolvedValueOnce(result({ task_assessment: assessment, task_achievement: 60, raw_score: null }));
    const grade = await service().evaluateSubmission(request, 'owner');
    expect(grade.status).toBe('FAILED');
    expect(grade.output_data.overall_score).toBeUndefined();
    expect(grade.provider_metrics.failure_code).toBe('TASK_ASSESSMENT_UNRESOLVED');
    expect(engine.generateCompletion).toHaveBeenCalledTimes(2);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(await usage.countDocuments()).toBe(2);
  });
  it('joins concurrent calls across two service instances and creates only one provider execution/quota charge', async () => {
    const [a, b] = await Promise.all([
      service().evaluateSubmission(dto(), 'owner'),
      service().evaluateSubmission(dto(), 'owner'),
    ]);
    expect(String(a._id)).toBe(String(b._id));
    expect(a.status).toBe('COMPLETED');
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(await requests.countDocuments()).toBe(1);
    expect(await evaluations.countDocuments({ status: 'COMPLETED' })).toBe(1);
    expect(await usage.countDocuments()).toBe(1);
  });
  it('rejects a reused identifier with changed input before any new quota deduction', async () => {
    await service().evaluateSubmission(dto(), 'owner');
    const changed = dto();
    changed.input_data.student_submission = 'An unrelated essay.';
    await expect(
      service().evaluateSubmission(changed, 'owner'),
    ).rejects.toMatchObject({ status: 409 });
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
  });
  it('retries a failed provider execution with its existing quota receipt and a distinct zero-charge audit log', async () => {
    generationFails = true;
    expect((await service().evaluateSubmission(dto(), 'owner')).status).toBe(
      'FAILED',
    );
    generationFails = false;
    expect((await service().evaluateSubmission(dto(), 'owner')).status).toBe(
      'COMPLETED',
    );
    expect(engine.generateCompletion).toHaveBeenCalledTimes(2);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(quota.recordEvaluationRetry).toHaveBeenCalledTimes(1);
    expect(await usage.countDocuments()).toBe(2);
    expect(quota.recordExecution.mock.calls[1][0]).toBe('retry-no-deduction');
  });
  it('fails closed after an uncertain quota reservation instead of deducting twice', async () => {
    generationFails = true;
    await service().evaluateSubmission(dto(), 'owner');
    await requests.updateOne(
      {},
      { $set: { quota_state: 'RESERVING' }, $unset: { quota_receipt: 1 } },
    );
    await expect(
      service().evaluateSubmission(dto(), 'owner'),
    ).rejects.toMatchObject({ status: 409 });
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
  });
  it('does not take over an expired lease with an execution of unknown state', async () => {
    generationFails = true;
    await service().evaluateSubmission(dto(), 'owner');
    await requests.updateOne(
      {},
      { $set: { status: 'PROCESSING', lease_expires_at: new Date(0) } },
    );
    await expect(
      service().evaluateSubmission(dto(), 'owner'),
    ).rejects.toMatchObject({ status: 409 });
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
  });
  it('keeps independent learners and different attempt identifiers separate', async () => {
    await Promise.all([
      service().evaluateSubmission(dto(), 'owner'),
      service().evaluateSubmission(dto(), 'another-owner'),
    ]);
    await service().evaluateSubmission(dto('new-attempt'), 'owner');
    expect(await requests.countDocuments()).toBe(3);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(3);
  });
  it('retains bounded retries without allowing unlimited paid model calls on one reserved quota', async () => {
    generationFails = true;
    for (let attempt = 0; attempt < 3; attempt++)
      await service().evaluateSubmission(dto(), 'owner');
    await expect(
      service().evaluateSubmission(dto(), 'owner'),
    ).rejects.toMatchObject({ status: 503 });
    expect(engine.generateCompletion).toHaveBeenCalledTimes(3);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
  });
  it('does not count quota denials as paid model retries, so an upgraded learner can submit the saved request', async () => {
    quota.checkAndDeductQuota.mockRejectedValueOnce(new ForbiddenException('No quota'))
      .mockRejectedValueOnce(new ForbiddenException('No quota')).mockRejectedValueOnce(new ForbiddenException('No quota')).mockRejectedValueOnce(new ForbiddenException('No quota'));
    for (let i = 0; i < 4; i++) await expect(service().evaluateSubmission(dto(), 'owner')).rejects.toMatchObject({ status: 403 });
    expect(engine.generateCompletion).not.toHaveBeenCalled();
    expect((await service().evaluateSubmission(dto(), 'owner')).status).toBe('COMPLETED');
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
    expect((await requests.findOne().lean()).provider_attempts).toBe(1);
  });

});
