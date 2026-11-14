import 'reflect-metadata';
import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { SpeakingGrammarService } from './speaking-grammar.service';
import { GrammarPracticeService } from './grammar-practice.service';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { PracticeItemSchema } from '../schemas/practice-item.schema';
import { PracticeSessionSchema } from '../schemas/practice-session.schema';
import { PracticeAttemptSchema } from '../schemas/practice-attempt.schema';
import { GrammarKnowledgeSchema } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';

jest.setTimeout(120000);
describe('Speaking grammar: stored evidence to an owned ten-question session', () => {
  let mongo: MongoMemoryReplSet, db: Connection, writings: any, attempts: any, topics: any, items: any, sessions: any, grammarAttempts: any, profiles: any, service: SpeakingGrammarService;
  const issue = { kind: 'GRAMMAR', turn_number: 2, original: 'He go to school', corrected: 'He goes to school', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'Third-person singular agreement', practice: 'Describe his routine', source: 'AI_LANGUAGE' };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); db = await createConnection(mongo.getUri()).asPromise();
    writings = db.model('WritingSubmission', WritingSubmissionSchema);
    attempts = db.model('SpeakingAttempt', SpeakingAttemptSchema); topics = db.model('GrammarKnowledge', GrammarKnowledgeSchema);
    items = db.model('PracticeItem', PracticeItemSchema); sessions = db.model('PracticeSession', PracticeSessionSchema);
    grammarAttempts = db.model('PracticeAttempt', PracticeAttemptSchema); profiles = db.model('UserPracticeProfile', UserPracticeProfileSchema);
    const grammar = new GrammarPracticeService(items, sessions, grammarAttempts, topics, profiles, null, null, null, null);
    service = new SpeakingGrammarService(attempts, topics, grammar, writings);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([writings, attempts, topics, items, sessions, grammarAttempts, profiles].map(m => m.collection.deleteMany({}))); });
  async function fixture() {
    const topic = new Types.ObjectId(), attempt = new Types.ObjectId(), exercise = new Types.ObjectId();
    await topics.collection.insertOne({ _id: topic, code: 'AGREEMENT_SUBJECT_VERB_BASIC', name_en: 'Agreement', category: 'SENTENCE_STRUCTURE', cefr_level: 'A2', status: 'ACTIVE', isDeleted: false });
    await items.collection.insertMany(Array.from({ length: 10 }, (_, i) => ({ _id: new Types.ObjectId(), grammar_knowledge_id: String(topic), domain: 'GRAMMAR', cefr_level: 'A2', status: 'PUBLISHED', isDeleted: false,
      question_type: 'MULTIPLE_CHOICE', exercise_type: 'SENTENCE_STRUCTURE', question_text_en: `Question ${i}`, question_data: { options: [{ key: 'A', text: 'goes', is_correct: true }, { key: 'B', text: 'go', is_correct: false }] } })));
    await profiles.collection.insertOne({ user_id: 'owner', isDeleted: false, skills: { grammar: { unlocked_levels: ['A1', 'A2'] } } });
    await attempts.collection.insertOne({ _id: attempt, user_id: 'owner', exercise_id: String(exercise), status: 'COMPLETED', isDeleted: false, completed_at: new Date(), task_snapshot: { title: 'Daily routine' },
      ai_evaluation: { acoustic_provider_version: 'azure-speaking-v1', learning_issues: [issue], azure_assessments: [{ turn_number: 2, assessment: { mode: 'UNSCRIPTED', speech_status: 'SPEECH', confidence: .9, transcript: 'He go to school every morning.', words: [{ word: 'go', accuracy: 90 }] } }] } });
    const source = await service.source('owner', String(attempt));
    return { topic, attempt, source, issueId: source.issues[0].issue_id, dto: { session_key: 'source-grammar-session-key', topic_code: 'AGREEMENT_SUBJECT_VERB_BASIC' } };
  }
  it('reads only the authenticated learner’s completed attempt', async () => {
    const f = await fixture();
    await expect(service.source('other', String(f.attempt))).rejects.toMatchObject({ status: 404 });
    expect(f.source.issues[0].target.topic_code).toBe('AGREEMENT_SUBJECT_VERB_BASIC');
    expect(f.source.issues[0].mapping_status).toBe('MATCHED');
    await attempts.collection.updateOne({ _id: f.attempt }, { $set: { status: 'PENDING' } });
    await expect(service.source('owner', String(f.attempt))).rejects.toMatchObject({ status: 404 });
  });
  it.each([
    ['wrong turn', { 'ai_evaluation.azure_assessments.0.turn_number': 4 }],
    ['unreliable recognition', { 'ai_evaluation.azure_assessments.0.assessment.confidence': .2 }],
    ['uncertain quoted word', { 'ai_evaluation.azure_assessments.0.assessment.words.0.accuracy': 20 }],
    ['controlled reading', { 'ai_evaluation.azure_assessments.0.assessment.mode': 'SCRIPTED' }],
    ['missing literal quote', { 'ai_evaluation.azure_assessments.0.assessment.transcript': 'This is a different sentence.' }],
    ['legacy provider', { 'ai_evaluation.acoustic_provider_version': 'legacy' }],
  ])('does not route %s', async (_label, changes) => {
    const f = await fixture(); await attempts.collection.updateOne({ _id: f.attempt }, { $set: changes });
    const result = await service.source('owner', String(f.attempt));
    expect(result.issues[0]).toMatchObject({ mapping_status: 'UNVERIFIED', target: null });
    await expect(service.start('owner', String(f.attempt), f.issueId, f.dto)).rejects.toMatchObject({ status: 400 });
    expect(await sessions.countDocuments()).toBe(0);
  });
  it('ignores forged AI IDs and rejects a caller-selected unrelated topic', async () => {
    const f = await fixture(); await attempts.collection.updateOne({ _id: f.attempt }, { $set: { 'ai_evaluation.learning_issues.0.grammar_knowledge_id': String(new Types.ObjectId()), 'ai_evaluation.learning_issues.0.topic_code': 'ARTICLES_A_AN_THE' } });
    expect((await service.source('owner', String(f.attempt))).issues[0].target.topic_code).toBe('AGREEMENT_SUBJECT_VERB_BASIC');
    await expect(service.start('owner', String(f.attempt), f.issueId, { ...f.dto, topic_code: 'ARTICLES_A_AN_THE' })).rejects.toMatchObject({ status: 400 });
  });
  it('creates exactly ten topic-owned questions with immutable source, no fabricated results, and stable retries', async () => {
    const f = await fixture(), result = await service.start('owner', String(f.attempt), f.issueId, f.dto);
    expect(result.total_questions).toBe(10); expect(result.speaking_grammar_source).toMatchObject({ attempt_id: String(f.attempt), issue_id: f.issueId, original: issue.original });
    const stored = await sessions.findById(result.session_id).lean();
    expect(stored.grammar_snapshot.questions.every((q: any) => q.grammar_knowledge_id === String(f.topic))).toBe(true);
    expect((await service.start('owner', String(f.attempt), f.issueId, f.dto)).session_id).toBe(result.session_id);
    expect(await sessions.countDocuments()).toBe(1); expect(await grammarAttempts.countDocuments()).toBe(0);
  });
  it('does not reuse a session key belonging to another source attempt', async () => {
    const f = await fixture(); await service.start('owner', String(f.attempt), f.issueId, f.dto);
    const copy = await attempts.findById(f.attempt).lean(); copy._id = new Types.ObjectId();
    await attempts.collection.insertOne(copy);
    const next = await service.source('owner', String(copy._id));
    await expect(service.start('owner', String(copy._id), next.issues[0].issue_id, f.dto)).rejects.toMatchObject({ status: 409 });
  });
  it('requires ten published questions and respects level locks', async () => {
    const f = await fixture(); const first = await items.findOne(); await items.collection.updateOne({ _id: first._id }, { $set: { status: 'DRAFT' } });
    await expect(service.start('owner', String(f.attempt), f.issueId, f.dto)).rejects.toThrow('10');
    await items.collection.updateOne({ _id: first._id }, { $set: { status: 'PUBLISHED' } });
    await profiles.collection.updateOne({ user_id: 'owner' }, { $set: { 'skills.grammar.unlocked_levels': ['A1'] } });
    const prerequisite = new Types.ObjectId();
    await topics.collection.insertOne({ _id: prerequisite, code: 'A1_PREREQUISITE', name_en: 'Prerequisite', category: 'TENSES', cefr_level: 'A1', status: 'ACTIVE', isDeleted: false });
    await items.collection.insertMany(Array.from({ length: 10 }, (_, i) => ({ grammar_knowledge_id: String(prerequisite), domain: 'GRAMMAR', status: 'PUBLISHED', isDeleted: false, question_type: 'FILL_BLANK', question_text_en: `Prerequisite ${i}` })));
    await expect(service.start('owner', String(f.attempt), f.issueId, f.dto)).rejects.toMatchObject({ status: 403 });
  });
  async function writingFixture() {
    const f = await fixture();
    await writings.collection.insertOne({ _id: f.attempt, user_id: 'owner', exercise_id: f.attempt, status: 'COMPLETED',
      content: 'He go to school.', submitted_at: new Date('2026-11-14T01:02:03Z'), writing_source: { title: 'Writing source' },
      ai_evaluation: { grammar_errors: [{ category: 'GRAMMAR', rule_code: 'SUBJECT_VERB_AGREEMENT', original: issue.original, corrected: issue.corrected, explanation: issue.explanation }] } });
    const source = await service.source('owner', String(f.attempt), 'WRITING');
    return { ...f, source, issueId: source.issues[0].issue_id };
  }
  it('Writing: verifies the saved literal quote without requiring speech recognition', async () => {
    const f = await writingFixture();
    expect(f.source).toMatchObject({ source_kind: 'WRITING', recorded_at: '2026-11-14T01:02:03.000Z', issues: [expect.objectContaining({ mapping_status: 'MATCHED' })] });
    await expect(service.source('stranger', String(f.attempt), 'WRITING')).rejects.toMatchObject({ status: 404 });
    await writings.collection.updateOne({ _id: f.attempt }, { $set: { status: 'PENDING' } });
    await expect(service.source('owner', String(f.attempt), 'WRITING')).rejects.toMatchObject({ status: 404 });
  });
  it('Writing: creates and reloads ten questions with dated Writing provenance and stable retries', async () => {
    const f = await writingFixture();
    const first = await service.start('owner', String(f.attempt), f.issueId, f.dto, 'WRITING');
    const retry = await service.start('owner', String(f.attempt), f.issueId, f.dto, 'WRITING');
    expect(retry.session_id).toBe(first.session_id); expect(first.total_questions).toBe(10);
    expect(first.speaking_grammar_source).toMatchObject({ source_kind: 'WRITING', attempt_id: String(f.attempt), original: issue.original });
    expect(await grammarAttempts.countDocuments()).toBe(0);
    expect((await writings.findById(f.attempt).lean()).ai_evaluation.grammar_errors).toHaveLength(1);
  });
  it('Writing: cannot reuse a Speaking session key even when IDs and correction IDs coincide', async () => {
    const f = await writingFixture();
    // Match issue IDs artificially to verify the skill discriminator protects the session.
    const speaking = await service.source('owner', String(f.attempt));
    const previous = await service.start('owner', String(f.attempt), speaking.issues[0].issue_id, f.dto);
    await sessions.collection.updateOne({ _id: new Types.ObjectId(previous.session_id) }, { $set: { 'speaking_grammar_source.issue_id': f.issueId } });
    await expect(service.start('owner', String(f.attempt), f.issueId, f.dto, 'WRITING')).rejects.toMatchObject({ status: 409 });
  });
  it('Writing: rechecks evidence on start, blocks absent quotes and refuses caller-selected unrelated topics', async () => {
    const f = await writingFixture();
    await expect(service.start('owner', String(f.attempt), f.issueId, { ...f.dto, topic_code: 'ARTICLES_A_AN_THE' }, 'WRITING')).rejects.toMatchObject({ status: 400 });
    await writings.collection.updateOne({ _id: f.attempt }, { $set: { content: 'Entirely different writing.' } });
    await expect(service.start('owner', String(f.attempt), f.issueId, f.dto, 'WRITING')).rejects.toMatchObject({ status: 400 });
    expect(await sessions.countDocuments()).toBe(0);
  });

});
