// Service xử lý thông tin tài khoản, thống kê học tập, thành tích và gói cước.

import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { IdempotencyService } from '@libs/common/src/idempotency/idempotency.service';
import { studyReminderScheduleKey } from '@libs/common/src/utils/study-reminder-schedule.util';
import { Cron } from '@nestjs/schedule';
import {
  normalizeToRelativePath,
  OutboxService,
  parseCsvFilter,
  RabbitMQService,
  ValidateObjectId,
} from '@libs/common/src';
import {
  UserProfile,
  UserProfileModel,
} from '@apps/user-service/src/schemas/user-profile.schema';
import {
  UserGamification,
  UserGamificationModel,
} from '@apps/user-service/src/schemas/user-gamification.schema';
import {
  UserSetting,
  UserSettingModel,
} from '@apps/user-service/src/schemas/user-setting.schema';
import {
  UserBehaviorTracking,
  UserBehaviorTrackingModel,
} from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import {
  UserSubscription,
  UserSubscriptionModel,
} from '@apps/user-service/src/schemas/user-subscription.schema';
import {
  SubscriptionPlan,
  SubscriptionPlanModel,
} from '@apps/user-service/src/schemas/subscription-plan.schema';
import {
  UserDailyActivity,
  UserDailyActivityModel,
} from '@apps/user-service/src/schemas/user-daily-activity.schema';
import {
  PaymentOrder,
  PaymentOrderModel,
  PaymentOrderStatus,
} from '@apps/user-service/src/schemas/payment-order.schema';
import {
  AdminActivityLogItem,
  AdminActivityPlanRef,
  AdminActivityProfileRef,
  getVietnamTodayBounds,
  mapBehaviorToActivity,
  mapPaidOrderToActivity,
  mapSubscriptionToActivity,
  mergeRecentActivities,
} from '@apps/user-service/src/utils/admin-activity.mapper';
import { CreateUserProfileDto } from '@apps/user-service/src/dto/create-user-profile.dto';
import { UpdateUserProfileDto } from '@apps/user-service/src/dto/update-user-profile.dto';
import { UpdateUserSettingsDto } from '@apps/user-service/src/dto/update-user-settings.dto';

@Injectable()
export class UserProfileService {
  private readonly logger = new Logger(UserProfileService.name);

  constructor(
    @InjectModel(UserProfile.name)
    private readonly userProfileModel: UserProfileModel,
    @InjectModel(UserGamification.name)
    private readonly userGamificationModel: UserGamificationModel,
    @InjectModel(UserSetting.name)
    private readonly userSettingModel: UserSettingModel,
    @InjectModel(UserBehaviorTracking.name)
    private readonly behaviorModel: UserBehaviorTrackingModel,
    @InjectModel(UserSubscription.name)
    private readonly subscriptionModel: UserSubscriptionModel,
    @InjectModel(SubscriptionPlan.name)
    private readonly subscriptionPlanModel: SubscriptionPlanModel,
    @InjectModel(UserDailyActivity.name)
    private readonly dailyActivityModel: UserDailyActivityModel,
    @InjectModel(PaymentOrder.name)
    private readonly paymentOrderModel: PaymentOrderModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
    private readonly discovery: DiscoveryClientService,
    private readonly reminderLocks: IdempotencyService,
  ) {}

