import { SPEAKING_PROMPT_VERSION } from '@libs/common/src/utils/speaking-calibration.util';
import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { validatedSpeakingResult } from '@libs/common/src/utils/speaking-grading.util';
import { speakingRequirements } from '@libs/common/src/utils/speaking-score-policy.util';
import { validatedWritingResult } from '@libs/common/src/utils/writing-grading.util';
import {
  feedbackTask,
  feedbackOutput,
} from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { courseGradingRetry } from '@libs/common/src/utils/course-grading-retry.util';
import { aggregateCourseScores } from '@apps/progress-service/src/services/course-assessment.util';
import { AiEvaluationService } from './ai-evaluation.service';

const copy = (value) => JSON.parse(JSON.stringify(value));
const task = {
  course_grading_policy: 'course-evidence-v1',
  task_policy_version: 'speaking-task-gate-v1',
  speaking_prompt_version: SPEAKING_PROMPT_VERSION,
  exercise_type: 'OPINION_RESPONSE',
  grading_standard: 'PRACTICAL',
  task_prompt: 'Discuss teamwork.',
  task_requirements: ['Give a counterargument.'],
};
const transcript = 'Teamwork shares ideas, but discussion can take time.';
const assessment = {
  outcome: 'ON_TASK',
  reason: 'Bài trả lời đúng trọng tâm và có ý phản biện.',
  requirements: [
    {
      requirement_id: 'R0',
      status: 'MET',
      evidence: ['Teamwork shares ideas'],
    },
    {
      requirement_id: 'R1',
      status: 'MET',
      evidence: ['discussion can take time'],
    },
  ],
};
const acoustic = {
  version: 'azure-speaking-v1',
  provider: 'AZURE_SPEECH',
  result_ids: ['azure-id'],
  mode: 'UNSCRIPTED',
  locale: 'en-US',
  transcript,
  speech_status: 'SPEECH',
  duration_seconds: 4,
  accuracy: 85,
  fluency: 80,
  prosody: 82,
  completeness: null,
  confidence: 0.9,
  words: [
    {
      word: 'Teamwork',
      accuracy: 85,
      offset_seconds: 0,
      duration_seconds: 1,
      error_type: 'None',
      phonemes: [],
    },
  ],
  omitted_words: [],
  inserted_words: [],
};
function result() {
  const scores = {
    pronunciation: 85,
    fluency: 80,
    grammatical_accuracy: 90,
    lexical_resource: 90,
    task_achievement: 90,
    naturalness: 90,
  };
  return {
    audio_evaluated: true,
    overall_score: 90,
    transcript,
    criteria_scores: scores,
    language_control: { grammatical_accuracy: 'RARE_SLIPS', lexical_resource: 'RARE_SLIPS' },
    criteria_feedback: Object.fromEntries(
      Object.keys(scores).map((k) => [
        k,
        {
          comment: 'Đánh giá theo bằng chứng của bài.',
          evidence: [transcript],
        },
      ]),
    ),
    goal_accomplished: 'YES',
    missing_content: [],
    task_assessment: copy(assessment),
    detailed_feedback: 'Bài nói có quan điểm và phản biện rõ.',
    strengths: ['Diễn đạt rõ.'],
    weaknesses: [],
    actionable_tips: [],
    grammar_errors: [],
    vocabulary_errors: [],
    acoustic_provider_version: 'azure-speaking-v1',
    azure_assessments: [{ turn_number: 0, assessment: copy(acoustic) }],
  };
}
const completion = (json) => ({
  success: true,
  json,
  text: '',
  model: 'test-model',
  tokens_used: 0,
  input_tokens: 0,
  output_tokens: 0,
  cost_usd: 0,
  processing_time_ms: 0,
});
function fixture() {
  const azure = { assess: jest.fn(async () => copy(acoustic)) };
  const engine = {
    generateMultimodalCompletion: jest.fn(async () => completion(result())),
    generateCompletion: jest.fn(async () =>
      completion({ task_assessment: copy(assessment), task_achievement: 90 }),
    ),
  };
  return {
    azure,
    engine,
    grader: new AzureSpeakingGraderService(azure as any, engine as any),
  };
}
const context = {
  user_id: 'learner',
  request_id: 'course-submission',
  exercise_id: 'session',
};

