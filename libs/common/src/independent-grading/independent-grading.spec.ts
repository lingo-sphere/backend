import { MongoMemoryServer } from 'mongodb-memory-server';
import { createConnection, Connection, Model } from 'mongoose';
import { IndependentGradingService } from './independent-grading.service';
import { independentAssessmentSchema, independentCaseSchema } from './independent-grading.module';
import { independentSessionSource, independentSkillSource, independentSourceHash } from './independent-grading.util';
import { fixedRubric, gradeFixedRubric } from './fixed-rubric.util';
import { deriveConsensus } from './consensus.util';

jest.setTimeout(120000);
const task = { task_prompt: 'Describe your room.', exercise_type: 'DESCRIBE_PICTURE' };
const row = { skill: 'WRITING', task_snapshot: task, content: 'My room has a desk and a bed.', ai_score: 92,
  transcription: 'MODEL TRANSCRIPT', ai_evaluation: { detailed_feedback: 'MODEL FEEDBACK' }, user_email: 'private@example.test' };
function teacherInput(source: any, score: number, outcome = score >= 80 ? 'ON_TASK' : 'PARTIAL') {
  const rubric = source.fixed_rubric;
  return { criteria_scores: Object.fromEntries(rubric.criteria.map(c => [c.key, c.applicable ? c.key === 'task_achievement' && ['OFF_TOPIC', 'UNGRADABLE'].includes(outcome) ? 0 : score : null])),
    task_assessment: { outcome, reason: 'Checked original response.', requirements: rubric.task_policy.requirements.map(r => ({ requirement_id: r.id,
      status: ['OFF_TOPIC', 'UNGRADABLE'].includes(outcome) ? 'MISSING' : outcome === 'ON_TASK' ? 'MET' : 'PARTIAL',
      evidence: ['OFF_TOPIC', 'UNGRADABLE'].includes(outcome) ? [] : [row.content] })) } };
}
const vote = (score: number, outcome: string, i: number) => ({ reviewer_id: `t${i}`, score, outcome, assessment: { feedback: `Review ${i}` }, submitted_at: new Date() });

