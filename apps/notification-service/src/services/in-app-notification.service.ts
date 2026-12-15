// Service quản lý thông báo trong ứng dụng, tùy chọn nhận tin và đăng ký thiết bị người dùng.
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  Notification,
  NotificationDocument,
  NotificationModel,
} from '@apps/notification-service/src/schemas/notification.schema';
import {
  UserNotificationPreference,
  UserNotificationPreferenceModel,
} from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import {
  DeviceRegistration,
  DeviceRegistrationModel,
} from '@apps/notification-service/src/schemas/device-registration.schema';
import {
  NotificationDeliveryLog,
  NotificationDeliveryLogModel,
} from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import {
  CreateNotificationDto,
  NotificationChannel,
} from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import { ExpoPushService } from '@apps/notification-service/src/services/expo-push.service';
import { EmailService } from '@apps/notification-service/src/email/email.service';
import { DiscoveryClientService } from '@libs/config/src';
import { isStaffRole } from '@libs/common/src';
import { NotificationPreferencePolicy } from '@apps/notification-service/src/services/notification-preference.policy';

const MAX_PINNED_NOTIFICATIONS = 4;

const LEARNER_SPECIFIC_NOTIFICATION_TYPES = [
  'DAILY_STUDY_REMINDER',
  'COURSE_STUDY_REMINDER',
  'COURSE_CHAPTER_LOCKED',
  'COURSE_CHAPTER_UNLOCKED',
  'STREAK_UPDATED',
  'STREAK_REMINDER',
  'SRS_DUE_REMINDER',
  'LESSON_COMPLETED',
  'WELCOME_EMAIL',
];

interface ResolvedTargetUser {
  user_id: string;
  email?: string;
  full_name?: string;
  role?: string;
  status?: string;
  is_premium?: boolean;
}

@Injectable()
export class InAppNotificationService implements OnModuleInit {
  private readonly logger = new Logger(InAppNotificationService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: NotificationModel,
    @InjectModel(UserNotificationPreference.name)
    private readonly preferenceModel: UserNotificationPreferenceModel,
    @InjectModel(DeviceRegistration.name)
    private readonly deviceModel: DeviceRegistrationModel,
    @InjectModel(NotificationDeliveryLog.name)
    private readonly deliveryLogModel: NotificationDeliveryLogModel,
    private readonly expoPushService: ExpoPushService,
    private readonly emailService: EmailService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly preferencePolicy: NotificationPreferencePolicy,
  ) {}

  async onModuleInit() {
    await this.seedAdminNotificationsIfEmpty();
  }