describe('real course scoring validation (providers stubbed, score functions real)', () => {
  it('requires Azure evidence instead of accepting an AI-only 90/100', () => {
    const value: any = result();
    delete value.azure_assessments;
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow('COURSE_AZURE_EVIDENCE_REQUIRED');
  });
  it('holds low-confidence recognition before paying for language assessment', async () => {
    const f = fixture();
    f.azure.assess.mockResolvedValueOnce({
      ...copy(acoustic),
      confidence: 0.1,
    });
    await expect(f.grader.grade(task, context)).rejects.toThrow(
      'COURSE_AUDIO_REVIEW_REQUIRED',
    );
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
  it('does not allow the language model to replace measured acoustic scores', async () => {
    const f = fixture();
    const inflated = result();
    inflated.criteria_scores.pronunciation = 100;
    inflated.criteria_scores.fluency = 100;
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(
      completion(inflated),
    );
    const response = await f.grader.grade(task, context);
    expect(response.success).toBe(true);
    const checked = validatedSpeakingResult(
      response.json,
      task.exercise_type,
      'PRACTICAL',
      task,
    );
    expect(checked.criteria_scores.pronunciation).toBe(85);
    expect(checked.criteria_scores.fluency).toBe(80);
    expect(checked.overall_score).toBe(87);
    expect((checked as any).course_task_verification.verified).toBe(true);
  });
  it('passes the same task picture to the separate task reviewer', async () => {
    const f = fixture();
    f.engine.generateMultimodalCompletion
      .mockResolvedValueOnce(completion(result()))
      .mockResolvedValueOnce(
        completion({
          task_assessment: copy(assessment),
          task_achievement: 90,
        } as any),
      );
    const graded = await f.grader.grade(
      { ...task, task_image: { data: 'aW1hZ2U=', mime_type: 'image/png' } },
      context,
    );
    expect(graded.success).toBe(true);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    expect(f.engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('detects a corrupted score that does not match Azure measurements', () => {
    const value = result();
    value.criteria_scores.pronunciation = 100;
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow('COURSE_ACOUSTIC_SCORE_MISMATCH');
  });
  it('requires every additional question requirement, not just R0', () => {
    expect(speakingRequirements(task).map((r) => r.id)).toEqual(['R0', 'R1']);
    const value = result();
    value.task_assessment.requirements.pop();
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow();
  });
  it('rejects fabricated task evidence that was not spoken', () => {
    const value = result();
    value.task_assessment.requirements[1].evidence = [
      'An invented counterargument.',
    ];
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow();
  });
  it('does not use a severely unclear word as proof of task completion', () => {
    const value = result();
    value.azure_assessments[0].assessment.words[0].accuracy = 20;
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow();
  });
  it('rejects uncertain conclusions instead of turning them into scores', () => {
    const value: any = result();
    value.task_assessment.outcome = 'UNCERTAIN';
    expect(() =>
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task),
    ).toThrow();
  });
  it('keeps a correctly evidenced off-topic Speaking response at zero', () => {
    const value: any = result();
    value.criteria_scores.task_achievement = 0;
    value.goal_accomplished = 'NO';
    value.missing_content = ['Không trả lời câu hỏi.'];
    value.task_assessment = {
      outcome: 'OFF_TOPIC',
      reason: 'Bài nói không trả lời nhiệm vụ được giao.',
      requirements: assessment.requirements.map((r) => ({
        requirement_id: r.requirement_id,
        status: 'MISSING',
        evidence: [],
      })),
    };
    expect(
      validatedSpeakingResult(value, task.exercise_type, 'PRACTICAL', task)
        .overall_score,
    ).toBe(0);
  });
  it('does not grade when a separate reviewer disagrees about the core task', async () => {
    const f = fixture();
    f.engine.generateCompletion.mockResolvedValue(
      completion({
        task_achievement: 0,
        task_assessment: {
          outcome: 'OFF_TOPIC',
          reason: 'Chưa có bằng chứng trả lời nhiệm vụ chính.',
          requirements: assessment.requirements.map((r) => ({
            requirement_id: r.requirement_id,
            status: 'MISSING',
            evidence: [],
          })),
        },
      }),
    );
    const response = await f.grader.grade(task, context);
    expect(response.success).toBe(false);
    expect(response.json).toBeNull();
  });
  it('limits incomplete course Writing while preserving the practice policy', () => {
    const writingTask: any = {
      ...feedbackTask,
      grading_version: 'writing-v4',
      task_requirements: ['Give a counterargument.'],
    };
    const value: any = feedbackOutput(writingTask);
    for (const k of Object.keys(value.criteria_scores))
      value.criteria_scores[k] = 100;
    value.criteria_scores.task_achievement = 79;
    expect(validatedWritingResult(value, writingTask).overall_score).toBe(94);
    const checked = validatedWritingResult(value, {
      ...writingTask,
      course_grading_policy: 'course-evidence-v1',
    });
    expect(checked.overall_score).toBe(79);
    expect((checked as any).score_policy.reason_code).toBe('PARTIAL_TASK');
    const cached = {
      ...checked,
      course_task_verification: {
        verified: true,
        version: 'course-task-review-v1',
      },
    };
    expect(
      (
        validatedWritingResult(cached, {
          ...writingTask,
          course_grading_policy: 'course-evidence-v1',
        }) as any
      ).course_task_verification.verified,
    ).toBe(true);
  });
  it('ties read-aloud task achievement to measured reference coverage', () => {
    const value: any = result();
    value.azure_assessments[0].assessment.completeness = 20;
    expect(() =>
      validatedSpeakingResult(value, 'READ_ALOUD', 'PRACTICAL', {
        ...task,
        exercise_type: 'READ_ALOUD',
      }),
    ).toThrow('COURSE_ACOUSTIC_SCORE_MISMATCH');
  });
  it('automatically retries temporary outages without recording zero', () => {
    const retry = courseGradingRetry('PROVIDER_UNAVAILABLE', 1, 1000);
    expect(retry.status).toBe('PENDING');
    expect(retry.next_grading_at!.getTime()).toBe(31000);
    expect(retry).not.toHaveProperty('final_score');
    expect(courseGradingRetry('PROVIDER_UNAVAILABLE', 20, 1000).status).toBe(
      'PENDING',
    );
  });
  it('preserves the waiting state when verification needs review', () => {
    expect(courseGradingRetry('COURSE_AUDIO_REVIEW_REQUIRED', 1).status).toBe(
      'REVIEW_REQUIRED',
    );
    expect(courseGradingRetry('COURSE_ASSESSMENT_UNRESOLVED', 3).status).toBe(
      'REVIEW_REQUIRED',
    );
    const snapshot: any = {
      required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
      weights: { LISTENING: 1, READING: 1, SPEAKING: 1, WRITING: 1 },
      passing_score: 70,
    };
    expect(
      aggregateCourseScores(snapshot, {
        LISTENING: 90,
        READING: 90,
        WRITING: 90,
      }),
    ).toMatchObject({ score: null, is_passed: null });
  });
  it('does not recover a failed course grade from unreviewed model text', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    const writingTask = { ...feedbackTask, grading_version: 'writing-v4', course_grading_policy: 'course-evidence-v1' };
    const prior = { status: 'FAILED', input_data: writingTask, output_data: {}, created_at: new Date() };
    service.evaluationModel = { findOne: () => ({ sort: () => ({ lean: async () => prior }) }) };
    service.usageLogModel = { find: jest.fn() };
    expect(await service.recoverWritingEvaluation({ source_service: 'COURSE' }, 'learner', writingTask, 'prompt')).toBeNull();
    expect(service.usageLogModel.find).not.toHaveBeenCalled();
  });
  it('never falls back to AI-only grading for a course when Azure is disabled', async () => {
    const service: any = Object.create(AiEvaluationService.prototype);
    service.azureGrader = { enabled: () => false };
    service.aiEngineService = { generateMultimodalCompletion: jest.fn() };
    service.evaluationModel = {
      findOne: () => ({ sort: async () => null }),
      create: async (value) => ({ _id: 'evaluation', ...value }),
    };
    service.aiQuotaService = {
      checkAndDeductQuota: async () => ({ accessLogId: 'receipt' }),
      recordExecution: async () => {},
    };
    service.usageLogModel = { create: async () => {} };
    const evaluated = await service.evaluateSpeaking(
      {
        source_service: 'COURSE',
        source_type: 'SPEAKING_ATTEMPT',
        source_id: 'submission',
        evaluation_type: 'SPEAKING',
        input_data: { ...task, audio_data: 'a'.repeat(200) },
      },
      'learner',
    );
    expect(evaluated.status).toBe('FAILED');
    expect(evaluated.error_message).toBe('COURSE_AZURE_REQUIRED');
    expect(
      service.aiEngineService.generateMultimodalCompletion,
    ).not.toHaveBeenCalled();
  });
});
