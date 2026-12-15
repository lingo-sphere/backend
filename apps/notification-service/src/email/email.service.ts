// Service xử lý kết nối SMTP Nodemailer, biên dịch EJS template và gửi thư điện tử.
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationPreferencePolicy } from '@apps/notification-service/src/services/notification-preference.policy';
import * as nodemailer from 'nodemailer';
import * as ejs from 'ejs';
import * as path from 'path';
import * as fs from 'fs';

export interface SendMailOptions {
  to: string;
  userId?: string;
  category?: string;
  notificationType?: string;
  subject: string;
  templateName: string;
  context: Record<string, unknown>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly preferencePolicy: NotificationPreferencePolicy,
  ) {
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
        tls: { rejectUnauthorized: false },
      });
      this.logger.log(
        `📧 Mailer đã sẵn sàng gửi email qua SMTP: [${host}:${port}] (Tài khoản: ${user})`,
      );
    } else {
      this.logger.warn(
        'SMTP chưa cấu hình đầy đủ. Email sẽ báo lỗi và không được đánh dấu đã gửi.',
      );
    }
  }

  private resolveTemplatePath(templateName: string): string | null {
    const candidates = [
      path.join(__dirname, '..', 'templates', `${templateName}.ejs`),
      path.join(__dirname, 'templates', `${templateName}.ejs`),
      path.join(
        process.cwd(),
        'apps',
        'notification-service',
        'src',
        'templates',
        `${templateName}.ejs`,
      ),
      path.join(
        process.cwd(),
        'dist',
        'apps',
        'notification-service',
        'templates',
        `${templateName}.ejs`,
      ),
      path.join(
        process.cwd(),
        'dist',
        'apps',
        'notification-service',
        'apps',
        'notification-service',
        'src',
        'templates',
        `${templateName}.ejs`,
      ),
      path.join(process.cwd(), 'templates', `${templateName}.ejs`),
      path.join(
        __dirname,
        '..',
        '..',
        '..',
        'apps',
        'notification-service',
        'src',
        'templates',
        `${templateName}.ejs`,
      ),
    ];

    for (const p of candidates) {
      if (fs.existsSync(p)) {
        return p;
      }
    }

    return null;
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private generateFallbackHtml(
    templateName: string,
    context: Record<string, unknown>,
  ): string {
    const fullName = String(context.full_name || 'Quý học viên');
    const otp = String(context.otp || '');
    const verificationUrl = context.verification_url
      ? String(context.verification_url)
      : '';
    const expireMinutes = context.expire_minutes || 15;
    const appUrl = context.app_url
      ? String(context.app_url)
      : this.configService.getOrThrow<string>('frontendUrl');

    if (templateName === 'otp-verification') {
      return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>Mã Xác Thực Tài Khoản - LingoSphere</title>
</head>
<body style="margin:0;padding:30px;background-color:#f3f4f6;font-family:'Segoe UI',sans-serif;color:#1f2937;">
  <div style="max-width:540px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.06);">
    <div style="background:linear-gradient(135deg,#0284c7 0%,#2563eb 100%);padding:28px 24px;text-align:center;color:#fff;">
      <h1 style="margin:0;font-size:22px;font-weight:800;">Kích Hoạt Tài Khoản LingoSphere</h1>
    </div>
    <div style="padding:28px 24px;text-align:center;">
      <p style="font-size:15px;color:#111827;font-weight:600;margin-top:0;">Xin chào ${fullName},</p>
      <p style="font-size:14px;color:#4b5563;line-height:1.6;">Cảm ơn bạn đã đăng ký tham gia <strong>LingoSphere Academy</strong>. Sử dụng mã OTP sau để kích hoạt tài khoản:</p>
      <div style="background:#f8fafc;border:2px dashed #cbd5e1;border-radius:12px;padding:16px;margin:20px auto;display:inline-block;min-width:220px;">
        <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:6px;color:#1d4ed8;">${otp}</span>
      </div>
      ${
        verificationUrl
          ? `
      <div style="margin:20px 0;">
        <a href="${verificationUrl}" target="_blank" style="display:inline-block;background:#2563eb;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Kích Hoạt Tài Khoản Ngay</a>
      </div>
      <div style="font-size:12px;color:#6b7280;margin-bottom:20px;word-break:break-all;line-height:1.5;background:#f8fafc;padding:10px 14px;border-radius:8px;border:1px solid #e2e8f0;">
        Nếu không bấm được nút trên, hãy sao chép liên kết này:<br/>
        <a href="${verificationUrl}" target="_blank" style="color:#2563eb;text-decoration:underline;">${verificationUrl}</a>
      </div>
      `
          : ''
      }
      <p style="font-size:12px;color:#dc2626;background:#fef2f2;display:inline-block;padding:6px 14px;border-radius:16px;font-weight:600;">⏱️ Mã này có hiệu lực trong vòng ${expireMinutes} phút</p>
    </div>
    <div style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px;text-align:center;font-size:11px;color:#9ca3af;">
      <p style="margin:0;">© LingoSphere Academy. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;
    }

    if (templateName === 'welcome-email') {
      return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8"><title>Chào mừng bạn đến với LingoSphere</title></head>
<body style="margin:0;padding:30px;background-color:#f3f4f6;font-family:'Segoe UI',sans-serif;color:#1f2937;">
  <div style="max-width:540px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.06);">
    <div style="background:linear-gradient(135deg,#10b981 0%,#059669 100%);padding:28px 24px;text-align:center;color:#fff;">
      <h1 style="margin:0;font-size:22px;font-weight:800;">Chào mừng bạn đến với LingoSphere!</h1>
    </div>
    <div style="padding:28px 24px;text-align:center;">
      <p style="font-size:15px;color:#111827;font-weight:600;margin-top:0;">Xin chào ${fullName},</p>
      <p style="font-size:14px;color:#4b5563;line-height:1.6;">Tài khoản của bạn đã được kích hoạt thành công. Hãy bắt đầu hành trình chinh phục tiếng Anh cùng LingoSphere ngay hôm nay!</p>
      <div style="margin:20px 0;">
        <a href="${appUrl}" target="_blank" style="display:inline-block;background:#059669;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Bắt Đầu Học Ngay</a>
      </div>
    </div>
  </div>
</body>
</html>`;
    }

    if (templateName === 'forgot-password') {
      const resetUrl = context.reset_url ? String(context.reset_url) : '';
      return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8"><title>Đặt Lại Mật Khẩu - LingoSphere</title></head>
<body style="margin:0;padding:30px;background-color:#f3f4f6;font-family:'Segoe UI',sans-serif;color:#1f2937;">
  <div style="max-width:540px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.06);">
    <div style="background:linear-gradient(135deg,#f59e0b 0%,#d97706 100%);padding:28px 24px;text-align:center;color:#fff;">
      <h1 style="margin:0;font-size:22px;font-weight:800;">Yêu Cầu Đặt Lại Mật Khẩu</h1>
    </div>
    <div style="padding:28px 24px;text-align:center;">
      <p style="font-size:15px;color:#111827;font-weight:600;margin-top:0;">Xin chào ${fullName},</p>
      <p style="font-size:14px;color:#4b5563;line-height:1.6;">Mã OTP đặt lại mật khẩu của bạn là:</p>
      <div style="background:#f8fafc;border:2px dashed #cbd5e1;border-radius:12px;padding:16px;margin:20px auto;display:inline-block;min-width:220px;">
        <span style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:6px;color:#d97706;">${otp}</span>
      </div>
      ${
        resetUrl
          ? `
      <div style="margin:20px 0;">
        <a href="${resetUrl}" target="_blank" style="display:inline-block;background:#d97706;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px;">Đặt Lại Mật Khẩu</a>
      </div>
      `
          : ''
      }
      <p style="font-size:12px;color:#dc2626;background:#fef2f2;display:inline-block;padding:6px 14px;border-radius:16px;font-weight:600;">⏱️ Mã này có hiệu lực trong vòng ${expireMinutes} phút</p>
    </div>
  </div>
</body>
</html>`;
    }

    if (templateName === 'admin-broadcast') {
      const safeFullName = this.escapeHtml(fullName);
      const safeTitle = this.escapeHtml(
        String(context.title || 'Thông báo từ LingoSphere'),
      );
      const safeContent = this.escapeHtml(
        String(context.content || ''),
      ).replace(/\n/g, '<br/>');
      const actionFullUrl = context.action_full_url
        ? this.escapeHtml(String(context.action_full_url))
        : '';
      return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8"><title>${safeTitle} - LingoSphere</title></head>
<body style="margin:0;padding:28px;background-color:#f3f4f6;font-family:'Segoe UI',Arial,sans-serif;color:#1f2937;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 6px 20px rgba(15,23,42,0.08);border:1px solid #e2e8f0;">
    <div style="background:linear-gradient(135deg,#4f46e5 0%,#2563eb 100%);padding:26px 24px;color:#ffffff;">
      <p style="margin:0 0 6px 0;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;opacity:0.85;">LingoSphere Academy · Thông báo hệ thống</p>
      <h1 style="margin:0;font-size:20px;font-weight:800;line-height:1.35;">${safeTitle}</h1>
    </div>
    <div style="padding:26px 24px;">
      <p style="margin:0 0 14px 0;font-size:15px;font-weight:700;color:#0f172a;">Xin chào ${safeFullName},</p>
      <div style="font-size:14px;line-height:1.7;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;">${safeContent}</div>
      ${
        actionFullUrl
          ? `<div style="margin:24px 0 8px 0;text-align:center;"><a href="${actionFullUrl}" target="_blank" style="display:inline-block;background:#4f46e5;color:#ffffff;padding:12px 26px;border-radius:10px;text-decoration:none;font-weight:700;font-size:14px;">Xem Chi Tiết Trên LingoSphere</a></div>`
          : ''
      }
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 24px;text-align:center;font-size:11px;color:#64748b;">
      <p style="margin:0;">Bạn nhận được email này từ hệ thống thông báo chính thức của LingoSphere Academy.</p>
    </div>
  </div>
</body>
</html>`;
    }

    return `<!DOCTYPE html>
<html><body style="font-family:sans-serif;padding:24px;color:#333;">
  <h2>Thông báo từ LingoSphere</h2>
  <p>Xin chào ${fullName},</p>
  <p>Bạn nhận được thông báo này từ hệ thống LingoSphere Academy.</p>
</body></html>`;
  }

  async sendMail(options: SendMailOptions): Promise<boolean> {
    try {
      const requiredTemplates = [
        'otp-verification',
        'forgot-password',
        'payment-success',
        'course-purchase-success',
      ];
      if (!requiredTemplates.includes(options.templateName)) {
        if (!options.userId) {
          this.logger.warn(
            `Skipped ${options.templateName}: missing notification recipient identity`,
          );
          return false;
        }
        if (
          !(await this.preferencePolicy.allows(
            options.userId,
            'EMAIL',
            options.category || 'SYSTEM',
            options.notificationType,
          ))
        )
          return false;
      }
      const templatePath = this.resolveTemplatePath(options.templateName);
      let html = '';

      if (templatePath) {
        try {
          html = await ejs.renderFile(templatePath, options.context, {
            async: true,
          });
        } catch (ejsErr: unknown) {
          const ejsMsg =
            ejsErr instanceof Error ? ejsErr.message : String(ejsErr);
          this.logger.warn(
            `Lỗi render file EJS [${templatePath}], chuyển sang fallback template: ${ejsMsg}`,
          );
          html = this.generateFallbackHtml(
            options.templateName,
            options.context,
          );
        }
      } else {
        this.logger.warn(
          `Không tìm thấy file template [${options.templateName}.ejs], sử dụng fallback template.`,
        );
        html = this.generateFallbackHtml(options.templateName, options.context);
      }

      if (!this.transporter) {
        this.logger.warn(
          `Email blocked: SMTP credentials are not configured (${options.templateName})`,
        );
        throw new Error('SMTP credentials are not configured');
      }

      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: options.to,
        subject: options.subject,
        html,
      });

      this.logger.log(
        `[Email Sent] Đã gửi thành công tới [${options.to}] - MessageId: ${info.messageId}`,
      );
      return true;
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Lỗi không xác định';
      this.logger.error(
        `[Email Error] Gửi mail thất bại tới [${options.to}]: ${msg}`,
      );
      throw new Error(`Gửi email tới [${options.to}] thất bại: ${msg}`);
    }
  }

  async sendWelcomeEmail(
    email: string,
    fullName: string,
    appUrl?: string,
    userId?: string,
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '🚀 Chào mừng bạn đến với LingoSphere!',
      templateName: 'welcome-email',
      userId,
      category: 'AUTH',
      context: {
        email,
        full_name: fullName,
        app_url: appUrl || this.configService.getOrThrow<string>('frontendUrl'),
      },
    });
  }

  async sendOtpEmail(
    email: string,
    fullName: string,
    otp: string,
    expireMinutes: number = 5,
    verificationUrl?: string,
  ): Promise<boolean> {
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
      subject:
        '👑 Xác nhận thanh toán & Kích hoạt gói LingoSphere Premium thành công',
      templateName: 'payment-success',
      context: {
        email,
        full_name: fullName,
        plan_name: planName || 'LingoSphere Premium VIP',
        amount: amount || 499000,
        billing_cycle: billingCycle || '1 Năm',
        expires_at: expiresAt,
        app_url:
          appUrl ||
          this.configService
            .getOrThrow<string>('frontendUrl')
            .replace(/\/+$/, '') + '/home',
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
    userId?: string,
    category: string = 'SYSTEM',
  ): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: `⏰ [${reminderTime}] Đã đến giờ học tiếng Anh hôm nay rồi! - LingoSphere`,
      templateName: 'study-reminder',
      notificationType:
        category === 'SYSTEM' ? 'DAILY_STUDY_REMINDER' : undefined,
      userId,
      category,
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
        app_url:
          appUrl ||
          this.configService
            .getOrThrow<string>('frontendUrl')
            .replace(/\/+$/, '') + '/courses',
      },
    });
  }

  async sendExamScoreUpdatedEmail(params: {
    userId?: string;
    email: string;
    fullName: string;
    examTitle: string;
    totalScore: number;
    listeningScore: number;
    readingScore: number;
    speakingScore?: number;
    writingScore?: number;
    teacherFeedback?: string;
    attemptId: string;
    appUrl?: string;
  }): Promise<boolean> {
    return this.sendMail({
      to: params.email,
      subject:
        '📊 [LingoSphere] Điểm bài thi TOEIC của bạn đã được cập nhật bởi Giảng viên',
      templateName: 'exam-score-updated',
      userId: params.userId,
      category: 'EXAM',
      context: {
        email: params.email,
        full_name: params.fullName || 'Học viên',
        exam_title: params.examTitle || 'Đề thi TOEIC',
        total_scaled_score: params.totalScore,
        listening_scaled_score: params.listeningScore,
        reading_scaled_score: params.readingScore,
        speaking_scaled_score: params.speakingScore,
        writing_scaled_score: params.writingScore,
        teacher_feedback: params.teacherFeedback || '',
        app_url:
          params.appUrl ||
          `${this.configService
            .getOrThrow<string>('frontendUrl')
            .replace(/\/+$/, '')}/exam-history/${params.attemptId}`,
      },
    });
  }

  async sendAdminBroadcastEmail(params: {
    userId: string;
    category?: string;
    email: string;
    fullName: string;
    title: string;
    content: string;
    actionUrl?: string;
  }): Promise<boolean> {
    const baseFrontendUrl = this.configService
      .getOrThrow<string>('frontendUrl')
      .replace(/\/+$/, '');
    const normalizedAction = params.actionUrl?.trim() || '';
    const actionFullUrl = normalizedAction
      ? /^https?:\/\//i.test(normalizedAction)
        ? normalizedAction
        : `${baseFrontendUrl}${
            normalizedAction.startsWith('/')
              ? normalizedAction
              : `/${normalizedAction}`
          }`
      : '';

    return this.sendMail({
      to: params.email,
      subject: `[LingoSphere] ${params.title}`,
      templateName: 'admin-broadcast',
      userId: params.userId,
      category: params.category,
      context: {
        email: params.email,
        full_name: params.fullName || 'Học viên LingoSphere',
        title: params.title,
        content: params.content,
        action_full_url: actionFullUrl,
      },
    });
  }
}
