// Service quản lý và kiểm soát hạn mức dung lượng lưu trữ của hệ thống và người dùng.

import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { MediaFile, MediaFileModel, MediaOwnerType } from '@apps/media-service/src/schemas/media-file.schema';
import { StorageQuota, StorageQuotaModel } from '@apps/media-service/src/schemas/storage-quota.schema';

@Injectable()
export class MediaQuotaService {
  private readonly logger = new Logger(MediaQuotaService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  readonly maxStorageBytes: number = 10 * 1024 * 1024 * 1024;

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    @InjectModel(StorageQuota.name) private readonly storageQuotaModel: StorageQuotaModel,
    private readonly configService: ConfigService,
  ) {
    const accountId = this.configService.getOrThrow<string>('r2.accountId');
    const accessKeyId = this.configService.getOrThrow<string>('r2.accessKeyId');
    const secretAccessKey = this.configService.getOrThrow<string>('r2.secretAccessKey');
    this.bucketName = this.configService.getOrThrow<string>('r2.bucketName');

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async getStorageUsage(userId?: string) {
    let totalBytes = 0;
    let totalFiles = 0;

    try {
      const r2Response = await this.s3Client.send(
        new ListObjectsV2Command({
          Bucket: this.bucketName,
        }),
      );

      if (r2Response.Contents && r2Response.Contents.length > 0) {
        totalFiles = r2Response.KeyCount !== undefined ? r2Response.KeyCount : r2Response.Contents.length;
        totalBytes = r2Response.Contents.reduce((acc, item) => acc + (item.Size !== undefined ? item.Size : 0), 0);
      } else {
        totalBytes = await this.getTotalStorageUsed();
        totalFiles = await this.mediaFileModel.countDocuments({ isDeleted: false });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Could not list R2 bucket objects: ${msg}. Falling back to DB stats.`);
      totalBytes = await this.getTotalStorageUsed();
      totalFiles = await this.mediaFileModel.countDocuments({ isDeleted: false });
    }

    const usedMb = Number((totalBytes / (1000 * 1000)).toFixed(2));
    const usedGb = Number((totalBytes / (1000 * 1000 * 1000)).toFixed(3));
    const maxGb = 10;
    const usagePercent = Number(((totalBytes / this.maxStorageBytes) * 100).toFixed(2));

    let userQuota = null;
    if (userId) {
      userQuota = await this.getUserQuota(userId);
    }

    return {
      system_storage: {
        used_bytes: totalBytes,
        used_mb: usedMb,
        used_gb: usedGb,
        max_gb: maxGb,
        usage_percent: usagePercent,
        total_files: totalFiles,
        is_quota_exceeded: totalBytes >= this.maxStorageBytes,
      },
      user_quota: userQuota,
    };
  }

  async getUserQuota(userId: string) {
    let quota = await this.storageQuotaModel.findOne({ owner_type: 'USER', owner_id: userId });
    if (!quota) {
      quota = await this.storageQuotaModel.create({
        owner_type: 'USER',
        owner_id: userId,
        plan_max_storage_bytes: 100 * 1024 * 1024,
        plan_max_files: 50,
        current_storage_bytes: 0,
        current_files: 0,
      });
    }
    return quota;
  }

  async updateUserQuotaUsage(userId: string, deltaBytes: number, deltaFiles: number) {
    await this.storageQuotaModel.findOneAndUpdate(
      { owner_type: 'USER', owner_id: userId },
      {
        $inc: {
          current_storage_bytes: deltaBytes,
          current_files: deltaFiles,
        },
      },
      { upsert: true },
    );
  }

  /** Counter and per-file receipt commit together: retries cannot charge/release twice. */
  async settleRecordingQuota(mediaId: any, userId: string, release = false) {
    await this.mediaFileModel.db.transaction(async session => {
      const files = this.mediaFileModel.collection;
      const row: any = await files.findOne({ _id: mediaId, user_id: userId, recording_source: { $exists: true } }, { session });
      if (!row) return;
      const flag = release ? 'recording_quota_released' : 'recording_quota_counted';
      if (row[flag]) return;
      if (release && !row.recording_deleted_at) return;
      if (!release && (!row.is_active || row.recording_deleted_at)) return;
      await files.updateOne({ _id: row._id }, { $set: { [flag]: true } }, { session });
      if (!release || row.recording_quota_counted) await this.storageQuotaModel.collection.updateOne({ owner_type: 'USER', owner_id: userId },
        { $inc: { current_storage_bytes: (release ? -1 : 1) * row.file_size_bytes, current_files: release ? -1 : 1 } }, { upsert: true, session });
    });
  }

  async getTotalStorageUsed(): Promise<number> {
    const result = await this.mediaFileModel.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: null, totalBytes: { $sum: '$file_size_bytes' } } },
    ]);
    return result[0]?.totalBytes !== undefined ? result[0].totalBytes : 0;
  }

  async checkStorageQuota(
    incomingBytes: number,
    userId?: string,
    userRole?: string,
    ownerType?: MediaOwnerType,
  ): Promise<void> {
    const currentTotal = await this.getTotalStorageUsed();
    if (currentTotal + incomingBytes > this.maxStorageBytes) {
      throw new BadRequestException(
        `KHÓA DUNG LƯỢNG: Kho lưu trữ Cloudflare R2 đã đạt giới hạn 10GB miễn phí! (Đang dùng: ${(currentTotal / (1024 * 1024 * 1024)).toFixed(2)}GB / 10GB). Vui lòng xóa bớt file cũ trước khi tải thêm.`,
      );
    }

    if (userId && userRole !== 'ADMIN' && ownerType !== MediaOwnerType.SYSTEM) {
      const userQuota = await this.getUserQuota(userId);
      const limit = userQuota.override_max_storage_bytes ? userQuota.override_max_storage_bytes : userQuota.plan_max_storage_bytes;
      if (userQuota.current_storage_bytes + incomingBytes > limit) {
        throw new BadRequestException(
          `Vượt quá hạn mức lưu trữ cá nhân (${(limit / (1024 * 1024)).toFixed(0)}MB). Vui lòng nâng cấp gói cước hoặc xóa bớt file.`,
        );
      }
    }
  }
}