  private async seedAdminNotificationsIfEmpty() {
    try {
      const adminCount = await this.notificationModel.countDocuments({
        recipient_type: 'ADMIN',
      });
      if (adminCount > 0) return;

      const defaultAdminNotifs = [
        {
          recipient_id: 'ALL_ADMINS',
          recipient_type: 'ADMIN',
          notification_type: 'NEW_USER_REGISTERED',
          notification_category: 'USER',
          channels: ['IN_APP'],
          title: '👤 Học viên mới đăng ký tài khoản',
          title_vi: '👤 Học viên mới đăng ký tài khoản',
          content:
            'Học viên Test (nguyentannghi2502@gmail.com) vừa hoàn tất đăng ký tài khoản trên hệ thống.',
          content_vi:
            'Học viên Test (nguyentannghi2502@gmail.com) vừa hoàn tất đăng ký tài khoản trên hệ thống.',
          priority: 'NORMAL',
          is_read: false,
          is_pinned: false,
          source_service: 'AUTH',
          action_type: 'NAVIGATE',
          action_url: '/users',
          created_at: new Date(Date.now() - 1000 * 60 * 30),
          updated_at: new Date(Date.now() - 1000 * 60 * 30),
        },
        {
          recipient_id: 'ALL_ADMINS',
          recipient_type: 'ADMIN',
          notification_type: 'COURSE_ORDER_COMPLETED',
          notification_category: 'COURSE',
          channels: ['IN_APP'],
          title: '🎓 Học viên mua khóa học thành công',
          title_vi: '🎓 Học viên mua khóa học thành công',
          content:
            'Học viên Tấn Nghị Nguyễn vừa thanh toán thành công khóa học "Khóa học TOEIC Căn Bản & Trung Cấp" (Đơn #LS1U6B2042 - 4.000 đ).',
          content_vi:
            'Học viên Tấn Nghị Nguyễn vừa thanh toán thành công khóa học "Khóa học TOEIC Căn Bản & Trung Cấp" (Đơn #LS1U6B2042 - 4.000 đ).',
          priority: 'HIGH',
          is_read: false,
          is_pinned: true,
          source_service: 'COURSE',
          action_type: 'NAVIGATE',
          action_url: '/courses',
          created_at: new Date(Date.now() - 1000 * 60 * 120),
          updated_at: new Date(Date.now() - 1000 * 60 * 120),
        },
        {
          recipient_id: 'ALL_ADMINS',
          recipient_type: 'ADMIN',
          notification_type: 'COURSE_ORDER_COMPLETED',
          notification_category: 'COURSE',
          channels: ['IN_APP'],
          title: '🎓 Học viên mua khóa học thành công',
          title_vi: '🎓 Học viên mua khóa học thành công',
          content:
            'Học viên nguyennamtinh9999 vừa thanh toán thành công khóa học "Khóa học Luyện Thi TOEIC Cấp Tốc" (Đơn #LSVL3U2462 - 4.000 đ).',
          content_vi:
            'Học viên nguyennamtinh9999 vừa thanh toán thành công khóa học "Khóa học Luyện Thi TOEIC Cấp Tốc" (Đơn #LSVL3U2462 - 4.000 đ).',
          priority: 'HIGH',
          is_read: false,
          is_pinned: false,
          source_service: 'COURSE',
          action_type: 'NAVIGATE',
          action_url: '/courses',
          created_at: new Date(Date.now() - 1000 * 60 * 360),
          updated_at: new Date(Date.now() - 1000 * 60 * 360),
        },
        {
          recipient_id: 'ALL_ADMINS',
          recipient_type: 'ADMIN',
          notification_type: 'NEW_USER_REGISTERED',
          notification_category: 'USER',
          channels: ['IN_APP'],
          title: '👤 Học viên mới đăng ký tài khoản',
          title_vi: '👤 Học viên mới đăng ký tài khoản',
          content:
            'Học viên In consequatur Dolo (nguyennamtinh9999@gmail.com) vừa hoàn tất đăng ký tài khoản trên hệ thống.',
          content_vi:
            'Học viên In consequatur Dolo (nguyennamtinh9999@gmail.com) vừa hoàn tất đăng ký tài khoản trên hệ thống.',
          priority: 'NORMAL',
          is_read: true,
          is_pinned: false,
          source_service: 'AUTH',
          action_type: 'NAVIGATE',
          action_url: '/users',
          created_at: new Date(Date.now() - 1000 * 60 * 60 * 24),
          updated_at: new Date(Date.now() - 1000 * 60 * 60 * 24),
        },
        {
          recipient_id: 'ALL_ADMINS',
          recipient_type: 'ADMIN',
          notification_type: 'SYSTEM_ALERT',
          notification_category: 'SYSTEM',
          channels: ['IN_APP'],
          title: '🛡️ Hệ thống giám sát vận hành ổn định',
          title_vi: '🛡️ Hệ thống giám sát vận hành ổn định',
          content:
            'Toàn bộ dịch vụ Backend Microservices và kết nối cơ sở dữ liệu hoạt động bình thường.',
          content_vi:
            'Toàn bộ dịch vụ Backend Microservices và kết nối cơ sở dữ liệu hoạt động bình thường.',
          priority: 'NORMAL',
          is_read: true,
          is_pinned: false,
          source_service: 'SYSTEM',
          action_type: 'NAVIGATE',
          action_url: '/dashboard',
          created_at: new Date(Date.now() - 1000 * 60 * 60 * 48),
          updated_at: new Date(Date.now() - 1000 * 60 * 60 * 48),
        },
      ];

      await this.notificationModel.insertMany(defaultAdminNotifs);
    } catch {}
  }

