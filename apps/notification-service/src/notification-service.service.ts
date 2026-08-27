import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';
import { Notification, NotificationDocument, NotificationModel, NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import { NotificationTemplate, NotificationTemplateDocument, NotificationTemplateModel } from '@apps/notification-service/src/schemas/notification-template.schema';
import { UserNotificationPreference, UserNotificationPreferenceDocument, UserNotificationPreferenceModel } from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import { DeviceRegistration, DeviceRegistrationDocument, DeviceRegistrationModel } from '@apps/notification-service/src/schemas/device-registration.schema';
import { NotificationCampaign, NotificationCampaignDocument, NotificationCampaignModel } from '@apps/notification-service/src/schemas/notification-campaign.schema';
import { NotificationDeliveryLog, NotificationDeliveryLogDocument, NotificationDeliveryLogModel } from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import { EmailService } from '@apps/notification-service/src/email/email.service';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';
import { CreateCampaignDto, CreateNotificationTemplateDto } from '@apps/notification-service/src/dto/notification-campaign.dto';

export interface NotificationEventData {
  event: string;
  email?: string;
  user_id?: string;
  full_name?: string;
  app_url?: string;
  otp?: string;
  expire_minutes?: number;
  verification_url?: string;
  reset_url?: string;
  lesson_id?: string;
  lesson_title?: string;
  score?: number;
  attempt_id?: string;
  total_scaled_score?: number;
  listening_scaled_score?: number;
  reading_scaled_score?: number;
  streak_days?: number;
  due_count?: number;
}

@Injectable()
export class NotificationServiceService implements OnModuleInit {

  private readonly logger = new Logger(NotificationServiceService.name);

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: NotificationModel,
    @InjectModel(NotificationTemplate.name) private readonly templateModel: NotificationTemplateModel,
    @InjectModel(UserNotificationPreference.name) private readonly preferenceModel: UserNotificationPreferenceModel,
    @InjectModel(DeviceRegistration.name) private readonly deviceModel: DeviceRegistrationModel,
    @InjectModel(NotificationCampaign.name) private readonly campaignModel: NotificationCampaignModel,
    @InjectModel(NotificationDeliveryLog.name) private readonly deliveryLogModel: NotificationDeliveryLogModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly emailService: EmailService,
  ) {}

  onModuleInit() {
    this.listenToNotificationQueue();
  }

  // =========================================================================
  // 1. RABBITMQ CONSUMER (CROSS-SERVICE EVENTS)
  // =========================================================================

  private async listenToNotificationQueue() {
    await this.rabbitMQService.consume<NotificationEventData>('notification_queue', async (data) => {
      if (!data || !data.event) return;


      this.logger.log(`📥 [Notification Queue] Đang xử lý sự kiện: [${data.event}] cho [${data.email || data.user_id}]`);

      try {
        switch (data.event) {
          case 'WELCOME_EMAIL':
            await this.handleWelcomeEmail(data);
            break;

          case 'OTP_VERIFICATION':
            await this.handleOtpVerification(data);
            break;

          case 'FORGOT_PASSWORD':
            await this.handleForgotPassword(data);
            break;

          case 'LESSON_COMPLETED':
            await this.handleLessonCompleted(data);
            break;

          case 'TOEIC_ATTEMPT_SUBMITTED':
            await this.handleToeicAttemptSubmitted(data);
            break;

          case 'STREAK_REMINDER':
            await this.handleStreakReminder(data);
            break;

          case 'SRS_DUE_REMINDER':
            await this.handleSrsDueReminder(data);
            break;

          default:
            this.logger.warn(`[Notification Queue] Sự kiện chưa được hỗ trợ: ${data.event}`);
        }
      } catch (err: unknown) {
        const msg = (err as Error)?.message || 'Lỗi không xác định';
        this.logger.error(`[Notification Queue] Lỗi khi xử lý sự kiện [${data.event}]: ${msg}`);
      }
    });
  }

  private async handleWelcomeEmail(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendWelcomeEmail(data.email, data.full_name || 'Học Viên Mới', data.app_url);
    }
    if (data.user_id) {
      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'WELCOME_EMAIL',
        notification_category: NotificationCategory.AUTH,
        title: 'Chào mừng bạn đến với LingoSphere!',
        title_vi: 'Chào mừng bạn đến với LingoSphere!',
        content: `Xin chào ${data.full_name || ''}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        content_vi: `Xin chào ${data.full_name || ''}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        data: { email: data.email },
        source_service: 'AUTH',
      });
    }
  }

  private async handleOtpVerification(data: NotificationEventData) {
    if (!data.email || !data.otp) return;
    await this.emailService.sendOtpEmail(data.email, data.full_name, data.otp, data.expire_minutes, data.verification_url);
  }

  private async handleForgotPassword(data: NotificationEventData) {
    if (!data.email || !data.otp) return;
    await this.emailService.sendForgotPasswordEmail(
      data.email,
      data.full_name,
      data.otp,
      data.reset_url,
      data.expire_minutes,
    );

    if (data.user_id) {
      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'SECURITY_ALERT',
        notification_category: NotificationCategory.AUTH,
        title: 'Yêu cầu đặt lại mật khẩu',
        title_vi: 'Yêu cầu đặt lại mật khẩu',
        content: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString('vi-VN')}.`,
        content_vi: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString('vi-VN')}.`,
        priority: 'HIGH',
        source_service: 'AUTH',
      });
    }
  }

  private async handleLessonCompleted(data: NotificationEventData) {
    if (!data.user_id) return;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'LESSON_COMPLETED',
      notification_category: NotificationCategory.COURSE,
      title: 'Hoàn thành bài học xuất sắc! 🎉',
      title_vi: 'Hoàn thành bài học xuất sắc! 🎉',
      content: `Chúc mừng bạn đã hoàn thành bài học "${data.lesson_title || 'Bài học'}" và nhận được +${data.score || 100} XP!`,
      content_vi: `Chúc mừng bạn đã hoàn thành bài học "${data.lesson_title || 'Bài học'}" và nhận được +${data.score || 100} XP!`,
      source_service: 'COURSE',
      source_id: data.lesson_id,
      action_type: 'NAVIGATE',
      action_url: `/courses/lessons/${data.lesson_id}`,
    });
  }

  private async handleToeicAttemptSubmitted(data: NotificationEventData) {
    if (!data.user_id) return;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'TOEIC_RESULT_READY',
      notification_category: NotificationCategory.EXAM,
      title: 'Kết quả thi thử TOEIC đã sẵn sàng! 📊',
      title_vi: 'Kết quả thi thử TOEIC đã sẵn sàng! 📊',
      content: `Bạn đã đạt ${data.total_scaled_score || 0}/990 điểm TOEIC (Listening: ${data.listening_scaled_score || 0}, Reading: ${data.reading_scaled_score || 0}). Nhấn để xem chi tiết!`,
      content_vi: `Bạn đã đạt ${data.total_scaled_score || 0}/990 điểm TOEIC (Listening: ${data.listening_scaled_score || 0}, Reading: ${data.reading_scaled_score || 0}). Nhấn để xem chi tiết!`,
      source_service: 'EXAM',
      source_id: data.attempt_id,
      action_type: 'NAVIGATE',
      action_url: `/exams/attempts/${data.attempt_id}/result`,
      priority: 'HIGH',
    });
  }

  private async handleStreakReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'STREAK_REMINDER',
      notification_category: NotificationCategory.GAMIFICATION,
      title: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      title_vi: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      content: `Bạn đang giữ chuỗi Streak ${data.streak_days || 1} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      content_vi: `Bạn đang giữ chuỗi Streak ${data.streak_days || 1} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      source_service: 'USER',
      priority: 'HIGH',
    });
  }

  // =========================================================================
  // 2. NOTIFICATION CRUD & ACTIONS
  // =========================================================================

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

    const notif = await this.notificationModel.create({
      recipient_id,
      recipient_type: recipient_type || 'USER',
      notification_type,
      notification_category: notification_category || NotificationCategory.SYSTEM,
      channels: channels || ['IN_APP'],
      title,
      title_vi: title_vi || title,
      content,
      content_vi: content_vi || content,
      data: data || {},
      action_type: action_type || 'NAVIGATE',
      action_url,
      source_service,
      source_type,
      source_id,
      priority: priority || 'NORMAL',
      is_read: false,
    });

    await this.deliveryLogModel.create({
      notification_id: notif._id,
      user_id: recipient_id,
      channel: 'IN_APP',
      status: 'DELIVERED',
    });

    return notif;
  }

  @ValidateObjectId()
  async getUserNotifications(userId: string, isRead?: boolean, category?: string) {
    const filter: Record<string, unknown> = { recipient_id: userId };
    if (isRead !== undefined) filter.is_read = isRead;
    if (category) filter.notification_category = category;

    return this.notificationModel
      .find(filter)
      .sort({ created_at: -1 })
      .limit(50)
      .exec();
  }

  @ValidateObjectId()
  async markAsRead(notificationId: string, userId?: string) {
    const filter: Record<string, unknown> = { _id: notificationId };
    if (userId) filter.recipient_id = userId;

    return this.notificationModel.findOneAndUpdate(
      filter,
      { $set: { is_read: true, read_at: new Date() } },
      { new: true },
    );
  }


  @ValidateObjectId()
  async markAllAsRead(userId: string) {
    return this.notificationModel.updateMany(
      { recipient_id: userId, is_read: false },
      { $set: { is_read: true, read_at: new Date() } },
    );
  }

  // =========================================================================
  // 3. USER NOTIFICATION PREFERENCES & QUIET HOURS
  // =========================================================================

  async getUserPreferences(userId: string) {
    let pref = await this.preferenceModel.findOne({ user_id: userId });
    if (!pref) {
      pref = await this.preferenceModel.create({
        user_id: userId,
        all_notifications_enabled: true,
        marketing_enabled: false,
        quiet_hours_enabled: false,
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:00',
        timezone: 'Asia/Ho_Chi_Minh',
        email_enabled: true,
        push_enabled: true,
      });
    }
    return pref;
  }

  async updateUserPreferences(userId: string, dto: UpdateUserPreferenceDto) {
    const {
      all_notifications_enabled,
      marketing_enabled,
      category_settings,
      quiet_hours_enabled,
      quiet_hours_start,
      quiet_hours_end,
      timezone,
      disable_weekends,
      preferred_language,
      email_enabled,
      push_enabled,
    } = dto;

    return this.preferenceModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          all_notifications_enabled,
          marketing_enabled,
          category_settings,
          quiet_hours_enabled,
          quiet_hours_start,
          quiet_hours_end,
          timezone,
          disable_weekends,
          preferred_language,
          email_enabled,
          push_enabled,
        },
      },
      { upsert: true, new: true },
    );
  }

  // =========================================================================
  // 4. DEVICE REGISTRATIONS (PUSH NOTIFICATIONS)
  // =========================================================================

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    const { device_id, platform, platform_version, push_token, push_provider, device_name, device_model, app_version } = dto;
    return this.deviceModel.findOneAndUpdate(
      { device_id },
      {
        $set: {
          user_id: userId,
          platform,
          platform_version,
          push_token,
          push_provider: push_provider || 'FCM',
          device_name,
          device_model,
          app_version,
          is_active: true,
          last_active_at: new Date(),
        },
      },
      { upsert: true, new: true },
    );
  }

  async unregisterDevice(userId: string, deviceId: string) {
    await this.deviceModel.findOneAndUpdate(
      { device_id: deviceId, user_id: userId },
      { $set: { is_active: false } },
    );
    return { message: 'Đã hủy đăng ký thiết bị thành công', device_id: deviceId };
  }

  // =========================================================================
  // 5. TEMPLATES & CAMPAIGNS (ADMIN)
  // =========================================================================

  async createTemplate(dto: CreateNotificationTemplateDto, adminId?: string) {
    const {
      name,
      template_code,
      notification_type,
      notification_category,
      title_template_en,
      title_template_vi,
      content_template_en,
      content_template_vi,
      variables,
      default_channels,
    } = dto;

    return this.templateModel.create({
      name,
      template_code,
      notification_type,
      notification_category: notification_category || 'SYSTEM',
      title_template_en,
      title_template_vi,
      content_template_en,
      content_template_vi,
      variables: variables || [],
      default_channels: default_channels || ['IN_APP'],
      created_by: adminId,
      is_active: true,
    });
  }

  async getAllTemplates() {
    return this.templateModel.find({ is_active: true }).sort({ created_at: -1 }).exec();
  }

  async createCampaign(dto: CreateCampaignDto, adminId?: string) {
    const {
      name,
      description,
      campaign_type,
      notification_category,
      segment_criteria,
      template_id,
      custom_content,
      channels,
    } = dto;

    return this.campaignModel.create({
      name,
      description,
      campaign_type: campaign_type || 'ONE_TIME',
      notification_category: notification_category || 'MARKETING',
      segment_criteria: segment_criteria || {},
      template_id,
      custom_content: custom_content || {},
      channels: channels || ['IN_APP'],
      created_by: adminId,
      status: 'READY',
    });
  }

  private async handleSrsDueReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'SRS_DUE_REMINDER',
      notification_category: NotificationCategory.VOCABULARY,
      title: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      title_vi: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      content: `Bạn có ${data.due_count || 'một số'} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      content_vi: `Bạn có ${data.due_count || 'một số'} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      source_service: 'VOCABULARY',
      action_type: 'NAVIGATE',
      action_url: '/vocabulary/reviews',
      priority: 'HIGH',
    });
  }

  // =========================================================================
  // 6. AUTOMATED DAILY LEARNING REMINDERS CRONJOB (BR-22, BR-23)
  // =========================================================================

  @Cron('0 8 * * *', { name: 'daily-study-reminders' })
  async handleDailyScheduledCron() {
    this.logger.log('⏰ [Cronjob] Bắt đầu quét và gửi thông báo nhắc nhở học tập buổi sáng (08:00 AM)...');
    return this.triggerDailyReminders();
  }

  async triggerDailyReminders() {
    this.logger.log('🔔 Đang gửi thông báo nhắc nhở giữ chuỗi Streak và ôn tập Spaced Repetition...');

    // Lấy danh sách token thiết bị đang hoạt động để gửi nhắc nhở
    const activeDevices = await this.deviceModel.find({ is_active: true }).distinct('user_id').exec();

    let sentCount = 0;
    for (const userId of activeDevices) {
      await this.createNotification({
        recipient_id: userId,
        notification_type: 'DAILY_STUDY_REMINDER',
        notification_category: NotificationCategory.SYSTEM,
        title: 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯',
        title_vi: 'Mục tiêu học tiếng Anh hôm nay đang chờ bạn! 🎯',
        content: 'Dành ra 15 phút luyện tập hôm nay để giữ vững phong độ và không bị gián đoạn chuỗi Streak nhé!',
        content_vi: 'Dành ra 15 phút luyện tập hôm nay để giữ vững phong độ và không bị gián đoạn chuỗi Streak nhé!',
        source_service: 'SYSTEM',
        action_type: 'NAVIGATE',
        action_url: '/dashboard',
        priority: 'MEDIUM',
      });
      sentCount++;
    }

    this.logger.log(`✅ [Cronjob] Đã phát thành công ${sentCount} thông báo nhắc học.`);
    return {
      success: true,
      message: `Đã gửi thành công ${sentCount} thông báo nhắc nhở học tập`,
      sent_count: sentCount,
      triggered_at: new Date(),
    };
  }

  getHello(): string {
    return 'Notification Service Running!';
  }
}

