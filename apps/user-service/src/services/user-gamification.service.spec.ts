import 'reflect-metadata';
import { Connection, createConnection } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { UserGamificationService } from './user-gamification.service';
import { UserGamificationSchema } from '../schemas/user-gamification.schema';
import { UserDailyActivitySchema } from '../schemas/user-daily-activity.schema';
import { UserDailyGoalSchema } from '../schemas/user-daily-goal.schema';
import { UserProfileSchema } from '../schemas/user-profile.schema';

jest.setTimeout(60000);

describe('UserGamificationService leaderboard role exclusion', () => {
  let mongo: MongoMemoryServer;
  let db: Connection;
  let service: UserGamificationService;
  let gamificationModel: any;
  let activityModel: any;
  let goalModel: any;
  let profileModel: any;

  const vnToday = () => new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().split('T')[0];

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    db = await createConnection(mongo.getUri()).asPromise();
    gamificationModel = db.model('UserGamification', UserGamificationSchema);
    activityModel = db.model('UserDailyActivity', UserDailyActivitySchema);
    goalModel = db.model('UserDailyGoal', UserDailyGoalSchema);
    profileModel = db.model('UserProfile', UserProfileSchema);
    service = new UserGamificationService(
      gamificationModel,
      activityModel,
      goalModel,
      profileModel,
    );
  });

  afterAll(async () => {
    await db?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      gamificationModel.deleteMany({}),
      activityModel.deleteMany({}),
      goalModel.deleteMany({}),
      profileModel.deleteMany({}),
    ]);
  });

  it('excludes ADMIN, INSTRUCTOR, custom staff, blocked, and deleted users from both streak and study_time leaderboards', async () => {
    const today = vnToday();

    await profileModel.create([
      {
        user_id: 'usr_admin_1',
        email: 'admin@test.local',
        full_name: 'Admin User',
        role: 'ADMIN',
        status: 'ACTIVE',
        streak_count: 99,
      },
      {
        user_id: 'usr_teacher_1',
        email: 'teacher@test.local',
        full_name: 'Instructor User',
        role: 'INSTRUCTOR',
        status: 'ACTIVE',
        streak_count: 88,
      },
      {
        user_id: 'usr_mod_1',
        email: 'mod@test.local',
        full_name: 'Reviewer Role',
        role: 'CONTENT_REVIEWER',
        status: 'ACTIVE',
        streak_count: 77,
      },
      {
        user_id: 'usr_blocked_1',
        email: 'blocked@test.local',
        full_name: 'Blocked Learner',
        role: 'STUDENT',
        status: 'BLOCKED',
        streak_count: 66,
      },
      {
        user_id: 'usr_deleted_1',
        email: 'deleted@test.local',
        full_name: 'Deleted Learner',
        role: 'STUDENT',
        status: 'ACTIVE',
        isDeleted: true,
        streak_count: 55,
      },
      {
        user_id: 'usr_student_1',
        email: 's1@test.local',
        full_name: 'Student One',
        role: 'STUDENT',
        status: 'ACTIVE',
        streak_count: 12,
      },
      {
        user_id: 'usr_student_2',
        email: 's2@test.local',
        full_name: 'Student Two',
        role: 'STUDENT',
        status: 'ACTIVE',
        streak_count: 5,
      },
    ]);

    await gamificationModel.create([
      { user_id: 'usr_admin_1', current_streak: 99, longest_streak: 99 },
      { user_id: 'usr_teacher_1', current_streak: 88, longest_streak: 88 },
      { user_id: 'usr_mod_1', current_streak: 77, longest_streak: 77 },
      { user_id: 'usr_blocked_1', current_streak: 66, longest_streak: 66 },
      { user_id: 'usr_deleted_1', current_streak: 55, longest_streak: 55 },
      { user_id: 'usr_student_1', current_streak: 12, longest_streak: 15 },
      { user_id: 'usr_student_2', current_streak: 5, longest_streak: 5 },
    ]);

    await activityModel.create([
      { user_id: 'usr_admin_1', activity_date: today, minutes_spent: 500 },
      { user_id: 'usr_teacher_1', activity_date: today, minutes_spent: 400 },
      { user_id: 'usr_mod_1', activity_date: today, minutes_spent: 300 },
      { user_id: 'usr_blocked_1', activity_date: today, minutes_spent: 250 },
      { user_id: 'usr_deleted_1', activity_date: today, minutes_spent: 200 },
      { user_id: 'usr_student_1', activity_date: today, minutes_spent: 45 },
      { user_id: 'usr_student_2', activity_date: today, minutes_spent: 90 },
    ]);

    // limit=2 verifies staff accounts don't starve the query limit before filtering
    const streakBoard = await service.getLeaderboard('streak', 2);
    expect(streakBoard.map((item) => item.user_id)).toEqual([
      'usr_student_1',
      'usr_student_2',
    ]);
    expect(streakBoard.map((item) => item.rank)).toEqual([1, 2]);

    const studyBoard = await service.getLeaderboard('study_time', 2);
    expect(studyBoard.map((item) => item.user_id)).toEqual([
      'usr_student_2',
      'usr_student_1',
    ]);
    expect(studyBoard.map((item) => item.rank)).toEqual([1, 2]);
    expect(studyBoard.map((item) => item.study_minutes)).toEqual([90, 45]);
  });
});