  private async resolveTargetUsers(
    targetRecipient: string,
  ): Promise<ResolvedTargetUser[]> {
    const isGlobalBroadcast =
      targetRecipient === 'ALL' || targetRecipient === 'ALL_USERS';
    const isTierBroadcast =
      targetRecipient === 'FREE_USERS' || targetRecipient === 'PREMIUM_USERS';

    if (isGlobalBroadcast || isTierBroadcast) {
      const planParam =
        targetRecipient === 'PREMIUM_USERS'
          ? '&plan=premium'
          : targetRecipient === 'FREE_USERS'
          ? '&plan=free'
          : '';
      const collected: ResolvedTargetUser[] = [];
      let page = 1;
      let totalPages = 1;

      while (page <= totalPages) {
        try {
          const res = await this.discoveryClientService.callService<{
            result?: ResolvedTargetUser[];
            meta?: { pages?: number };
          }>(
            'user-service',
            `/users/admin/users?role=STUDENT&status=ACTIVE&limit=100&page=${page}${planParam}`,
            { timeout: 5000 },
          );
          const batch = Array.isArray(res?.result) ? res.result : [];
          for (const item of batch) {
            if (item?.user_id && !isStaffRole(item.role)) {
              collected.push(item);
            }
          }
          totalPages =
            res?.meta?.pages && res.meta.pages > 0 ? res.meta.pages : 1;
          if (batch.length === 0) break;
          page += 1;
        } catch {
          break;
        }
      }
      return collected;
    }

    try {
      const res = await this.discoveryClientService.callService<
        { profile?: ResolvedTargetUser } | ResolvedTargetUser
      >(
        'user-service',
        `/users/profile/${encodeURIComponent(targetRecipient)}`,
        { timeout: 4000 },
      );
      const profile =
        res && typeof res === 'object' && 'profile' in res && res.profile
          ? res.profile
          : (res as ResolvedTargetUser | null);
      if (profile && profile.user_id) {
        return [profile];
      }
    } catch {}

    return [{ user_id: targetRecipient }];
  }

