import 'reflect-metadata';
import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SpeakingPracticeService } from './speaking-practice.service';
import { SpeakingExerciseSchema } from '../schemas/speaking-exercise.schema';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysisSchema } from '../schemas/speaking-analysis.schema';
import { SpeakingGradingRequestSchema } from '../schemas/speaking-grading-request.schema';
import { applySpeakingRubric, assessedDialogueTurns, speakingPolicy, validateDialogueInput } from './speaking-policy';
import { SPEAKING_CRITERIA } from '@libs/common/src/utils/speaking-grading.util';
import { AiEvaluationService } from '@apps/ai-service/src/services/ai-evaluation.service';
import { DiscoveryHttpError } from '@libs/config/src';

jest.setTimeout(120000);
describe('Speaking session policy and authoritative grading', () => {
  let mongo: MongoMemoryServer, db: Connection, service: any, exercises: any, attempts: any;
  const audio = `data:audio/webm;base64,${Buffer.alloc(800, 1).toString('base64')}`;
  const output = () => ({ goal_accomplished: 'YES', missing_content: [], audio_evaluated: true, overall_score: 80, transcript: 'An actual acoustic transcript.', detailed_feedback: 'Audio reviewed.', criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(k => [k, 80])), strengths: [], weaknesses: [], actionable_tips: [] });
  const dialogueOutput = (turns: any[]) => ({ ...output(),
    acoustic_transcripts: turns.map(turn => ({ turn_number: turn.turn_number, audio_evaluated: true, speech_status: 'SPEECH', transcript: turn.user_transcript, pronunciation_observation: 'Audible pronunciation evidence.', fluency_observation: 'Audible timing evidence.' })),
    turn_evaluations: turns.map(turn => ({ ...turn, audio_evaluated: true, goal_accomplished: turn.goal_accomplished || 'YES', missing_content: turn.goal_accomplished && turn.goal_accomplished !== 'YES' ? ['Missing required detail.'] : [], feedback: 'Evidence-based turn feedback.',
      criteria_scores: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, key === 'task_achievement' ? turn.goal_accomplished === 'NO' ? 20 : turn.goal_accomplished === 'PARTIAL' ? 60 : 80 : key === 'fluency' ? turn.fluency_score ?? 80 : 80])),
      criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, { comment: 'Audio-based criterion feedback.', evidence: [turn.user_transcript] }])) })),
  });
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
      configService: { get: jest.fn(() => undefined) },
      transcribeAudioWithWhisper: jest.fn(async () => ({ transcript: '', wordCount: 0 })), uploadUserRecordingToR2: jest.fn(async () => null),
      speakingAdminService: { targetOptions: jest.fn(async (kind: string, dto: any) => ({ items: dto.ids.split(',').map(value => ({ value, label_en: `${kind} target`, unavailable: false })) })) },
      profileService: { updateSpeakingStats: jest.fn() }, speakingProfileService: { updateProfileFromAnalysis: jest.fn() },
      srsService: { recordSpeakingReview: jest.fn(), getSpeakingSrsItems: jest.fn(async () => []) }, outboxService: { createEvent: jest.fn() },
    });
    await service.gradingRequests.init(); await attempts.init();
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => {
    await Promise.all([exercises.deleteMany({}), attempts.deleteMany({}), service.gradingRequests.deleteMany({}), db.collection('speaking_recording_sessions').deleteMany({})]);
    service.uploadUserRecordingToR2.mockReset().mockResolvedValue(null);
    service.transcribeAudioWithWhisper.mockClear(); service.outboxService.createEvent.mockClear();
    service.configService.get.mockReturnValue(undefined);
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
  it.each([
    'Bạn đã sử dụng hết 15 câu hỏi miễn phí trong ngày dành cho Gia sư AI.',
    'Bạn đã hết lượt chấm AI trong tháng (hạn mức 15 lượt).',
  ])('retains quota denial and recording instead of reporting an acoustic outage: %s', async message => {
    const ex = await exercise();
    discovery.callService.mockRejectedValueOnce(new DiscoveryHttpError(403, { message }));
    await expect(licensedSubmit(ex, { exercise_id: String(ex._id), request_id: 'speaking-quota-denied', audio_data: audio, recording_duration_seconds: 4 })).rejects.toMatchObject({ status: 403 });
    const status = await service.speakingGradingStatus('learner', 'speaking-quota-denied');
    expect(status).toMatchObject({ status: 'FAILED', error_code: 'AI_QUOTA_EXCEEDED' });
    expect(status.error).toContain('hết lượt chấm AI');
    expect(status.error).not.toContain('Chưa chấm được bài nói');
    const saved = await service.gradingRequests.findOne({ request_id: 'speaking-quota-denied' }).lean();
    expect(saved.input.audio_data).toBe(audio);
    expect(await attempts.countDocuments()).toBe(0);
  });
  it('distinguishes access denial from quota denial', async () => {
    const ex = await exercise();
    discovery.callService.mockRejectedValueOnce(new DiscoveryHttpError(403, { message: 'Tài khoản AI đang bị tạm khóa.' }));
    await expect(licensedSubmit(ex, { exercise_id: String(ex._id), request_id: 'speaking-access-denied', audio_data: audio, recording_duration_seconds: 4 })).rejects.toMatchObject({ status: 403 });
    expect(await service.speakingGradingStatus('learner', 'speaking-access-denied')).toMatchObject({ error_code: 'AI_ACCESS_DENIED' });
  });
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
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: dialogueOutput([{ turn_number: 2, user_transcript: 'Actual response', goal_accomplished: 'NO', fluency_score: 22 }]) });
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
    const ai = new AiEvaluationService({ findOne: () => ({ sort: async () => null }), create: async row => row } as any, { create: async () => ({}) } as any, engine as any, { checkAndDeductQuota: async () => ({}), recordExecution: jest.fn() } as any, {} as any);
    const image = { mime_type: 'image/png', data: 'aW1hZ2U=' };
    const result = await ai.evaluateSubmission({ source_service: 'PRACTICE', source_type: 'SPEAKING_ATTEMPT', source_id: 'picture-test', evaluation_type: 'SPEAKING', input_data: { exercise_type: 'DESCRIBE_PICTURE', audio_data: audio, audio_mime_type: 'audio/webm;codecs=opus', task_image: image, target_phonetics: ['short vowels'], dialogue_scenario: { setting: 'Airport' } } }, 'learner');
    expect(result.status).toBe('COMPLETED');
    const [parts, prompt] = (engine.generateMultimodalCompletion.mock.calls as any)[0];
    expect(parts).toContainEqual({ inlineData: { mimeType: 'image/png', data: image.data } });
    expect(parts.some(p => p.inlineData?.mimeType === 'audio/webm')).toBe(true);
    expect(prompt).toContain('short vowels'); expect(prompt).toContain('Airport');
  });
  const conversation = () => ({ setting: 'Airport', user_role: 'Passenger', ai_role: 'Agent', turns: [
    { turn_number: 1, speaker: 'AI', text_en: 'Hello.' },
    { turn_number: 2, speaker: 'USER', text_en: 'Sample response' },
    { turn_number: 3, speaker: 'AI', text_en: 'Which date?' },
    { turn_number: 4, speaker: 'USER', text_en: 'Sample date' },
  ] });
  it('validates all dialogue audio before binding a session and keeps malformed submissions outside AI quota', async () => {
    const ex = await exercise({ exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: conversation() });
    const started = await session(ex, 'dialogue-correctable');
    const inputs = [{ turn_number: 2, audio_data: audio, speaking_duration_seconds: 4, recording_take_id: 'take-dialogue-two' }, { turn_number: 4, audio_data: audio, speaking_duration_seconds: 4, recording_take_id: 'take-dialogue-four' }];
    for (const turn of inputs) await service.reserveRecordingTake('learner', started.recording_session_id, turn);
    const base = { exercise_id: String(ex._id), request_id: 'dialogue-invalid-input', recording_session_id: started.recording_session_id, difficulty_chosen: 'HARD', recording_duration_seconds: 8 };
    for (const turns of [inputs.slice(0, 1), [inputs[0], inputs[0]], [{ ...inputs[0], audio_data: 'blob:expired' }, inputs[1]], [{ ...inputs[0], speaking_duration_seconds: -1 }, inputs[1]], [{ ...inputs[0], mime_type: 'image/png' }, inputs[1]]]) {
      await expect(service.submitSpeakingAttempt('learner', { ...base, dialogue_turns_results: turns })).rejects.toThrow();
      expect((await db.collection('speaking_recording_sessions').findOne({ _id: started.recording_session_id })).submitted_request_id).toBeUndefined();
    }
    expect(discovery.callService).not.toHaveBeenCalled();
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: dialogueOutput([{ turn_number: 2, user_transcript: 'First reply' }, { turn_number: 4, user_transcript: 'Second reply' }]) });
    await service.submitSpeakingAttempt('learner', { ...base, request_id: 'dialogue-corrected', dialogue_turns_results: inputs });
    expect(await attempts.countDocuments()).toBe(1);
  });
  it('uses duration per turn, derives the total and preserves all playable recordings and AI-only judgments across retries', async () => {
    const ex = await exercise({ exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: conversation() });
    let uploaded = 0;
    service.uploadUserRecordingToR2.mockImplementation(async () => { const n = ++uploaded; return { media_id: `media-${n}`, storage_key: `saved/turn-${n}.webm`, url: `saved/turn-${n}.webm` }; });
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: dialogueOutput([{ turn_number: 2, user_transcript: 'My actual first reply', goal_accomplished: 'PARTIAL' }, { turn_number: 4, user_transcript: 'My actual second reply', goal_accomplished: 'YES' }]) });
    const input = { exercise_id: String(ex._id), request_id: 'dialogue-multiple-turns', recording_duration_seconds: 50,
      dialogue_turns_results: [{ turn_number: 2, audio_data: audio, speaking_duration_seconds: 4, user_transcription: 'FAKE' }, { turn_number: 4, audio_data: audio, speaking_duration_seconds: 5 }] };
    const result = await licensedSubmit(ex, input);
    expect(result.attempt.recording_duration_seconds).toBe(9);
    expect(result.attempt.audio_url).toBeFalsy();
    expect(result.attempt.dialogue_turns_results).toHaveLength(2);
    expect(result.attempt.task_snapshot.rubric.content).toBeGreaterThanOrEqual(30);
    expect(result.attempt.ai_evaluation.scoring_policy).toBe('speaking-task-gate-v1');
    expect(result.attempt.dialogue_turns_results[0]).toMatchObject({ turn_number: 2, user_transcription: 'My actual first reply', speaking_duration_seconds: 4, audio_url: 'saved/turn-1.webm', recording_media_id: 'media-1' });
    expect(result.attempt.dialogue_turns_results[1]).toMatchObject({ turn_number: 4, audio_url: 'saved/turn-2.webm' });
    expect(service.transcribeAudioWithWhisper).not.toHaveBeenCalled();
    expect(discovery.callService.mock.calls[0][2].body.input_data.words_per_minute).toBeUndefined();
    expect(service.uploadUserRecordingToR2).toHaveBeenCalledTimes(2);
    const beforeEvents = service.outboxService.createEvent.mock.calls.length;
    const retry = await service.submitSpeakingAttempt('learner', { ...input, recording_session_id: 'session-dialogue-multiple-turns', difficulty_chosen: 'HARD' });
    expect(String(retry.attempt._id)).toBe(String(result.attempt._id));
    expect(service.uploadUserRecordingToR2).toHaveBeenCalledTimes(2);
    expect(service.outboxService.createEvent.mock.calls.length).toBe(beforeEvents);
  });
  it('rejects missing duration for multi-turn recordings instead of comparing every turn to the whole conversation', () => {
    const ex = { dialogue_scenario: conversation() };
    expect(() => validateDialogueInput(ex, { recording_duration_seconds: 15, dialogue_turns_results: [{ turn_number: 2, audio_data: audio }, { turn_number: 4, audio_data: audio }] }, 10)).toThrow('thời lượng');
    expect(validateDialogueInput(ex, { dialogue_turns_results: [{ turn_number: 2, audio_data: audio, speaking_duration_seconds: 9 }, { turn_number: 4, audio_data: audio, speaking_duration_seconds: 9 }] }, 10)).toBe(18);
  });

  it('queues speaking durably and returns only the owners completed result without grading twice', async () => {
    const ex = await exercise();
    const dto = { exercise_id: String(ex._id), request_id: 'async-speaking-one', audio_data: audio, recording_duration_seconds: 4, async_grading: true };
    const queued = await licensedSubmit(ex, dto);
    expect(queued).toMatchObject({ status: 'PENDING' });
    expect(discovery.callService).not.toHaveBeenCalled();
    await expect(service.speakingGradingStatus('other-learner', dto.request_id)).rejects.toThrow('Không tìm thấy');
    await service.processQueuedSpeaking();
    const completed = await service.speakingGradingStatus('learner', dto.request_id);
    expect(completed.status).toBe('COMPLETED');
    const calls = discovery.callService.mock.calls.length;
    await service.processQueuedSpeaking();
    expect(discovery.callService).toHaveBeenCalledTimes(calls);
    expect(await attempts.countDocuments({ request_id: dto.request_id })).toBe(1);
  });

  it('persists verified vocabulary findings and prioritizes review even when overall performance is high', async () => {
    service.configService.get.mockReturnValue('true');
    const ex = await exercise();
    const issue = { kind: 'VOCABULARY', turn_number: 0, original: 'actual', corrected: 'real', category: 'WORD_CHOICE', explanation: 'Meaning in context.', practice: 'Compare two sentences.', source: 'AI_LANGUAGE' };
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: { ...output(), acoustic_provider_version: 'azure-speaking-v1', learning_issues: [issue], vocabulary_errors: [issue] } });
    const result = await licensedSubmit(ex, { exercise_id: String(ex._id), request_id: 'personal-vocabulary-one', audio_data: audio, recording_duration_seconds: 4 });
    expect(result.attempt.overall_score).toBe(80);
    expect(service.transcribeAudioWithWhisper).not.toHaveBeenCalled();
    expect(result.attempt.grading_version).toBe('speaking-v3');
    expect(result.attempt.ai_evaluation.acoustic_provider_version).toBe('azure-speaking-v1');
    expect(result.analysis.learning_issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'VOCABULARY', original: 'actual' })]));
    expect(service.srsService.recordSpeakingReview).toHaveBeenLastCalledWith('learner', String(ex._id), 59, undefined, expect.objectContaining({ actual_overall_score: 80, review_reason: 'EVIDENCED_SPEAKING_ERRORS' }));
  });

  it('does not persist a high dialogue score with ordinal or missing turn evidence', async () => {
    const ex = await exercise({ exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: conversation() });
    const payload = { exercise_id: String(ex._id), request_id: 'bad-dialogue-evidence', dialogue_turns_results: [{ turn_number: 2, audio_data: audio, speaking_duration_seconds: 4 }, { turn_number: 4, audio_data: audio, speaking_duration_seconds: 4 }] };
    discovery.callService.mockResolvedValue({ status: 'COMPLETED', output_data: dialogueOutput([{ turn_number: 1, user_transcript: 'Wrong first turn' }, { turn_number: 2, user_transcript: 'Wrong second turn' }]) });
    await expect(licensedSubmit(ex, payload)).rejects.toThrow('Chưa chấm được');
    expect(await attempts.countDocuments()).toBe(0);
    expect(service.outboxService.createEvent).not.toHaveBeenCalled();
    const failed = await service.gradingRequests.findOne({ request_id: payload.request_id });
    expect(failed.status).toBe('FAILED');
    expect(failed.exercise_snapshot.rubric.content).toBeGreaterThanOrEqual(30);
  });

});
