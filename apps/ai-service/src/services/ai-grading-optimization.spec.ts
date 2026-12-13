jest.mock('./ai-engine.service', () => ({ AiEngineService: class {} }));
jest.mock('./azure-speech.service', () => ({ AzureSpeechService: class {} }));

import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { AiQuotaService } from './ai-quota.service';
import { AiEvaluationService } from './ai-evaluation.service';
import { localizeWritingFeedback } from './writing-feedback-localization';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { WRITING_CRITERIA, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';

const makeAzureAssessment = (transcript: string) => ({
  version: 'azure-speaking-v1',
  locale: 'en-US',
  speech_status: 'SPEECH' as const,
  transcript,
  confidence: 0.94,
  accuracy: 88,
  fluency: 86,
  completeness: 95,
  prosody: 85,
  pronunciation: 87,
  duration_seconds: 5,
  words: transcript.split(/\s+/).filter(Boolean).map((word, idx) => ({
    word,
    accuracy: 90,
    error_type: 'None',
    offset_seconds: idx * 0.4,
    duration_seconds: 0.3,
  })),
  omitted_words: [],
  inserted_words: [],
  provider_result_ids: ['res-1'],
});

const makeSpeakingLlmResponse = (transcript: string) => ({
  success: true,
  model: 'gemini-2.5-flash',
  tokens_used: 100,
  input_tokens: 60,
  output_tokens: 40,
  cost_usd: 0.0001,
  processing_time_ms: 5,
  text: '{}',
  json: {
    goal_accomplished: 'YES',
    missing_content: [],
    language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
    criteria_scores: { grammatical_accuracy: 85, lexical_resource: 84, task_achievement: 88, naturalness: 83 },
    criteria_feedback: {
      grammatical_accuracy: { comment: 'Ngữ pháp ổn định.', evidence: [transcript] },
      lexical_resource: { comment: 'Từ vựng rõ ràng.', evidence: [transcript] },
      task_achievement: { comment: 'Đáp ứng đầy đủ đề bài.', evidence: [transcript] },
      naturalness: { comment: 'Diễn đạt tự nhiên.', evidence: [transcript] },
    },
    task_assessment: {
      outcome: 'ON_TASK',
      reason: 'Người học nêu rõ quan điểm và lý do.',
      requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [transcript] }],
    },
    grammar_errors: [],
    vocabulary_errors: [],
    detailed_feedback: 'Bài nói rõ ràng.',
    strengths: ['Ý rõ ràng.'],
    weaknesses: [],
    actionable_tips: ['Duy trì nhịp nói tự nhiên.'],
    covered_ideas: ['Nêu quan điểm'],
    missing_ideas: [],
  },
});

