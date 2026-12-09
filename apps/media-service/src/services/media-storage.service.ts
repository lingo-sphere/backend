// Service quản lý lưu trữ Cloudflare R2, upload file trực tiếp, presigned URL, stream và dọn dẹp file tạm.
import { storeRecording, readRecording, holdRecording, deleteRecording } from './submitted-recording.storage';

import { MediaLibraryDto } from '@apps/media-service/src/dto/media-library.dto';
import { validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Request, Response } from 'express';
import { extractR2StorageKey } from '@libs/common/src/utils/r2-storage.util';
import { v4 as uuidv4 } from 'uuid';
import { ValidateObjectId } from '@libs/common/src';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';
import { MediaUploadLog, MediaUploadLogModel } from '@apps/media-service/src/schemas/media-upload-log.schema';
import { MediaUsageLog, MediaUsageLogModel, MediaRequestType } from '@apps/media-service/src/schemas/media-usage-log.schema';
import { PresignedUploadDto, UploadMediaDto } from '@apps/media-service/src/dto/upload-media.dto';
import { MediaQuotaService } from '@apps/media-service/src/services/media-quota.service';

@Injectable()
export class MediaStorageService {
  private recordingStore() { return { files: this.mediaFileModel.collection, s3: this.s3Client, bucket: this.bucketName, quota: this.mediaQuotaService }; }
  storeSubmittedRecording(input: any) { return storeRecording(this.recordingStore(), input); }
  readSubmittedRecording(input: any) { return readRecording(this.recordingStore(), input); }
  holdSubmittedRecording(input: any) { return holdRecording(this.recordingStore(), input); }
  deleteSubmittedRecording(row: any, token: string) { return deleteRecording(this.recordingStore(), row, token); }
  settleDeletedRecording(row: any) { return this.mediaQuotaService.settleRecordingQuota(row._id, row.user_id, true); }
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly publicUrl: string;