  @Cron('*/1 * * * *', { name: 'study-reminder-scheduler' })
  async handleStudyReminderCron() {
    try {
      const now = new Date();
      const activeSettings = await this.userSettingModel.find({
        is_reminder_enabled: true,
      });
      for (const setting of activeSettings) {
        const timezone = setting.reminder_timezone || 'Asia/Ho_Chi_Minh';
        let parts: Intl.DateTimeFormatPart[];
        try {
          parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: timezone,
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            weekday: 'short',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          }).formatToParts(now);
        } catch {
          this.logger.warn(`Invalid reminder timezone for ${setting.user_id}`);
          continue;
        }
        const value = (type: Intl.DateTimeFormatPartTypes) =>
          parts.find((part) => part.type === type)?.value || '';
        const timeStr = `${value('hour')}:${value('minute')}`;
        const todayCode = {
          Mon: 'T2',
          Tue: 'T3',
          Wed: 'T4',
          Thu: 'T5',
          Fri: 'T6',
          Sat: 'T7',
          Sun: 'CN',
        }[value('weekday')];
        const days = setting.reminder_days;
        const normalizedSettingTime = setting.reminder_time
          ? setting.reminder_time
              .split(':')
              .map((segment) => segment.padStart(2, '0'))
              .join(':')
          : null;
        if (
          timeStr !== normalizedSettingTime ||
          (days.length > 0 &&
            !days.some((day) =>
              [todayCode, 'ALL', 'daily', 'everyday'].includes(day),
            ))
        )
          continue;
        const profile = await this.userProfileModel.findOne({
          user_id: setting.user_id,
        });
        if (!profile || !profile.email) continue;

        const gamification = await this.userGamificationModel.findOne({
          user_id: setting.user_id,
        });

        const reminderId = `study-reminder:${setting.user_id}:${value(
          'year',
        )}-${value('month')}-${value('day')}:${timeStr}`;
        if (!(await this.reminderLocks.checkAndLock(reminderId, 172800)))
          continue;
        try {
          await this.outboxService.createEvent(
            'notification_queue',
            'STUDY_REMINDER',
            {
              event_id: reminderId,
              reminder_schedule_key: studyReminderScheduleKey(setting),
              event: 'STUDY_REMINDER',
              user_id: setting.user_id,
              email: profile.email,
              full_name: profile.full_name,
              reminder_time: setting.reminder_time || timeStr,
              duration_minutes: setting.study_duration_minutes || 30,
              streak_days: gamification?.current_streak || 1,
              app_url: this.configService.getOrThrow<string>('frontendUrl'),
            },
          );
        } catch (error) {
          await this.reminderLocks.unlock(reminderId);
          throw error;
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.error(`❌ [Study Reminder Cron Error]: ${msg}`);
    }
  }

  async createProfile(dto: CreateUserProfileDto) {
    const { user_id, email, full_name, role, status } = dto;
    const existing = await this.userProfileModel.findOne({ user_id });

    if (existing) {
      let isChanged = false;
      if (email && existing.email !== email) {
        existing.email = email;
        isChanged = true;
      }
      if (full_name && existing.full_name !== full_name) {
        existing.full_name = full_name;
        isChanged = true;
      }
      if (role && existing.role !== role) {
        existing.role = role;
        isChanged = true;
      }
      if (status && existing.status !== status) {
        existing.status = status;
        isChanged = true;
      }
      if (isChanged) {
        await existing.save();
        this.logger.log(
          `🔄 Đã đồng bộ thông tin chính xác từ Auth sang User Profile: [${user_id}] - [${full_name}]`,
        );
      }
      return existing;
    }

    const profile = await this.userProfileModel.create({
      user_id,
      email,
      full_name,
      role: role || 'STUDENT',
      status: status || 'ACTIVE',
      is_premium: false,
      current_plan_slug: 'free',
    });

    await Promise.all([
      this.userGamificationModel.findOneAndUpdate(
        { user_id },
        {
          $setOnInsert: {
            user_id,
            current_streak: 0,
            longest_streak: 0,
            streak_freezes_left: 2,
            league: 'BRONZE',
          },
        },
        { upsert: true, new: true },
      ),
      this.userSettingModel.findOneAndUpdate(
        { user_id },
        {
          $setOnInsert: {
            user_id,
            study_duration_minutes: 20,
            is_reminder_enabled: false,
            reminder_time: null,
            reminder_days: [],
          },
        },
        { upsert: true, new: true },
      ),
    ]);

    this.logger.log(`👤 Đã tạo hồ sơ cho user: [${user_id}] - [${email}]`);
    return profile;
  }

