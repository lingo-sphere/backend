// Service quản lý lưu trữ Cloudflare R2, upload file trực tiếp, presigned URL, stream và dọn dẹp file tạm.
import { storeRecording, readRecording, holdRecording, deleteRecording, resolveRecording } from './submitted-recording.storage';
import { completeManagedUpload, fileReference, managedFolder, managedHead, writeManagedFile } from './managed-upload.storage';
import { createHash } from 'crypto';
import { isExternalStorageUrl } from '@libs/common/src/utils/file-path.util';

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
  resolveSubmittedRecording(input: Parameters<typeof resolveRecording>[1]) { return resolveRecording(this.recordingStore(), input); }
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
    if (!file?.buffer?.length) throw new BadRequestException('Vui lòng chọn file để tải lên');
    const staff = ['ADMIN', 'INSTRUCTOR'].includes(userRole || '');
    if (dto?.media_owner_type === 'SYSTEM' && userId && !staff) throw new ForbiddenException('Chỉ nhân viên được tải media hệ thống');
    const owner = dto?.media_owner_type === 'SYSTEM' || staff && dto?.media_owner_type !== 'USER' ? 'SYSTEM' : userId ? 'USER' : 'SYSTEM';
    const folder = managedFolder(dto?.folder || owner.toLowerCase() + '/' + uuidv4());
    const filename = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
    const key = folder + '/' + uuidv4() + '-' + filename;
    const confirm = ['COMMUNITY_CHAT', 'BASELINE_SAMPLE', 'PRACTICE_SAMPLE', 'USER_AVATAR', 'SYSTEM_ASSET'].includes(dto?.source_context || '') ||
      dto?.user_content_type === 'SPEAKING_RECORDING' || /^(users|avatars|admin-avatars|comuniti)(\/|$)/.test(folder);
    const row = await writeManagedFile(this.recordingStore(), { key, buffer: file.buffer, filename: file.originalname,
      mime: file.mimetype, owner, userId, role: userRole, confirm, metadata: { user_content_type: dto?.user_content_type,
        content_id: dto?.content_id, meaning_index: dto?.meaning_index, alt_text_en: dto?.alt_text_en, alt_text_vi: dto?.alt_text_vi } });
    await this.uploadLogModel.create({ user_id: userId, filename: file.originalname, file_size_bytes: row.file_size_bytes,
      mime_type: row.mime_type, storage_key: row.storage_key, upload_method: 'DIRECT', media_owner_type: owner, source_context: dto?.source_context, status: 'SUCCESS' });
    return { ...fileReference(row), content_type: row.content_type, media_owner_type: owner,
      stream_url: this.configService.getOrThrow<string>('gatewayUrl').replace(/\/$/, '') + '/media/stream/' + row.storage_key };
  }

  async storeSystemAsset(input: { folder: string; filename: string; mime_type: string; data: string;
    source_service: string; content_id?: string; duration_seconds?: number; storage_key?: string; media_id?: string;
    metadata?: Record<string, unknown> }, options?: { storageKey?: string; metadata?: Record<string, unknown> }) {
    if (!['VOCABULARY', 'COURSE', 'EXAM', 'PRACTICE', 'MEDIA', 'SEED'].includes(input?.source_service) ||
        typeof input.data !== 'string' || input.data.length > 24 * 1024 * 1024 || !/^[A-Za-z0-9+/\r\n]+={0,2}$/.test(input.data))
      throw new BadRequestException('Dữ liệu media hệ thống không hợp lệ');
    const folder = managedFolder(input.folder);
    if (!/^(vocabulary|audio|ipa|practice|courses|exam-audio|exam-question-audio|exam-question-image|toeic_2025)\//.test(folder + '/'))
      throw new BadRequestException('Thư mục media hệ thống không hợp lệ');
    const buffer = Buffer.from(input.data, 'base64');
    if (!buffer.length) throw new BadRequestException('Tệp media trống');
    const filename = String(input.filename || 'asset').replace(/[^a-zA-Z0-9.-]/g, '_');
    const ext = filename.match(/\.[^.]+$/)?.[0] || '';
    const hash = createHash('sha256').update(buffer).digest('hex');
    if ((input.storage_key || input.media_id || input.metadata) && input.source_service !== 'SEED') throw new BadRequestException('Tùy chọn nhập dữ liệu chỉ dành cho seed');
    const key = options?.storageKey || input.storage_key || folder + '/' + filename.slice(0, ext ? -ext.length : undefined) + '-' + hash.slice(0, 32) + ext;
    if (!key.startsWith(folder + '/') || key.split('/').some(p => p === '.' || p === '..') || /[:?#\\\s%]/.test(key)) throw new BadRequestException('Storage key không thuộc thư mục media');
    const seedMetadata = Object.fromEntries(Object.entries(input.metadata || {}).filter(([k]) =>
      ['source', 'license', 'alt_text_en', 'alt_text_vi', 'duration_seconds', 'tts_text_hash', 'tts_voice'].includes(k)));
    const row = await writeManagedFile(this.recordingStore(), { key, buffer, filename, mime: input.mime_type,
      owner: 'SYSTEM', role: 'ADMIN', confirm: true, requestedId: input.media_id, metadata: { source: input.source_service, ...seedMetadata,
        ...(input.source_service === 'SEED' ? { audio_sha256: hash } : {}),
        ...(input.content_id ? { content_id: input.content_id } : {}),
        ...(input.duration_seconds ? { duration_seconds: input.duration_seconds } : {}), ...options?.metadata } });
    return fileReference(row);
  }

  async completeUpload(id: string, userId: string, role: string) {
    return completeManagedUpload(this.recordingStore(), id, userId, role);
  }

  async lookupSystemAsset(key: string) {
    const row = await this.assetAvailable(key);
    return row?.media_owner_type === 'SYSTEM' ? fileReference(row) : null;
  }

  async resolveSystemAssets(keys: string[]) {
    if (!Array.isArray(keys) || keys.length > 2000 || keys.some(k => typeof k !== 'string' || k.length > 2048)) throw new BadRequestException('Danh sách media không hợp lệ');
    const wanted = [...new Set(keys)];
    const active = { media_owner_type: 'SYSTEM', status: 'CONFIRMED', is_active: true, is_verified: true, isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true } };
    const alternate = (key: string) => key.startsWith('audio/ipa/') ? key.replace(/^audio\/ipa\//, 'ipa/audio/') : key;
    const rows = await this.mediaFileModel.find({ ...active, $or: [{ storage_key: { $in: wanted.flatMap(k => [k, alternate(k)]) } },
      { _id: { $in: wanted.filter(k => /^[a-f\d]{24}$/i.test(k)) } }] }).lean();
    const map = new Map<string, any>(rows.flatMap(row => [[row.storage_key, row], [String(row._id), row]]));
    const flat = wanted.map(key => ({ key, match: key.match(/^audio\/vocabulary\/(us|uk|au)\/([^/]+\.mp3)$/) })).filter(x => x.match);
    const vocabulary = flat.length ? await this.mediaFileModel.find({ ...active,
      filename: { $in: flat.map(x => x.match[2]) }, storage_key: { $regex: /^(vocabulary\/audio|audio\/vocabulary)\// } }).lean() : [];
    for (const entry of flat) {
      const accent = entry.match[1], name = entry.match[2];
      const candidates = vocabulary.filter(row => row.filename === name && (row.storage_key.startsWith(`vocabulary/audio/en-${accent.toUpperCase()}/`) || row.storage_key.startsWith(`audio/vocabulary/${accent}/`)));
      if (candidates.length === 1) map.set(entry.key, candidates[0]);
    }
    const available = new Map<string, boolean>();
    for (let start = 0; start < rows.length + vocabulary.length; start += 8) {
      await Promise.all([...rows, ...vocabulary].slice(start, start + 8).map(async row => {
        if (!available.has(row.storage_key)) available.set(row.storage_key, !!await managedHead(this.recordingStore(), row.storage_key));
      }));
    }
    return { assets: wanted.flatMap(requested => { const row = map.get(requested) || map.get(alternate(requested));
      return row && available.get(row.storage_key) ? [{ ...fileReference(row), requested }] : []; }) };
  }

  async assetAvailable(key: string) {
    const row = await this.mediaFileModel.findOne({ storage_key: key, is_active: true, isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true } }).lean();
    return row && await managedHead(this.recordingStore(), key) ? row : null;
  }

  async getPresignedUploadUrl(dto: PresignedUploadDto, userId?: string, userRole?: string) {
    const { file_size_bytes, media_owner_type, filename, mime_type } = dto;
    if (!Number.isInteger(file_size_bytes) || file_size_bytes <= 0) throw new BadRequestException('Cần cung cấp dung lượng file thực tế');
    const incomingSize = file_size_bytes;
    if (media_owner_type === MediaOwnerType.SYSTEM && !['ADMIN', 'INSTRUCTOR'].includes(userRole || '')) throw new ForbiddenException('Chỉ nhân viên được tải media hệ thống');
    const isAdmin = ['ADMIN', 'INSTRUCTOR'].includes(userRole || '');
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
    const folder = managedFolder(dto?.folder || `${ownerType.toLowerCase()}/${Date.now()}_${uuidv4()}`);
    const isDirectConfirm =
      dto?.source_context === 'COMMUNITY_CHAT' ||
      dto?.source_context === 'BASELINE_SAMPLE' ||
      dto?.source_context === 'PRACTICE_SAMPLE' ||
      dto?.user_content_type === 'SPEAKING_RECORDING' ||
      dto?.folder === 'comuniti' ||
      folder.startsWith('comuniti') ||
      folder.includes('/speaking/recordings') ||
      folder.startsWith('users/') || folder.startsWith('avatars/') || folder.startsWith('admin-avatars');
    const storageKey = `${folder}/${uniqueFilename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: storageKey,
      ContentType: mime_type,
      ContentLength: incomingSize,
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
              user_content_type: dto.user_content_type,
              content_id: dto.content_id,
              is_active: false,
              status: MediaStatus.TEMP,
              is_verified: false,
              upload_url_expires_at: new Date(Date.now() + 3600000),
              upload_state: 'PENDING',
              upload_auto_confirm: isDirectConfirm,
              upload_quota_counted: false,
              upload_quota_released: false,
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
    if (!media || media.is_active === false || media.isDeleted || media.is_marked_for_deletion) {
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
  async deleteFile(id: string, userId?: string, userRole?: string, deletionLease = false) {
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
    const failedRecording = media.recording_source && media.status === MediaStatus.TEMP && media.is_active === false &&
      (media as any).recording_quota_counted !== true;
    if (media.recording_source && !failedRecording) throw new ForbiddenException('Bản thu đã nộp được quản lý theo thời hạn lưu bài làm');
    if (media.status === MediaStatus.CONFIRMED && !deletionLease) throw new ForbiddenException('Cần kiểm tra tham chiếu trước khi xóa media đã xác nhận');
    if (media.upload_url_expires_at && new Date(media.upload_url_expires_at).getTime() > Date.now()) throw new ForbiddenException('URL tải lên còn hiệu lực; file sẽ được dọn sau');
    // Persist deletion intent before touching R2; an interrupted DELETE can be
    // retried without exposing an active registry row for a missing object.
    await this.mediaFileModel.collection.updateOne({ _id: media._id }, { $set: {
      upload_state: 'DELETING', is_active: false, cleanup_source: 'MEDIA',
      cleanup_requested_at: new Date(), cleanup_verified_at: new Date(),
    } });
    try {
      const command = new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: media.storage_key,
      });
      await this.s3Client.send(command, { abortSignal: AbortSignal.timeout(20000) });
    } catch (error: unknown) {
      // A lost DELETE response is ambiguous: only restore availability when HEAD
      // proves the object still exists. Otherwise keep the durable deletion intent.
      let remaining;
      try { remaining = await managedHead(this.recordingStore(), media.storage_key); }
      catch { throw error; }
      if (remaining) {
        await this.mediaFileModel.collection.updateOne({ _id: media._id }, { $set: {
          upload_state: media.upload_state || 'READY', is_active: media.is_active,
        } });
        throw error;
      }
    }
    await this.mediaFileModel.collection.updateOne({ _id: media._id }, { $set: {
      upload_state: 'DELETED', is_active: false, is_verified: false, deleted_on_storage_at: new Date(),
    } });
    if (media.user_id && media.media_owner_type === 'USER' && !media.recording_source && media.upload_quota_counted !== false) await this.mediaQuotaService.settleUploadQuota(media._id, media.user_id, true);
    await this.mediaFileModel.deleteOne({ _id: id });

    return { message: 'Đã xóa vĩnh viễn file media thành công', id };
  }

  async confirmMedia(fileUrls: string[], contentId?: string, userId?: string, role?: string) {
    const keys = [...new Set((fileUrls || []).filter(url => url && !isExternalStorageUrl(url)).map(url => extractR2StorageKey(url)).filter(Boolean))];
    if (!keys.length) return { modifiedCount: 0, verifiedCount: 0 };
    const rows = await this.mediaFileModel.find({ isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true },
      $or: [{ storage_key: { $in: keys } }, { _id: { $in: keys.filter(k => /^[a-f\d]{24}$/i.test(k)) } }] }).lean();
    const resolved = new Set(rows.flatMap(row => [row.storage_key, String(row._id)]));
    if (keys.some(key => !resolved.has(key))) throw new BadRequestException('Có file chưa đăng ký trong media-service');
    for (const row of rows) {
      if (userId && row.user_id !== userId && !(row.media_owner_type !== 'USER' && ['ADMIN', 'INSTRUCTOR'].includes(role || '')))
        throw new ForbiddenException('Bạn không có quyền xác nhận media của tài khoản khác');
      const actual = await managedHead(this.recordingStore(), row.storage_key);
      if (!actual || !actual.ContentLength || row.is_active === false || ['PENDING', 'UPLOADED', 'FAILED', 'ABANDONED', 'DELETING', 'DELETED'].includes(row.upload_state || '') || actual.ContentLength !== row.file_size_bytes)
        throw new BadRequestException('Có file chưa hoàn tất tải lên R2; hãy thử tải lại');
    }
    let modifiedCount = 0;
    for (const row of rows) {
      const result = await this.mediaFileModel.collection.updateOne({ _id: row._id, isDeleted: { $ne: true }, is_marked_for_deletion: { $ne: true },
        upload_state: { $nin: ['PENDING', 'UPLOADED', 'FAILED', 'ABANDONED', 'DELETING', 'DELETED'] } }, {
        $set: { status: MediaStatus.CONFIRMED, is_active: true, is_verified: true, upload_state: 'READY', updated_at: new Date(),
          reference_hold_until: new Date(Date.now() + 10 * 60000),
          ...(!row.content_id && contentId ? { content_id: contentId } : {}) },
        ...(contentId ? { $addToSet: { content_ids: contentId } } : {}),
      });
      if (!result.matchedCount) throw new BadRequestException('File đã thay đổi trong lúc xác nhận');
      modifiedCount += result.modifiedCount;
    }
    return { modifiedCount, verifiedCount: keys.length };
  }

  async cleanupTempMedia(fileUrls: string[]) {
    const keys = [...new Set((fileUrls || []).map(url => extractR2StorageKey(url)).filter(Boolean))];
    if (!keys.length) return { deleted_count: 0, scheduled_count: 0 };
    // A presigned PUT can still arrive after cancellation. Keep its registry row
    // until all signed URLs have expired, then let the central cleanup delete both.
    const result = await this.mediaFileModel.collection.updateMany({ status: MediaStatus.TEMP,
      is_marked_for_deletion: { $ne: true }, storage_key: { $in: keys } }, {
      $set: { upload_state: 'ABANDONED', is_active: false, abandoned_at: new Date() },
    });
    return { deleted_count: 0, scheduled_count: result.modifiedCount };
  }

  async cleanupOrphanedTempMedia() {
    const cutoff = new Date(Date.now() - 24 * 3600000);
    const available = { $and: [
      { $or: [{ is_marked_for_deletion: { $ne: true } }, { deletion_lease_until: { $lt: new Date() } }] },
      { $or: [{ reference_hold_until: { $exists: false } }, { reference_hold_until: { $lte: new Date() } }] },
    ] };
    const candidates = await this.mediaFileModel.find({ status: MediaStatus.TEMP, created_at: { $lt: cutoff },
      $or: [{ user_content_type: { $ne: 'SPEAKING_RECORDING' } }, { is_active: false, recording_quota_counted: { $ne: true } }],
      ...available }).lean();
    for (const row of candidates) {
      const token = uuidv4();
      const lease = await this.mediaFileModel.collection.updateOne({ _id: row._id, status: MediaStatus.TEMP,
        ...available, ...(row.updated_at ? { updated_at: row.updated_at } : {}) }, {
        $set: { is_marked_for_deletion: true, deletion_lease_token: token, deletion_lease_until: new Date(Date.now() + 120000) },
      });
      if (!lease.matchedCount) continue;
      try { await this.deleteFile(String(row._id), undefined, 'ADMIN', true); }
      catch (error: unknown) {
        this.logger.warn('TEMP media cleanup will retry: ' + (error instanceof Error ? error.message : String(error)));
      } finally {
        await this.mediaFileModel.collection.updateOne({ _id: row._id, deletion_lease_token: token }, {
          $set: { is_marked_for_deletion: false }, $unset: { deletion_lease_token: '', deletion_lease_until: '' },
        });
      }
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
