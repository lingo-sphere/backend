import { createHash } from 'crypto';
import { AiEvaluationService } from './ai-evaluation.service';
import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { AzureSpeechService } from './azure-speech.service';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { analyzeSpeakingAudioQuality } from '@libs/common/src/utils/speaking-audio-quality.util';
import { confirmedSilentSpeakingAudio, silentSpeakingResult } from '@libs/common/src/utils/speaking-silence.util';
import { validatedSpeakingResult } from '@libs/common/src/utils/speaking-grading.util';
import { validatedDialogueAssessment } from '@libs/common/src/utils/speaking-dialogue-grading.util';
import { calculateExamSkillSectionScore } from '@apps/exam-service/src/utils/exam-sw-grading.util';
import { skillTaskScores } from '@apps/progress-service/src/services/course-assessment.util';
import { applySpeakingRubric } from '@apps/practice-service/src/modules/core/services/speaking-policy';
import { SkillSubmissionService } from '@apps/progress-service/src/services/skill-submission.service';
import { ObjectId } from 'mongodb';

// No anchor database, paid providers, or running services are used in these tests.
jest.mock('./calibration-anchor.service', () => ({ CalibrationAnchorService: class {} }));

const quiet = analyzeSpeakingAudioQuality(Buffer.alloc(32000 * 3));
const noisy = { ...quiet, rms_dbfs: -31.53, noise_floor_dbfs: -31.76 };
const audio = Buffer.alloc(300).toString('base64');
const hash = createHash('sha256').update(audio).digest('hex');
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const taskFor = (type = 'ANSWER_QUESTION', standard = 'PRACTICAL') => currentSpeakingTask({
  exercise_type: type, grading_standard: standard, task_prompt: 'Describe what you usually do on weekends.',
  reference_text: 'On weekends I visit my family and spend time reading books.',
  audio_data: audio, audio_mime_type: 'audio/wav',
  ...(type === 'SHORT_DIALOGUE' ? {
    dialogue_scenario: { turns: [
      { turn_number: 1, speaker: 'AI', text_en: 'What do you do on weekends?' },
      { turn_number: 2, speaker: 'USER', user_guidance: { turn_goal_vi: 'Nói về cuối tuần.' } },
      { turn_number: 4, speaker: 'AI', text_en: 'Who do you visit?' },
      { turn_number: 5, speaker: 'USER', user_guidance: { turn_goal_vi: 'Nói người bạn đến thăm.' } },
    ] },
    dialogue_turns_audio: [2, 5].map(turn_number => ({ turn_number, speaker: 'USER', audio_data: audio, mime_type: 'audio/wav' })),
  } : {}),
});

function modelSilence(task: ReturnType<typeof taskFor>) {
  const ids = task.exercise_type === 'SHORT_DIALOGUE' ? [2, 5] : [0];
  const value: any = silentSpeakingResult(task, ids.map(turn_number => ({ turn_number, quality: quiet, sha256: hash })));
  for (const key of ['assessment_method', 'acoustic_provider_version', 'audio_quality', 'audio_sha256', 'silent_recordings', 'course_task_verification']) delete value[key];
  if (task.exercise_type !== 'SHORT_DIALOGUE') delete value.acoustic_transcripts;
  value.language_control = { grammatical_accuracy: 'BREAKDOWN', lexical_resource: 'BREAKDOWN' };
  return value;
}