  @ValidateObjectId()
  async getProfile(userId: string, userEmail?: string) {
    const [foundProfile, foundGamification, foundSettings, subscription] =
      await Promise.all([
        this.userProfileModel.findOne({ user_id: userId }),
        this.userGamificationModel.findOne({ user_id: userId }),
        this.userSettingModel.findOne({ user_id: userId }),
        this.subscriptionModel.findOne({ user_id: userId, status: 'ACTIVE' }),
      ]);

    let profile = foundProfile;
    if (!profile) {
      this.logger.warn(
        `[Self-Healing] 🛡️ Phát hiện thiếu Profile cho [${userId}] -> Đang tự động tạo bù ngay lập tức!`,
      );
      profile = await this.createProfile({
        user_id: userId,
        email: userEmail ? userEmail : `${userId}@lingosphere.local`,
        full_name: userEmail ? userEmail.split('@')[0] : 'Học Viên Mới',
      });
    }

    let gamification = foundGamification;
    if (!gamification) {
      gamification = await this.userGamificationModel.create({
        user_id: userId,
        current_streak: 0,
        longest_streak: 0,
        streak_freezes_left: 2,
        league: 'BRONZE',
      });
    }

    const settings =
      foundSettings ||
      (await this.userSettingModel.findOneAndUpdate(
        { user_id: userId },
        {
          $setOnInsert: {
            user_id: userId,
            study_duration_minutes: profile.learning_goal_minutes_per_day,
            is_reminder_enabled: false,
            reminder_time: null,
            reminder_days: [],
          },
        },
        { upsert: true, new: true },
      ));

    const isPremium = profile?.is_premium || !!subscription;
    const expiresAt =
      profile?.subscription_expires_at || subscription?.expires_at;
    const plan = profile?.subscription_plan || subscription?.billing_cycle;

    const profileObj = profile.toObject();
    const createdAt =
      profileObj.created_at ||
      (profile._id instanceof Types.ObjectId
        ? profile._id.getTimestamp()
        : new Date());
    const streakCount = gamification
      ? gamification.current_streak
      : profileObj.streak_count || 0;

    if (
      profile &&
      gamification &&
      profileObj.streak_count !== gamification.current_streak
    ) {
      this.userProfileModel
        .updateOne(
          { user_id: userId },
          { $set: { streak_count: gamification.current_streak } },
        )
        .catch(() => {});
    }

    return {
      profile: {
        ...profileObj,
        learning_goal_minutes_per_day:
          settings?.study_duration_minutes ??
          profileObj.learning_goal_minutes_per_day,
        streak_count: streakCount,
        created_at: createdAt,
        is_premium: isPremium,
        subscription_expires_at: expiresAt,
        subscription_plan: plan,
      },
      is_premium: isPremium,
      subscription_expires_at: expiresAt,
      subscription_plan: plan,
      gamification,
      settings,
      subscription,
    };
  }

