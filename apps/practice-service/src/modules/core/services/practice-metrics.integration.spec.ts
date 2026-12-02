import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { PracticeMetricsService } from './practice-metrics.service';
import {
  practiceDay,
  practiceRange,
  practiceDayStart,
} from '../utils/practice-period';

describe('canonical practice metrics', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    metrics: PracticeMetricsService;
  const user = 'learner',
    now = new Date('2026-12-01T10:00:00Z');
  const within = new Date('2026-12-01T08:00:00Z');
  const row = (extra = {}) => ({
    user_id: user,
    domain: 'GRAMMAR',
    is_correct: false,
    created_at: within,
    isDeleted: false,
    classification_snapshot: {
      grammar_knowledge_id: 'ARTICLES',
      context_id: 'OFFICE',
    },
    ...extra,
  });
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
  }, 60000);
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const c of await db.db.listCollections().toArray())
      await db.collection(c.name).deleteMany({});
    metrics = new PracticeMetricsService({ db } as any);
  });
  it('keeps explicit course and exam evidence outside practice totals', async () => {
    await db
      .collection('practice_attempts')
      .insertMany([
        row(),
        row({ source_type: 'COURSE' }),
        row({ source_type: 'EXAM' }),
      ]);
    expect(
      (await metrics.read(user, '7d', now)).skills.grammar.total_questions,
    ).toBe(1);
  });
  it('preserves legacy listening sentence criteria while separating blank words', async () => {
    await db.collection('listening_attempts').insertMany([
      {user_id:user,status:'COMPLETED',completed_at:within,total_correct:999,answers:[{blank_index:0,is_correct:true},{blank_index:1,is_correct:false}]},
      {user_id:user,status:'COMPLETED',completed_at:within,total_correct:999,full_sentence_answers:[{accuracy_percentage:80},{accuracy_percentage:50}]},
    ]);
    const s = await metrics.read(user,'7d',now);
    expect(s.skills.listening).toMatchObject({total_questions:2,correct_count:1,accuracy:50,dictation_words:2,dictation_accuracy:50});
  });
  it('uses one snapshot when a grade is committed while other collections are being read', async () => {
    await db.collection('practice_attempts').insertOne(row());
    let inserted = false;
    const proxy = {
      startSession: (options: any) => db.startSession(options),
      collection: (name: string) => {
        const collection = db.collection(name);
        if (name !== 'listening_attempts') return collection;
        return {
          aggregate: (pipeline: any, options: any) => ({
            toArray: async () => {
              if (!inserted) {
                inserted = true;
                await db
                  .collection('writing_submissions')
                  .insertOne({
                    user_id: user,
                    status: 'COMPLETED',
                    submitted_at: within,
                    overall_score: 80,
                    ai_evaluation: { overall_score: 80 },
                  });
              }
              return collection.aggregate(pipeline, options).toArray();
            },
          }),
        };
      },
    };
    const reader = new PracticeMetricsService({ db: proxy } as any);
    expect(
      (await reader.read(user, '7d', now)).skills.writing.total_submissions,
    ).toBe(0);
    expect(
      (await metrics.read(user, '7d', now)).skills.writing.total_submissions,
    ).toBe(1);
  });
  it('uses seven Vietnam calendar days and validates periods/dates', () => {
    const range = practiceRange('7d', now);
    expect(range.gte.toISOString()).toBe('2026-11-24T17:00:00.000Z');
    expect(practiceDay('2026-11-30T18:00:00Z')).toBe('2026-12-01');
    expect(() => practiceDayStart('2026-02-31')).toThrow();
    expect(() => practiceRange('invalid')).toThrow();
  });
  it('keeps grammar totals, topics, contexts, daily and dashboard identical', async () => {
    const sid = new Types.ObjectId();
    await db.collection('practice_sessions').insertOne({
      _id: sid,
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
    });
    await db
      .collection('practice_attempts')
      .insertMany([
        row({ session_id: sid }),
        row({ session_id: sid, is_correct: true }),
        row({ session_id: sid, is_correct: true }),
      ]);
    const snapshot = await metrics.read(user, '7d', now);
    expect(snapshot.skills.grammar).toMatchObject({
      total_questions: 3,
      total_attempts: 1,
      correct_count: 2,
      accuracy: 66.67,
    });
    expect(snapshot.grammar_context.by_grammar_topic.ARTICLES).toMatchObject({
      total: 3,
      correct: 2,
      accuracy: 66.67,
    });
    expect(snapshot.contexts[0]).toMatchObject({
      total_questions: 3,
      correct_count: 2,
      accuracy: 66.67,
    });
    const dashboard = metrics.dashboard(snapshot);
    expect(dashboard.growth_analytics.activity_overview).toMatchObject({
      this_week_questions: 3,
      this_week_correct: 2,
      this_week_accuracy: 66.67,
    });
    expect(metrics.dayView(snapshot, '2026-12-01').summary).toMatchObject({
      questions_attempted: 3,
      questions_correct: 2,
      accuracy: 66.67,
      exercises_completed: 1,
    });
  });
  it('excludes deleted, unfinished, foreign-user and out-of-window evidence', async () => {
    const sid = new Types.ObjectId();
    await db
      .collection('practice_sessions')
      .insertOne({ _id: sid, user_id: user, status: 'IN_PROGRESS' });
    await db
      .collection('practice_attempts')
      .insertMany([
        row(),
        row({ isDeleted: true }),
        row({ user_id: 'other' }),
        row({ session_id: sid }),
        row({ created_at: new Date('2026-11-24T16:59:59Z') }),
      ]);
    expect(
      (await metrics.read(user, '7d', now)).skills.grammar.total_questions,
    ).toBe(1);
  });
  it('uses completion time once instead of OR-ing creation and completion windows', async () => {
    await db.collection('reading_attempts').insertMany([
      {
        user_id: user,
        status: 'COMPLETED',
        created_at: new Date('2026-11-20T00:00:00Z'),
        completed_at: within,
        answers: [{ is_correct: true }],
      },
      {
        user_id: user,
        status: 'COMPLETED',
        created_at: within,
        completed_at: new Date('2026-11-20T00:00:00Z'),
        answers: [{ is_correct: true }],
      },
    ]);
    expect(
      (await metrics.read(user, '7d', now)).skills.reading.total_questions,
    ).toBe(1);
  });
  it('uses real reading answers instead of overlapping derived skill counters', async () => {
    await db.collection('reading_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
      skill_scores: {
        detail: { correct: 100, total: 100 },
        main_idea: { correct: 100, total: 100 },
      },
      total_questions: 999,
      correct_count: 999,
      answers: [{ is_correct: true }, { is_correct: false }],
    });
    expect((await metrics.read(user, '7d', now)).skills.reading).toMatchObject({
      total_questions: 2,
      correct_count: 1,
      accuracy: 50,
    });
  });
  it('counts zero and teacher-adjusted scores, excluding ungraded completed defaults', async () => {
    await db.collection('writing_submissions').insertMany([
      {
        user_id: user,
        status: 'COMPLETED',
        submitted_at: within,
        overall_score: 0,
        ai_evaluation: { overall_score: 0 },
      },
      {
        user_id: user,
        status: 'COMPLETED',
        submitted_at: within,
        overall_score: 90,
        final_score: 40,
        raw_score: 80,
        max_score: 200,
      },
      {
        user_id: user,
        status: 'COMPLETED',
        submitted_at: within,
        overall_score: 0,
      },
      {
        user_id: user,
        status: 'PENDING',
        submitted_at: within,
        overall_score: 100,
      },
    ]);
    const snapshot = await metrics.read(user, '7d', now);
    expect(snapshot.skills.writing).toMatchObject({
      total_submissions: 3,
      graded_attempts: 2,
      avg_score: 20,
      ungraded_submissions: 1,
    });
    expect(
      metrics.dashboard(snapshot).growth_analytics.activity_overview
        .this_week_questions,
    ).toBe(0);
  });
  it('does not count mirrored listening data or mix dictation words into question accuracy', async () => {
    const sid = new Types.ObjectId();
    await db.collection('practice_sessions').insertOne({
      _id: sid,
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
    });
    await db
      .collection('practice_attempts')
      .insertOne(
        row({ domain: 'LISTENING', session_id: sid, is_correct: true }),
      );
    await db.collection('listening_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      session_id: String(sid),
      completed_at: within,
      answers: [{ is_correct: true }],
    });
    await db.collection('dictation_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
      total_blanks: 10,
      correct_blanks: 5,
    });
    const snapshot = await metrics.read(user, '7d', now);
    expect(snapshot.skills.listening).toMatchObject({
      total_questions: 1,
      total_attempts: 2,
      accuracy: 100,
      dictation_words: 10,
      dictation_correct: 5,
      dictation_accuracy: 50,
    });
  });
  it('never lets an unrelated high score override a wrong pronunciation choice', async () => {
    await db.collection('pronunciation_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
      overall_score: 100,
      user_selected_option: 'B',
      is_minimal_pair_correct: false,
    });
    expect(
      (await metrics.read(user, '7d', now)).skills.pronunciation,
    ).toMatchObject({ total_questions: 1, correct_count: 0, accuracy: 0 });
  });
  it('does not invent level B1 when no level was recorded', async () => {
    await db.collection('practice_attempts').insertOne(row());
    expect(
      (await metrics.read(user, '7d', now)).levels.grammar,
    ).toBeUndefined();
  });
  it('does not turn missing correctness into an incorrect answer', async () => {
    const invalid: any = row();
    delete invalid.is_correct;
    await db.collection('practice_attempts').insertOne(invalid);
    const snapshot = await metrics.read(user, '7d', now);
    expect(snapshot.skills.grammar.total_questions).toBe(0);
    expect(snapshot.data_quality.invalid_units).toBe(1);
  });
  it('does not turn a voice transcription into a wrong choice by reading default booleans', async () => {
    await db.collection('pronunciation_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
      user_transcription: 'a valid spoken answer',
      is_transcription_correct: false,
      ai_evaluation: { overall_score: 85 },
      overall_score: 85,
    });
    expect(
      (await metrics.read(user, '7d', now)).skills.pronunciation.correct_count,
    ).toBe(1);
  });
  it('includes verified reviews, but keeps self reports out of objective accuracy', async () => {
    await db.collection('practice_review_events').insertMany([
      {
        ...row(),
        status: 'COMPLETED',
        source_type: 'PRACTICE_SESSION',
        occurred_at: within,
        server_verified: true,
        is_correct: true,
      },
      {
        ...row(),
        status: 'COMPLETED',
        source_type: 'PRACTICE_SESSION',
        occurred_at: within,
        server_verified: false,
        is_correct: true,
      },
    ]);
    const s = await metrics.read(user, '7d', now);
    expect(s.skills.grammar).toMatchObject({
      total_attempts: 2,
      total_questions: 1,
      correct_count: 1,
      accuracy: 100,
    });
    expect(s.grammar_context.by_grammar_topic.ARTICLES.total).toBe(1);
  });
  it('does not count vocabulary self ratings as quiz answers', async () => {
    await db.collection('vocabulary_stats_receipts').insertMany([
      {
        user_id: user,
        occurred_at: within,
        event: {
          duration_seconds: 20,
          quiz_attempts: 4,
          quiz_correct: 1,
          self_ratings: 20,
        },
      },
      {
        user_id: user,
        occurred_at: within,
        event: {
          duration_seconds: 10,
          quiz_attempts: 0,
          quiz_correct: 0,
          self_ratings: 10,
        },
      },
      { user_id: user, received_at: within },
    ]);
    const s = await metrics.read(user, '7d', now);
    expect(s.skills.vocabulary).toMatchObject({
      total_attempts: 2,
      total_questions: 4,
      correct_count: 1,
      accuracy: 25,
    });
    expect(s.data_quality.unsupported_vocabulary_receipts).toBe(1);
  });
  it('surfaces a stored reading counter mismatch while using original answers', async () => {
    await db.collection('reading_attempts').insertOne({
      user_id: user,
      status: 'COMPLETED',
      completed_at: within,
      total_questions: 10,
      correct_count: 10,
      answers: [{ is_correct: true }, { is_correct: false }],
    });
    const s = await metrics.read(user, '7d', now);
    expect(s.data_quality.counter_mismatches).toBe(1);
    expect(s.skills.reading).toMatchObject({
      total_questions: 2,
      correct_count: 1,
    });
  });
});
