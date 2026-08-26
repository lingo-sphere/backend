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
  context: Record<string, any>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private readonly fromAddress: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('MAIL_HOST') || process.env.MAIL_HOST || 'smtp.gmail.com';
    const port = Number(this.configService.get<number>('MAIL_PORT') || process.env.MAIL_PORT || 587);
    const user = this.configService.get<string>('MAIL_USER') || process.env.MAIL_USER;
    const pass = this.configService.get<string>('MAIL_PASS') || process.env.MAIL_PASS;
    this.fromAddress =
      this.configService.get<string>('MAIL_FROM') ||
      process.env.MAIL_FROM ||
      `"LingoSphere Academy" <${user}>`;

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

  /**
   * Tìm file template EJS từ thư mục build hoặc thư mục source
   */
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

  /**
   * Render và gửi email chung
   */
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
      const msg = (error as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`❌ [Email Error] Gửi mail thất bại tới [${options.to}]: ${msg}`);
      return false;
    }

  }

  /**
   * 1. Gửi email chào mừng học viên mới
   */
  async sendWelcomeEmail(email: string, fullName: string, appUrl?: string): Promise<boolean> {
    return this.sendMail({
      to: email,
      subject: '🚀 Chào mừng bạn đến với LingoSphere!',
      templateName: 'welcome-email',
      context: {
        email,
        full_name: fullName,
        app_url: appUrl || 'http://localhost:3000',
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

  /**
   * 3. Gửi email quên mật khẩu / đặt lại mật khẩu
   */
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
}