describe('fixed rubric and deterministic consensus', () => {
  it.each(['WRITING', 'SPEAKING'])('always renders six fixed criteria and R0 for legacy %s', skill => {
    const source = independentSkillSource({ skill, task_snapshot: null, content: row.content });
    expect(source.fixed_rubric.criteria).toHaveLength(6);
    expect(source.fixed_rubric.task_policy.requirements).toEqual([{ id: 'R0', text: 'Hoàn thành yêu cầu chính của đề bài' }]);
  });
  it('uses configured static email weights and keeps writing diagnostics at zero weight', () => {
    expect(fixedRubric('WRITING', { exercise_type: 'WRITE_EMAIL' }).criteria.map(c => c.weight)).toEqual([35, 15, 10, 15, 10, 15]);
    expect(fixedRubric('WRITING', task).criteria.map(c => c.weight)).toEqual([25, 25, 25, 25, 0, 0]);
  });
  it('hides scores, identities, transcripts, sample answers and answer keys in the allowlist', () => {
    const source = independentSkillSource(row);
    expect(JSON.stringify(source)).not.toMatch(/MODEL TRANSCRIPT|MODEL FEEDBACK|private@example|ai_score/);
    const objective = independentSessionSource({ score: 100, raw_questions: [{ question_text: 'Q', correct_answer: 'A', explanation: 'SECRET', options: [{ text: 'A', is_correct: true }] }], interim_answers: [{ question_index: 0, selected_index: 0, is_correct: true }] });
    expect(JSON.stringify(objective)).not.toMatch(/SECRET|correct_answer|is_correct|"score"/);
    expect(independentSourceHash(source)).toBe(independentSourceHash(independentSkillSource({ ...row, ai_score: 0 })));
  });
  it('does not expose USER example responses in authored dialogue', () => {
    const source = independentSkillSource({ skill: 'SPEAKING', task_snapshot: { exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: {
      turns: [{ turn_number: 1, speaker: 'AI', text_en: 'How can I help?' }, { turn_number: 2, speaker: 'USER', text_en: 'SECRET SAMPLE', user_guidance: { turn_goal_vi: 'Report a lost bag' } }],
    } }, dialogue_turns_results: [{ turn_number: 2, audio_url: '/audio', user_transcription: 'SECRET ASR' }] });
    expect(JSON.stringify(source)).not.toContain('SECRET');
    expect(source.fixed_rubric.task_policy.coverage_mode).toBe('TURN_COVERAGE');
  });
  it('validates quotes against the real writing and rejects inconsistent outcomes', () => {
    const source = independentSkillSource(row), input = teacherInput(source, 85);
    input.task_assessment.requirements[0].evidence = ['Invented sentence'];
    expect(() => gradeFixedRubric('WRITING', { ...task, student_submission: row.content }, input)).toThrow('Dẫn chứng');
    input.task_assessment.requirements[0].evidence = [row.content]; input.criteria_scores.task_achievement = 40;
    expect(() => gradeFixedRubric('WRITING', { ...task, student_submission: row.content }, input)).toThrow('Đáp ứng đầy đủ');
  });
  it('requires reference coverage and refuses technical-audio zeroing', () => {
    const t = { exercise_type: 'READ_ALOUD', source_text: 'Hello world.' }, source = independentSkillSource({ skill: 'SPEAKING', task_snapshot: t });
    const input: any = teacherInput(source, 85);
    expect(() => gradeFixedRubric('SPEAKING', t, input)).toThrow('độ bao phủ');
    input.reference_coverage = 90;
    expect(gradeFixedRubric('SPEAKING', t, input).score_policy.reason_code).toBe('REFERENCE_COVERAGE');
    const bad: any = teacherInput(source, 0, 'UNGRADABLE'); bad.ungradable_reason = 'TECHNICAL_AUDIO';
    expect(() => gradeFixedRubric('SPEAKING', t, bad)).toThrow('khôi phục');
  });
  it.each([[60, 70, 'FINALIZED', 65], [60, 71, 'ADJUDICATION_REQUIRED', null]])('two-rater boundary %s/%s', (a, b, status, score) => {
    const result = deriveConsensus([vote(Number(a), 'PARTIAL', 1), vote(Number(b), 'PARTIAL', 2)]);
    expect(result.grading_status).toBe(status); expect(result.consensus?.score ?? null).toBe(score);
  });
  it('requires adjudication for severe outcome conflict even below ten points', () => {
    expect(deriveConsensus([vote(0, 'OFF_TOPIC', 1), vote(8, 'PARTIAL', 2)]).grading_status).toBe('ADJUDICATION_REQUIRED');
  });
  it.each([[60, 80, 70, 70], [20, 90, 85, 88], [80, 20, 25, 23]])('closest pair / tie %s %s %s → %s', (a, b, c, expected) => {
    expect(deriveConsensus([vote(a, 'PARTIAL', 1), vote(b, 'PARTIAL', 2), vote(c, 'PARTIAL', 3)]).consensus.score).toBe(expected);
  });
  it('uses majority outcome, zeros negative majorities, and reapplies a configured partial cap', () => {
    expect(deriveConsensus([vote(0, 'OFF_TOPIC', 1), vote(80, 'ON_TASK', 2), vote(0, 'OFF_TOPIC', 3)]).consensus.score).toBe(0);
    const pair = deriveConsensus([vote(80, 'ON_TASK', 1), vote(78, 'PARTIAL', 2)], { partial_caps_enabled: true });
    expect(pair.consensus).toMatchObject({ score: 79, outcome: 'PARTIAL' });
  });
  it('resolves three distinct labels deterministically using the closer pair or median on a tie', () => {
    expect(deriveConsensus([vote(0,'OFF_TOPIC',1),vote(65,'PARTIAL',2),vote(85,'ON_TASK',3)]).consensus).toMatchObject({score:75,outcome:'PARTIAL'});
    expect(deriveConsensus([vote(0,'OFF_TOPIC',1),vote(10,'PARTIAL',2),vote(20,'ON_TASK',3)]).consensus).toMatchObject({score:10,outcome:'PARTIAL',method:'THREE_RATER_MEDIAN_TIE'});
  });
});

