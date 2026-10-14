// Service tạo âm thanh phát âm TTS và tải lên Cloudflare R2 cho nội dung luyện tập.

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import * as crypto from 'crypto';
import { generateTTS } from '@libs/common/src/utils/audio.util';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';

@Injectable()
export class PracticeAudioService {
  private readonly logger = new Logger(PracticeAudioService.name);
  private readonly r2AccountId: string;
  private readonly r2AccessKeyId: string;
  private readonly r2SecretAccessKey: string;
  private readonly r2BucketName: string;
  private readonly r2PublicUrl: string;

  private readonly s3Client: S3Client;

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    private readonly configService: ConfigService,
  ) {
    this.r2AccountId = this.configService.getOrThrow<string>('r2.accountId');
    this.r2AccessKeyId = this.configService.getOrThrow<string>('r2.accessKeyId');
    this.r2SecretAccessKey = this.configService.getOrThrow<string>('r2.secretAccessKey');
    this.r2BucketName = this.configService.getOrThrow<string>('r2.bucketName');
    this.r2PublicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');

    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${this.r2AccountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: this.r2AccessKeyId,
        secretAccessKey: this.r2SecretAccessKey,
      },
    });
  }

  /**
   * Tính hash đại diện cho chuỗi văn bản (deterministic cache key)
   */
  private hashPracticeText(text: string): string {
    const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ');
    return crypto.createHash('sha256').update(normalized).digest('hex').substring(0, 32);
  }

  async generateAndUploadAudio(text: string): Promise<{
    media_id: string;
    storage_key: string;
    url: string;
    duration_seconds: number;
    cached?: boolean;
  } | null> {
    try {
      if (!text || !text.trim()) {
        return null;
      }

      const textHash = this.hashPracticeText(text);
      const storageKey = `practice/speaking/audio/${textHash}.mp3`;

      // 1. CACHE-ASIDE LOOKUP: Kiểm tra xem đã có audio cho nội dung này chưa
      const existingMedia = await this.mediaFileModel.findOne({
        $or: [{ storage_key: storageKey }, { file_path: storageKey }],
      }).exec();

      if (existingMedia) {
        this.logger.log(`[PracticeAudio] Cache Hit for text hash ${textHash} -> ${existingMedia.storage_key}`);
        return {
          media_id: existingMedia._id.toString(),
          storage_key: existingMedia.storage_key,
          url: `${this.r2PublicUrl}/${existingMedia.storage_key}`,
          duration_seconds: existingMedia.duration_seconds || 0,
          cached: true,
        };
      }

      // 2. CACHE MISS: Chưa có trong DB/R2 -> Mới sinh TTS (Edge Azure Neural)
      this.logger.log(`[PracticeAudio] Cache Miss for "${text.substring(0, 50)}...". Generating TTS...`);
      const ttsResult = await generateTTS(text);

      if (!ttsResult) {
        this.logger.error('[PracticeAudio] TTS generation failed');
        return null;
      }

      const durationSeconds = Math.max(1, Math.round(ttsResult.durationMs / 1000));

      // 3. Tải lên Cloudflare R2 với Cache-Control immutable vĩnh viễn
      const uploadResult = await this.uploadToR2(ttsResult.audioBuffer, storageKey);
      if (!uploadResult) {
        this.logger.error('[PracticeAudio] R2 upload failed');
        return null;
      }

      // 4. Lưu metadata vào MongoDB collection media_files
      const mediaFile = await this.mediaFileModel.create({
        filename: `${textHash}.mp3`,
        storage_key: storageKey,
        file_path: storageKey,
        mime_type: 'audio/mpeg',
        file_size_bytes: ttsResult.audioBuffer.length,
        duration_seconds: durationSeconds,
        media_owner_type: MediaOwnerType.SYSTEM,
        content_type: MediaContentType.AUDIO,
        status: MediaStatus.CONFIRMED,
        source: 'PRACTICE_AUDIO',
        alt_text_en: text.substring(0, 200),
      });

      this.logger.log(`[PracticeAudio] Created and uploaded audio: ${mediaFile._id} -> ${storageKey}`);

      return {
        media_id: mediaFile._id.toString(),
        storage_key: storageKey,
        url: `${this.r2PublicUrl}/${storageKey}`,
        duration_seconds: durationSeconds,
        cached: false,
      };
    } catch (error) {
      this.logger.error(`[PracticeAudio] Error: ${error}`);
      return null;
    }
  }

  private async uploadToR2(buffer: Buffer, storageKey: string): Promise<{ url: string } | null> {
    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.r2BucketName,
          Key: storageKey,
          Body: buffer,
          ContentType: 'audio/mpeg',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );

      return { url: `${this.r2PublicUrl}/${storageKey}` };
    } catch (error) {
      this.logger.error(`[PracticeAudio] R2 upload error: ${error}`);
      return null;
    }
  }
}
