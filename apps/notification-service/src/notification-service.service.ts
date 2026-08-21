import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RabbitMQService, ValidateObjectId } from '@libs/common/src';
import { Notification, NotificationDocument } from './schemas/notification.schema';
import { EmailService } from './email/email.service';

@Injectable()
export class NotificationServiceService implements OnModuleInit {
  private readonly logger = new Logger(NotificationServiceService.name);

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
    private readonly rabbitMQService: RabbitMQService,
    private readonly emailService: EmailService,
  ) {}

  onModuleInit() {
    this.listenToNotificationQueue();
  }

  /**
   * Lắng nghe các sự kiện gửi thông báo / email từ các microservices khác
   */
  private async listenToNotificationQueue() {
    await this.rabbitMQService.consume('notification_queue', async (data) => {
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

          default:
            this.logger.warn(`[Notification Queue] Chưa hỗ trợ sự kiện: [${data.event}]`);
        }
      } catch (err: any) {
        this.logger.error(`[Notification Queue] Lỗi khi xử lý sự kiện [${data.event}]: ${err?.message}`);
      }
    });
  }

  /**
   * 1. Xử lý gửi email chào mừng và lưu thông báo In-App
   */
  private async handleWelcomeEmail(data: any) {
    if (!data.email) return;

    // Gửi email qua EJS template
    await this.emailService.sendWelcomeEmail(data.email, data.full_name || 'Học Viên Mới', data.app_url);

    // Lưu thông báo In-App quả chuông
    if (data.user_id) {
      await this.notificationModel.create({
        recipient_id: data.user_id,
        recipient_type: 'USER',
        notification_type: 'WELCOME_EMAIL',
        channels: ['EMAIL', 'IN_APP'],
        title: 'Chào mừng bạn đến với LingoSphere!',
        title_vi: 'Chào mừng bạn đến với LingoSphere!',
        content: `Xin chào ${data.full_name || ''}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        content_vi: `Xin chào ${data.full_name || ''}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        data: { email: data.email },
        priority: 'NORMAL',
        is_read: false,
      });
    }
  }

  /**
   * 2. Xử lý gửi mã OTP xác thực
   */
  private async handleOtpVerification(data: any) {
    if (!data.email || !data.otp) return;
    await this.emailService.sendOtpEmail(data.email, data.full_name, data.otp, data.expire_minutes);
  }

  /**
   * 3. Xử lý gửi email quên mật khẩu
   */
  private async handleForgotPassword(data: any) {
    if (!data.email || !data.otp) return;

    await this.emailService.sendForgotPasswordEmail(
      data.email,
      data.full_name,
      data.otp,
      data.reset_url,
      data.expire_minutes,
    );

    if (data.user_id) {
      await this.notificationModel.create({
        recipient_id: data.user_id,
        recipient_type: 'USER',
        notification_type: 'SECURITY_ALERT',
        channels: ['EMAIL', 'IN_APP'],
        title: 'Yêu cầu đặt lại mật khẩu',
        title_vi: 'Yêu cầu đặt lại mật khẩu',
        content: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString('vi-VN')}.`,
        content_vi: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString('vi-VN')}.`,
        priority: 'HIGH',
        is_read: false,
      });
    }
  }

  getHello(): string {
    return 'Notification Service Running!';
  }

  /**
   * Lấy danh sách thông báo của học viên
   */
  @ValidateObjectId()
  async getUserNotifications(userId: string) {
    return this.notificationModel
      .find({ recipient_id: userId })
      .sort({ created_at: -1 })
      .limit(50)
      .exec();
  }

  /**
   * Đánh dấu thông báo là đã đọc
   */
  @ValidateObjectId()
  async markAsRead(notificationId: string) {
    return this.notificationModel.findByIdAndUpdate(
      notificationId,
      { is_read: true, read_at: new Date() },
      { new: true },
    );
  }

  /**
   * Đánh dấu tất cả thông báo của user là đã đọc
   */
  @ValidateObjectId()
  async markAllAsRead(userId: string) {
    return this.notificationModel.updateMany(
      { recipient_id: userId, is_read: false },
      { is_read: true, read_at: new Date() },
    );
  }
}
