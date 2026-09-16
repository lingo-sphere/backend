// Service xử lý kết nối SMTP Nodemailer, biên dịch EJS template và gửi thư điện tử.

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as ejs from 'ejs';
import * as path from 'path';
import * as fs from 'fs';

export interface SendMailOptions {
  to: string;
  subject: string;
  templateName: string;
  context: Record<string, unknown>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.getOrThrow<string>('mail.host');
    const port = this.configService.getOrThrow<number>('mail.port');
    const user = this.configService.getOrThrow<string>('mail.user');
    const pass = this.configService.getOrThrow<string>('mail.pass');
    this.fromAddress = this.configService.getOrThrow<string>('mail.from');

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.logger.log(`📧 Mailer đã sẵn sàng gửi email qua SMTP: [${host}:${port}] (Tài khoản: ${user})`);
    } else {
      this.logger.warn('⚠️ Mailer chưa có thông tin MAIL_USER/MAIL_PASS trong .env! Chế độ gửi mail sẽ ở dạng Mock/Dry-run.');
    }
  }

  private resolveTemplatePath(templateName: string): string {
    const candidates = [
      path.join(__dirname, '..', 'templates', `${templateName}.ejs`),
      path.join(__dirname, 'templates', `${templateName}.ejs`),
      path.join(process.cwd(), 'apps', 'notification-service', 'src', 'templates', `${templateName}.ejs`),
      path.join(process.cwd(), 'dist', 'apps', 'notification-service', 'templates', `${templateName}.ejs`),
    ];

    for (const p of candidates) {
      if (fs.existsSync(p)) {
        return p;
      }
    }

    throw new Error(`Không tìm thấy file EJS template [${templateName}.ejs] tại các đường dẫn: ${candidates.join(', ')}`);
  }

  async sendMail(options: SendMailOptions): Promise<boolean> {
    try {
      const templatePath = this.resolveTemplatePath(options.templateName);
      const html = await ejs.renderFile(templatePath, options.context, { async: true });

      if (!this.transporter) {
        this.logger.warn(`[Mock Email] ➔ [${options.to}] Tiêu đề: "${options.subject}" (Không có SMTP credentials)`);
        return true;
      }

      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: options.to,
        subject: options.subject,
        html,
      });

      this.logger.log(`✉️ [Email Sent] ✅ Đã gửi thành công tới [${options.to}] - MessageId: ${info.messageId}`);
      return true;
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
      this.logger.error(`❌ [Email Error] Gửi mail thất bại tới [${options.to}]: ${msg}`);
      throw new Error(`Gửi email tới [${options.to}] thất bại: ${msg}`);
    }
  }

  async sendWelcomeEmail(email: string, fullName: string, appUrl?: string): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '🚀 Chào mừng bạn đến với LingoSphere!',
      templateName: 'welcome-email',
      context: {
        email,
        full_name: fullName,
        app_url: appUrl || this.configService.getOrThrow<string>('frontendUrl'),
      },
    });
  }

  async sendOtpEmail(email: string, fullName: string, otp: string, expireMinutes: number = 5, verificationUrl?: string): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '🔐 Kích hoạt tài khoản LingoSphere của bạn',
      templateName: 'otp-verification',
      context: {
        email,
        full_name: fullName,
        otp,
        expire_minutes: expireMinutes,
        verification_url: verificationUrl,
      },
    });
  }

  async sendForgotPasswordEmail(
    email: string,
    fullName: string,
    otp: string,
    resetUrl?: string,
    expireMinutes: number = 5,
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '🔑 Yêu cầu đặt lại mật khẩu - LingoSphere',
      templateName: 'forgot-password',
      context: {
        email,
        full_name: fullName,
        otp,
        reset_url: resetUrl,
        expire_minutes: expireMinutes,
      },
    });
  }

  async sendPaymentSuccessEmail(
    email: string,
    fullName: string,
    planName?: string,
    amount?: number,
    billingCycle?: string,
    expiresAt?: string,
    appUrl?: string,
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '👑 Xác nhận thanh toán & Kích hoạt gói LingoSphere Premium thành công',
      templateName: 'payment-success',
      context: {
        email,
        full_name: fullName,
        plan_name: planName || 'LingoSphere Premium VIP',
        amount: amount || 499000,
        billing_cycle: billingCycle || '1 Năm',
        expires_at: expiresAt,
        app_url: appUrl || (this.configService.getOrThrow<string>('frontendUrl').replace(/\/+$/, '') + '/home'),
      },
    });
  }

  async sendStudyReminderEmail(
    email: string,
    fullName: string,
    reminderTime: string,
    durationMinutes: number = 30,
    streakDays: number = 1,
    appUrl?: string,
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: `⏰ [${reminderTime}] Đã đến giờ học tiếng Anh hôm nay rồi! - LingoSphere`,
      templateName: 'study-reminder',
      context: {
        email,
        full_name: fullName || 'Học viên LingoSphere',
        reminder_time: reminderTime || '20:00',
        duration_minutes: durationMinutes || 30,
        streak_days: streakDays || 1,
        app_url: appUrl || this.configService.getOrThrow<string>('frontendUrl'),
      },
    });
  }

  async sendCoursePurchaseSuccessEmail(
    email: string,
    fullName: string,
    orderCode: string,
    courseNames: string,
    amount: number,
    appUrl?: string,
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: `🎓 [LingoSphere] Xác nhận thanh toán & Kích hoạt Khóa học thành công - Đơn hàng #${orderCode}`,
      templateName: 'course-purchase-success',
      context: {
        email,
        full_name: fullName || 'Học viên',
        order_code: orderCode,
        course_names: courseNames || 'Khóa học LingoSphere',
        amount: amount || 0,
        app_url: appUrl || (this.configService.getOrThrow<string>('frontendUrl').replace(/\/+$/, '') + '/courses'),
      },
    });
  }

  async sendExamScoreUpdatedEmail(params: {
    email: string;
    fullName: string;
    examTitle: string;
    totalScore: number;
    listeningScore: number;
    readingScore: number;
    teacherFeedback?: string;
    attemptId: string;
    appUrl?: string;
  }): Promise<boolean> {
    return this.sendMail({
      to: params.email,
      subject: `📊 [LingoSphere] Điểm bài thi TOEIC của bạn đã được cập nhật bởi Giảng viên`,
      templateName: 'exam-score-updated',
      context: {
        email: params.email,
        full_name: params.fullName || 'Học viên',
        exam_title: params.examTitle || 'Đề thi TOEIC',
        total_scaled_score: params.totalScore,
        listening_scaled_score: params.listeningScore,
        reading_scaled_score: params.readingScore,
        teacher_feedback: params.teacherFeedback || '',
        app_url:
          params.appUrl ||
          `${this.configService.getOrThrow<string>('frontendUrl').replace(/\/+$/, '')}/exam-history/${params.attemptId}`,
      },
    });
  }
}
