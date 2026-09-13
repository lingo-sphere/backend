// Service quản lý lưu trữ Cloudflare R2, upload file trực tiếp, presigned URL, stream và dọn dẹp file tạm.

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { S3Client, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { ValidateObjectId } from '@libs/common/src';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';
import { MediaUploadLog, MediaUploadLogModel } from '@apps/media-service/src/schemas/media-upload-log.schema';
import { MediaUsageLog, MediaUsageLogModel, MediaRequestType } from '@apps/media-service/src/schemas/media-usage-log.schema';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { VideoTranscoderService } from '@apps/media-service/src/video-transcoder.service';
import { MediaQuotaService } from '@apps/media-service/src/services/media-quota.service';

@Injectable()
export class MediaStorageService {
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    @InjectModel(MediaUploadLog.name) private readonly uploadLogModel: MediaUploadLogModel,
    @InjectModel(MediaUsageLog.name) private readonly usageLogModel: MediaUsageLogModel,
    private readonly mediaQuotaService: MediaQuotaService,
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

  private detectContentType(mimeType: string): string {
    if (mimeType.startsWith('audio/')) return MediaContentType.AUDIO;
    if (mimeType.startsWith('image/')) return MediaContentType.IMAGE;
    if (mimeType.startsWith('video/')) return MediaContentType.VIDEO;
    return MediaContentType.DOCUMENT;
  }

  async uploadFile(file: Express.Multer.File, userId?: string, dto?: UploadMediaDto, userRole?: string) {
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
    const isAdmin = userRole === 'ADMIN' || media_owner_type === MediaOwnerType.SYSTEM;
    const ownerType: MediaOwnerType =
      media_owner_type === MediaOwnerType.SYSTEM
        ? MediaOwnerType.SYSTEM
        : media_owner_type === MediaOwnerType.USER
          ? MediaOwnerType.USER
          : isAdmin
            ? MediaOwnerType.SYSTEM
            : (userId ? MediaOwnerType.USER : MediaOwnerType.SYSTEM);

    await this.mediaQuotaService.checkStorageQuota(file.size, userId, userRole, ownerType);
    const contentType = customContentType ? customContentType : this.detectContentType(file.mimetype);
    const sanitizedFilename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const folder = dto?.folder ? dto.folder.replace(/^\/+|\/+$/g, '') : `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}`;

    const extMatch = sanitizedFilename.match(/(\.[^.]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const nameWithoutExt = ext ? sanitizedFilename.slice(0, -ext.length) : sanitizedFilename;
    const uniqueFilename = `${nameWithoutExt}-${Date.now()}_${uuidv4().substring(0, 6)}${ext}`;
    let storageKey = `${folder}/${uniqueFilename}`;

    const isVideo = file.mimetype.startsWith('video/') || sanitizedFilename.toLowerCase().endsWith('.mp4');
    const gatewayBaseUrl = this.configService.getOrThrow<string>('gatewayUrl');
    let fileUrl = `${gatewayBaseUrl}/media/stream/${storageKey}`;
    let initialQualities: Record<string, string> = {
      '1080p': fileUrl,
    };

    if (isVideo) {
      const rawStorageKey = storageKey;
      const hlsMasterKey = `${folder}/hls/master.m3u8`;
      fileUrl = `${gatewayBaseUrl}/media/stream/${hlsMasterKey}`;
      initialQualities = {
        auto: fileUrl,
        '1080p': `${gatewayBaseUrl}/media/stream/${folder}/hls/1080p/playlist.m3u8`,
        '720p': `${gatewayBaseUrl}/media/stream/${folder}/hls/720p/playlist.m3u8`,
        '360p': `${gatewayBaseUrl}/media/stream/${folder}/hls/360p/playlist.m3u8`,
      };

      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: rawStorageKey,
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
          storage_key: rawStorageKey,
          upload_method: 'DIRECT',
          status: 'FAILED',
          rejection_reason: msg,
          upload_duration_ms: Date.now() - startTime,
        });
        throw new BadRequestException(`Lỗi khi tải file lên máy chủ lưu trữ: ${msg}`);
      }

      this.logger.log(`[HLS Transcode Queue] Bắt đầu tác vụ nén HLS ngầm cho video: ${sanitizedFilename}`);
      this.videoTranscoderService
        .transcodeToHls(
          file.buffer,
          folder,
          this.s3Client,
          this.bucketName,
          this.publicUrl,
        )
        .then(async (hlsResult) => {
          this.logger.log(`[HLS Transcode] Đã nén thành công (${hlsResult.totalSegmentsCount} segments). Đang xóa file MP4 gốc (${rawStorageKey}) để giải phóng dung lượng...`);
          await this.s3Client
            .send(
              new DeleteObjectCommand({
                Bucket: this.bucketName,
                Key: rawStorageKey,
              }),
            )
            .catch((delErr) => this.logger.warn(`[Delete Raw MP4 Warning] Không thể xóa file gốc: ${delErr.message}`));

          await this.mediaFileModel
            .updateOne(
              { storage_key: hlsMasterKey },
              {
                $set: {
                  is_high_quality: true,
                  qualities: initialQualities,
                },
              },
            )
            .catch(() => {});
        })
        .catch((err) => {
          this.logger.error(`[HLS Background Error] Lỗi nén HLS ngầm cho video ${sanitizedFilename}: ${err.message}`);
        });

      storageKey = hlsMasterKey;
    } else {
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
      await this.mediaQuotaService.updateUserQuotaUsage(userId, file.size, 1);
    }

    return {
      id: mediaDoc._id,
      filename: mediaDoc.filename,
      url: mediaDoc.file_path,
      file_url: mediaDoc.file_path,
      public_url: mediaDoc.file_path,
      qualities: initialQualities,
      storage_key: mediaDoc.storage_key,
      mime_type: mediaDoc.mime_type,
      content_type: mediaDoc.content_type,
      file_size_bytes: mediaDoc.file_size_bytes,
      media_owner_type: mediaDoc.media_owner_type,
    };
  }

  async getPresignedUploadUrl(dto: PresignedUploadDto, userId?: string, userRole?: string) {
    const { file_size_bytes, media_owner_type, filename, mime_type } = dto;
    const incomingSize = file_size_bytes !== undefined ? file_size_bytes : 10 * 1024 * 1024;
    const isAdmin = userRole === 'ADMIN' || media_owner_type === MediaOwnerType.SYSTEM;
    const ownerType: MediaOwnerType =
      media_owner_type === MediaOwnerType.SYSTEM
        ? MediaOwnerType.SYSTEM
        : media_owner_type === MediaOwnerType.USER
          ? MediaOwnerType.USER
          : isAdmin
            ? MediaOwnerType.SYSTEM
            : (userId ? MediaOwnerType.USER : MediaOwnerType.SYSTEM);

    await this.mediaQuotaService.checkStorageQuota(incomingSize, userId, userRole, ownerType);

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
      if (media.storage_key && media.storage_key.includes('/hls/')) {
        const folderPrefix = media.storage_key.substring(0, media.storage_key.indexOf('/hls/') + 5);
        const listCmd = new ListObjectsV2Command({
          Bucket: this.bucketName,
          Prefix: folderPrefix,
        });
        const listed = await this.s3Client.send(listCmd);
        if (listed.Contents && listed.Contents.length > 0) {
          for (const item of listed.Contents) {
            if (item.Key) {
              await this.s3Client.send(
                new DeleteObjectCommand({
                  Bucket: this.bucketName,
                  Key: item.Key,
                }),
              );
            }
          }
        }
      } else {
        const command = new DeleteObjectCommand({
          Bucket: this.bucketName,
          Key: media.storage_key,
        });
        await this.s3Client.send(command);
      }
    } catch {}

    await this.mediaFileModel.deleteOne({ _id: id });

    if (userId) {
      await this.mediaQuotaService.updateUserQuotaUsage(userId, -media.file_size_bytes, -1);
    }

    return { message: 'Đã xóa vĩnh viễn file media thành công', id };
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

  async cleanupTempMedia(fileUrls: string[]) {
    if (!fileUrls || fileUrls.length === 0) {
      return { deleted_count: 0 };
    }
    const cleanUrls = fileUrls.filter(Boolean);
    const lookupKeys = new Set<string>();
    for (const u of cleanUrls) {
      lookupKeys.add(u);
      const rawPath = u.split('?')[0];
      lookupKeys.add(rawPath);
      const streamMatch = rawPath.match(/\/media\/stream\/(.+)$/);
      if (streamMatch && streamMatch[1]) {
        lookupKeys.add(streamMatch[1]);
        try {
          lookupKeys.add(decodeURIComponent(streamMatch[1]));
        } catch {}
      }
    }
    const keysArray = Array.from(lookupKeys);

    const targetFiles = await this.mediaFileModel.find({
      $or: [
        { file_path: { $in: keysArray } },
        { storage_key: { $in: keysArray } },
        { 'qualities.1080p': { $in: keysArray } },
      ],
    });

    let deletedCount = 0;
    const processedKeys = new Set<string>();
    for (const file of targetFiles) {
      processedKeys.add(file.storage_key);
      try {
        await this.s3Client.send(
          new DeleteObjectCommand({
            Bucket: this.bucketName,
            Key: file.storage_key,
          }),
        );
        await this.mediaFileModel.findByIdAndDelete(file._id);
        if (file.user_id && file.file_size_bytes) {
          await this.mediaQuotaService.updateUserQuotaUsage(file.user_id, -file.file_size_bytes, -1);
        }
        deletedCount++;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`[Cleanup Media] Không thể xóa file ${file.storage_key}: ${msg}`);
      }
    }

    for (const key of keysArray) {
      if (!key.startsWith('http://') && !key.startsWith('https://') && !processedKeys.has(key)) {
        try {
          await this.s3Client.send(
            new DeleteObjectCommand({
              Bucket: this.bucketName,
              Key: key,
            }),
          );
        } catch {}
      }
    }

    this.logger.log(`[Cleanup Media] Đã xóa ngay lập tức ${deletedCount} file trên R2 và DB.`);
    return { deleted_count: deletedCount };
  }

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
      } else if (cleanKey.endsWith('.webm')) {
        contentType = 'audio/webm';
      } else if (cleanKey.endsWith('.wav')) {
        contentType = 'audio/wav';
      } else if (cleanKey.endsWith('.ogg')) {
        contentType = 'audio/ogg';
      } else if (cleanKey.endsWith('.m4a')) {
        contentType = 'audio/mp4';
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
      if (cleanKey.includes('/hls/')) {
        const folder = cleanKey.split('/hls/')[0];
        try {
          const listRes = await this.s3Client.send(
            new ListObjectsV2Command({
              Bucket: this.bucketName,
              Prefix: `${folder}/`,
              MaxKeys: 10,
            }),
          );
          const rawVideoObj = listRes.Contents?.find(
            (item) => item.Key && (item.Key.endsWith('.mp4') || item.Key.endsWith('.webm') || item.Key.endsWith('.mov')),
          );
          if (rawVideoObj?.Key) {
            const rawCommand = new GetObjectCommand({
              Bucket: this.bucketName,
              Key: rawVideoObj.Key,
              Range: range,
            });
            const rawS3Res = await this.s3Client.send(rawCommand);
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', '*');
            res.setHeader('Content-Type', 'video/mp4');
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            if (rawS3Res.ContentLength) res.setHeader('Content-Length', rawS3Res.ContentLength);
            if (rawS3Res.ContentRange) {
              res.setHeader('Content-Range', rawS3Res.ContentRange);
              res.status(206);
            } else {
              res.status(200);
            }
            return (rawS3Res.Body as NodeJS.ReadableStream).pipe(res);
          }
        } catch {}
      }

      this.logger.error(`[Stream Error] Không tìm thấy file: ${cleanKey}`);
      res.status(404).json({ statusCode: 404, message: 'Media not found' });
    }
  }
}
