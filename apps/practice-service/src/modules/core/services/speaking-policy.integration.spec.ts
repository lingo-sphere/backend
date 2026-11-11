import 'reflect-metadata';
import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SpeakingPracticeService } from './speaking-practice.service';
import { SpeakingExerciseSchema } from '../schemas/speaking-exercise.schema';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysisSchema } from '../schemas/speaking-analysis.schema';
import { SpeakingGradingRequestSchema } from '../schemas/speaking-grading-request.schema';
import { applySpeakingRubric, assessedDialogueTurns, speakingPolicy } from './speaking-policy';
import { SPEAKING_CRITERIA } from '@libs/common/src/utils/speaking-grading.util';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';

jest.setTimeout(120000);
describe('Speaking session policy and authoritative grading', () => {
  let mongo: MongoMemoryServer, db: Connection, service: any, exercises: any, attempts: any;
  const audio = `data:audio/webm;base64,${Buffer.alloc(800, 1).toString('base64')}`;
  const output = () => ({ audio_evaluated: true, overall_score: 80, transcript: 'An actual acoustic transcript.', detailed_feedback: 'Audio reviewed.', criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, 80])), strengths: [], weaknesses: [], actionable_tips: [] });
  const discovery = { callService: jest.fn() };
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); db = await createConnection(mongo.getUri()).asPromise();
    exercises = db.model('SpeakingExercisePolicy', SpeakingExerciseSchema);
    attempts = db.model('SpeakingAttemptPolicy', SpeakingAttemptSchema);
    service = Object.create(SpeakingPracticeService.prototype);
    Object.assign(service, { speakingModel: exercises, speakingAttemptModel: attempts,
      speakingAnalysisModel: db.model('SpeakingAnalysisPolicy', SpeakingAnalysisSchema),
      gradingRequests: db.model('SpeakingRequestPolicy', SpeakingGradingRequestSchema),
      discoveryClientService: discovery, logger: { log: jest.fn(), warn: jest.fn() },
      transcribeAudioWithWhisper: async () => ({ transcript: '', wordCount: 0 }), uploadUserRecordingToR2: jest.fn(async () => null),
      speakingAdminService: { targetOptions: jest.fn(async (kind: string, dto: any) => ({ items: dto.ids.split(',').map(value => ({ value, label_en: `${kind} target`, unavailable: false })) })) },
      profileService: { updateSpeakingStats: jest.fn() }, speakingProfileService: { updateProfileFromAnalysis: jest.fn() },
      srsService: { recordSpeakingReview: jest.fn() }, outboxService: { createEvent: jest.fn() },
    });
    await service.gradingRequests.init(); await attempts.init();
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await Promise.all([exercises.deleteMany({}), attempts.deleteMany({}), service.gradingRequests.deleteMany({}), db.collection('speaking_recording_sessions').deleteMany({})]);
    discovery.callService.mockReset(); discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: output() });
  });
  async function exercise(extra = {}) { return exercises.create({ title: 'Policy fixture', exercise_type: 'ANSWER_QUESTION', status: 'PUBLISHED', preparation_time_seconds: 12, response_time_seconds: 10, ...extra }); }
  async function session(ex: any, id = 'session-policy-one') {
    return service.startRecordingSession('learner', { exercise_id: String(ex._id), recording_session_id: id, difficulty_chosen: 'HARD' });
  }
  async function licensedSubmit(ex: any, input: any) {
    const recording_session_id = `session-${input.request_id}`;
    await session(ex, recording_session_id);
    const turns = ex.exercise_type === 'SHORT_DIALOGUE' ? input.dialogue_turns_results : [{ turn_number: 0 }];
    for (const turn of turns) { turn.recording_take_id = `take-${turn.turn_number}-${input.request_id}`; await service.reserveRecordingTake('learner', recording_session_id, turn); }
    return service.submitSpeakingAttempt('learner', { ...input, recording_session_id, difficulty_chosen: 'HARD', ...(ex.exercise_type === 'SHORT_DIALOGUE' ? {} : { recording_take_id: turns[0].recording_take_id }) });
  }
  it('preserves zero, uses general fallback, and enforces concurrent take limits idempotently', async () => {
    const ex = await exercise({ tiered_time_limits: { hard: { preparation_time_seconds: 0, response_time_seconds: 10, show_hints: false, max_record_attempts: 1 } } });
    const started = await session(ex);
    expect(started.policy).toEqual({ preparation_time_seconds: 0, response_time_seconds: 10, show_hints: false, max_record_attempts: 1 });
    expect(speakingPolicy(ex, 'EASY').response_time_seconds).toBe(10);
    const result = await Promise.allSettled(['take-policy-one', 'take-policy-two'].map(recording_take_id => service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id, turn_number: 0 })));
    expect(result.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const accepted = (result.find(r => r.status === 'fulfilled') as PromiseFulfilledResult<any>).value;
    expect((await service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id: accepted.recording_take_id, turn_number: 0 })).count).toBe(1);
  });
  it('rejects wrong owners, wrong turns, expired sessions and bypassing configured limits', async () => {
    const ex = await exercise({ tiered_time_limits: { hard: { preparation_time_seconds: 0, response_time_seconds: 10, show_hints: false, max_record_attempts: 1 } } });
    const started = await session(ex);
    await expect(service.reserveRecordingTake('other', started.recording_session_id, { recording_take_id: 'take-policy-one', turn_number: 0 })).rejects.toThrow();
    await expect(service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id: 'take-policy-one', turn_number: 2 })).rejects.toThrow();
    await expect(service.submitSpeakingAttempt('learner', { exercise_id: String(ex._id), request_id: 'policy-bypass', audio_data: audio })).rejects.toThrow('phiên');
    await db.collection('speaking_recording_sessions').updateOne({ _id: started.recording_session_id }, { $set: { expires_at: new Date(0) } });
    await expect(service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id: 'take-policy-one', turn_number: 0 })).rejects.toThrow();
  });
  it('binds submission to reserved takes and duration and retries grading without consuming another take', async () => {
    const ex = await exercise(); const started = await session(ex);
    const input: any = { exercise_id: String(ex._id), request_id: 'policy-submit-one', recording_session_id: started.recording_session_id, difficulty_chosen: 'HARD', recording_take_id: 'take-policy-one', recording_duration_seconds: 4, audio_data: audio };
    await expect(service.submitSpeakingAttempt('learner', input)).rejects.toThrow('cấp phép');
    await service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id: input.recording_take_id, turn_number: 0 });
    await expect(service.submitSpeakingAttempt('learner', { ...input, recording_duration_seconds: 20 })).rejects.toThrow('thời gian');
    const first = await service.submitSpeakingAttempt('learner', input);
    const retry = await service.submitSpeakingAttempt('learner', input);
    expect(String(first.attempt._id)).toBe(String(retry.attempt._id)); expect(await attempts.countDocuments()).toBe(1);
    await expect(service.reserveRecordingTake('learner', started.recording_session_id, { recording_take_id: 'take-policy-two', turn_number: 0 })).rejects.toThrow();
    await expect(service.submitSpeakingAttempt('learner', { ...input, request_id: 'policy-submit-two' })).rejects.toThrow('đã nộp');
  });
  it('includes the actual picture and resolved target content in acoustic grading', async () => {
    const image = { mime_type: 'image/png', data: 'aW1hZ2U=' };
    discovery.callService.mockImplementation(async name => name === 'media' ? image : { status: 'COMPLETED', output_data: output() });
    const ex = await exercise({ exercise_type: 'DESCRIBE_PICTURE', prompt_media_id: new Types.ObjectId().toString(), target_lexical_item_ids: ['lexical'], target_phonetics_knowledge_ids: ['phonetics'], target_grammar_knowledge_ids: ['grammar'] });
    await licensedSubmit(ex, { exercise_id: String(ex._id), request_id: 'picture-policy', audio_data: audio });
    const aiCall = discovery.callService.mock.calls.find(call => call[0] === 'ai-service');
    expect(aiCall[2].body.input_data).toMatchObject({ task_image: image, target_keywords: ['lexical target'], target_grammar_names: ['grammar target'], target_phonetics: ['phonetics target'] });
  });
  it('stores only AI per-turn judgments/transcripts and playable audio, never blob URLs or submitted fake scores', async () => {
    const scenario = { setting: 'Airport', user_role: 'Passenger', ai_role: 'Agent', overall_goals_vi: ['Đổi vé'], turns: [{ turn_number: 1, speaker: 'AI', text_en: 'How can I help?' }, { turn_number: 2, speaker: 'USER', text_en: 'Authored sample', user_guidance: { goal_vi: 'Đổi vé' } }] };
    const ex = await exercise({ exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: scenario });
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: { ...output(), turn_evaluations: [{ turn_number: 2, user_transcript: 'Actual response', goal_accomplished: 'NO', fluency_score: 22 }] } });
    const result = await licensedSubmit(ex, { exercise_id: String(ex._id), request_id: 'dialogue-policy', audio_data: audio, dialogue_turns_results: [{ turn_number: 2, audio_data: audio, audio_url: 'blob:expired', user_transcription: 'FAKE', goal_accomplished: 'YES', turn_fluency_score: 100 }] });
    expect(result.attempt.dialogue_turns_results[0]).toMatchObject({ user_transcription: 'Actual response', goal_accomplished: 'NO', turn_fluency_score: 22, audio_url: audio });
    expect(discovery.callService.mock.calls[0][2].body.input_data.dialogue_scenario).toMatchObject({ user_role: 'Passenger', overall_goals_vi: ['Đổi vé'] });
    expect(assessedDialogueTurns(scenario.turns, [{ turn_number: 2, goal_accomplished: 'YES' }], [])[0].goal_accomplished).toBeUndefined();
  });
  it('applies explicit rubric weights, preserves AI score, converts points and excludes unassessed criteria', () => {
    const row = { ...output(), criteria_scores: { ...output().criteria_scores, pronunciation: 20, fluency: 60, grammatical_accuracy: null } };
    expect(applySpeakingRubric(row, { rubric: { pronunciation: 25, fluency: 25, grammar: 50 }, max_score: 5 })).toMatchObject({ ai_overall_score: 80, overall_score: 40, raw_score: 2, max_score: 5, scoring_policy: 'CUSTOM_RUBRIC' });
    expect(applySpeakingRubric(output(), {}).overall_score).toBe(80);
  });
  it('passes image bytes to the actual multimodal engine with scenario and phonetic context', async () => {
    const engine = { generateMultimodalCompletion: jest.fn(async () => ({ success: true, json: output() })), generateCompletion: jest.fn() };
    const ai = new AiEvaluationService({ create: async row => row } as any, { create: async () => ({}) } as any, engine as any, { checkAndDeductQuota: async () => ({}) } as any, {} as any);
    const image = { mime_type: 'image/png', data: 'aW1hZ2U=' };
    const result = await ai.evaluateSubmission({ source_service: 'PRACTICE', source_type: 'SPEAKING_ATTEMPT', source_id: 'picture-test', evaluation_type: 'SPEAKING', input_data: { exercise_type: 'DESCRIBE_PICTURE', audio_data: audio, audio_mime_type: 'audio/webm;codecs=opus', task_image: image, target_phonetics: ['short vowels'], dialogue_scenario: { setting: 'Airport' } } }, 'learner');
    expect(result.status).toBe('COMPLETED');
    const [parts, prompt] = (engine.generateMultimodalCompletion.mock.calls as any)[0];
    expect(parts).toContainEqual({ inlineData: { mimeType: 'image/png', data: image.data } });
    expect(parts.some(p => p.inlineData?.mimeType === 'audio/webm')).toBe(true);
    expect(prompt).toContain('short vowels'); expect(prompt).toContain('Airport');
  });
});