  async createNotification(dto: CreateNotificationDto) {
    const {
      recipient_id,
      recipient_type,
      notification_type,
      notification_category,
      channels,
      title,
      title_vi,
      content,
      content_vi,
      data,
      action_type,
      action_url,
      source_service,
      source_type,
      source_id,
      priority,
    } = dto;

    const targetRecipient = recipient_id || 'ALL_USERS';
    const isGlobalBroadcast =
      targetRecipient === 'ALL' || targetRecipient === 'ALL_USERS';
    const isTierBroadcast =
      targetRecipient === 'FREE_USERS' || targetRecipient === 'PREMIUM_USERS';
    const isBroadcast = isGlobalBroadcast || isTierBroadcast;

    if (isBroadcast && recipient_type !== 'ADMIN') {
      const users = await this.resolveTargetUsers(targetRecipient);
      const summary = {
        channels: channels || [
          NotificationChannel.IN_APP,
          NotificationChannel.PUSH,
        ],
        in_app_sent: 0,
        push_sent: 0,
        email_sent: 0,
      };
      for (const user of users) {
        const result = await this.createNotification({
          ...dto,
          recipient_id: user.user_id,
          recipient_type: 'USER',
        });
        summary.in_app_sent += result.delivery_summary.in_app_sent;
        summary.push_sent += result.delivery_summary.push_sent;
        summary.email_sent += result.delivery_summary.email_sent;
      }
      return { recipient_id: targetRecipient, delivery_summary: summary };
    }

    if (
      !isBroadcast &&
      recipient_type !== 'ADMIN' &&
      !(await this.preferencePolicy.allows(
        targetRecipient,
        'IN_APP',
        notification_category || 'SYSTEM',
        notification_type,
      ))
    ) {
      return {
        recipient_id: targetRecipient,
        skipped: true,
        delivery_summary: {
          channels: channels || [],
          in_app_sent: 0,
          push_sent: 0,
          email_sent: 0,
        },
      };
    }

    const hasExplicitChannels = Array.isArray(channels) && channels.length > 0;
    const resolvedChannels: NotificationChannel[] = hasExplicitChannels
      ? Array.from(new Set(channels))
      : [NotificationChannel.IN_APP, NotificationChannel.PUSH];

    const shouldSendInApp = resolvedChannels.includes(
      NotificationChannel.IN_APP,
    );
    const shouldSendPush = resolvedChannels.includes(NotificationChannel.PUSH);
    const shouldSendEmail = resolvedChannels.includes(
      NotificationChannel.EMAIL,
    );

    let notif: NotificationDocument | null = null;
    let inAppSent = 0;
    let pushSent = 0;
    let emailSent = 0;

    if (shouldSendInApp) {
      notif = await this.notificationModel.create({
        recipient_id: targetRecipient,
        recipient_type: recipient_type || (isBroadcast ? 'BROADCAST' : 'USER'),
        notification_type:
          notification_type ||
          (isBroadcast ? 'SYSTEM_BROADCAST' : 'SYSTEM_ALERT'),
        notification_category: notification_category || 'SYSTEM',
        channels: resolvedChannels,
        title,
        title_vi: title_vi ? title_vi : title,
        content,
        content_vi: content_vi ? content_vi : content,
        data: data || {},
        action_type: action_type || 'NAVIGATE',
        action_url,
        source_service: source_service || 'ADMIN_CONSOLE',
        source_type,
        source_id,
        priority: priority || 'NORMAL',
        is_read: false,
      });

      await this.deliveryLogModel.create({
        notification_id: notif._id,
        user_id: targetRecipient,
        channel: 'IN_APP',
        status: 'DELIVERED',
        sent_at: new Date(),
        title: title_vi || title,
        content: content_vi || content,
      });
      inAppSent = 1;
    }

    const needsTargetUsers =
      shouldSendEmail || (shouldSendPush && isTierBroadcast);
    const targetUsers = needsTargetUsers
      ? await this.resolveTargetUsers(targetRecipient)
      : [];
    const targetUserIds = targetUsers.map((u) => u.user_id).filter(Boolean);

    type PreferenceFlags = Pick<
      UserNotificationPreference,
      'user_id' | 'all_notifications_enabled' | 'push_enabled' | 'email_enabled'
    >;
    const preferences: PreferenceFlags[] =
      (shouldSendPush || shouldSendEmail) && targetUserIds.length > 0
        ? await this.preferenceModel
            .find({ user_id: { $in: targetUserIds } })
            .select(
              'user_id all_notifications_enabled push_enabled email_enabled',
            )
            .exec()
        : [];
    const preferenceMap = new Map<string, PreferenceFlags>(
      preferences.map((p) => [p.user_id, p]),
    );

    if (shouldSendPush) {
      const pushTitle = title_vi ? title_vi : title;
      const pushBody = content_vi ? content_vi : content;
      const deviceFilter: Record<string, unknown> = {
        is_active: true,
        is_token_active: true,
        notifications_enabled: { $ne: false },
      };

      let canQueryDevices = true;
      if (isTierBroadcast) {
        if (targetUserIds.length === 0) {
          canQueryDevices = false;
        } else {
          deviceFilter.user_id = { $in: targetUserIds };
        }
      } else if (!isGlobalBroadcast) {
        deviceFilter.user_id = targetRecipient;
      }

      if (canQueryDevices) {
        try {
          const allDevices = await this.deviceModel
            .find(deviceFilter)
            .lean()
            .exec();
          const eligible = await Promise.all(
            allDevices.map(async (dev) =>
              (await this.preferencePolicy.allows(
                dev.user_id,
                'PUSH',
                notification_category || 'SYSTEM',
                notification_type,
              ))
                ? dev
                : null,
            ),
          );
          const devices = eligible.filter(
            (dev): dev is NonNullable<typeof dev> => dev !== null,
          );

          if (devices.length > 0) {
            const messages = devices.map((dev) => ({
              to: dev.push_token,
              title: pushTitle,
              body: pushBody,
              data: {
                notification_category: notification_category || 'SYSTEM',
                notification_id: notif ? String(notif._id) : undefined,
                action_url,
                action_type: action_type || 'NAVIGATE',
                source_service,
                source_id,
                recipient_id: dev.user_id,
                ...(data || {}),
                notification_type,
                data: data || {},
              },
              sound: 'default',
              channelId: 'default',
              priority: (priority === 'URGENT' || priority === 'HIGH'
                ? 'high'
                : 'default') as 'default' | 'normal' | 'high',
            }));

            const pushResult = await this.expoPushService.sendPushNotifications(
              messages,
            );
            pushSent = pushResult.successfulTokens.length;

            if (pushResult.unregisteredTokens.length > 0) {
              await this.deviceModel.updateMany(
                { push_token: { $in: pushResult.unregisteredTokens } },
                { $set: { is_token_active: false, is_active: false } },
              );
            }

            await this.deliveryLogModel.create({
              notification_id: notif ? notif._id : undefined,
              user_id: targetRecipient,
              channel: 'PUSH',
              status:
                pushResult.successfulTokens.length > 0 ? 'ACCEPTED' : 'FAILED',
              sent_at: new Date(),
              title: pushTitle,
              content: pushBody,
            });
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Unknown error';
          this.logger.error(
            `Push delivery failed for recipient ${targetRecipient}: ${message}`,
          );
        }
      }
    }

    if (shouldSendEmail) {
      const emailTitle = title_vi ? title_vi : title;
      const emailBody = content_vi ? content_vi : content;
      const eligibleEmailRecipients = targetUsers.filter((u) => {
        if (!u.email || !u.email.trim()) return false;
        const pref = preferenceMap.get(u.user_id);
        if (!pref) return true;
        return (
          pref.all_notifications_enabled !== false &&
          pref.email_enabled !== false
        );
      });

      const batchSize = 10;
      for (let i = 0; i < eligibleEmailRecipients.length; i += batchSize) {
        const batch = eligibleEmailRecipients.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (recipient) => {
            const recipientEmail = recipient.email as string;
            try {
              const delivered = await this.emailService.sendAdminBroadcastEmail(
                {
                  userId: recipient.user_id,
                  category: notification_category || 'SYSTEM',
                  email: recipientEmail,
                  fullName: recipient.full_name || 'Học viên LingoSphere',
                  title: emailTitle,
                  content: emailBody,
                  actionUrl: action_url,
                },
              );
              if (!delivered) return;
              emailSent += 1;
              await this.deliveryLogModel.create({
                notification_id: notif ? notif._id : undefined,
                user_id: recipient.user_id,
                channel: 'EMAIL',
                status: 'DELIVERED',
                sent_at: new Date(),
                title: emailTitle,
                content: emailBody,
                recipient_email: recipientEmail,
              });
            } catch {
              await this.deliveryLogModel
                .create({
                  notification_id: notif ? notif._id : undefined,
                  user_id: recipient.user_id,
                  channel: 'EMAIL',
                  status: 'FAILED',
                  sent_at: new Date(),
                  title: emailTitle,
                  content: emailBody,
                  recipient_email: recipientEmail,
                })
                .catch(() => null);
            }
          }),
        );
      }
    }

