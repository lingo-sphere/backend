import 'reflect-metadata';
import { SPEAKING_CRITERIA } from './speaking-grading.util';
import { dialogueAudioInput, dialogueRubric, ungroundedChoiceReplies, validatedAcousticTranscripts, validatedDialogueAssessment } from './speaking-dialogue-grading.util';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';

const ids = [2, 4, 6];
const audio = `data:audio/webm;base64,${Buffer.alloc(500, 1).toString('base64')}`;
const heard = () => ids.map(turn_number => ({ turn_number, audio_evaluated: true, speech_status: 'SPEECH', transcript: `Actual words from turn ${turn_number}`, pronunciation_observation: 'Some words are unclear; no reference words inferred.', fluency_observation: 'A hesitation was heard.' }));
const assessment = () => ({ audio_evaluated: true, overall_score: 99, transcript: 'An invented global transcript must not be used.', detailed_feedback: 'Cần hoàn thiện yêu cầu và ngắt nghỉ.', strengths: ['Có lời tiếng Anh liên quan.'], weaknesses: ['Thiếu chi tiết yêu cầu.'], actionable_tips: ['Nói rõ lựa chọn trước khi xác nhận.'], turn_evaluations: heard().map(turn => ({ turn_number: turn.turn_number, audio_evaluated: true, user_transcript: turn.transcript, goal_accomplished: 'PARTIAL', missing_content: ['Thiếu một yêu cầu bắt buộc.'], feedback: 'Chưa nói rõ yêu cầu bắt buộc.', criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, key === 'task_achievement' ? 50 : 60])), criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, { comment: 'Còn hạn chế, cần luyện thêm.', evidence: [turn.transcript] }])) })) });
const input = () => ({ exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: { turns: ids.flatMap(id => [{ turn_number: id - 1, speaker: 'AI', text_en: 'Bot reference must not appear in first pass' }, { turn_number: id, speaker: 'USER', text_en: 'Authored sample must not appear in first pass', user_guidance: { goal_vi: 'Yêu cầu dịch vụ cụ thể.' } }]) }, dialogue_turns_audio: ids.map(turn_number => ({ turn_number, speaker: 'USER', audio_data: audio, mime_type: 'audio/webm;codecs=opus' })) });