function fixture(source = 'PRACTICE', task = taskFor(), quality = quiet, enabled = true) {
  const azure = {
    enabled: () => enabled,
    inspectAudio: jest.fn(async () => ({ quality, sha256: hash, pcm: Buffer.alloc(32000 * 3) })),
    assess: jest.fn(async () => { throw new Error(enabled ? 'SPEAKING_AUDIO_REVIEW_REQUIRED' : 'AZURE_DISABLED'); }),
  };
  const complete = (json: any) => ({ success: true, json: clone(json), text: JSON.stringify(json),
    model: 'test-audio-model', provider: 'test', tokens_used: 0, input_tokens: 0, output_tokens: 0, cost_usd: 0, processing_time_ms: 1 });
  const engine = { generateMultimodalCompletion: jest.fn(async () => complete(modelSilence(task))) };
  if (task.exercise_type === 'SHORT_DIALOGUE') {
    engine.generateMultimodalCompletion.mockResolvedValueOnce(complete({ turns: modelSilence(task).acoustic_transcripts }));
  }
  const evaluations = { findOne: jest.fn(() => ({ sort: async () => null })), create: jest.fn(async row => ({ _id: 'evaluation-1', ...row })) };
  const grader = new AzureSpeakingGraderService(azure as any, engine as any);
  const service = new AiEvaluationService(evaluations as any, { create: jest.fn() } as any, engine as any,
    { checkAndDeductQuota: async () => ({ accessLogId: 'test-quota' }), recordExecution: jest.fn() } as any, {} as any, grader);
  jest.spyOn(service as any, 'transcribeWithWhisper').mockResolvedValue('');
  const evaluate = () => (service as any).evaluateSpeaking({ source_service: source, source_type: 'SPEAKING_ATTEMPT',
    source_id: 'submission-1', evaluation_type: 'SPEAKING', input_data: task }, 'user-1');
  return { service, azure, engine, grader, evaluate, task, evaluations, complete };
}

describe.each(['COURSE', 'EXAM', 'PRACTICE'])('%s confirmed silence', source => {
  it.each([
    ['ANSWER_QUESTION', 'PRACTICAL'], ['READ_ALOUD', 'PRACTICAL'],
    ['ANSWER_QUESTION', 'TOEIC'], ['READ_ALOUD', 'TOEIC'], ['OPINION_RESPONSE', 'TOEIC'],
  ])('completes %s (%s) with zero and no provider calls', async (type, standard) => {
    const f = fixture(source, taskFor(type, standard));
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data).toMatchObject({ overall_score: 0, raw_score: 0, transcript: '',
      speech_status: 'NO_SPEECH', assessment_method: 'LOCAL_SILENCE_ANALYSIS' });
    expect(f.azure.assess).not.toHaveBeenCalled();
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });

  it.each(['ANSWER_QUESTION', 'READ_ALOUD'])('lets the audio model confirm no speech over noise for %s', async type => {
    const f = fixture(source, taskFor(type), noisy);
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.overall_score).toBe(0);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
    expect(result.output_data.criteria_feedback.grammatical_accuracy.evidence).toEqual([]);
  });

  it('completes an all-silent dialogue with the authored turn numbers and no provider calls', async () => {
    const f = fixture(source, taskFor('SHORT_DIALOGUE'));
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    const output = validatedDialogueAssessment(result.output_data, [2, 5], undefined, f.task.dialogue_scenario.turns);
    expect(validatedSpeakingResult(output, 'SHORT_DIALOGUE', 'PRACTICAL', f.task).overall_score).toBe(0);
    expect(output.turn_evaluations.map(turn => [turn.turn_number, turn.response_quality_score])).toEqual([[2, 0], [5, 0]]);
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });

  it('also accepts a dialogue confirmed silent by the audio model', async () => {
    const f = fixture(source, taskFor('SHORT_DIALOGUE'), noisy);
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.overall_score).toBe(0);
    expect(f.engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
  });

  it('gives only the silent turn zero in a mixed dialogue', async () => {
    const f = fixture(source, taskFor('SHORT_DIALOGUE'), noisy);
    const value = modelSilence(f.task);
    delete value.speech_status;
    const transcript = 'I usually visit my grandparents on Sunday and we have lunch together at their house.';
    const heard = value.acoustic_transcripts;
    Object.assign(heard[1], { speech_status: 'SPEECH', transcript });
    Object.assign(value.turn_evaluations[1], { user_transcript: transcript, speech_status: 'SPEECH',
      goal_accomplished: 'PARTIAL', missing_content: ['Cần bổ sung chi tiết theo yêu cầu của lượt nói.'],
      language_control: { grammatical_accuracy: 'RECURRING_ERRORS', lexical_resource: 'RECURRING_ERRORS' },
      criteria_scores: Object.fromEntries(Object.keys(value.criteria_scores).map(key => [key, 65])),
      criteria_feedback: Object.fromEntries(Object.keys(value.criteria_scores).map(key => [key, {
        comment: 'Câu trả lời có ý chính nhưng cần bổ sung chi tiết.', evidence: [transcript],
      }])),
    });
    f.engine.generateMultimodalCompletion.mockReset()
      .mockResolvedValueOnce(f.complete({ turns: heard })).mockResolvedValueOnce(f.complete(value));
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.turn_evaluations.map(turn => turn.response_quality_score)).toEqual([0, 65]);
    expect(result.output_data.overall_score).toBeGreaterThan(0);
    expect(result.output_data.overall_score).toBeLessThan(65);
  });

  it('does not turn an unreadable recording into a zero', async () => {
    const f = fixture(source);
    f.azure.inspectAudio.mockRejectedValueOnce(new Error('AUDIO_DECODE_FAILED'));
    const result = await f.evaluate();
    expect(result.status).toBe('FAILED');
    expect(result.output_data.overall_score).toBeUndefined();
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });

  it('does not treat an uncertain empty transcript as confirmed silence', async () => {
    const f = fixture(source, taskFor(), noisy);
    const uncertain = modelSilence(f.task);
    uncertain.speech_status = 'UNINTELLIGIBLE';
    f.engine.generateMultimodalCompletion.mockResolvedValueOnce(f.complete(uncertain));
    const result = await f.evaluate();
    expect(result.status).toBe('FAILED');
    expect(result.output_data.overall_score).toBeUndefined();
  });

  it('keeps grading a normal spoken recording and reuses its PCM inspection', async () => {
    const quality = { ...quiet, usable: true, rejection_reason: undefined, rms_dbfs: -20, speech_duration_seconds: 3, active_speech_frames: 150 };
    const f = fixture(source, taskFor('READ_ALOUD'), quality);
    (f.azure.assess as jest.Mock).mockResolvedValueOnce({
      provider: 'AZURE_SPEECH', version: 'azure-speaking-v1', result_ids: ['azure-result'],
      transcript: f.task.reference_text, speech_status: 'SPEECH', confidence: 0.95,
      duration_seconds: 3, accuracy: 75, fluency: 70, completeness: 100,
      words: f.task.reference_text.split(' ').map(word => ({ word, accuracy: 75, error_type: 'None', phonemes: [] })),
      omitted_words: [], inserted_words: [],
    });
    const result = await f.evaluate();
    expect(result.status).toBe('COMPLETED');
    expect(result.output_data.overall_score).toBeGreaterThan(0);
    expect(result.output_data.assessment_method).toBe('REFERENCE_AND_ACOUSTICS');
    expect(f.azure.inspectAudio).toHaveBeenCalledTimes(1);
    expect(f.azure.assess).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ quality, pcm: expect.any(Buffer) }));
    expect(f.engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
});

