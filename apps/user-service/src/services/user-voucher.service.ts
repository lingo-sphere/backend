// Service quản lý thẻ ưu đãi, cấp voucher chào mừng và thưởng chuỗi học tập liên tục cho học viên.
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService } from '@libs/common/src';
import {
  UserVoucher,
  UserVoucherDocument,
  UserVoucherModel,
  UserVoucherSource,
  UserVoucherStatus,
} from '@apps/user-service/src/schemas/user-voucher.schema';

@Injectable()
export class UserVoucherService {
  private readonly logger = new Logger(UserVoucherService.name);

  constructor(
    @InjectModel(UserVoucher.name) private readonly userVoucherModel: UserVoucherModel,
    private readonly outboxService: OutboxService,
  ) {}

  async createRegistrationVoucher(userId: string): Promise<UserVoucherDocument> {
    const existing = await this.userVoucherModel.findOne({
      user_id: userId,
      source: UserVoucherSource.REGISTRATION,
    });

    if (existing) {
      return existing;
    }

    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const userSuffix = userId.slice(-4).toUpperCase();
    const code = `WELCOME10-${userSuffix}${randomSuffix}`;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const voucher = await this.userVoucherModel.create({
      user_id: userId,
      code,
      title: 'Thẻ Chào Mừng Thành Viên Mới',
      description: 'Giảm 10% cho đơn hàng khóa học hoặc gói VIP đầu tiên của bạn',
      discount_percent: 10,
      status: UserVoucherStatus.AVAILABLE,
      applicable_to: ['COURSE', 'SUBSCRIPTION'],
      source: UserVoucherSource.REGISTRATION,
      expires_at: expiresAt,
    });

    try {
      await this.outboxService.createEvent('notification_queue', 'VOUCHER_AWARDED', {
        user_id: userId,
        voucher_id: voucher._id.toString(),
        code: voucher.code,
        title: voucher.title,
        discount_percent: voucher.discount_percent,
        expires_at: voucher.expires_at,
        created_at: new Date(),
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Không thể gửi sự kiện VOUCHER_AWARDED: ${errorMsg}`);
    }

    return voucher;
  }

  async checkAndAwardStreakVoucher(userId: string, currentStreak: number): Promise<UserVoucherDocument | null> {
    if (currentStreak < 5 || currentStreak % 5 !== 0) {
      return null;
    }

    let discountPercent = 20;
    if (currentStreak === 5) {
      discountPercent = 20;
    } else if (currentStreak === 10) {
      discountPercent = 30;
    } else if (currentStreak === 15) {
      discountPercent = 40;
    } else {
      discountPercent = 50;
    }

    const existingMilestoneVoucher = await this.userVoucherModel.findOne({
      user_id: userId,
      source: UserVoucherSource.STREAK,
      milestone_streak: currentStreak,
    });

    if (existingMilestoneVoucher) {
      return existingMilestoneVoucher;
    }

    const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const code = `STREAK${currentStreak}-${randomSuffix}`;
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const voucher = await this.userVoucherModel.create({
      user_id: userId,
      code,
      title: `Thưởng Chuỗi ${currentStreak} Ngày Học Liên Tục`,
      description: `Giảm ${discountPercent}% cho toàn bộ khóa học hoặc gói VIP để ghi nhận nỗ lực học tập kiên trì của bạn`,
      discount_percent: discountPercent,
      status: UserVoucherStatus.AVAILABLE,
      applicable_to: ['COURSE', 'SUBSCRIPTION'],
      source: UserVoucherSource.STREAK,
      milestone_streak: currentStreak,
      expires_at: expiresAt,
    });

    try {
      await this.outboxService.createEvent('notification_queue', 'VOUCHER_AWARDED', {
        user_id: userId,
        voucher_id: voucher._id.toString(),
        code: voucher.code,
        title: voucher.title,
        discount_percent: voucher.discount_percent,
        milestone_streak: currentStreak,
        expires_at: voucher.expires_at,
        created_at: new Date(),
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Không thể gửi sự kiện VOUCHER_AWARDED cho streak: ${errorMsg}`);
    }

    return voucher;
  }

  async getMyVouchers(userId: string): Promise<UserVoucherDocument[]> {
    const now = new Date();
    await this.userVoucherModel.updateMany(
      {
        user_id: userId,
        status: UserVoucherStatus.AVAILABLE,
        expires_at: { $lt: now },
      },
      {
        $set: { status: UserVoucherStatus.EXPIRED },
      },
    );

    let welcomeVoucher = await this.userVoucherModel.findOne({
      user_id: userId,
      source: UserVoucherSource.REGISTRATION,
    });
    if (!welcomeVoucher) {
      await this.createRegistrationVoucher(userId);
    }

    return this.userVoucherModel
      .find({ user_id: userId })
      .sort({ status: 1, discount_percent: -1, expires_at: 1 })
      .exec();
  }

  async validateAndApplyVoucher(
    userId: string,
    voucherCode: string,
    orderType: 'COURSE' | 'SUBSCRIPTION',
    originalAmount: number,
  ): Promise<{
    voucher: UserVoucherDocument;
    discountAmount: number;
    finalAmount: number;
  }> {
    const formattedCode = voucherCode.trim().toUpperCase();
    const voucher = await this.userVoucherModel.findOne({
      user_id: userId,
      code: formattedCode,
    });

    if (!voucher) {
      throw new NotFoundException('Mã giảm giá không tồn tại hoặc không thuộc quyền sở hữu của bạn.');
    }

    if (voucher.status === UserVoucherStatus.USED) {
      throw new BadRequestException('Mã giảm giá này đã được sử dụng cho một đơn hàng trước đó.');
    }

    if (voucher.status === UserVoucherStatus.EXPIRED || new Date(voucher.expires_at) < new Date()) {
      voucher.status = UserVoucherStatus.EXPIRED;
      await voucher.save();
      throw new BadRequestException('Mã giảm giá này đã hết hạn sử dụng.');
    }

    if (Array.isArray(voucher.applicable_to) && voucher.applicable_to.length > 0) {
      if (!voucher.applicable_to.includes(orderType)) {
        throw new BadRequestException(`Mã giảm giá này không áp dụng cho đơn hàng loại ${orderType}.`);
      }
    }

    const discountAmount = Math.round(originalAmount * (voucher.discount_percent / 100));
    const finalAmount = Math.max(1000, originalAmount - discountAmount);

    return {
      voucher,
      discountAmount,
      finalAmount,
    };
  }

  async markVoucherAsUsed(voucherId: string, orderCode: string): Promise<void> {
    await this.userVoucherModel.findByIdAndUpdate(voucherId, {
      $set: {
        status: UserVoucherStatus.USED,
        used_at: new Date(),
        used_in_order_code: orderCode,
      },
    });
  }

  async resetUserVouchers(userId: string): Promise<void> {
    if (!userId) return;
    await this.userVoucherModel.deleteMany({ user_id: userId }).exec();
  }
}