    const deliverySummary = {
      channels: resolvedChannels,
      in_app_sent: inAppSent,
      push_sent: pushSent,
      email_sent: emailSent,
    };

    if (notif) {
      return {
        ...notif.toObject(),
        delivery_summary: deliverySummary,
      };
    }

    return {
      _id: '',
      recipient_id: targetRecipient,
      recipient_type: recipient_type || (isBroadcast ? 'BROADCAST' : 'USER'),
      notification_type:
        notification_type ||
        (isBroadcast ? 'SYSTEM_BROADCAST' : 'SYSTEM_ALERT'),
      notification_category: notification_category || 'SYSTEM',
      channels: resolvedChannels,
      title,
      title_vi: title_vi || title,
      content,
      content_vi: content_vi || content,
      priority: priority || 'NORMAL',
      action_url,
      is_read: false,
      created_at: new Date().toISOString(),
      delivery_summary: deliverySummary,
    };
  }

  private buildInboxFilter(
    userId?: string,
    role?: string,
  ): Record<string, unknown> {
    const isGlobalOrAdmin =
      role === 'ADMIN' ||
      !userId ||
      userId === 'admin' ||
      userId.startsWith('adm_') ||
      userId.includes('admin');

    if (isGlobalOrAdmin) {
      return {
        $or: [
          ...(userId ? [{ recipient_id: userId }] : []),
          {
            recipient_id: {
              $in: ['ADMIN', 'ALL_ADMINS', 'ALL', 'ALL_USERS'],
            },
          },
          { recipient_type: { $in: ['ADMIN', 'BROADCAST'] } },
        ],
        notification_type: { $nin: LEARNER_SPECIFIC_NOTIFICATION_TYPES },
      };
    }

    return {
      $or: [
        { recipient_id: userId },
        { recipient_id: 'ALL' },
        { recipient_id: 'ALL_USERS' },
      ],
    };
  }

  async getUserNotifications(
    userId: string,
    isRead?: boolean,
    category?: string,
    role?: string,
  ) {
    const filter = this.buildInboxFilter(userId, role);

    if (isRead !== undefined) filter.is_read = isRead;
    if (category && category !== 'ALL') filter.notification_category = category;

    return this.notificationModel
      .find(filter)
      .sort({ is_pinned: -1, pinned_at: -1, created_at: -1 })
      .limit(100)
      .exec();
  }

  async markAsRead(
    notificationId: string,
    userId?: string,
    role?: string,
    isRead = true,
  ) {
    const isGlobalOrAdmin =
      role === 'ADMIN' ||
      !userId ||
      userId === 'admin' ||
      userId.startsWith('adm_') ||
      userId.includes('admin');
    const filter: Record<string, unknown> = { _id: notificationId };
    if (userId && !isGlobalOrAdmin) {
      filter.recipient_id = userId;
    }

    return this.notificationModel.findOneAndUpdate(
      filter,
      { $set: { is_read: isRead, read_at: isRead ? new Date() : null } },
      { new: true },
    );
  }

  async markAllAsRead(userId: string, role?: string) {
    const isGlobalOrAdmin =
      role === 'ADMIN' ||
      !userId ||
      userId === 'admin' ||
      userId.startsWith('adm_') ||
      userId.includes('admin');

    const LEARNER_SPECIFIC_TYPES = [
      'DAILY_STUDY_REMINDER',
      'COURSE_STUDY_REMINDER',
      'COURSE_CHAPTER_LOCKED',
      'COURSE_CHAPTER_UNLOCKED',
      'STREAK_UPDATED',
      'STREAK_REMINDER',
      'SRS_DUE_REMINDER',
      'LESSON_COMPLETED',
      'WELCOME_EMAIL',
    ];

    const filter: Record<string, unknown> = isGlobalOrAdmin
      ? {
          $or: [
            ...(userId ? [{ recipient_id: userId }] : []),
            {
              recipient_id: {
                $in: ['ADMIN', 'ALL_ADMINS', 'ALL', 'ALL_USERS'],
              },
            },
            { recipient_type: { $in: ['ADMIN', 'BROADCAST'] } },
          ],
          notification_type: { $nin: LEARNER_SPECIFIC_TYPES },
          is_read: false,
        }
      : { recipient_id: userId, is_read: false };

    return this.notificationModel.updateMany(filter, {
      $set: { is_read: true, read_at: new Date() },
    });
  }

  async deleteNotification(id: string, userId?: string, role?: string) {
    const isAdmin =
      role === 'ADMIN' ||
      userId === 'admin' ||
      (userId && (userId.startsWith('adm_') || userId.includes('admin')));
    const filter =
      isAdmin || !userId ? { _id: id } : { _id: id, recipient_id: userId };
    return this.notificationModel.findOneAndDelete(filter).exec();
  }

  async deleteAllNotifications(userId?: string, role?: string) {
    const isAdmin =
      role === 'ADMIN' ||
      userId === 'admin' ||
      (userId && (userId.startsWith('adm_') || userId.includes('admin')));

    const filter: Record<string, unknown> = isAdmin
      ? {
          $or: [
            ...(userId ? [{ recipient_id: userId }] : []),
            { recipient_id: { $in: ['ADMIN', 'ALL_ADMINS'] } },
            { recipient_type: 'ADMIN' },
          ],
        }
      : { recipient_id: userId };

    return this.notificationModel.deleteMany(filter).exec();
  }

  async togglePin(
    id: string,
    isPinned: boolean,
    options?: {
      replaceNotificationId?: string;
      userId?: string;
      role?: string;
    },
  ) {
    const target = await this.notificationModel.findById(id).exec();
    if (!target) {
      throw new NotFoundException('Không tìm thấy thông báo');
    }

    if (!isPinned) {
      return this.notificationModel
        .findByIdAndUpdate(
          id,
          { $set: { is_pinned: false, pinned_at: null } },
          { new: true },
        )
        .exec();
    }

    if (target.is_pinned) {
      return this.notificationModel
        .findByIdAndUpdate(
          id,
          { $set: { is_pinned: true, pinned_at: new Date() } },
          { new: true },
        )
        .exec();
    }

    const scopeFilter = this.buildInboxFilter(
      options?.userId,
      options?.role ?? 'ADMIN',
    );
    const activePinned = await this.notificationModel
      .find({
        ...scopeFilter,
        is_pinned: true,
        _id: { $ne: target._id },
      })
      .select('_id')
      .lean()
      .exec();

    const replaceId = options?.replaceNotificationId?.trim();
    if (activePinned.length >= MAX_PINNED_NOTIFICATIONS) {
      if (!replaceId) {
        throw new BadRequestException(
          `Chỉ được ghim tối đa ${MAX_PINNED_NOTIFICATIONS} thông báo. Vui lòng chọn 1 thông báo đã ghim để gỡ trước khi ghim mới.`,
        );
      }

      const replaceTargetExists = activePinned.some(
        (item) => String(item._id) === replaceId,
      );
      if (!replaceTargetExists) {
        throw new BadRequestException(
          'Thông báo được chọn để gỡ ghim không hợp lệ hoặc đã được bỏ ghim.',
        );
      }

      await this.notificationModel
        .findByIdAndUpdate(
          replaceId,
          { $set: { is_pinned: false, pinned_at: null } },
          { new: true },
        )
        .exec();

      if (activePinned.length - 1 >= MAX_PINNED_NOTIFICATIONS) {
        throw new BadRequestException(
          `Số lượng thông báo đang ghim vẫn vượt quá giới hạn ${MAX_PINNED_NOTIFICATIONS}. Vui lòng bỏ ghim bớt trước khi ghim mới.`,
        );
      }
    }

    return this.notificationModel
      .findByIdAndUpdate(
        id,
        { $set: { is_pinned: true, pinned_at: new Date() } },
        { new: true },
      )
      .exec();
  }

  async getUserPreferences(userId: string) {
    return this.preferencePolicy.get(userId);
  }

  async updateUserPreferences(userId: string, dto: UpdateUserPreferenceDto) {
    await this.preferencePolicy.get(userId);
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (key === 'category_settings') {
        for (const [category, enabled] of Object.entries(
          dto.category_settings || {},
        )) {
          updates[`category_settings.${category}`] = enabled;
        }
      } else {
        updates[key] = value;
      }
    }
    return this.preferenceModel.findOneAndUpdate(
      { user_id: userId },
      { $set: updates },
      { new: true },
    );
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    const {
      device_id,
      platform,
      platform_version,
      push_token,
      push_provider,
      device_name,
      device_model,
      app_version,
    } = dto;
    await this.deviceModel.updateMany(
      { push_token, device_id: { $ne: device_id } },
      { $set: { is_active: false, is_token_active: false } },
    );
    return this.deviceModel.findOneAndUpdate(
      { device_id },
      {
        $set: {
          user_id: userId,
          platform,
          platform_version,
          push_token,
          push_provider,
          device_name,
          device_model,
          app_version,
          is_active: true,
          is_token_active: true,
          notifications_enabled: true,
          last_active_at: new Date(),
        },
      },
      { upsert: true, new: true },
    );
  }

  async unregisterDevice(userId: string, deviceId: string) {
    await this.deviceModel.findOneAndUpdate(
      { device_id: deviceId, user_id: userId },
      { $set: { is_active: false, is_token_active: false } },
    );
    return {
      message: 'Đã hủy đăng ký thiết bị thành công',
      device_id: deviceId,
    };
  }
}
