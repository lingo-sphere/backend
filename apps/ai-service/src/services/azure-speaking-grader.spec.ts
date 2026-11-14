import { AzureSpeakingGraderService } from './azure-speaking-grader.service';
import { SPEAKING_CRITERIA } from '@libs/common/src/utils/speaking-grading.util';
import { normalizeAzureAssessment } from '@libs/common/src/utils/azure-speaking.util';
const context = { user_id: 'learner', request_id: 'grading-request-one', exercise_id: 'exercise-one' };
const assessment = () => normalizeAzureAssessment([{ RecognitionStatus: 'Success', Duration: 2e7, NBest: [{ Display: 'He go to work.', Confidence: 0.9, PronunciationAssessment: { FluencyScore: 42 }, Words: ['He','go','to','work'].map((Word, i) => ({ Word, Offset: i * 5e6, Duration: 5e6, PronunciationAssessment: { AccuracyScore: [65,65,15,0][i], ErrorType: 'Mispronunciation' }, Phonemes: [] })) }] }], 2, '', 'en-US', ['azure-result']);
const language = () => ({ audio_evaluated: true, transcript: 'He go to work.', overall_score: 99, detailed_feedback: 'Cần sửa hòa hợp chủ vị.', criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, 90])), criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, { comment: 'Evidence', evidence: ['He go to work.'] }])), strengths: [], weaknesses: [], actionable_tips: [], grammar_errors: [{ turn_number: 0, original: 'He go', corrected: 'He goes', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'He cần động từ số ít.', practice: 'Đổi câu sang she và they.' }], vocabulary_errors: [] });
describe('Hybrid Azure speaking grading', () => {
  let azure: any, engine: any, service: AzureSpeakingGraderService;
  beforeEach(() => { azure = { enabled: () => true, assess: jest.fn(async () => assessment()) }; engine = { generateMultimodalCompletion: jest.fn(async () => ({ success: true, json: language(), text: '', model: 'language-model', tokens_used: 50, input_tokens: 30, output_tokens: 20, cost_usd: 0.001, processing_time_ms: 5 })) }; service = new AzureSpeakingGraderService(azure, engine); });
  it('v3 gates unrelated speech while preserving Azure audio scores', async () => {
    engine.generateMultimodalCompletion.mockImplementation(async () => ({ success: true, json: { ...language(), goal_accomplished: 'NO', missing_content: ['Chưa trả lời câu hỏi về kế hoạch cuối tuần.'], criteria_scores: { ...language().criteria_scores, task_achievement: 20 } }, model: 'fixture', tokens_used: 50, input_tokens: 30, output_tokens: 20, cost_usd: 0.001, processing_time_ms: 5 }));
    const grade: any = await service.grade({ exercise_type: 'ANSWER_QUESTION', task_prompt: 'What are your plans for the weekend?', task_policy_version: 'speaking-task-gate-v1', audio_data: 'audio' }, context);
    expect(grade.success).toBe(true); expect(grade.json.overall_score).toBe(0);
    expect(grade.json.criteria_scores.pronunciation).toBe(36.25);
    expect(grade.json.task_assessment.outcome).toBe('OFF_TOPIC');
    expect(azure.assess).toHaveBeenCalledTimes(1);
  });
  it('v3 unresolved goals get one language repair without another Azure assessment', async () => {
    engine.generateMultimodalCompletion.mockImplementation(async () => ({ success: true, json: { ...language(), goal_accomplished: 'UNCERTAIN', missing_content: [] }, model: 'fixture', tokens_used: 50, input_tokens: 30, output_tokens: 20, cost_usd: 0.001, processing_time_ms: 5 }));
    const grade: any = await service.grade({ exercise_type: 'ANSWER_QUESTION', task_prompt: 'Explain your opinion.', task_policy_version: 'speaking-task-gate-v1', audio_data: 'audio' }, context);
    expect(grade.success).toBe(false); expect(grade.json).toBeNull();
    expect(engine.generateMultimodalCompletion).toHaveBeenCalledTimes(2); expect(azure.assess).toHaveBeenCalledTimes(1);
  });
  it('locks pronunciation/fluency to audio measurements even if the language model suggests 90+', async () => {
    const result: any = await service.grade({ exercise_type: 'ANSWER_QUESTION', audio_data: 'audio' }, context);
    expect(result.json.criteria_scores).toMatchObject({ pronunciation: 36.25, fluency: 42 });
    expect(result.json.overall_score).toBeLessThan(80);
    expect(result.json.learning_issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'GRAMMAR', original: 'He go', corrected: 'He goes' }), expect.objectContaining({ kind: 'PRONUNCIATION', accuracy: 0, offset_seconds: 1.5 })]));
    expect(engine.generateMultimodalCompletion.mock.calls[0][0].some(part => part.inlineData)).toBe(false);
  });
  it('requires a real reading reference and does not silently switch to unscripted', async () => {
    await expect(service.grade({ exercise_type: 'READ_ALOUD', audio_data: 'audio' }, context)).rejects.toThrow('REFERENCE_REQUIRED'); expect(azure.assess).not.toHaveBeenCalled();
  });
  it('uses reference alignment for reading coverage, with grammar/vocabulary not applicable', async () => {
    azure.assess.mockResolvedValue({ ...assessment(), mode: 'SCRIPTED', completeness: 40, omitted_words: ['check','pressure'] });
    const result: any = await service.grade({ exercise_type: 'READ_ALOUD', audio_data: 'audio', reference_text: 'Please check the tire pressure' }, context);
    expect(result.json.criteria_scores).toMatchObject({ grammatical_accuracy: null, lexical_resource: null, task_achievement: 40 });
    expect(result.json.learning_issues.some(i => i.kind === 'GRAMMAR')).toBe(false);
    expect(result.json.learning_issues.some(i => i.category === 'OMISSION')).toBe(true);
  });
  it('does not fabricate an acoustic grade when Azure fails', async () => {
    azure.assess.mockRejectedValue(new Error('AZURE_TIMEOUT'));
    await expect(service.grade({ exercise_type: 'ANSWER_QUESTION', audio_data: 'audio' }, context)).rejects.toThrow('AZURE_TIMEOUT'); expect(engine.generateMultimodalCompletion).not.toHaveBeenCalled();
  });
});