describe('Evidence-based dialogue grading', () => {
  it('rejects the observed ordinal numbering 1/2/3 instead of silently mapping it to 2/4/6', () => {
    const row = assessment(); row.turn_evaluations.forEach((turn, index) => turn.turn_number = index + 1);
    expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow('sai số lượt');
  });
  it('rejects missing, duplicate and foreign turn evidence', () => {
    for (const numbers of [[2, 4], [2, 2, 6], [2, 4, 8]]) {
      const row = assessment(); row.turn_evaluations = numbers.map(id => ({ ...row.turn_evaluations[0], turn_number: id }));
      expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow();
    }
  });
  it('does not let the assessment pass complete or replace the blind transcript with sample words', () => {
    const row = assessment(); row.turn_evaluations[1].user_transcript += ' Could you check all four tires please?';
    expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow('bị thay đổi');
  });
  it('rejects high content scores for partially completed or unfulfilled goals', () => {
    const row = assessment(); row.turn_evaluations[0].criteria_scores.task_achievement = 95;
    expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow('mâu thuẫn');
    row.turn_evaluations[0].goal_accomplished = 'NO'; row.turn_evaluations[0].criteria_scores.task_achievement = 50;
    expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow('mâu thuẫn');
  });
  it('requires feedback evidence for every criterion of every turn', () => {
    const row = assessment(); row.turn_evaluations[2].criteria_feedback.pronunciation.evidence = [];
    expect(() => validatedDialogueAssessment(row, ids, heard())).toThrow('minh chứng');
  });
  it('does not invent speech or award positive points to silence', () => {
    const acoustic = heard(); acoustic[0].speech_status = 'NO_SPEECH';
    expect(() => validatedAcousticTranscripts({ turns: acoustic }, ids)).toThrow('tạo lời');
    acoustic[0].transcript = '';
    const row = assessment(); row.turn_evaluations[0].user_transcript = '';
    expect(() => validatedDialogueAssessment(row, ids, acoustic)).toThrow('điểm dương');
  });
  it('aggregates all turns equally and uses the blind transcript instead of the model global guesses', () => {
    const result = validatedDialogueAssessment(assessment(), ids, heard());
    expect(result.criteria_scores.task_achievement).toBe(50);
    expect(result.overall_score).toBeLessThan(60);
    expect(result.ai_reported_overall_score).toBe(99);
    expect(result.transcript).toBe(heard().map(turn => turn.transcript).join(' '));
    expect(result.turn_evaluations.map(turn => turn.turn_number)).toEqual(ids);
    expect(validatedDialogueAssessment(result, ids).overall_score).toBe(result.overall_score);
  });
  it('always includes content at >=30% without changing relative weights of other configured criteria', () => {
    const rubric = dialogueRubric({ pronunciation: 20, fluency: 25, vocabulary: 20, grammar: 15, coherence: 20 });
    expect(rubric.content).toBe(30); expect(rubric.pronunciation).toBeCloseTo(14); expect(rubric.fluency).toBeCloseTo(17.5);
    expect(Object.values(rubric).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    expect(dialogueRubric({ content: 50, pronunciation: 50 }).content).toBe(50);
    expect(() => dialogueRubric({ content: -1 })).toThrow();
  });
  it('rejects incomplete audio before a provider call', () => {
    const task = input(); task.dialogue_turns_audio.pop();
    expect(() => dialogueAudioInput(task)).toThrow();
  });
  it('accepts a provider JSON array envelope while keeping the exact authored IDs', () => {
    expect(validatedAcousticTranscripts(heard(), ids).map(turn => turn.turn_number)).toEqual(ids);
  });
  it('does not credit a generic yes as selecting a required service, but keeps real yes/no confirmations valid', () => {
    const scenario = [{ turn_number: 3, speaker: 'AI', text_en: 'Would you like engine oil or tire pressure checked?' }, { turn_number: 4, speaker: 'USER', user_guidance: { goal_vi: 'Nhờ kiểm tra áp suất cả bốn lốp.' } }];
    const acoustic = heard(); acoustic[1].transcript = 'Yes, that would be helpful.';
    expect(ungroundedChoiceReplies(scenario, acoustic)).toEqual([4]);
    const row = assessment(); row.turn_evaluations[1].user_transcript = acoustic[1].transcript;
    expect(() => validatedDialogueAssessment(row, ids, acoustic, scenario)).toThrow('đồng ý chung chung');
    scenario[1].user_guidance.goal_vi = 'Đồng ý đề nghị hỗ trợ.';
    expect(ungroundedChoiceReplies(scenario, acoustic)).toEqual([]);
    scenario[1].user_guidance.goal_vi = 'Nhờ kiểm tra lốp.'; acoustic[1].transcript = 'Please check the tires.';
    expect(ungroundedChoiceReplies(scenario, acoustic)).toEqual([]);
  });
});

describe('Dialogue AI service orchestration', () => {
  function setup(first: any = { turns: heard() }, second: any = assessment()) {
    const completion = (json: any) => ({ success: true, json, text: JSON.stringify(json), model: 'fixture-audio-model', tokens_used: 120, input_tokens: 100, output_tokens: 20, cost_usd: 0.001, processing_time_ms: 200 });
    const engine = { generateMultimodalCompletion: jest.fn().mockResolvedValueOnce(completion(first)).mockResolvedValueOnce(completion(second)) };
    const quota = { checkAndDeductQuota: jest.fn(async () => ({ accessLogId: 'audit' })), recordExecution: jest.fn() };
    const ai = new AiEvaluationService({ findOne: () => ({ sort: async () => null }), create: jest.fn(async row => ({ ...row, _id: 'evaluation' })) } as any, { create: jest.fn() } as any, engine as any, quota as any, {} as any);
    const run = () => ai.evaluateSubmission({ source_service: 'PRACTICE', source_type: 'SPEAKING_ATTEMPT', source_id: 'dialogue-request', evaluation_type: 'SPEAKING', input_data: input() }, 'learner');
    return { run, engine, quota };
  }
  it('listens without the script, then grades the same audio using fixed transcripts; audits both calls under one quota', async () => {
    const { run, engine, quota } = setup(); const result = await run();
    expect(result.status).toBe('COMPLETED');
    expect(engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2);
    const [parts, prompt] = engine.generateMultimodalCompletion.mock.calls[0];
    expect(JSON.stringify([parts, prompt])).not.toContain('Authored sample');
    expect(JSON.stringify([parts, prompt])).not.toContain('Bot reference');
    expect(parts.filter(part => part.inlineData)).toHaveLength(3);
    expect(engine.generateMultimodalCompletion.mock.calls[1][1]).toContain(heard()[1].transcript);
    expect(quota.checkAndDeductQuota).toHaveBeenCalledTimes(1);
    expect(result.tokens_used).toBe(240); expect(result.cost_usd).toBeCloseTo(0.002);
    expect(result.output_data.criteria_scores.task_achievement).toBe(50);
    expect(quota.recordExecution).toHaveBeenCalledWith('audit', expect.objectContaining({ tokens_used: 240 }), expect.objectContaining({ status: 'SUCCESS' }));
  });
  it('does not start grading or report a score when the acoustic pass is incomplete', async () => {
    const { run, engine } = setup({ turns: heard().slice(0, 1) }); const result = await run();
    expect(result.status).toBe('FAILED'); expect(result.output_data).toEqual({});
    expect(result.error_message).toContain('số lượt');
    expect(engine.generateMultimodalCompletion).toHaveBeenCalledTimes(1);
  });
  it('stores failure and the real aggregate provider usage when assessment evidence is inconsistent', async () => {
    const second = assessment(); second.turn_evaluations[1].criteria_scores.task_achievement = 95;
    const { run, quota } = setup(undefined, second); const result = await run();
    expect(result.status).toBe('FAILED'); expect(result.output_data).toEqual({}); expect(result.tokens_used).toBe(240);
    expect(result.error_message).toContain('mâu thuẫn');
    expect(quota.recordExecution).toHaveBeenCalledWith('audit', expect.anything(), expect.objectContaining({ status: 'FAILED' }));
  });
});