  @ValidateObjectId()
  async updateProfile(userId: string, dto: UpdateUserProfileDto) {
    const updatePayload: Record<string, unknown> = {};
    const allowedKeys: Array<keyof UpdateUserProfileDto> = [
      'full_name',
      'avatar_url',
      'phone_number',
      'gender',
      'date_of_birth',
      'target_toeic_score',
      'learning_goal_minutes_per_day',
      'academic_title',
      'bio',
      'placement_test_score',
      'placement_listening_score',
      'placement_reading_score',
      'placement_speaking_score',
      'placement_writing_score',
      'placement_skills_type',
      'placement_tested_at',
      'placement_2skills_test_score',
      'placement_2skills_listening_score',
      'placement_2skills_reading_score',
      'target_toeic_2skills_score',
      'placement_4skills_test_score',
      'placement_4skills_listening_score',
      'placement_4skills_reading_score',
      'placement_4skills_speaking_score',
      'placement_4skills_writing_score',
      'target_toeic_4skills_score',
      'target_toeic_4skills_sw_score',
      'current_estimated_score',
      'estimated_level',
      'is_score_manually_edited',
    ];

    allowedKeys.forEach((key) => {
      if (dto[key] !== undefined) {
        if (key === 'avatar_url' && typeof dto.avatar_url === 'string') {
          updatePayload.avatar_url = normalizeToRelativePath(dto.avatar_url);
        } else {
          updatePayload[key] = dto[key];
        }
      }
    });

    if (dto.learning_goal_minutes_per_day !== undefined) {
      await this.userSettingModel.findOneAndUpdate(
        { user_id: userId },
        { $set: { study_duration_minutes: dto.learning_goal_minutes_per_day } },
        { upsert: true },
      );
    }
    return this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      { $set: updatePayload },
      { new: true, upsert: true },
    );
  }

  @ValidateObjectId()
  async resetUserProfile(userId: string) {
    await this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          study_duration_minutes: 20,
          is_reminder_enabled: false,
          reminder_time: null,
          reminder_days: [],
        },
      },
      { upsert: true },
    );

    return this.userProfileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          target_toeic_score: 0,
          current_estimated_score: 0,
          placement_test_score: 0,
          placement_listening_score: 0,
          placement_reading_score: 0,
          placement_speaking_score: 0,
          placement_writing_score: 0,
          placement_2skills_test_score: 0,
          placement_2skills_listening_score: 0,
          placement_2skills_reading_score: 0,
          target_toeic_2skills_score: null,
          placement_4skills_test_score: 0,
          placement_4skills_listening_score: 0,
          placement_4skills_reading_score: 0,
          placement_4skills_speaking_score: 0,
          placement_4skills_writing_score: 0,
          target_toeic_4skills_score: null,
          target_toeic_4skills_sw_score: null,
          placement_tested_at: null,
          is_score_manually_edited: false,
          estimated_level: 'BEGINNER',
          streak_count: 0,
          learning_goal_minutes_per_day: 20,
          is_premium: false,
          current_plan_slug: 'free',
          subscription_expires_at: null,
        },
        $unset: {
          current_subscription_id: '',
          subscription_plan: '',
        },
      },
      { new: true },
    );
  }

  @ValidateObjectId()
  async getSettings(userId: string) {
    const snapshot = await this.getProfile(userId);
    const settings = snapshot.settings;
    const preferences = await this.discovery.callService<{
      email_enabled: boolean;
      push_enabled: boolean;
      all_notifications_enabled: boolean;
      category_settings?: Record<string, boolean>;
    }>('notification-service', `/notifications/preferences/my/${userId}`, {
      timeout: 5000,
      throwOnHttpError: true,
    });
    if (!preferences) {
      throw new ServiceUnavailableException(
        'Cannot load notification preferences',
      );
    }
    return {
      ...settings?.toObject(),
      is_email_notification_enabled: preferences.email_enabled,
      is_push_notification_enabled: preferences.push_enabled,
      all_notifications_enabled: preferences.all_notifications_enabled,
      exam_notification_enabled:
        preferences.category_settings?.EXAM !== false &&
        preferences.category_settings?.MARKETING !== false,
    };
  }

  @ValidateObjectId()
  async updateSettings(userId: string, dto: UpdateUserSettingsDto) {
    const updateFields: Record<string, unknown> = {};
    if (dto.reminder_time !== undefined) {
      updateFields.reminder_time = dto.reminder_time
        .split(':')
        .map((segment) => segment.padStart(2, '0'))
        .join(':');
    }
    if (dto.reminder_days !== undefined)
      updateFields.reminder_days = dto.reminder_days;
    if (dto.is_reminder_enabled !== undefined)
      updateFields.is_reminder_enabled = dto.is_reminder_enabled;
    if (dto.study_duration_minutes !== undefined)
      updateFields.study_duration_minutes = dto.study_duration_minutes;
    if (dto.is_email_notification_enabled !== undefined)
      updateFields.is_email_notification_enabled =
        dto.is_email_notification_enabled;
    if (dto.is_push_notification_enabled !== undefined)
      updateFields.is_push_notification_enabled =
        dto.is_push_notification_enabled;
    if (dto.sound_effects_enabled !== undefined)
      updateFields.sound_effects_enabled = dto.sound_effects_enabled;
    if (dto.dark_mode_enabled !== undefined)
      updateFields.dark_mode_enabled = dto.dark_mode_enabled;
    if (dto.auto_play_audio !== undefined)
      updateFields.auto_play_audio = dto.auto_play_audio;
    if (dto.reminder_timezone !== undefined)
      updateFields.reminder_timezone = dto.reminder_timezone;

    if (
      dto.is_email_notification_enabled !== undefined ||
      dto.is_push_notification_enabled !== undefined ||
      dto.exam_notification_enabled !== undefined
    ) {
      const preferences = await this.discovery.callService(
        'notification-service',
        `/notifications/preferences/my/${userId}`,
        {
          method: 'PUT',
          throwOnHttpError: true,
          body: {
            email_enabled: dto.is_email_notification_enabled,
            push_enabled: dto.is_push_notification_enabled,
            category_settings:
              dto.exam_notification_enabled === undefined
                ? undefined
                : {
                    EXAM: dto.exam_notification_enabled,
                    MARKETING: dto.exam_notification_enabled,
                  },
          },
        },
      );
      if (!preferences) {
        throw new ServiceUnavailableException(
          'Cannot update notification preferences',
        );
      }
    }
    await this.userSettingModel.findOneAndUpdate(
      { user_id: userId },
      { $set: updateFields },
      { new: true, upsert: true },
    );
    if (dto.study_duration_minutes !== undefined) {
      await this.userProfileModel.updateOne(
        { user_id: userId },
        { $set: { learning_goal_minutes_per_day: dto.study_duration_minutes } },
      );
    }
    return this.getSettings(userId);
  }

  async updateUserAccountStatus(
    userId: string,
    status: string,
    reason?: string,
  ) {
    const isObjId = Types.ObjectId.isValid(userId);
    const filter = isObjId
      ? { $or: [{ _id: new Types.ObjectId(userId) }, { user_id: userId }] }
      : { user_id: userId };

    const profile = await this.userProfileModel.findOneAndUpdate(
      filter,
      { $set: { status } },
      { new: true },
    );
    if (!profile)
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');

    const matchedUserId = profile.user_id;
    const reasonText = reason ? reason : 'Không có';
    this.logger.log(
      `🛡️ Admin đã cập nhật trạng thái tài khoản User [${matchedUserId}] -> ${status} (Lý do: ${reasonText})`,
    );
    return {
      message: `Cập nhật trạng thái tài khoản thành ${status} thành công`,
      user_id: matchedUserId,
      status: profile.status,
      reason,
    };
  }

  async getAdminSystemAnalytics() {
    const { todayVn, dayStartUtc } = getVietnamTodayBounds();
    const notDeletedFilter = { isDeleted: { $ne: true } };

    const [
      totalUsers,
      totalVipUsers,
      activeTodayBehaviorIds,
      activeTodayDailyIds,
      activeTodayPaymentIds,
      gamificationStats,
      totalSubscriptions,
      recentBehaviors,
      recentSubscriptions,
      recentPaidOrders,
    ] = await Promise.all([
      this.userProfileModel.countDocuments({
        $or: [{ role: 'STUDENT' }, { role: { $exists: false } }, { role: '' }],
        ...notDeletedFilter,
      }),
      this.userProfileModel.countDocuments({
        $or: [{ role: 'STUDENT' }, { role: { $exists: false } }, { role: '' }],
        is_premium: true,
        ...notDeletedFilter,
      }),
      this.behaviorModel.distinct('user_id', {
        created_at: { $gte: dayStartUtc },
        ...notDeletedFilter,
      }),
      this.dailyActivityModel.distinct('user_id', {
        activity_date: todayVn,
        ...notDeletedFilter,
      }),
      this.paymentOrderModel.distinct('user_id', {
        status: PaymentOrderStatus.PAID,
        paid_at: { $gte: dayStartUtc },
        ...notDeletedFilter,
      }),
      this.userGamificationModel.aggregate<{
        _id: null;
        avg_streak: number;
        max_streak: number;
      }>([
        {
          $group: {
            _id: null,
            avg_streak: { $avg: '$current_streak' },
            max_streak: { $max: '$longest_streak' },
          },
        },
      ]),
      this.subscriptionModel.countDocuments({
        status: 'ACTIVE',
        ...notDeletedFilter,
      }),
      this.behaviorModel
        .find(notDeletedFilter)
        .sort({ created_at: -1 })
        .limit(30)
        .lean()
        .exec(),
      this.subscriptionModel
        .find({ status: 'ACTIVE', ...notDeletedFilter })
        .sort({ started_at: -1, created_at: -1 })
        .limit(15)
        .lean()
        .exec(),
      this.paymentOrderModel
        .find({ status: PaymentOrderStatus.PAID, ...notDeletedFilter })
        .sort({ paid_at: -1, created_at: -1 })
        .limit(15)
        .lean()
        .exec(),
    ]);

    const activeTodayUserIds = new Set<string>();
    for (const group of [
      activeTodayBehaviorIds,
      activeTodayDailyIds,
      activeTodayPaymentIds,
    ]) {
      for (const id of group) {
        if (typeof id === 'string' && id.trim().length > 0) {
          activeTodayUserIds.add(id);
        }
      }
    }

    const gamification = gamificationStats[0];

    const paidOrderCodes = new Set<string>(
      recentPaidOrders
        .map((order) => order.order_code)
        .filter((code): code is string => Boolean(code)),
    );
    const nonDuplicateSubscriptions = recentSubscriptions.filter(
      (sub) => !sub.payment_id || !paidOrderCodes.has(sub.payment_id),
    );

    const allUserIds = Array.from(
      new Set<string>(
        [
          ...recentBehaviors.map((b) => b.user_id),
          ...nonDuplicateSubscriptions.map((s) => s.user_id),
          ...recentPaidOrders.map((o) => o.user_id),
        ].filter((id): id is string => typeof id === 'string' && id.length > 0),
      ),
    );

    const planObjectIds = Array.from(
      new Set<string>(
        nonDuplicateSubscriptions
          .map((s) => (s.plan_id ? s.plan_id.toString() : ''))
          .filter((id) => id.length > 0 && Types.ObjectId.isValid(id)),
      ),
    ).map((id) => new Types.ObjectId(id));

    const [profiles, plans] = await Promise.all([
      allUserIds.length > 0
        ? this.userProfileModel
            .find({ user_id: { $in: allUserIds } })
            .select('user_id full_name email avatar_url')
            .lean()
            .exec()
        : Promise.resolve<AdminActivityProfileRef[]>([]),
      planObjectIds.length > 0
        ? this.subscriptionPlanModel
            .find({ _id: { $in: planObjectIds } })
            .select('_id name_vi name_en')
            .lean()
            .exec()
        : Promise.resolve<AdminActivityPlanRef[]>([]),
    ]);

    const profileMap = new Map<string, AdminActivityProfileRef>(
      profiles.map((p) => [p.user_id, p]),
    );
    const planMap = new Map<string, AdminActivityPlanRef>(
      plans.map((p) => [p._id.toString(), p]),
    );

    const combinedActivities: AdminActivityLogItem[] = [
      ...recentBehaviors.map((b) =>
        mapBehaviorToActivity(b, profileMap.get(b.user_id)),
      ),
      ...nonDuplicateSubscriptions.map((s) =>
        mapSubscriptionToActivity(
          s,
          s.plan_id ? planMap.get(s.plan_id.toString()) : undefined,
          profileMap.get(s.user_id),
        ),
      ),
      ...recentPaidOrders.map((o) =>
        mapPaidOrderToActivity(o, profileMap.get(o.user_id)),
      ),
    ];

    const mappedActivities = mergeRecentActivities(combinedActivities, 30);

    return {
      overview: {
        total_users: totalUsers,
        total_vip_users: totalVipUsers,
        active_users_today: activeTodayUserIds.size,
        active_subscriptions: totalSubscriptions,
        avg_user_streak: gamification?.avg_streak ?? 0,
        max_user_streak: gamification?.max_streak ?? 0,
      },
      recent_activities: mappedActivities,
      timestamp: new Date(),
    };
  }

  async getAllUsers(query: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    staffOnly?: string | boolean;
    status?: string;
    plan?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const page = query.page && Number(query.page) > 0 ? Number(query.page) : 1;
    const limit =
      query.limit && Number(query.limit) > 0
        ? Math.min(100, Number(query.limit))
        : 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (query.search && query.search.trim()) {
      const searchRegex = new RegExp(query.search.trim(), 'i');
      filter.$or = [
        { full_name: searchRegex },
        { email: searchRegex },
        { user_id: searchRegex },
      ];
    }

    const escapeRegex = (val: string) =>
      val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const isStaffOnly =
      query.staffOnly === true ||
      String(query.staffOnly || '').toLowerCase() === 'true';
    const roleValues = parseCsvFilter(query.role);
    if (roleValues.length === 1) {
      filter.role = new RegExp(`^${escapeRegex(roleValues[0])}$`, 'i');
    } else if (roleValues.length > 1) {
      filter.role = {
        $in: roleValues.map((r) => new RegExp(`^${escapeRegex(r)}$`, 'i')),
      };
    } else if (isStaffOnly) {
      filter.role = {
        $exists: true,
        $nin: ['', null],
        $not: /^(STUDENT|GUEST)$/i,
      };
    }

    const statusValues = parseCsvFilter(query.status);
    if (statusValues.length === 1) {
      filter.status = new RegExp(`^${escapeRegex(statusValues[0])}$`, 'i');
    } else if (statusValues.length > 1) {
      filter.status = {
        $in: statusValues.map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i')),
      };
    }

    const planValues = parseCsvFilter(query.plan).map((p) => p.toLowerCase());
    if (planValues.length > 0) {
      const planOrClauses: Record<string, unknown>[] = [];
      for (const planItem of planValues) {
        if (planItem === 'vip' || planItem === 'premium') {
          planOrClauses.push({ is_premium: true });
        } else if (planItem === 'free') {
          planOrClauses.push({ is_premium: { $ne: true } });
        } else {
          planOrClauses.push({ current_plan_slug: planItem });
        }
      }
      if (planOrClauses.length === 1) {
        Object.assign(filter, planOrClauses[0]);
      } else if (planOrClauses.length > 1) {
        const existingAnd = Array.isArray(filter.$and) ? filter.$and : [];
        filter.$and = [...existingAnd, { $or: planOrClauses }];
      }
    }

    const sortField = query.sortBy ? query.sortBy : 'created_at';
    const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
    const sort: Record<string, 1 | -1> = { [sortField]: sortDirection };

    const [total, profiles] = await Promise.all([
      this.userProfileModel.countDocuments(filter),
      this.userProfileModel
        .find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .exec(),
    ]);

    const userIds = profiles.map((p) => p.user_id);
    const gamifications = await this.userGamificationModel
      .find({ user_id: { $in: userIds } })
      .exec();
    const gamificationMap = new Map<string, UserGamification>(
      gamifications.map((g) => [g.user_id, g]),
    );

    const items = profiles.map((p) => {
      const g = gamificationMap.get(p.user_id);
      return {
        ...p.toObject(),
        current_streak: g?.current_streak !== undefined ? g.current_streak : 0,
        league: g?.league ? g.league : 'BRONZE',
      };
    });

    return {
      meta: {
        current: page,
        pageSize: limit,
        pages: total > 0 ? Math.ceil(total / limit) : 1,
        total,
      },
      result: items,
    };
  }

  async getPublicProfilesByIds(userIds: string[]) {
    const uniqueIds = Array.from(
      new Set(
        (Array.isArray(userIds) ? userIds : [])
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter(Boolean),
      ),
    );
    if (uniqueIds.length === 0) return [];

    const profiles = await this.userProfileModel
      .find({ user_id: { $in: uniqueIds }, isDeleted: { $ne: true } })
      .select('user_id full_name avatar_url bio role email')
      .lean()
      .exec();

    return profiles.map((p) => ({
      user_id: p.user_id,
      full_name: p.full_name || '',
      avatar_url: p.avatar_url || '',
      bio: p.bio || '',
      role: p.role || 'STUDENT',
      email: p.email || '',
    }));
  }
}