describe('AI grading latency optimizations (Group 1)', () => {
  it('keeps Speaking systemInstruction identical across submissions so Gemini implicit prompt caching hits', async () => {
    const t1 = 'I prefer working from home because it saves commuting time and keeps me focused on deep work.';
    const t2 = 'Traveling by train is better than flying for short trips because stations are right in the city center.';
    const azure: any = {
      assess: jest.fn()
        .mockResolvedValueOnce(makeAzureAssessment(t1))
        .mockResolvedValueOnce(makeAzureAssessment(t2)),
    };
    const engine: any = {
      generateCompletion: jest.fn()
        .mockResolvedValueOnce(makeSpeakingLlmResponse(t1))
        .mockResolvedValueOnce(makeSpeakingLlmResponse(t2)),
      generateMultimodalCompletion: jest.fn(),
    };
    const grader = new AzureSpeakingGraderService(azure, engine);

    const input1 = currentSpeakingTask({
      exercise_type: 'OPINION_RESPONSE',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Do you prefer working from home? Explain why.',
      audio_data: Buffer.alloc(120, 1).toString('base64'),
    });
    const input2 = currentSpeakingTask({
      exercise_type: 'OPINION_RESPONSE',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Do you prefer traveling by train or plane?',
      audio_data: Buffer.alloc(120, 2).toString('base64'),
    });

    const r1 = await grader.grade(input1, { user_id: 'u1', request_id: 'req-1', exercise_id: 'ex-1' });
    const r2 = await grader.grade(input2, { user_id: 'u2', request_id: 'req-2', exercise_id: 'ex-2' });

    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(engine.generateCompletion).toHaveBeenCalledTimes(2);

    const [userPrompt1, systemPrompt1] = engine.generateCompletion.mock.calls[0];
    const [userPrompt2, systemPrompt2] = engine.generateCompletion.mock.calls[1];

    // Static system instruction must be byte-for-byte identical across different submissions.
    expect(systemPrompt1).toBe(systemPrompt2);
    expect(systemPrompt1).not.toContain('working from home');
    expect(systemPrompt1).not.toContain('stations are right in the city center');

    // Dynamic submission content must live in user prompt.
    expect(userPrompt1).toContain('working from home');
    expect(userPrompt1).toContain(t1);
    expect(userPrompt2).toContain('traveling by train');
    expect(userPrompt2).toContain(t2);
  });

  it('uses a sliding concurrency pool for dialogue Azure turns and preserves turn order', async () => {
    const events: string[] = [];
    const delays: Record<number, number> = { 2: 10, 4: 80, 6: 80, 8: 15, 10: 15 };
    const azure: any = {
      assess: jest.fn(async (req: any) => {
        const tn = req.turn_number;
        events.push(`start:${tn}`);
        await new Promise((r) => setTimeout(r, delays[tn] || 10));
        events.push(`end:${tn}`);
        return makeAzureAssessment(`Turn ${tn} clear spoken response with enough detail.`);
      }),
    };
    const turns = [2, 4, 6, 8, 10];
    const dialogueTurns = turns.flatMap((tn) => [
      { turn_number: tn - 1, speaker: 'BOT', text_en: `Bot prompt ${tn - 1}` },
      { turn_number: tn, speaker: 'USER', text_en: `Expected ${tn}` },
    ]);
    const engine: any = {
      generateCompletion: jest.fn().mockResolvedValue({
        success: true,
        model: 'gemini-2.5-flash',
        tokens_used: 150,
        input_tokens: 90,
        output_tokens: 60,
        cost_usd: 0.0001,
        processing_time_ms: 5,
        text: '{}',
        json: {
          language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
          turn_evaluations: turns.map((tn) => ({
            turn_number: tn,
            goal_accomplished: 'YES',
            missing_content: [],
            language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
            criteria_scores: { grammatical_accuracy: 85, lexical_resource: 85, task_achievement: 88, naturalness: 84 },
            criteria_feedback: {
              grammatical_accuracy: { comment: 'Ổn.', evidence: [`Turn ${tn} clear spoken response with enough detail.`] },
              lexical_resource: { comment: 'Ổn.', evidence: [`Turn ${tn} clear spoken response with enough detail.`] },
              task_achievement: { comment: 'Ổn.', evidence: [`Turn ${tn} clear spoken response with enough detail.`] },
              naturalness: { comment: 'Ổn.', evidence: [`Turn ${tn} clear spoken response with enough detail.`] },
            },
            feedback: 'Tốt.',
            better_alternative: `Turn ${tn} clear spoken response.`,
          })),
          grammar_errors: [],
          vocabulary_errors: [],
          detailed_feedback: 'Hoàn thành tốt hội thoại.',
          strengths: ['Trả lời đủ lượt.'],
          weaknesses: [],
          actionable_tips: ['Tiếp tục luyện tập.'],
          covered_ideas: ['Đủ 5 lượt'],
          missing_ideas: [],
        },
      }),
      generateMultimodalCompletion: jest.fn(),
    };
    const config: any = { get: jest.fn((key: string) => (key === 'SPEAKING_AZURE_CONCURRENCY' ? '3' : key === 'SPEAKING_GRADING_WORKERS' ? '1' : undefined)) };
    const grader = new AzureSpeakingGraderService(azure, engine, undefined, config);
    const input = currentSpeakingTask({
      exercise_type: 'SHORT_DIALOGUE',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Order coffee and ask for a receipt.',
      dialogue_scenario: { turns: dialogueTurns },
      dialogue_turns_audio: turns.map((tn) => ({
        turn_number: tn,
        speaker: 'USER',
        audio_data: Buffer.alloc(120, tn).toString('base64'),
        mime_type: 'audio/webm',
      })),
    });

    const result = await grader.grade(input, { user_id: 'u1', request_id: 'req-d', exercise_id: 'ex-d' });
    expect(result.success).toBe(true);
    // Sliding pool proof: turn 8 starts immediately after fast turn 2 ends, BEFORE slow turn 4 & 6 finish.
    expect(events.indexOf('start:8')).toBeLessThan(events.indexOf('end:4'));
    expect(events.indexOf('start:8')).toBeLessThan(events.indexOf('end:6'));
    // Output order must match original turn sequence.
    expect((result.json as any).azure_assessments.map((row: any) => row.turn_number)).toEqual(turns);
  });

  it('caches FREE_TIER_AI_LIMITS and avoids duplicate quotaModel.findOne for free users', async () => {
    const quotaDoc: any = {
      _id: 'q1',
      user_id: 'free-user',
      is_premium: false,
      plan_type: 'FREE',
      has_ai_evaluation: true,
      evaluation_unlimited: false,
      evaluation_quota_monthly: 15,
      evaluation_used_monthly: 2,
      last_reset_at: new Date(),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const quotaModel: any = {
      findOne: jest.fn().mockResolvedValue(quotaDoc),
      findOneAndUpdate: jest.fn().mockResolvedValue({ ...quotaDoc, evaluation_used_monthly: 3 }),
    };
    const accessLogModel: any = { create: jest.fn().mockResolvedValue({ _id: 'log-1' }) };
    const alertModel: any = { create: jest.fn().mockResolvedValue(undefined) };
    const aiSettingModel: any = {
      findOne: jest.fn(() => ({
        lean: async () => ({
          key: 'FREE_TIER_AI_LIMITS',
          value: JSON.stringify({
            chat_messages_limit: 30,
            context_token_limit: 1000,
            translation_quota_monthly: 5,
            evaluation_quota_monthly: 15,
            free_owned_decks_limit: 2,
            free_saved_decks_limit: 3,
          }),
        }),
      })),
      findOneAndUpdate: jest.fn().mockResolvedValue(undefined),
    };
    const redisService: any = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };

    const service = new AiQuotaService(quotaModel, accessLogModel, alertModel, aiSettingModel, redisService);

    await service.checkAndDeductQuota('free-user', 'EVALUATION', 0.003, 'PRACTICE', 'req-1');
    await service.checkAndDeductQuota('free-user', 'EVALUATION', 0.003, 'PRACTICE', 'req-2');

    // FREE_TIER_AI_LIMITS fetched only once across 2 evaluations (previously 4 times!).
    expect(aiSettingModel.findOne).toHaveBeenCalledTimes(1);
    // quotaModel.findOne called once per checkAndDeductQuota (previously 2 times per free user!).
    expect(quotaModel.findOne).toHaveBeenCalledTimes(2);

    // Updating limits refreshes the in-memory cache immediately.
    await service.updateFreeTierLimits({ evaluation_quota_monthly: 25 }, 'admin');
    const refreshed = await service.getFreeTierLimits();
    expect(refreshed.evaluation_quota_monthly).toBe(25);
  });

  it('calls recoverWritingEvaluation only once during evaluateWriting', async () => {
    const evaluations: any = {
      findOne: jest.fn(() => ({ sort: () => ({ lean: async () => null }) })),
      create: jest.fn(async (row: any) => ({ ...row, _id: 'eval-1' })),
    };
    const usage: any = { insertMany: jest.fn().mockResolvedValue([]) };
    const quota: any = {
      checkAndDeductQuota: jest.fn().mockResolvedValue({ accessLogId: 'log-1', isPremium: false, planType: 'FREE' }),
      recordExecution: jest.fn().mockResolvedValue(undefined),
    };
    const engine: any = {
      getProviderConfig: jest.fn().mockResolvedValue({ primary_provider: 'gemini', gemini_model: 'gemini-2.5-flash', groq_model: 'llama' }),
      generateCompletion: jest.fn().mockResolvedValue({
        success: true,
        model: 'gemini-2.5-flash',
        tokens_used: 50,
        input_tokens: 30,
        output_tokens: 20,
        cost_usd: 0.0001,
        processing_time_ms: 10,
        text: '{}',
        json: {
          task_assessment: {
            outcome: 'OFF_TOPIC',
            reason: 'Bài viết chưa có nội dung phù hợp với yêu cầu đề bài.',
            requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }],
          },
          grammar_errors: [],
          learning_observations: [],
          strengths: [],
          weaknesses: [],
          actionable_tips: [],
          raw_score: null,
          criteria_scores: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, 0])),
          criteria_bands: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, 'B0'])),
          criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, { comment: 'Chưa có nội dung phù hợp.', evidence: [] }])),
          score_reason: 'Bài viết không đáp ứng đề bài.',
          improved_version: 'xyzxyz',
        },
      }),
    };
    const cache: any = { getCachedResponse: jest.fn().mockResolvedValue(null), setCachedResponse: jest.fn().mockResolvedValue(undefined) };
    const requests: any = {
      collection: { createIndex: jest.fn().mockResolvedValue('idx') },
      create: jest.fn().mockResolvedValue({ _id: 'req-1', owner_token: 'tok', quota_state: 'NONE' }),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    const service = new AiEvaluationService(evaluations, usage, engine, quota, cache, undefined, requests);
    const recoverSpy = jest.spyOn(service as any, 'recoverWritingEvaluation');

    const result = await (service as any).evaluateWriting(
      {
        source_service: 'PRACTICE',
        source_type: 'WRITING_SUBMISSION',
        source_id: 'sub-1',
        input_data: {
          exercise_type: 'EXPRESS_OPINION',
          grading_standard: 'PRACTICAL',
          grading_version: 'writing-v4',
          prompt_version: WRITING_PROMPT_VERSION,
          task_prompt: 'Discuss remote work.',
          student_submission: 'xyzxyz',
        },
      },
      'learner-1',
    );

    expect(result.status).toBe('COMPLETED');
    expect(recoverSpy).toHaveBeenCalledTimes(1);
  });

  it('passes thinking_budget: 0 to localizeWritingFeedback to skip unnecessary reasoning tokens', async () => {
    const engine: any = {
      generateCompletion: jest.fn().mockResolvedValue({
        success: true,
        model: 'gemini-2.5-flash',
        tokens_used: 40,
        input_tokens: 20,
        output_tokens: 20,
        cost_usd: 0.0001,
        processing_time_ms: 5,
        text: '{}',
        json: {
          texts: {
            F0: 'Bài viết không đáp ứng yêu cầu đề bài.',
            F1: 'Bài viết không đáp ứng yêu cầu đề bài.',
            F2: 'Chưa có nội dung phù hợp.',
            F3: 'Chưa có nội dung phù hợp.',
            F4: 'Chưa có nội dung phù hợp.',
            F5: 'Chưa có nội dung phù hợp.',
            F6: 'Chưa có nội dung phù hợp.',
            F7: 'Chưa có nội dung phù hợp.',
          },
          learning_observations: [],
        },
      }),
    };
    const task: any = {
      exercise_type: 'EXPRESS_OPINION',
      grading_standard: 'PRACTICAL',
      grading_version: 'writing-v4',
      prompt_version: WRITING_PROMPT_VERSION,
      task_prompt: 'Discuss remote work.',
      student_submission: 'xyzxyz',
    };
    const output: any = {
      grading_standard: 'PRACTICAL',
      grading_version: 'writing-v4',
      overall_score: 0,
      raw_score: null,
      max_score: 100,
      task_assessment: {
        outcome: 'OFF_TOPIC',
        reason: 'Bai viet khong dap ung yeu cau de bai.',
        requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }],
      },
      grammar_errors: [],
      learning_observations: [],
      strengths: [],
      weaknesses: [],
      actionable_tips: [],
      criteria_scores: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, 0])),
      criteria_bands: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, 'B0'])),
      criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map((k) => [k, { comment: 'Chưa có nội dung phù hợp.', evidence: [] }])),
      score_reason: 'Bai viet khong dap ung yeu cau de bai.',
      improved_version: 'xyzxyz',
    };

    const res = await localizeWritingFeedback(engine, output, task);
    expect(res.verification).toBeDefined();
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
    const optionsArg = engine.generateCompletion.mock.calls[0][3];
    expect(optionsArg.thinking_budget).toBe(0);
    expect(optionsArg.reasoning_effort).toBe('low');
  });
});
