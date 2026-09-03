/**
 * @file media-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ media-service
 */

import { BadRequestException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';
import { MediaCollection, MediaCollectionModel } from '@apps/media-service/src/schemas/media-collection.schema';
import { MediaCollectionFile, MediaCollectionFileModel } from '@apps/media-service/src/schemas/media-collection-file.schema';
import { AudioPronunciation, AudioPronunciationModel } from '@apps/media-service/src/schemas/audio-pronunciation.schema';
import { AudioGeneration, AudioGenerationModel, AudioGenStatus } from '@apps/media-service/src/schemas/audio-generation.schema';
import { MediaUploadLog, MediaUploadLogModel } from '@apps/media-service/src/schemas/media-upload-log.schema';
import { MediaUsageLog, MediaUsageLogModel, MediaRequestType } from '@apps/media-service/src/schemas/media-usage-log.schema';
import { StorageQuota, StorageQuotaModel } from '@apps/media-service/src/schemas/storage-quota.schema';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { CreateAudioPronunciationDto, GenerateTtsDto } from '@apps/media-service/src/dto/audio-pronunciation.dto';
import { AddFilesToCollectionDto, CreateMediaCollectionDto } from '@apps/media-service/src/dto/media-collection.dto';
import { VideoTranscoderService } from '@apps/media-service/src/video-transcoder.service';
import { ValidateObjectId } from '@libs/common/src';

@Injectable()
export class MediaServiceService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MediaServiceService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;
  private readonly maxStorageBytes: number = 10 * 1024 * 1024 * 1024;

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    @InjectModel(MediaCollection.name) private readonly collectionModel: MediaCollectionModel,
    @InjectModel(MediaCollectionFile.name) private readonly collectionFileModel: MediaCollectionFileModel,
    @InjectModel(AudioPronunciation.name) private readonly pronunciationModel: AudioPronunciationModel,
    @InjectModel(AudioGeneration.name) private readonly audioGenModel: AudioGenerationModel,
    @InjectModel(MediaUploadLog.name) private readonly uploadLogModel: MediaUploadLogModel,
    @InjectModel(MediaUsageLog.name) private readonly usageLogModel: MediaUsageLogModel,
    @InjectModel(StorageQuota.name) private readonly storageQuotaModel: StorageQuotaModel,
    private readonly configService: ConfigService,
    private readonly videoTranscoderService: VideoTranscoderService,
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

  async onApplicationBootstrap() {
    this.logger.log('[Media Cleanup Startup] Media Service khởi động -> Bắt đầu quét và dọn dẹp file TEMP quá 24h trên Cloudflare R2...');
    this.cleanupOrphanedTempMedia().catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[Media Cleanup Startup Error] Lỗi dọn dẹp lúc khởi động: ${msg}`);
    });
  }

  getHello(): string {
    return 'Media Service is running!';
  }

  async uploadFile(file: Express.Multer.File, userId?: string, dto?: UploadMediaDto) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file để tải lên');
    }

    const {
      media_owner_type,
      content_type: customContentType,
      user_content_type,
      content_id,
      meaning_index,
      alt_text_en,
      alt_text_vi,
      source_context,
    } = dto ? dto : ({} as UploadMediaDto);

    const startTime = Date.now();
    await this.checkStorageQuota(file.size, userId);

    const ownerType = media_owner_type ? media_owner_type : (userId ? MediaOwnerType.USER : MediaOwnerType.SYSTEM);
    const contentType = customContentType ? customContentType : this.detectContentType(file.mimetype);
    const sanitizedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const folder = dto?.folder ? dto.folder.replace(/^\/+|\/+$/g, '') : `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}`;

    const extMatch = sanitizedFilename.match(/(\.[^.]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const nameWithoutExt = ext ? sanitizedFilename.slice(0, -ext.length) : sanitizedFilename;
    const uniqueFilename = `${nameWithoutExt}-${Date.now()}_${uuidv4().substring(0, 6)}${ext}`;
    const storageKey = `${folder}/${uniqueFilename}`;

    const isVideo = file.mimetype.startsWith('video/') || sanitizedFilename.toLowerCase().endsWith('.mp4');
    const gatewayBaseUrl = this.configService.get<string>('API_GATEWAY_URL') || 'http://localhost:8080';
    let fileUrl = `${gatewayBaseUrl}/media/stream/${storageKey}`;
    let initialQualities: Record<string, string> = {
      '1080p': fileUrl,
    };

    if (isVideo) {
      try {
        this.logger.log(`[HLS Transcode] Bắt đầu xử lý luồng HLS cho video: ${sanitizedFilename}`);
        const hlsResult = await this.videoTranscoderService.transcodeToHls(
          file.buffer,
          folder,
          this.s3Client,
          this.bucketName,
          this.publicUrl,
        );
        fileUrl = `${gatewayBaseUrl}/media/stream/${folder}/hls/master.m3u8`;
        initialQualities = {};
        for (const [qKey, qVal] of Object.entries(hlsResult.qualities)) {
          if (qVal.includes('hls/')) {
            const pathAfterDomain = qVal.replace(/^https?:\/\/[^/]+/, '');
            initialQualities[qKey] = `${gatewayBaseUrl}/media/stream${pathAfterDomain}`;
          } else {
            initialQualities[qKey] = qVal;
          }
        }
        initialQualities['direct_mp4'] = `${gatewayBaseUrl}/media/stream/${storageKey}`;
        this.logger.log(`[HLS Transcode] Thành công: ${fileUrl} (${hlsResult.totalSegmentsCount} segments)`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`[HLS Transcode Warning] Lỗi HLS, fallback tải MP4 thông thường: ${msg}`);
      }
    }

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      Body: file.buffer,
      ContentType: file.mimetype,
    });

      try {
        await this.s3Client.send(command);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(`[R2 Upload Error] Lỗi tải lên Cloudflare R2: ${msg}`);
        await this.uploadLogModel.create({
          user_id: userId,
          filename: file.originalname,
          file_size_bytes: file.size,
          mime_type: file.mimetype,
          storage_key: storageKey,
          upload_method: 'DIRECT',
          status: 'FAILED',
          rejection_reason: msg,
          upload_duration_ms: Date.now() - startTime,
        });

        if (msg.includes('SSL') || msg.includes('handshake')) {
          throw new BadRequestException(
            'Lỗi kết nối SSL tới Cloudflare R2! Vui lòng kiểm tra R2 subscription và Account ID trên Cloudflare Dashboard.',
          );
        }
        throw new BadRequestException(`Lỗi khi tải file lên máy chủ lưu trữ: ${msg}`);
      }

    let mediaDoc: any;
    try {
      mediaDoc = await this.mediaFileModel.create({
        filename: file.originalname,
        storage_key: storageKey,
        file_path: fileUrl,
        qualities: initialQualities,
        mime_type: file.mimetype,
        file_size_bytes: file.size,
        media_owner_type: ownerType,
        content_type: contentType,
        user_id: userId,
        user_content_type,
        content_id,
        meaning_index,
        alt_text_en,
        alt_text_vi,
        is_active: true,
        status: MediaStatus.TEMP,
        is_verified: true,
      });
    } catch (createErr: unknown) {
      const errCode = (createErr as { code?: number })?.code;
      if (errCode === 11000) {
        mediaDoc = await this.mediaFileModel.findOneAndUpdate(
          { storage_key: storageKey },
          {
            $set: {
              filename: file.originalname,
              file_path: fileUrl,
              qualities: initialQualities,
              mime_type: file.mimetype,
              file_size_bytes: file.size,
              media_owner_type: ownerType,
              content_type: contentType,
              user_id: userId,
              is_active: true,
              status: MediaStatus.TEMP,
              is_verified: true,
            },
          },
          { new: true, upsert: true },
        );
      } else {
        throw createErr;
      }
    }

    await this.uploadLogModel.create({
      user_id: userId,
      filename: file.originalname,
      file_size_bytes: file.size,
      mime_type: file.mimetype,
      storage_key: storageKey,
      upload_method: 'DIRECT',
      media_owner_type: ownerType,
      source_context,
      status: 'SUCCESS',
      upload_duration_ms: Date.now() - startTime,
    });

    if (userId) {
      await this.updateUserQuotaUsage(userId, file.size, 1);
    }

    if (file.mimetype.startsWith('video/')) {
      const mediaId = mediaDoc._id.toString();
      const baseKeyWithoutExt = storageKey.replace(/\.[^/.]+$/, '');
      this.runBackgroundVideoTranscoding(mediaId, file.buffer, baseKeyWithoutExt);
    }

    return {
      id: mediaDoc._id,
      filename: mediaDoc.filename,
      url: mediaDoc.file_path,
      qualities: initialQualities,
      storage_key: mediaDoc.storage_key,
      mime_type: mediaDoc.mime_type,
      content_type: mediaDoc.content_type,
      file_size_bytes: mediaDoc.file_size_bytes,
      media_owner_type: mediaDoc.media_owner_type,
    };
  }

  private async runBackgroundVideoTranscoding(
    mediaId: string,
    fileBuffer: Buffer,
    baseStorageKey: string,
  ): Promise<void> {
    try {
      this.logger.log(`[VideoTranscode Background] Bắt đầu xử lý đa độ phân giải cho Media ID: ${mediaId}`);
      const renditions = await this.videoTranscoderService.transcodeAllProfiles(fileBuffer);
      const updatedQualities: Record<string, string> = {};

      for (const rendition of renditions) {
        const renditionKey = `${baseStorageKey}_${rendition.quality}.mp4`;
        await this.s3Client.send(
          new PutObjectCommand({
            Bucket: this.bucketName,
            Key: renditionKey,
            Body: rendition.buffer,
            ContentType: 'video/mp4',
          }),
        );
        updatedQualities[rendition.quality] = `${this.publicUrl}/${renditionKey}`;
      }

      if (Object.keys(updatedQualities).length > 0) {
        await this.mediaFileModel.findByIdAndUpdate(mediaId, {
          $set: {
            [`qualities.720p`]: updatedQualities['720p'],
            [`qualities.480p`]: updatedQualities['480p'],
            [`qualities.360p`]: updatedQualities['360p'],
          },
        });
        this.logger.log(
          `[VideoTranscode Background] Hoàn thành nén thành công Media ID: ${mediaId} (${Object.keys(updatedQualities).join(', ')})`,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[VideoTranscode Background Error] Media ID: ${mediaId}, Lỗi: ${msg}`);
    }
  }

  async getPresignedUploadUrl(dto: PresignedUploadDto, userId?: string) {
    const { file_size_bytes, media_owner_type, filename, mime_type } = dto;
    const incomingSize = file_size_bytes !== undefined ? file_size_bytes : 10 * 1024 * 1024;
    await this.checkStorageQuota(incomingSize, userId);

    const ownerType = media_owner_type ? media_owner_type : (userId ? MediaOwnerType.USER : MediaOwnerType.SYSTEM);
    const sanitizedFilename = filename.replace(/[^a-zA-Z0-9.-]/g, '_');
    const folder = dto?.folder ? dto.folder.replace(/^\/+|\/+$/g, '') : `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}`;
    const storageKey = `${folder}/${sanitizedFilename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      ContentType: mime_type,
    });

    try {
      const uploadUrl = await getSignedUrl(this.s3Client, command, { expiresIn: 3600 });
      const publicFileUrl = `${this.publicUrl}/${storageKey}`;

      await this.uploadLogModel.create({
        user_id: userId,
        filename,
        file_size_bytes: incomingSize,
        mime_type,
        storage_key: storageKey,
        upload_method: 'PRESIGNED',
        status: 'SUCCESS',
      });

      return {
        upload_url: uploadUrl,
        public_url: publicFileUrl,
        storage_key: storageKey,
        expires_in_seconds: 3600,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[R2 Presigned Error] ${msg}`);
      throw new BadRequestException(`Lỗi tạo URL tải lên Cloudflare R2: ${msg}`);
    }
  }

  @ValidateObjectId()
  async getFileById(id: string, userId?: string) {
    const media = await this.mediaFileModel.findById(id);
    if (!media) {
      throw new NotFoundException(`Không tìm thấy file media cho ID: ${id}`);
    }

    media.usage_count += 1;
    await media.save();

    await this.usageLogModel.create({
      media_id: id,
      user_id: userId,
      request_type: MediaRequestType.STREAM,
      cache_hit: true,
    });

    return media;
  }

  @ValidateObjectId()
  async deleteFile(id: string, userId?: string) {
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

    if (userId) {
      await this.updateUserQuotaUsage(userId, -media.file_size_bytes, -1);
    }

    return { message: 'Đã xóa file media thành công', id };
  }

  async createAudioPronunciation(dto: CreateAudioPronunciationDto, userId?: string) {
    const { source_type, source_id, text, ipa_notation, language_code, voice_id, voice_type, speed, pitch, media_file_id } = dto;
    const existing = await this.pronunciationModel.findOne({
      source_type,
      source_id,
      voice_type: voice_type,
    });

    if (existing) {
      existing.text = text;
      existing.ipa_notation = ipa_notation;
      existing.language_code = language_code;
      existing.voice_id = voice_id;
      existing.speed = speed;
      existing.pitch = pitch;
      existing.media_file_id = media_file_id;
      return existing.save();
    }

    return this.pronunciationModel.create({
      source_type,
      source_id,
      text,
      ipa_notation,
      language_code,
      voice_id,
      voice_type: voice_type,
      speed,
      pitch,
      media_file_id,
      generated_by: userId,
    });
  }

  async getPronunciationsBySource(sourceType: string, sourceId: string) {
    return this.pronunciationModel
      .find({ source_type: sourceType, source_id: sourceId })
      .populate('media_file_id')
      .exec();
  }

  async generateTts(dto: GenerateTtsDto, userId?: string) {
    const { text, language_code, voice_id, source_service, source_context } = dto;
    const task = await this.audioGenModel.create({
      text,
      language_code: language_code,
      voice_id,
      status: AudioGenStatus.PENDING,
      requested_by: userId,
      source_service,
      source_context,
    });

    return {
      message: 'Yêu cầu sinh giọng đọc TTS đã được tiếp nhận',
      task_id: task._id,
      status: task.status,
    };
  }

  async createCollection(dto: CreateMediaCollectionDto, userId?: string) {
    const { name, description, collection_type, reference_id, cover_media_id, is_public, tags } = dto;
    return this.collectionModel.create({
      name,
      description,
      collection_type,
      reference_id,
      cover_media_id,
      is_public: is_public !== undefined ? is_public : true,
      tags: tags,
      created_by: userId,
      is_active: true,
    });
  }

  async getAllCollections(collectionType?: string) {
    const filter: Record<string, unknown> = { is_active: true };
    if (collectionType) filter.collection_type = collectionType;
    return this.collectionModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getCollectionById(id: string) {
    const collection = await this.collectionModel.findById(id);
    if (!collection) {
      throw new NotFoundException(`Không tìm thấy bộ sưu tập cho ID: ${id}`);
    }

    const files = await this.collectionFileModel
      .find({ collection_id: id })
      .populate('media_id')
      .sort({ order_index: 1 })
      .exec();

    return {
      collection,
      files,
    };
  }

  @ValidateObjectId()
  async addFilesToCollection(collectionId: string, dto: AddFilesToCollectionDto, userId?: string) {
    const { files } = dto;
    const collection = await this.collectionModel.findById(collectionId);
    if (!collection) {
      throw new NotFoundException(`Không tìm thấy bộ sưu tập cho ID: ${collectionId}`);
    }

    for (const item of files) {
      await this.collectionFileModel.findOneAndUpdate(
        { collection_id: collectionId, media_id: item.media_id },
        { $set: { order_index: item.order_index, added_by: userId } },
        { upsert: true, new: true },
      );
    }

    const count = await this.collectionFileModel.countDocuments({ collection_id: collectionId });
    collection.total_files = count;
    await collection.save();

    return {
      message: `Đã thêm ${files.length} file vào bộ sưu tập thành công`,
      total_files: count,
    };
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

  private async updateUserQuotaUsage(userId: string, deltaBytes: number, deltaFiles: number) {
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

  private async getTotalStorageUsed(): Promise<number> {
    const result = await this.mediaFileModel.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: null, totalBytes: { $sum: '$file_size_bytes' } } },
    ]);
    return result[0]?.totalBytes !== undefined ? result[0].totalBytes : 0;
  }

  private async checkStorageQuota(incomingBytes: number, userId?: string): Promise<void> {
    const currentTotal = await this.getTotalStorageUsed();
    if (currentTotal + incomingBytes > this.maxStorageBytes) {
      throw new BadRequestException(
        `KHÓA DUNG LƯỢNG: Kho lưu trữ Cloudflare R2 đã đạt giới hạn 10GB miễn phí! (Đang dùng: ${(currentTotal / (1024 * 1024 * 1024)).toFixed(2)}GB / 10GB). Vui lòng xóa bớt file cũ trước khi tải thêm.`,
      );
    }

    if (userId) {
      const userQuota = await this.getUserQuota(userId);
      const limit = userQuota.override_max_storage_bytes ? userQuota.override_max_storage_bytes : userQuota.plan_max_storage_bytes;
      if (userQuota.current_storage_bytes + incomingBytes > limit) {
        throw new BadRequestException(
          `Vượt quá hạn mức lưu trữ cá nhân (${(limit / (1024 * 1024)).toFixed(0)}MB). Vui lòng nâng cấp gói cước hoặc xóa bớt file.`,
        );
      }
    }
  }

  private detectContentType(mimeType: string): string {
    if (mimeType.startsWith('audio/')) return MediaContentType.AUDIO;
    if (mimeType.startsWith('image/')) return MediaContentType.IMAGE;
    if (mimeType.startsWith('video/')) return MediaContentType.VIDEO;
    return MediaContentType.DOCUMENT;
  }

  async confirmMedia(fileUrls: string[], contentId?: string) {
    if (!fileUrls || fileUrls.length === 0) {
      return { modifiedCount: 0 };
    }
    const cleanUrls = fileUrls.filter(Boolean);
    const result = await this.mediaFileModel.updateMany(
      {
        $or: [
          { file_path: { $in: cleanUrls } },
          { storage_key: { $in: cleanUrls } },
          { 'qualities.1080p': { $in: cleanUrls } },
        ],
      },
      {
        $set: {
          status: MediaStatus.CONFIRMED,
          is_active: true,
          ...(contentId ? { content_id: contentId } : {}),
        },
      },
    );
    this.logger.log(`[Media Confirm] Đã xác nhận CONFIRMED cho ${result.modifiedCount} media file (Content ID: ${contentId || 'N/A'})`);
    return result;
  }

  @Cron('0 2 * * *', { name: 'cleanup-orphaned-temp-media' })
  async cleanupOrphanedTempMedia() {
    try {
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const orphanedFiles = await this.mediaFileModel.find({
        status: MediaStatus.TEMP,
        created_at: { $lt: cutoffTime },
      });

      if (orphanedFiles.length === 0) {
        this.logger.log('[Media Cleanup Cron] Không có file rác TEMP nào quá 24h cần dọn dẹp.');
        return;
      }

      this.logger.log(`[Media Cleanup Cron] Bắt đầu dọn dẹp ${orphanedFiles.length} file rác TEMP quá 24h trên Cloudflare R2...`);

      for (const file of orphanedFiles) {
        try {
          await this.s3Client.send(
            new DeleteObjectCommand({
              Bucket: this.bucketName,
              Key: file.storage_key,
            }),
          );
          await this.mediaFileModel.findByIdAndDelete(file._id);
          this.logger.log(`[Media Cleanup Cron] Đã xóa vĩnh viễn file rác R2 & DB: ${file.storage_key}`);
        } catch (fileErr: unknown) {
          const msg = fileErr instanceof Error ? fileErr.message : String(fileErr);
          this.logger.error(`[Media Cleanup Cron Error] Không thể xóa file ${file.storage_key}: ${msg}`);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[Media Cleanup Cron Global Error] Lỗi dọn dẹp file rác: ${msg}`);
    }
  }

  async streamMedia(storageKey: string, req: Request, res: Response) {
    const range = req.headers.range;
    const cleanKey = storageKey.replace(/^\/+/, '');

    const command = new GetObjectCommand({
      Bucket: this.bucketName,
      Key: cleanKey,
      Range: range,
    });

    try {
      const s3Res = await this.s3Client.send(command);

      let contentType = s3Res.ContentType;
      if (cleanKey.endsWith('.m3u8')) {
        contentType = 'application/vnd.apple.mpegurl';
      } else if (cleanKey.endsWith('.ts')) {
        contentType = 'video/mp2t';
      } else if (cleanKey.endsWith('.mp4')) {
        contentType = 'video/mp4';
      } else if (cleanKey.endsWith('.mp3')) {
        contentType = 'audio/mpeg';
      } else if (cleanKey.endsWith('.png')) {
        contentType = 'image/png';
      } else if (cleanKey.endsWith('.jpg') || cleanKey.endsWith('.jpeg')) {
        contentType = 'image/jpeg';
      } else if (cleanKey.endsWith('.webp')) {
        contentType = 'image/webp';
      }

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');

      if (s3Res.ContentLength) {
        res.setHeader('Content-Length', s3Res.ContentLength);
      }

      if (s3Res.ContentRange) {
        res.setHeader('Content-Range', s3Res.ContentRange);
        res.status(206);
      } else {
        res.status(200);
      }

      (s3Res.Body as NodeJS.ReadableStream).pipe(res);
    } catch (err: unknown) {
      this.logger.error(`[Stream Error] Không tìm thấy file: ${cleanKey}`);
      res.status(404).json({ statusCode: 404, message: 'Media not found' });
    }
  }
}
