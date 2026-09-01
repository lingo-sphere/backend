/**
 * @file notification-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ notification-service
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';
import { Notification, NotificationModel, NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import { NotificationTemplate, NotificationTemplateModel } from '@apps/notification-service/src/schemas/notification-template.schema';
import { UserNotificationPreference, UserNotificationPreferenceModel } from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import { DeviceRegistration, DeviceRegistrationModel } from '@apps/notification-service/src/schemas/device-registration.schema';
import { NotificationCampaign, NotificationCampaignModel } from '@apps/notification-service/src/schemas/notification-campaign.schema';
import { NotificationDeliveryLog, NotificationDeliveryLogModel } from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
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
  course_id?: string;
  course_title?: string;
  course_names?: string;
  course_ids?: string[];
  order_code?: string;
  score?: number;
  attempt_id?: string;
  total_scaled_score?: number;
  listening_scaled_score?: number;
  reading_scaled_score?: number;
  streak_days?: number;
  due_count?: number;
  plan_slug?: string;
  plan_name?: string;
  billing_cycle?: string;
  amount?: number;
  expires_at?: string;
  reminder_time?: string;
  duration_minutes?: number;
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

  private async listenToNotificationQueue() {
    await this.rabbitMQService.consume<NotificationEventData>('notification_queue', async (data) => {
      if (!data || !data.event) return;

      const target = data.email ? data.email : data.user_id;
      this.logger.log(`📥 [Notification Queue] Đang xử lý sự kiện: [${data.event}] cho [${target}]`);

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

          case 'PAYMENT_SUCCESS':
          case 'SUBSCRIPTION_ACTIVATED':
            await this.handlePaymentSuccess(data);
            break;

          case 'COURSE_PURCHASE_SUCCESS':
            await this.handleCoursePurchaseSuccess(data);
            break;

          case 'COURSE_ENROLLED':
            await this.handleCourseEnrolled(data);
            break;

          case 'STUDY_REMINDER':
            await this.handleStudyReminder(data);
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
        const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
        this.logger.error(`[Notification Queue] Lỗi khi xử lý sự kiện [${data.event}]: ${msg}`);
      }
    });
  }

  private async handleWelcomeEmail(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendWelcomeEmail(data.email, data.full_name ? data.full_name : 'Học Viên Mới', data.app_url);
    }
    if (data.user_id) {
      const name = data.full_name ? data.full_name : '';
      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'WELCOME_EMAIL',
        notification_category: NotificationCategory.AUTH,
        title: 'Chào mừng bạn đến với LingoSphere!',
        title_vi: 'Chào mừng bạn đến với LingoSphere!',
        content: `Xin chào ${name}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        content_vi: `Xin chào ${name}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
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
    const lessonTitle = data.lesson_title ? data.lesson_title : 'Bài học';
    const xpScore = data.score !== undefined ? data.score : 0;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'LESSON_COMPLETED',
      notification_category: NotificationCategory.COURSE,
      title: 'Hoàn thành bài học xuất sắc! 🎉',
      title_vi: 'Hoàn thành bài học xuất sắc! 🎉',
      content: `Chúc mừng bạn đã hoàn thành bài học "${lessonTitle}" và nhận được +${xpScore} XP!`,
      content_vi: `Chúc mừng bạn đã hoàn thành bài học "${lessonTitle}" và nhận được +${xpScore} XP!`,
      source_service: 'COURSE',
      source_id: data.lesson_id,
      action_type: 'NAVIGATE',
      action_url: `/courses/lessons/${data.lesson_id}`,
    });
  }

  private async handleToeicAttemptSubmitted(data: NotificationEventData) {
    if (!data.user_id) return;
    const totalScore = data.total_scaled_score !== undefined ? data.total_scaled_score : 0;
    const listeningScore = data.listening_scaled_score !== undefined ? data.listening_scaled_score : 0;
    const readingScore = data.reading_scaled_score !== undefined ? data.reading_scaled_score : 0;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'TOEIC_RESULT_READY',
      notification_category: NotificationCategory.EXAM,
      title: 'Kết quả thi thử TOEIC đã sẵn sàng! 📊',
      title_vi: 'Kết quả thi thử TOEIC đã sẵn sàng! 📊',
      content: `Bạn đã đạt ${totalScore}/990 điểm TOEIC (Listening: ${listeningScore}, Reading: ${readingScore}). Nhấn để xem chi tiết!`,
      content_vi: `Bạn đã đạt ${totalScore}/990 điểm TOEIC (Listening: ${listeningScore}, Reading: ${readingScore}). Nhấn để xem chi tiết!`,
      source_service: 'EXAM',
      source_id: data.attempt_id,
      action_type: 'NAVIGATE',
      action_url: `/exams/attempts/${data.attempt_id}/result`,
      priority: 'HIGH',
    });
  }

  private async handleStudyReminder(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendStudyReminderEmail(
        data.email,
        data.full_name || 'Học viên',
        data.reminder_time || '20:00',
        data.duration_minutes || 30,
        data.streak_days || 1,
        data.app_url,
      );
    }
    if (data.user_id) {
      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'DAILY_STUDY_REMINDER',
        notification_category: NotificationCategory.SYSTEM,
        title: `⏰ [${data.reminder_time || '20:00'}] Đã đến giờ học tiếng Anh hôm nay rồi! 🎯`,
        title_vi: `⏰ [${data.reminder_time || '20:00'}] Đã đến giờ học tiếng Anh hôm nay rồi! 🎯`,
        content: `Dành ra ${data.duration_minutes || 30} phút hôm nay để giữ vững phong độ và đạt mục tiêu TOEIC nhé!`,
        content_vi: `Dành ra ${data.duration_minutes || 30} phút hôm nay để giữ vững phong độ và đạt mục tiêu TOEIC nhé!`,
        source_service: 'SYSTEM',
        action_type: 'NAVIGATE',
        action_url: '/courses',
        priority: 'HIGH',
      });
    }
  }

  private async handleStreakReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    const days = data.streak_days !== undefined ? data.streak_days : 0;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'STREAK_REMINDER',
      notification_category: NotificationCategory.GAMIFICATION,
      title: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      title_vi: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      content: `Bạn đang giữ chuỗi Streak ${days} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      content_vi: `Bạn đang giữ chuỗi Streak ${days} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      source_service: 'USER',
      priority: 'HIGH',
    });
  }

  private async handlePaymentSuccess(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendPaymentSuccessEmail(
        data.email,
        data.full_name || 'Học Viên',
        data.plan_name,
        data.amount,
        data.billing_cycle,
        data.expires_at,
        data.app_url,
      );
    }

    if (data.user_id) {
      const cycleName = data.billing_cycle === 'MONTHLY' ? '1 tháng'
        : data.billing_cycle === 'QUARTERLY' ? '3 tháng'
        : data.billing_cycle === 'YEARLY' ? '1 năm'
        : 'Trọn đời';

      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'PAYMENT_SUCCESS',
        notification_category: NotificationCategory.SUBSCRIPTION,
        title: '👑 Kích hoạt gói LingoSphere Premium thành công!',
        title_vi: '👑 Kích hoạt gói LingoSphere Premium thành công!',
        content: `Chúc mừng bạn đã nâng cấp thành công gói Premium (${cycleName}). Toàn bộ khóa học, đề thi TOEIC và quyền lợi AI đã được mở khóa!`,
        content_vi: `Chúc mừng bạn đã nâng cấp thành công gói Premium (${cycleName}). Toàn bộ khóa học, đề thi TOEIC và quyền lợi AI đã được mở khóa!`,
        priority: 'HIGH',
        data: {
          plan_slug: data.plan_slug,
          billing_cycle: data.billing_cycle,
          amount: data.amount,
          expires_at: data.expires_at,
        },
        source_service: 'USER',
      });
    }
  }

  private async handleCoursePurchaseSuccess(data: NotificationEventData) {
    const courseNames = data.course_names || 'Khóa học LingoSphere';
    const formattedAmount = Number(data.amount || 0).toLocaleString('vi-VN');

    if (data.email) {
      await this.emailService.sendCoursePurchaseSuccessEmail(
        data.email,
        data.full_name || 'Học viên',
        data.order_code || 'LS',
        courseNames,
        data.amount || 0,
        data.app_url,
      );
    }

    if (data.user_id) {
      await this.createNotification({
        recipient_id: data.user_id,
        notification_type: 'PAYMENT_SUCCESS',
        notification_category: NotificationCategory.COURSE,
        title: '🎓 Thanh toán khóa học thành công!',
        title_vi: '🎓 Thanh toán khóa học thành công!',
        content: `Đơn hàng #${data.order_code || ''} (${formattedAmount} đ) đã được xác nhận. Khóa học "${courseNames}" đã được mở khóa toàn bộ!`,
        content_vi: `Đơn hàng #${data.order_code || ''} (${formattedAmount} đ) đã được xác nhận. Khóa học "${courseNames}" đã được mở khóa toàn bộ!`,
        priority: 'HIGH',
        data: {
          order_code: data.order_code,
          course_names: courseNames,
          amount: data.amount,
        },
        source_service: 'COURSE',
        action_type: 'NAVIGATE',
        action_url: '/courses',
      });
    }
  }

  private async handleCourseEnrolled(data: NotificationEventData) {
    if (!data.user_id) return;
    const courseTitle = data.course_title || 'Khóa học TOEIC';

    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_UPDATE',
      notification_category: NotificationCategory.COURSE,
      title: '🎉 Đăng ký khóa học thành công!',
      title_vi: '🎉 Đăng ký khóa học thành công!',
      content: `Chúc mừng bạn đã ghi danh khóa học "${courseTitle}". Hãy bắt đầu bài học đầu tiên ngay nhé!`,
      content_vi: `Chúc mừng bạn đã ghi danh khóa học "${courseTitle}". Hãy bắt đầu bài học đầu tiên ngay nhé!`,
      source_service: 'COURSE',
      source_id: data.course_id,
      action_type: 'NAVIGATE',
      action_url: data.course_id ? `/course/${data.course_id}` : '/courses',
    });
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

    const notif = await this.notificationModel.create({
      recipient_id,
      recipient_type,
      notification_type,
      notification_category,
      channels,
      title,
      title_vi: title_vi ? title_vi : title,
      content,
      content_vi: content_vi ? content_vi : content,
      data,
      action_type,
      action_url,
      source_service,
      source_type,
      source_id,
      priority,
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
          push_provider,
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
      notification_category,
      title_template_en,
      title_template_vi,
      content_template_en,
      content_template_vi,
      variables,
      default_channels,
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
      campaign_type,
      notification_category,
      segment_criteria,
      template_id,
      custom_content,
      channels,
      created_by: adminId,
      status: 'READY',
    });
  }

  private async handleSrsDueReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    const dueCount = data.due_count !== undefined ? data.due_count : 0;
    await this.createNotification({
      recipient_id: data.user_id,
      notification_type: 'SRS_DUE_REMINDER',
      notification_category: NotificationCategory.VOCABULARY,
      title: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      title_vi: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      content: `Bạn có ${dueCount} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      content_vi: `Bạn có ${dueCount} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      source_service: 'VOCABULARY',
      action_type: 'NAVIGATE',
      action_url: '/vocabulary/reviews',
      priority: 'HIGH',
    });
  }

  @Cron('0 8 * * *', { name: 'daily-study-reminders' })
  async handleDailyScheduledCron() {
    this.logger.log('⏰ [Cronjob] Bắt đầu quét và gửi thông báo nhắc nhở học tập buổi sáng (08:00 AM)...');
    return this.triggerDailyReminders();
  }

  async triggerDailyReminders() {
    this.logger.log('🔔 Đang gửi thông báo nhắc nhở giữ chuỗi Streak và ôn tập Spaced Repetition...');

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
