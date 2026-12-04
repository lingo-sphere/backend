import { UserGamificationService } from './user-gamification.service';

describe('UserGamificationService.updateStreak', () => {
  const createService = (gamificationRecord: any) => {
    const userGamificationModel = {
      findOne: jest.fn().mockResolvedValue(gamificationRecord),
      create: jest.fn(),
    } as any;
    const xpLogModel = {} as any;
    const dailyActivityModel = {} as any;
    const dailyGoalModel = {} as any;
    const userProfileModel = {
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    } as any;
    const service = new UserGamificationService(
      userGamificationModel,
      xpLogModel,
      dailyActivityModel,
      dailyGoalModel,
      userProfileModel,
    );

    return { service, userProfileModel };
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([3, 4, 9, 19])('increments streak from %i on the next VN calendar day', async (currentStreak) => {
    // 2026-12-02 06:30:00 +07:00 === 2026-12-01 23:30:00 Z
    jest.useFakeTimers().setSystemTime(new Date('2026-12-01T23:30:00.000Z'));

    const record = {
      user_id: 'user-1',
      current_streak: currentStreak,
      longest_streak: currentStreak,
      streak_freezes_left: 2,
      last_streak_date: '2026-12-01',
      save: jest.fn().mockResolvedValue(undefined),
    };
    const { service, userProfileModel } = createService(record);

    const result = await service.updateStreak('user-1');

    expect(result.streakUpdated).toBe(true);
    expect(result.current_streak).toBe(currentStreak + 1);
    expect(result.longest_streak).toBe(currentStreak + 1);
    expect(result.is_new_record).toBe(true);
    expect(record.last_streak_date).toBe('2026-12-02');
    expect(record.save).toHaveBeenCalledTimes(1);
    expect(userProfileModel.updateOne).toHaveBeenCalledWith(
      { user_id: 'user-1' },
      { $set: { streak_count: currentStreak + 1 } },
    );
  });

  it('does not increment streak twice on the same VN calendar day', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-02T14:00:00.000Z')); // 21:00 VN

    const record = {
      user_id: 'user-1',
      current_streak: 4,
      longest_streak: 4,
      streak_freezes_left: 2,
      last_streak_date: '2026-12-02',
      save: jest.fn().mockResolvedValue(undefined),
    };
    const { service } = createService(record);

    const result = await service.updateStreak('user-1');

    expect(result.streakUpdated).toBe(false);
    expect(result.current_streak).toBe(4);
    expect(record.save).not.toHaveBeenCalled();
  });
});
