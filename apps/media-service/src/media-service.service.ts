import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';
import { MediaFile, MediaFileModel, MediaOwnerType } from '@apps/media-service/src/schemas/media-file.schema';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { ValidateObjectId } from '@libs/common/src';

@Injectable()
export class MediaServiceService {
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;
  private readonly maxStorageBytes: number = 10 * 1024 * 1024 * 1024; // 10 GB Hard Quota Lock

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    private readonly configService: ConfigService,
  ) {
    const accountId = this.configService.getOrThrow<string>('r2.accountId');
    const accessKeyId = this.configService.getOrThrow<string>('r2.accessKeyId');
    const secretAccessKey = this.configService.getOrThrow<string>('r2.secretAccessKey');
    this.bucketName = this.configService.getOrThrow<string>('r2.bucketName');
    this.publicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  getHello(): string {
    return 'Media Service is running!';
  }

  async uploadFile(file: Express.Multer.File, userId?: string, dto?: UploadMediaDto) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file để tải lên');
    }

    await this.checkStorageQuota(file.size);

    const ownerType = dto?.media_owner_type || MediaOwnerType.OTHER;
    const sanitizedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storageKey = `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}_${sanitizedFilename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      Body: file.buffer,
      ContentType: file.mimetype,
    });

    await this.s3Client.send(command);

    const fileUrl = `${this.publicUrl}/${storageKey}`;

    const mediaDoc = await this.mediaFileModel.create({
      filename: file.originalname,
      storage_key: storageKey,
      file_path: fileUrl,
      mime_type: file.mimetype,
      file_size_bytes: file.size,
      media_owner_type: ownerType,
      user_id: userId,
      is_active: true,
      is_verified: true,
    });

    return {
      id: mediaDoc._id,
      filename: mediaDoc.filename,
      url: mediaDoc.file_path,
      storage_key: mediaDoc.storage_key,
      mime_type: mediaDoc.mime_type,
      file_size_bytes: mediaDoc.file_size_bytes,
      media_owner_type: mediaDoc.media_owner_type,
    };
  }

  async getPresignedUploadUrl(dto: PresignedUploadDto, userId?: string) {
    const incomingSize = dto.file_size_bytes || 10 * 1024 * 1024; // Ước tính nếu không truyền
    await this.checkStorageQuota(incomingSize);

    const ownerType = dto.media_owner_type || MediaOwnerType.OTHER;
    const sanitizedFilename = dto.filename.replace(/[^a-zA-Z0-9.-]/g, '_');
    const storageKey = `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}_${sanitizedFilename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      ContentType: dto.mime_type,
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, { expiresIn: 3600 });
    const publicFileUrl = `${this.publicUrl}/${storageKey}`;

    return {
      upload_url: uploadUrl,
      public_url: publicFileUrl,
      storage_key: storageKey,
      expires_in_seconds: 3600,
    };
  }

  @ValidateObjectId()
  async deleteFile(id: string) {
    const media = await this.mediaFileModel.findById(id);
    if (!media) {
      throw new NotFoundException(`Không tìm thấy file media cho ID: ${id}`);
    }

    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: media.storage_key,
      });
      await this.s3Client.send(command);
    } catch {}

    await this.mediaFileModel.softDelete({ _id: id });
    return { message: 'Đã xóa file media thành công', id };
  }

  async getStorageUsage() {
    const totalBytes = await this.getTotalStorageUsed();
    const usedMb = Number((totalBytes / (1024 * 1024)).toFixed(2));
    const usedGb = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(3));
    const maxGb = 10;
    const usagePercent = Number(((totalBytes / this.maxStorageBytes) * 100).toFixed(2));
    const totalFiles = await this.mediaFileModel.countDocuments({ isDeleted: false });

    return {
      used_bytes: totalBytes,
      used_mb: usedMb,
      used_gb: usedGb,
      max_gb: maxGb,
      usage_percent: usagePercent,
      total_files: totalFiles,
      is_quota_exceeded: totalBytes >= this.maxStorageBytes,
    };
  }

  private async getTotalStorageUsed(): Promise<number> {
    const result = await this.mediaFileModel.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: null, totalBytes: { $sum: '$file_size_bytes' } } },
    ]);
    return result[0]?.totalBytes || 0;
  }

  private async checkStorageQuota(incomingBytes: number): Promise<void> {
    const currentTotal = await this.getTotalStorageUsed();
    if (currentTotal + incomingBytes > this.maxStorageBytes) {
      throw new BadRequestException(
        `KHÓA DUNG LƯỢNG: Kho lưu trữ Cloudflare R2 đã đạt giới hạn 10GB miễn phí! (Đang dùng: ${(currentTotal / (1024 * 1024 * 1024)).toFixed(2)}GB / 10GB). Vui lòng xóa bớt file cũ trước khi tải thêm.`,
      );
    }
  }
}