describe('Speaking silence evidence and downstream scores', () => {
  it('does not declare steady noise, short recordings, clipping, or faint speech to be silence locally', () => {
    expect(confirmedSilentSpeakingAudio(quiet)).toBe(true);
    for (const report of [noisy, { ...quiet, duration_seconds: 0.1 }, { ...quiet, clipping_ratio: 0.4 },
      { ...quiet, active_speech_frames: 1, speech_duration_seconds: 0.02 }, { ...quiet, rejection_reason: 'EMPTY_OR_TOO_SHORT' as const }]) {
      expect(confirmedSilentSpeakingAudio(report)).toBe(false);
    }
  });

  it('accepts silence even when Azure recognition is disabled', async () => {
    const f = fixture('PRACTICE', taskFor(), quiet, false);
    expect((await f.evaluate()).status).toBe('COMPLETED');
    expect(f.azure.assess).not.toHaveBeenCalled();
  });

  it('rejects positive scores or invented words on a NO_SPEECH result', () => {
    const task = taskFor();
    for (const change of [{ transcript: 'Invented words' }, { overall_score: 20 },
      { criteria_scores: { ...modelSilence(task).criteria_scores, grammatical_accuracy: 20 } },
      { audio_evaluated: false }, { goal_accomplished: 'YES' }]) {
      expect(() => validatedSpeakingResult({ ...modelSilence(task), ...change }, task.exercise_type, 'PRACTICAL', task)).toThrow();
    }
  });

  it('requires local silence evidence for every authored dialogue turn', () => {
    const task = taskFor('SHORT_DIALOGUE');
    const result = silentSpeakingResult(task, [2, 5].map(turn_number => ({ turn_number, quality: quiet, sha256: hash })));
    result.silent_recordings.pop();
    expect(() => validatedSpeakingResult(result, task.exercise_type, 'PRACTICAL', task)).toThrow('SPEAKING_SILENCE_EVIDENCE_INVALID');
  });

  it('includes zero in exam totals, course task averages, and practice rubrics', async () => {
    const f = fixture();
    const result = (await f.evaluate()).output_data;
    expect(calculateExamSkillSectionScore({ aiScores: [0], totalQuestionsInSection: 1, answeredQuestionsInSection: 1, failedAiCount: 0 }))
      .toEqual({ raw_score: 0, scaled_score: 0 });
    expect(skillTaskScores({ speaking_tasks: [{}, {}] }, [
      { skill: 'SPEAKING', task_index: 0, final_score: 0 }, { skill: 'SPEAKING', task_index: 1, final_score: 80 },
    ])).toEqual({ SPEAKING: 40 });
    expect(applySpeakingRubric(result, f.task).overall_score).toBe(0);
  });

  it('persists a silent course submission as AI_GRADED and opens its teacher worksheet', async () => {
    const f = fixture('COURSE');
    const evaluation = await f.evaluate();
    const row: any = { _id: new ObjectId(), user_id: 'user-1', course_id: 'course-1',
      session_id: 'session-1', skill: 'SPEAKING', task_snapshot: f.task,
      audio_url: `data:audio/wav;base64,${audio}`, recording_refs: [],
      status: 'PROCESSING', ai_deadline_at: new Date(Date.now() + 300000) };
    const model: any = {
      findOneAndUpdate: jest.fn().mockResolvedValueOnce(row)
        .mockImplementation(async (_filter, update) => Object.assign(row, update.$set)),
      updateOne: jest.fn(async () => ({})),
      findById: jest.fn(() => ({ lean: async () => row })),
    };
    const outbox = { createEvent: jest.fn(async () => ({})) };
    const service = new SkillSubmissionService(model, {} as any, {} as any, outbox as any,
      { callService: async () => evaluation } as any, {} as any, {} as any);
    jest.spyOn(service as any, 'archiveCourseSubmission').mockResolvedValue(row);
    jest.spyOn(service as any, 'readAudio').mockResolvedValue({ data: audio, mime: 'audio/wav' });
    const finish = jest.spyOn(service as any, 'finishSession').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'deliverSpeakingSrsSync').mockResolvedValue(undefined);
    await (service as any).gradeSubmission(String(row._id));
    expect(row).toMatchObject({ status: 'AI_GRADED', ai_score: 0, final_score: 0, grading_error: null,
      grading_error_code: null, next_grading_at: null });
    expect(finish).toHaveBeenCalledWith('session-1');
    await expect(service.independentSubmission(String(row._id), { user_id: 'teacher-1', role: 'ADMIN' }))
      .resolves.toMatchObject({ status: 'AI_GRADED', final_score: 0 });
  });

  it('decodes a real silent WAV and grades it without Azure or a language model', async () => {
    const pcm = Buffer.alloc(32000);
    const wav = Buffer.alloc(44 + pcm.length);
    wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40); pcm.copy(wav, 44);
    const azure = new AzureSpeechService({ get: () => 'false' } as any, {} as any, {} as any, {} as any);
    const assess = jest.spyOn(azure, 'assess');
    const grader = new AzureSpeakingGraderService(azure, {} as any);
    const task = { ...taskFor(), audio_data: wav.toString('base64') };
    const completion = await grader.grade(task, { user_id: 'user-1', request_id: 'request-1', exercise_id: 'exercise-1' });
    expect(validatedSpeakingResult(completion.json, task.exercise_type, 'PRACTICAL', task).overall_score).toBe(0);
    expect(assess).not.toHaveBeenCalled();
  }, 30000);
});
