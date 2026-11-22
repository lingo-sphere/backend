import { createConnection, Connection, Schema } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { UserPracticeProfileService } from './user-practice-profile.service';

jest.setTimeout(120000);
describe('progress dashboard consistency', () => {
  let server: MongoMemoryReplSet; let db: Connection;
  beforeAll(async () => { server = await MongoMemoryReplSet.create({ replSet: { count: 1 } }); db = await createConnection(server.getUri()).asPromise(); });
  afterAll(async () => { await db?.close(); await server?.stop(); });
  it('does not count listening as reading and shows completed sessions and dictation in history', async () => {
    const generic = (name: string, collection: string) => db.model(name, new Schema({}, { strict: false, collection }));
    const profile = generic('DashboardProfileTest', 'user_practice_profiles');
    const attempts = generic('DashboardAttemptTest', 'practice_attempts');
    const items = generic('DashboardItemTest', 'practice_items');
    const readings = generic('DashboardReadingTest', 'reading_attempts');
    const now = new Date(), today = now.toISOString().slice(0, 10);
    await profile.collection.insertOne({ user_id: 'learner', skills: {}, weekly_comparison: { this_week: { listening: { attempts: 0 } } } });
    await db.db.collection('practice_sessions').insertOne({ user_id: 'learner', domain: 'LISTENING', status: 'COMPLETED', isDeleted: false, completed_at: now, exercise_type: 'QUESTION_RESPONSE', total_questions: 1, correct_answers: 1, score_percent: 100, metadata: { toeic_part: 2 } });
    await db.db.collection('dictation_attempts').insertOne({ user_id: 'learner', status: 'COMPLETED', isDeleted: false, completed_at: now, total_blanks: 2, correct_blanks: 1, score_percent: 50, total_time_seconds: 10 });
    const daily: any = { getUserDailyStats: jest.fn().mockResolvedValue([{ user_id: 'learner', date: today, skill: 'listening', questions_attempted: 3, questions_correct: 2, passages_completed: 2, time_spent_seconds: 10 }]), dailyModel: { updateOne: jest.fn() } };
    const service = new UserPracticeProfileService(profile as any, attempts as any, items as any, readings as any, daily, { getTopWeaknesses: jest.fn().mockResolvedValue([]) } as any, {} as any, {} as any);
    const result: any = await service.getDashboard('learner', '7d');
    const day = result.growth_analytics.time_growth.daily_breakdown_7d.find((x: any) => x.date === today);
    expect(day.skill_breakdown.reading.exercises).toBe(0);
    expect(day.skill_breakdown.listening.exercises).toBe(2);
    expect(result.weekly_comparison.this_week.listening.attempts).toBe(3);
    expect(result.growth_analytics.advanced_insights.behavioral_metrics.listening.total_completed).toBe(2);
    expect(result.recent_history.filter((x: any) => x.skill === 'listening')).toHaveLength(2);
    expect(result.recent_history.some((x: any) => x.review_url.includes('result_kind=dictation'))).toBe(true);
  });
});
