import 'reflect-metadata';
import { Connection, createConnection } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { UserPracticeProfileSchema } from '../schemas/user-practice-profile.schema';
import { UserSkillDailySchema } from '../schemas/user-skill-daily.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserSkillDailyService } from './user-skill-daily.service';
import { VocabularyStatsConsumer } from './vocabulary-stats.consumer';

jest.setTimeout(120000);
describe('Vocabulary completion statistics receipts', () => {
  let mongo: MongoMemoryReplSet,
    db: Connection,
    profiles: any,
    daily: any,
    stats: UserPracticeProfileService,
    consumer: VocabularyStatsConsumer;
  const event = {
    event_id: 'vocabulary:' + 'a'.repeat(24),
    session_id: 'a'.repeat(24),
    user_id: 'owner',
    study_date: '2026-11-07',
    session_type: 'LEARN_NEW',
    duration_seconds: 60,
    learning_time_seconds: 60,
    review_time_seconds: 0,
    vocab_reviewed: 5,
    correct_count: 3,
    quiz_attempts: 4,
    quiz_correct: 3,
    self_ratings: 1,
  };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    profiles = db.model('UserPracticeProfile', UserPracticeProfileSchema);
    daily = db.model('UserSkillDaily', UserSkillDailySchema);
    await Promise.all([profiles.init(), daily.init()]);
    stats = Object.create(UserPracticeProfileService.prototype);
    Object.assign(stats, {
      profileModel: profiles,
      dailyService: new UserSkillDailyService(daily),
    });
    consumer = new VocabularyStatsConsumer({} as any, profiles, stats);
  });
  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    await profiles.deleteMany({});
    await daily.deleteMany({});
    await db.collection('vocabulary_stats_receipts').deleteMany({});
  });
  it('duplicate concurrent events update daily and profile exactly once, using actual quiz denominator', async () => {
    await Promise.all([consumer.apply(event), consumer.apply(event)]);
    const profile = await profiles.findOne();
    const day = await daily.findOne();
    expect(profile.skills.vocabulary.total_reviewed).toBe(5);
    expect(profile.skills.vocabulary.accuracy_rate).toBe(75);
    expect(profile.skills.vocabulary.total_quiz_attempts).toBe(4);
    expect(profile.skills.vocabulary.total_self_ratings).toBe(1);
    expect(day.attempts).toBe(4);
    expect(day.correct).toBe(3);
    expect(day.date).toBe('2026-11-07');
    expect(
      await db.collection('vocabulary_stats_receipts').countDocuments(),
    ).toBe(1);
  });
  it('failed aggregate update rolls back receipt and permits a later retry', async () => {
    const spy = jest
      .spyOn(profiles, 'updateOne')
      .mockRejectedValueOnce(new Error('profile unavailable') as never);
    await expect(consumer.apply(event)).rejects.toThrow('profile unavailable');
    spy.mockRestore();
    expect(await daily.countDocuments()).toBe(0);
    expect(
      await db.collection('vocabulary_stats_receipts').countDocuments(),
    ).toBe(0);
    await consumer.apply(event);
    expect(await daily.countDocuments()).toBe(1);
  });
  it('self ratings add study time and cards without inventing objective correct answers', async () => {
    await consumer.apply({
      ...event,
      quiz_attempts: 0,
      quiz_correct: 0,
      self_ratings: 5,
      correct_count: 0,
    });
    expect(
      (await profiles.findOne()).skills.vocabulary.total_quiz_attempts,
    ).toBe(0);
    expect(
      (await profiles.findOne()).skills.vocabulary.total_time_spent_seconds,
    ).toBe(60);
    expect((await daily.findOne()).attempts).toBe(0);
  });
  it('different completion events preserve both updates under concurrency', async () => {
    const second = {
      ...event,
      event_id: 'vocabulary:' + 'b'.repeat(24),
      session_id: 'b'.repeat(24),
    };
    await Promise.all([consumer.apply(event), consumer.apply(second)]);
    expect((await profiles.findOne()).skills.vocabulary.total_reviewed).toBe(
      10,
    );
    expect((await daily.findOne()).attempts).toBe(8);
  });
  it('refuses legacy unkeyed statistics instead of silently double counting them', async () => {
    await expect(
      consumer.apply({ userId: 'owner', wordsCount: 5 }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await daily.countDocuments()).toBe(0);
  });
});
