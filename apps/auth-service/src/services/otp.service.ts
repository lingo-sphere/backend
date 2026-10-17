// Service xử lý sinh mã OTP, xác thực mã xác nhận và liên kết kích hoạt email đăng ký.

import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import { ResendVerificationOtpDto, VerifyEmailOtpDto, VerifyEmailTokenDto } from '@apps/auth-service/src/dto/verify-email.dto';
import { OutboxService, RedisService } from '@libs/common/src';

export interface PendingRegistrationData {
  email: string;
  password_hash: string;
  full_name: string;
  role: string;
  otp: string;
  token: string;
}

export interface SendOtpResult {
  message: string;
  email: string;
  expire_minutes: number;
}

@Injectable()
export class OtpService {
  constructor(
    private redisService: RedisService,
    private outboxService: OutboxService,
    private configService: ConfigService,
  ) {}

  async sendVerificationOtp(data: PendingRegistrationData): Promise<SendOtpResult> {
    const { email, full_name, password_hash, role } = data;
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const token = uuidv4();
    const frontendUrl = this.configService.getOrThrow<string>('frontendUrl');
    const verificationUrl = `${frontendUrl.replace(/\/$/, '')}/verify-email?token=${token}&email=${encodeURIComponent(email)}`;

    const pendingData: PendingRegistrationData = {
      email,
      full_name,
      password_hash,
      role,
      otp,
      token,
    };

    await Promise.all([
      this.redisService.set(`register_pending:${email}`, JSON.stringify(pendingData), 900),
      this.redisService.set(`register_token:${token}`, email, 900),
      this.outboxService.createEvent('notification_queue', 'OTP_VERIFICATION', {
        event: 'OTP_VERIFICATION',
        email,
        full_name,
        otp,
        expire_minutes: 15,
        verification_url: verificationUrl,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: 'Mã OTP và liên kết kích hoạt đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư.',
      email,
      expire_minutes: 15,
    };
  }

  async validateEmailOtp(dto: VerifyEmailOtpDto): Promise<PendingRegistrationData> {
    const { email, otp } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${normalizedEmail}`);

    if (!cachedRaw) {
      throw new BadRequestException('Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng gửi lại mã mới.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    const attemptKey = `register_otp_attempts:${normalizedEmail}`;

    if (cached.otp !== otp.trim()) {
      const attempts = ((await this.redisService.get<number>(attemptKey)) || 0) + 1;
      await this.redisService.set(attemptKey, attempts, 900);
      if (attempts >= 5) {
        await Promise.all([
          this.redisService.del(`register_pending:${normalizedEmail}`),
          this.redisService.del(`register_token:${cached.token}`),
          this.redisService.del(attemptKey),
        ]);
        throw new BadRequestException('Bạn đã nhập sai mã OTP quá 5 lần. Phiên đăng ký đã bị hủy để đảm bảo an toàn. Vui lòng thực hiện đăng ký lại.');
      }
      throw new BadRequestException(`Mã OTP không chính xác. Bạn còn ${5 - attempts} lần thử.`);
    }

    await this.redisService.del(attemptKey);
    return cached;
  }

  async validateEmailToken(dto: VerifyEmailTokenDto): Promise<{ email: string; cleanToken: string; cached: PendingRegistrationData | null }> {
    const { token, email: rawEmail } = dto;
    const cleanToken = token ? token.trim() : '';
    const emailFromToken = cleanToken ? await this.redisService.get<string>(`register_token:${cleanToken}`) : null;
    const email = (emailFromToken || rawEmail || '').toLowerCase().trim();

    if (!email) {
      throw new BadRequestException('Đường dẫn kích hoạt không hợp lệ hoặc đã hết hạn.');
    }

    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${email}`);
    const cached: PendingRegistrationData | null = cachedRaw ? (typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw) : null;

    return { email, cleanToken, cached };
  }

  async clearPendingRegistration(email: string, token?: string): Promise<void> {
    const promises: Promise<unknown>[] = [
      this.redisService.del(`register_pending:${email}`),
      this.redisService.del(`register_otp_attempts:${email}`),
    ];
    if (token) {
      promises.push(this.redisService.del(`register_token:${token}`));
    }
    await Promise.all(promises);
  }

  async resendVerificationOtp(dto: ResendVerificationOtpDto): Promise<SendOtpResult> {
    const { email } = dto;
    const normalizedEmail = email.toLowerCase().trim();
    const cachedRaw = await this.redisService.get<string | PendingRegistrationData>(`register_pending:${normalizedEmail}`);

    if (!cachedRaw) {
      throw new BadRequestException('Phiên đăng ký đã hết hạn. Vui lòng thực hiện đăng ký lại.');
    }

    const cached: PendingRegistrationData = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
    return this.sendVerificationOtp(cached);
  }
}
