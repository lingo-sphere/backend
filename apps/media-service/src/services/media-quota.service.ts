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
      let continuationToken: string | undefined;
      do {
        const r2Response = await this.s3Client.send(
          new ListObjectsV2Command({ Bucket: this.bucketName, ContinuationToken: continuationToken }),
        );
        const files = (r2Response.Contents || []).filter(item => item.Key && !item.Key.endsWith('/'));
        totalFiles += files.length;
        totalBytes += files.reduce((acc, item) => acc + (item.Size || 0), 0);
        continuationToken = r2Response.IsTruncated ? r2Response.NextContinuationToken : undefined;
        if (r2Response.IsTruncated && !continuationToken) throw new Error('Incomplete R2 storage listing');
      } while (continuationToken);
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
  async settleUploadQuota(mediaId: any, userId: string, release = false) {
    await this.getUserQuota(userId);
    await this.mediaFileModel.db.transaction(async session => {
      const files = this.mediaFileModel.collection;
      const row: any = await files.findOne({ _id: mediaId, user_id: userId, media_owner_type: 'USER' }, { session });
      if (!row || (!release && !row.is_active && row.upload_state !== 'UPLOADED')) return;
      const flag = release ? 'upload_quota_released' : 'upload_quota_counted';
      if (row[flag] === true) {
        if (!release && row.upload_state === 'UPLOADED') await files.updateOne({ _id: row._id }, { $set: {
          is_active: true, upload_state: 'READY', status: row.upload_auto_confirm ? 'CONFIRMED' : 'TEMP',
        } }, { session });
        return;
      }
      if (release && row.upload_quota_counted === false) return;
      const filter: any = { owner_type: 'USER', owner_id: userId };
      if (!release) filter.$expr = { $lte: [{ $add: ['$current_storage_bytes', row.file_size_bytes] },
        { $ifNull: ['$override_max_storage_bytes', '$plan_max_storage_bytes'] }] };
      const counted = await this.storageQuotaModel.collection.updateOne(filter, {
        $inc: { current_storage_bytes: (release ? -1 : 1) * row.file_size_bytes, current_files: release ? -1 : 1 },
      }, { session });
      if (!counted.matchedCount) throw new BadRequestException('Vượt quá hạn mức lưu trữ cá nhân');
      await files.updateOne({ _id: row._id }, { $set: { [flag]: true,
        ...(!release ? { is_active: true, upload_state: 'READY', status: row.upload_auto_confirm ? 'CONFIRMED' : 'TEMP' } : {}),
      } }, { session });
    });
  }

  async settleRecordingQuota(mediaId: any, userId: string, release = false) {
    await this.getUserQuota(userId);
    await this.mediaFileModel.db.transaction(async session => {
      const files = this.mediaFileModel.collection;
      const row: any = await files.findOne({ _id: mediaId, user_id: userId, recording_source: { $exists: true } }, { session });
      if (!row) return;
      const flag = release ? 'recording_quota_released' : 'recording_quota_counted';
      if (row[flag]) {
        if (!release && row.recording_upload_verified && !row.is_active) await files.updateOne({ _id: row._id }, {
          $set: { is_active: true, upload_state: 'READY', status: 'CONFIRMED', is_verified: true },
        }, { session });
        return;
      }
      if (release && !row.recording_deleted_at) return;
      if (!release && ((!row.is_active && !row.recording_upload_verified) || row.recording_deleted_at)) return;
      const filter: any = { owner_type: 'USER', owner_id: userId };
      if (!release) filter.$expr = { $lte: [{ $add: ['$current_storage_bytes', row.file_size_bytes] },
        { $ifNull: ['$override_max_storage_bytes', '$plan_max_storage_bytes'] }] };
      if (!release || row.recording_quota_counted) {
        const counted = await this.storageQuotaModel.collection.updateOne(filter,
          { $inc: { current_storage_bytes: (release ? -1 : 1) * row.file_size_bytes, current_files: release ? -1 : 1 } }, { session });
        if (!counted.matchedCount) throw new BadRequestException('Vượt quá hạn mức lưu trữ cá nhân');
      }
      await files.updateOne({ _id: row._id }, { $set: { [flag]: true, ...(!release ? { is_active: true, upload_state: 'READY', status: 'CONFIRMED', is_verified: true } : {}) } }, { session });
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
    reservationBytes = 0,
  ): Promise<void> {
    const currentTotal = await this.getTotalStorageUsed();
    if (currentTotal + incomingBytes - reservationBytes > this.maxStorageBytes) {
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