  async assessmentImage(id: string) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID ảnh không hợp lệ');
    const file = await this.mediaFileModel.findOne({ _id: id, status: 'CONFIRMED', isDeleted: { $ne: true }, is_active: { $ne: false } }).lean();
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.mime_type) || file.file_size_bytes > 5 * 1024 * 1024) throw new BadRequestException('Ảnh chấm bài không khả dụng hoặc quá 5MB');
    return this.readAssessmentImageFromR2(file.storage_key, file.mime_type, 5 * 1024 * 1024);
  }

  async assessmentImageByKey(storageKeyOrUrl: string) {
    const cleanKey = extractR2StorageKey(storageKeyOrUrl);
    if (!cleanKey || cleanKey.length > 2048 || /(?:^|\/)\.\.?(?:\/|$)/.test(cleanKey)) {
      throw new BadRequestException('Đường dẫn ảnh chấm bài không hợp lệ');
    }
    return this.readAssessmentImageFromR2(cleanKey, undefined, 8 * 1024 * 1024);
  }

  private async readAssessmentImageFromR2(storageKey: string, knownMime?: string, maxBytes = 8 * 1024 * 1024) {
    const object = await this.s3Client.send(new GetObjectCommand({ Bucket: this.bucketName, Key: storageKey }));
    if (!object.Body || (object.ContentLength || 0) > maxBytes) {
      throw new BadRequestException('Không tải được ảnh chấm bài hoặc ảnh vượt quá dung lượng cho phép');
    }
    const rawContentType = String(knownMime || object.ContentType || '').split(';')[0].trim().toLowerCase();
    const mimeType =
      rawContentType === 'image/jpg'
        ? 'image/jpeg'
        : /^image\/(jpeg|png|webp)$/.test(rawContentType)
          ? rawContentType
          : /\.png$/i.test(storageKey)
            ? 'image/png'
            : /\.webp$/i.test(storageKey)
              ? 'image/webp'
              : /\.(jpe?g)$/i.test(storageKey)
                ? 'image/jpeg'
                : '';
    if (!mimeType) {
      throw new BadRequestException('Tệp chấm bài không phải định dạng ảnh hỗ trợ (JPEG/PNG/WEBP)');
    }
    const chunks: Uint8Array[] = [];
    let size = 0;
    const bodyStream = object.Body as AsyncIterable<Uint8Array>;
    for await (const chunk of bodyStream) {
      size += chunk.byteLength;
      if (size > maxBytes) throw new BadRequestException('Ảnh vượt quá dung lượng cho phép');
      chunks.push(chunk);
    }
    if (!size) throw new BadRequestException('Ảnh trống');
    return { mime_type: mimeType, data: Buffer.concat(chunks).toString('base64') };
  }

  async library(input: MediaLibraryDto) {
    const query = validatedInput(MediaLibraryDto, input);
    const filter: any = { isDeleted: { $ne: true }, is_active: { $ne: false }, is_marked_for_deletion: { $ne: true }, status: 'CONFIRMED', media_owner_type: { $in: ['SYSTEM', 'ADMIN', 'IPA_AUDIO', 'VOCABULARY_AUDIO', 'COURSE_VIDEO', 'COURSE_THUMBNAIL', 'EXAM_AUDIO', 'DOCUMENT_PDF'] } };
    // Reuse only practice/IPA assets: other modules may physically purge their own files.
    const clauses: any[] = [{ storage_key: { $type: 'string', $regex: /^(?!\/)(?!.*(?:^|\/)\.\.?(?:\/|$))(?!.*\/\/)[^:?#\\\s%\x00-\x1f]{1,2048}$/ } }, { storage_key: { $regex: '^(practice|ipa)/' } }];
    if (query.kind) clauses.push({ mime_type: { $regex: '^' + query.kind.toLowerCase() + '/' }, $or: [{ content_type: query.kind }, { content_type: { $exists: false } }, { content_type: null }] });
    else clauses.push({ mime_type: { $regex: '^(image|audio|video)/' } });
    if (query.search?.trim()) { const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); clauses.push({ $or: [{ filename: { $regex: escaped, $options: 'i' } }, { alt_text_en: { $regex: escaped, $options: 'i' } }, { alt_text_vi: { $regex: escaped, $options: 'i' } }] }); }
    if (clauses.length) filter.$and = clauses;
    const [rows, total] = await Promise.all([this.mediaFileModel.collection.find(filter, { projection: { filename: 1, storage_key: 1, mime_type: 1, content_type: 1, file_size_bytes: 1, duration_seconds: 1, created_at: 1 } }).sort({ created_at: -1, _id: 1 }).skip((query.page - 1) * query.limit).limit(query.limit).toArray(), this.mediaFileModel.collection.countDocuments(filter)]);
    return { items: rows.map(row => ({ ...row, content_type: row.mime_type.split('/')[0].toUpperCase() })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    @InjectModel(MediaUploadLog.name) private readonly uploadLogModel: MediaUploadLogModel,
    @InjectModel(MediaUsageLog.name) private readonly usageLogModel: MediaUsageLogModel,
    private readonly mediaQuotaService: MediaQuotaService,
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

  private detectContentType(mimeType: string): string {
    if (mimeType.startsWith('audio/')) return MediaContentType.AUDIO;
    if (mimeType.startsWith('image/')) return MediaContentType.IMAGE;
    if (mimeType.startsWith('video/')) return MediaContentType.VIDEO;
    return MediaContentType.DOCUMENT;
  }

  async uploadFile(file: any, userId?: string, dto?: UploadMediaDto, userRole?: string) {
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
    const isDirectConfirm =
      source_context === 'COMMUNITY_CHAT' ||
      source_context === 'BASELINE_SAMPLE' ||
      source_context === 'PRACTICE_SAMPLE' ||
      source_context === 'USER_AVATAR' ||
      user_content_type === 'SPEAKING_RECORDING' ||
      dto?.folder === 'comuniti' ||
      folder.startsWith('comuniti') ||
      folder.includes('/speaking/recordings') ||
      folder.startsWith('users/') ||
      folder.startsWith('avatars') ||
      folder.startsWith('admin-avatars');
    const initialStatus = isDirectConfirm ? MediaStatus.CONFIRMED : MediaStatus.TEMP;

    const extMatch = sanitizedFilename.match(/(\.[^.]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const nameWithoutExt = ext ? sanitizedFilename.slice(0, -ext.length) : sanitizedFilename;
    const uniqueFilename = `${nameWithoutExt}-${Date.now()}_${uuidv4().substring(0, 6)}${ext}`;
    let storageKey = `${folder}/${uniqueFilename}`;

    const gatewayBaseUrl = this.configService.getOrThrow<string>('gatewayUrl');

    const uploadBuffer = file.buffer;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      Body: uploadBuffer,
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
        file_size_bytes: uploadBuffer.length,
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
        file_path: storageKey,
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
        status: initialStatus,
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
              file_path: storageKey,
              mime_type: file.mimetype,
              file_size_bytes: file.size,
              media_owner_type: ownerType,
              content_type: contentType,
              user_id: userId,
              is_active: true,
              status: initialStatus,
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

    const runtimeStreamUrl = `${gatewayBaseUrl}/media/stream/${storageKey}`;
    return {
      id: mediaDoc._id,
      filename: mediaDoc.filename,
      url: mediaDoc.storage_key,
      file_url: mediaDoc.storage_key,
      public_url: mediaDoc.storage_key,
      storage_key: mediaDoc.storage_key,
      stream_url: runtimeStreamUrl,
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
    const extMatch = sanitizedFilename.match(/(\.[^.]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const nameWithoutExt = ext ? sanitizedFilename.slice(0, -ext.length) : sanitizedFilename;
    const uniqueFilename = `${nameWithoutExt}-${Date.now()}_${uuidv4().substring(0, 6)}${ext}`;
    const folder = dto?.folder ? dto.folder.replace(/^\/+|\/+$/g, '') : `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}`;
    const isDirectConfirm =
      dto?.source_context === 'COMMUNITY_CHAT' ||
      dto?.source_context === 'BASELINE_SAMPLE' ||
      dto?.source_context === 'PRACTICE_SAMPLE' ||
      dto?.user_content_type === 'SPEAKING_RECORDING' ||
      dto?.folder === 'comuniti' ||
      folder.startsWith('comuniti') ||
      folder.includes('/speaking/recordings') ||
      folder.startsWith('users/');
    const initialStatus = isDirectConfirm ? MediaStatus.CONFIRMED : MediaStatus.TEMP;
    const storageKey = `${folder}/${uniqueFilename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      ContentType: mime_type,
    });

    try {
      const uploadUrl = await getSignedUrl(this.s3Client, command, { expiresIn: 3600 });
      const gatewayBaseUrl = this.configService.getOrThrow<string>('gatewayUrl');
      const streamUrl = `${gatewayBaseUrl}/media/stream/${storageKey}`;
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

      const presignedMedia = await this.mediaFileModel
        .findOneAndUpdate(
          { storage_key: storageKey },
          {
            $set: {
              filename,
              file_path: storageKey,
              mime_type,
              file_size_bytes: incomingSize,
              media_owner_type: ownerType,
              content_type: this.detectContentType(mime_type),
              user_id: userId,
              is_active: true,
              status: initialStatus,
              is_verified: true,
            },
          },
          { new: true, upsert: true },
        )
        .exec();

      return {
        upload_url: uploadUrl,
        media_id: String(presignedMedia._id),
        public_url: storageKey,
        file_url: storageKey,
        url: storageKey,
        stream_url: streamUrl,
        raw_r2_url: publicFileUrl,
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
  async deleteFile(id: string, userId?: string, userRole?: string) {
    const media = await this.mediaFileModel.findById(id);
    if (!media) {
      throw new NotFoundException(`Không tìm thấy file media cho ID: ${id}`);
    }

    const normalizedRole = String(userRole || '').trim().toUpperCase();
    if (normalizedRole !== 'ADMIN') {
      if (!userId || !media.user_id || media.user_id !== userId) {
        throw new ForbiddenException('Bạn không có quyền xóa tệp media này');
      }
    }

    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: media.storage_key,
      });
      await this.s3Client.send(command);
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
    const cleanUrls = [...new Set(fileUrls.filter(Boolean).flatMap(url => {
      const key = extractR2StorageKey(url);
      return key ? [url, key] : [url];
    }))];
    const result = await this.mediaFileModel.updateMany(
      {
        status: MediaStatus.TEMP,
        isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true },
        $or: [
          { file_path: { $in: cleanUrls } },
          { storage_key: { $in: cleanUrls } },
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
      const extracted = extractR2StorageKey(u);
      if (extracted) {
        lookupKeys.add(extracted);
      }
      const streamMatch = rawPath.match(/\/media\/stream\/(.+)$/);
      if (streamMatch && streamMatch[1]) {
        lookupKeys.add(streamMatch[1]);
        try {
          lookupKeys.add(decodeURIComponent(streamMatch[1]));
        } catch {}
      }
      try {
        const parsed = new URL(rawPath);
        const pathOnly = parsed.pathname.replace(/^\/+/, '');
        if (pathOnly) {
          lookupKeys.add(pathOnly);
        }
      } catch {}
    }
    const keysArray = Array.from(lookupKeys);

    const targetFiles = await this.mediaFileModel.find({
      status: MediaStatus.TEMP,
      $or: [
        { file_path: { $in: keysArray } },
        { storage_key: { $in: keysArray } },
      ],
    });

    let deletedCount = 0;
    for (const file of targetFiles) {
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

    // Unknown keys and confirmed files are intentionally ignored; cleanup is not a purge API.

    this.logger.log(`[Cleanup Media] Đã xóa ngay lập tức ${deletedCount} file trên R2 và DB.`);
    return { deleted_count: deletedCount };
  }

  async cleanupOrphanedTempMedia() {
    try {
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const orphanedFiles = await this.mediaFileModel.find({
        status: MediaStatus.TEMP,
        storage_key: { $not: /^(comuniti|users)\// },
        user_content_type: { $ne: 'SPEAKING_RECORDING' },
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
    const cleanKey = extractR2StorageKey(storageKey);
    if (!cleanKey) {
      return res.status(404).json({ statusCode: 404, message: 'Đường dẫn tệp media không hợp lệ' });
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');

    try {
      const rangeHeader = req.headers['range'];
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: cleanKey,
        Range: rangeHeader,
      });

      const s3Res = await this.s3Client.send(command);

      res.setHeader('Accept-Ranges', 'bytes');
      if (s3Res.ContentType) {
        res.setHeader('Content-Type', s3Res.ContentType);
      }
      if (s3Res.ContentLength !== undefined) {
        res.setHeader('Content-Length', s3Res.ContentLength);
      }
      if (s3Res.ContentRange) {
        res.setHeader('Content-Range', s3Res.ContentRange);
      }
      if (s3Res.ETag) {
        res.setHeader('ETag', s3Res.ETag);
      }
      if (s3Res.LastModified) {
        res.setHeader('Last-Modified', s3Res.LastModified.toUTCString());
      }

      const statusCode = s3Res.$metadata.httpStatusCode || (rangeHeader ? 206 : 200);
      res.status(statusCode);

      const bodyObj = s3Res.Body as any;
      if (bodyObj && typeof bodyObj.pipe === 'function') {
        req.on('close', () => {
          if (typeof bodyObj.destroy === 'function') {
            bodyObj.destroy();
          }
        });
        bodyObj.pipe(res);
        return;
      } else if (bodyObj && typeof bodyObj.transformToByteArray === 'function') {
        const bytes = await bodyObj.transformToByteArray();
        res.end(Buffer.from(bytes));
        return;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[Media Service Stream Error] Không thể đọc file: ${cleanKey} - ${msg}`);
      return res.status(404).json({ statusCode: 404, message: 'Không tìm thấy tệp media trên kho lưu trữ' });
    }
  }
}
