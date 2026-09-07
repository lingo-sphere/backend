/**
 * @file password.service.ts
 * @description Service xử lý đổi mật khẩu, quên mật khẩu và đặt lại mật khẩu người dùng
 */

import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import {
  AccountStatus,
  AuthAccount,
  AuthAccountDocument,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  AuthRefreshToken,
  AuthRefreshTokenDocument,
} from '@apps/auth-service/src/schemas/auth-refresh-token.schema';
import { AuthAuditAction } from '@apps/auth-service/src/schemas/auth-audit-log.schema';
import { ChangePasswordDto } from '@apps/auth-service/src/dto/change-password.dto';
import { ForgotPasswordDto } from '@apps/auth-service/src/dto/forgot-password.dto';
import { ResetPasswordDto } from '@apps/auth-service/src/dto/reset-password.dto';
import { OutboxService, RedisService } from '@libs/common/src';
import { AuditService } from '@apps/auth-service/src/services/audit.service';

@Injectable()
export class PasswordService {
  constructor(
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    @InjectModel(AuthRefreshToken.name) private authRefreshTokenModel: Model<AuthRefreshTokenDocument>,
    private redisService: RedisService,
    private outboxService: OutboxService,
    private auditService: AuditService,
  ) {}

  async changePassword(userId: string, dto: ChangePasswordDto, ipAddress?: string): Promise<{ message: string }> {
    const { old_password, new_password } = dto;
    const account = await this.authAccountModel.findOne({ user_id: userId });
    if (!account) {
      throw new UnauthorizedException('Không tìm thấy tài khoản người dùng');
    }

    const isMatch = await bcrypt.compare(old_password, account.password_hash);
    if (!isMatch) {
      throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
    }

    if (old_password === new_password) {
      throw new BadRequestException('Mật khẩu mới không được trùng với mật khẩu hiện tại');
    }

    account.password_hash = await bcrypt.hash(new_password, 10);

    await Promise.all([
      account.save(),
      this.authRefreshTokenModel.updateMany(
        { account_id: account._id.toString(), is_revoked: false },
        { $set: { is_revoked: true } },
      ),
      this.auditService.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_CHANGE, ipAddress),
    ]);

    return { message: 'Password changed successfully' };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ message: string; email: string }> {
    const { email } = dto;
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email: normalizedEmail,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Email [${email}] chưa được đăng ký trong hệ thống. Vui lòng đăng ký tài khoản trước!`);
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await Promise.all([
      this.redisService.set(`forgot_pwd:${normalizedEmail}`, otp, 300),
      this.auditService.logAudit(account._id.toString(), AuthAuditAction.FORGOT_PASSWORD_REQUEST, ipAddress, userAgent),
      this.outboxService.createEvent('notification_queue', 'FORGOT_PASSWORD', {
        event: 'FORGOT_PASSWORD',
        user_id: account.user_id,
        email: account.email,
        full_name: account.full_name,
        otp,
        expire_minutes: 5,
        timestamp: new Date().toISOString(),
      }),
    ]);

    return {
      message: `Mã OTP xác thực đã được gửi tới email ${normalizedEmail}. Mã có hiệu lực trong 5 phút.`,
      email: normalizedEmail,
    };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<{ message: string }> {
    const { email, otp, new_password } = dto;
    const normalizedEmail = email.trim().toLowerCase();
    const account = await this.authAccountModel.findOne({
      email: normalizedEmail,
      status: AccountStatus.ACTIVE,
    });

    if (!account) {
      throw new NotFoundException(`Tài khoản với email [${email}] không tồn tại hoặc đã bị khóa.`);
    }

    const cachedOtp = await this.redisService.get<string>(`forgot_pwd:${normalizedEmail}`);
    if (!cachedOtp) {
      throw new UnauthorizedException('Mã OTP đã hết hạn hoặc bạn chưa yêu cầu mã mới. Vui lòng gọi POST /auth/forgot-password để lấy mã!');
    }

    if (cachedOtp.toString() !== otp.trim()) {
      throw new UnauthorizedException('Mã OTP không chính xác. Vui lòng kiểm tra lại mã 6 số trong email của bạn!');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    account.password_hash = passwordHash;
    await account.save();

    await Promise.all([
      this.redisService.del(`forgot_pwd:${normalizedEmail}`),
      this.authRefreshTokenModel.deleteMany({ account_id: account._id }),
      this.auditService.logAudit(account._id.toString(), AuthAuditAction.PASSWORD_RESET_SUCCESS, ipAddress, userAgent),
    ]);

    return {
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
    };
  }
}