describe('blind multi-rater state with real Mongo atomic updates', () => {
  let mongo: MongoMemoryServer, connection: Connection, cases: Model<any>, records: Model<any>, service: IndependentGradingService;
  const source = independentSkillSource(row), key = 'PRACTICE:WRITING:one';
  const context = { ai_score: 100, ai_outcome: 'ON_TASK', kind: 'PRACTICE_RESULT', id: 'one' };
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); connection = await createConnection(mongo.getUri()).asPromise();
    cases = connection.model('IndependentCaseTest', independentCaseSchema); records = connection.model('IndependentAuditTest', independentAssessmentSchema);
    await Promise.all([cases.init(), records.init()]);
  });
  afterAll(async () => { await connection?.close(); await mongo?.stop() });
  beforeEach(async () => { await Promise.all([cases.deleteMany({}), records.deleteMany({})]); service = new IndependentGradingService(records, cases) });
  const open = (t: string) => service.open(key, t, source, context);
  const submit = (t: string, form: any, score: number, outcome?: string) => service.submit(key, t, source, task, {
    source_hash: form.source_hash, lease_token: form.lease_token, evidence_confirmed: true, prior_ai_exposure: false,
    feedback: `PRIVATE FEEDBACK ${t}`, teacher_grading: teacherInput(source, score, outcome),
  }, context);

  it('hides GV1 from GV2, defers updates after one vote, finalizes exactly once and locks GV3', async () => {
    const deliver = jest.fn(async () => undefined); service.registerDelivery('PRACTICE:', deliver);
    const first = await open('gv1'); await submit('gv1', first, 80);
    expect(deliver).not.toHaveBeenCalled();
    const second = await open('gv2');
    expect(second).toMatchObject({ grading_status: 'IN_PROGRESS', own_assessment: null, review_count: 1 });
    expect(JSON.stringify(second)).not.toMatch(/PRIVATE FEEDBACK gv1|ai_baseline|ai_gv1_discrepancy/);
    await expect(service.comparison(key, 'gv2')).rejects.toThrow();
    const done = await submit('gv2', second, 90);
    expect(done.grading_status).toBe('FINALIZED'); expect(deliver).toHaveBeenCalledTimes(1);
    expect((await cases.findOne({ source_key: key })).consensus.score).toBe(85);
    await expect(submit('gv1', first, 80)).rejects.toThrow();
    expect((await open('gv3')).can_submit).toBe(false);
    await expect(submit('gv3', first, 85)).rejects.toThrow();
  });
  it('allows only two concurrent reservations, then exactly one adjudicator; tie resolves to 70', async () => {
    const opened = await Promise.all(['a', 'b', 'c'].map(t => open(t)));
    const allowed = opened.map((f, i) => ({ f, t: ['a', 'b', 'c'][i] })).filter(r => r.f.can_submit);
    expect(allowed).toHaveLength(2);
    await Promise.all([submit(allowed[0].t, allowed[0].f, 60), submit(allowed[1].t, allowed[1].f, 80)]);
    expect((await cases.findOne()).grading_status).toBe('ADJUDICATION_REQUIRED');
    const thirds = await Promise.all(['d', 'e'].map(t => open(t)));
    expect(thirds.filter(f => f.can_submit)).toHaveLength(1);
    const chosen = thirds[0].can_submit ? 0 : 1;
    const result = await submit(['d', 'e'][chosen], thirds[chosen], 70);
    expect(result.grading_status).toBe('FINALIZED');
    expect((await cases.findOne()).consensus.score).toBe(70);
    expect((await cases.findOne()).votes).toHaveLength(3);
  });
  it('rejects duplicate simultaneous submissions from the same account', async () => {
    const f = await open('a'); const results = await Promise.allSettled([submit('a', f, 85), submit('a', f, 85)]);
    expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect((await cases.findOne()).votes).toHaveLength(1);
    expect(await records.countDocuments({ submitted_at: { $exists: true } })).toBe(1);
  });
  it('rejects a forged third submission while two eligible reviewers submit concurrently',async()=>{
    const first=await open('a'),second=await open('b');
    const results=await Promise.allSettled([submit('a',first,80),submit('b',second,90),submit('c',first,85)]);
    expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(2);
    expect((results[2] as PromiseRejectedResult).reason.getStatus()).toBe(409);
    expect((await cases.findOne()).votes).toHaveLength(2);
  });
  it('a stale tab cannot release a newer lease, and recorded exposure survives a missing audit projection',async()=>{
    const old=await open('a'),fresh=await open('a');
    await service.release(key,'a',false,old.lease_token);
    expect((await cases.findOne()).leases[0].token).toBe(fresh.lease_token);
    await service.release(key,'a',true);await records.deleteOne({reviewer_id:'a'});
    expect((await open('a')).can_submit).toBe(false);
    await expect(submit('a',fresh,85)).rejects.toThrow();
    expect(await service.triage([{id:'one',source_key:key,source_kind:'PRACTICE',since:'2026-12-01'}],'a')).toEqual([]);
  });
  it('does not freeze an unusable legacy prompt and redacts old list responses before blind grading',async()=>{
    const legacy=independentSkillSource({skill:'SPEAKING',task_snapshot:null});
    const form=await service.open('missing','a',legacy);
    expect(form.fixed_rubric.task_policy.requirements).toHaveLength(1);expect(form.can_submit).toBe(false);expect(await cases.countDocuments()).toBe(0);
    const hidden=await service.protectLegacyRows([{id:'one',ai_score:99,final_score:99,ai_feedback:{comment:'SECRET'},ai_evaluation:{score:99},teacher_score:90,whisper_transcript:'SECRET'}],'a',()=>key);
    expect(hidden[0]).toMatchObject({ai_score:null,final_score:null,blind_required:true});expect(JSON.stringify(hidden)).not.toContain('SECRET');expect(hidden[0].teacher_score).toBeUndefined();
  });
  it('releases abandoned reservations, rejects expired tokens and prohibits AI before submission', async () => {
    const f = await open('a'); await expect(service.noteExposure(key, 'a')).rejects.toThrow();
    await cases.updateOne({}, { $set: { 'leases.0.until': new Date(0) } });
    await expect(submit('a', f, 85)).rejects.toThrow('hết hạn');
    const fresh = await open('a'); expect(fresh.lease_token).not.toBe(f.lease_token);
    await service.release(key, 'a', true);
    expect((await open('a')).can_submit).toBe(false);
  });
  it('keeps finalization durable when delivery fails and retries idempotently', async () => {
    let applied = false; const handler = jest.fn(async () => { if (!applied) { applied = true; throw new Error('Course refresh unavailable') } });
    service.registerDelivery('PRACTICE:', handler);
    await submit('a', await open('a'), 80); await submit('b', await open('b'), 90);
    expect((await cases.findOne()).delivery_status).toBe('PENDING');
    expect((await cases.findOne()).grading_status).toBe('FINALIZED');
    await service.retryDeliveries(); expect((await cases.findOne()).delivery_status).toBe('APPLIED');
    expect(handler).toHaveBeenCalledTimes(2);
  });
  it('server triage filters finalized/own ratings and sorts neutral priorities without exposing scores', async () => {
    const candidates = ['open-practice','open-course','open-appeal','normal','check','third','final','own'].map((id, i) => ({ id, source_key: id,
      skill: 'WRITING', source_kind: id === 'open-course' ? 'COURSE_SKILL' : 'PRACTICE', has_appeal: id === 'open-appeal', since: `2026-12-01T00:00:0${i}Z` }));
    for (const id of ['normal','check','third','final','own']) await cases.create({ source_key: id, source_hash: id,
      grading_status: id === 'third' ? 'ADJUDICATION_REQUIRED' : id === 'final' ? 'FINALIZED' : 'IN_PROGRESS',
      ai_gv1_discrepancy: id === 'check', votes: [{ reviewer_id: id === 'own' ? 'viewer' : 'other', score: 44, assessment: { feedback: 'SECRET' } }] });
    const result = await service.triage(candidates, 'viewer');
    expect(result.map(r => r.id)).toEqual(['third','check','normal','open-course','open-appeal','open-practice']);
    expect(result[1].priority_badge).toBe('Ưu tiên kiểm tra');
    expect(JSON.stringify(result)).not.toMatch(/SECRET|ai_gv1_discrepancy|ai_score|"score"/);
  });
});
