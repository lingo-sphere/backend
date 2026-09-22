/**
 * @file practice-audio.service.ts
 * @description Service tạo audio TTS và upload lên R2 cho practice content
 *
 * ENGLISH:
 *   Service for generating TTS audio and uploading to R2 for practice content.
 *   Used by practice-service to generate audio for listening exercises.
 *
 * VIETNAMESE:
 *   Service tạo audio TTS và upload lên R2 cho nội dung practice.
 *   Được practice-service sử dụng để tạo audio cho bài nghe.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { generateTTS, buildPracticeAudioStorageKey } from '@libs/common/src/utils/audio.util';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';

@Injectable()
export class PracticeAudioService {
  private readonly logger = new Logger(PracticeAudioService.name);
  private readonly r2AccountId: string;
  private readonly r2AccessKeyId: string;
  private readonly r2SecretAccessKey: string;
  private readonly r2BucketName: string;
  private readonly r2PublicUrl: string;

  constructor(
    @InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    private readonly configService: ConfigService,
  ) {
    this.r2AccountId = this.configService.getOrThrow<string>('r2.accountId');
    this.r2AccessKeyId = this.configService.getOrThrow<string>('r2.accessKeyId');
    this.r2SecretAccessKey = this.configService.getOrThrow<string>('r2.secretAccessKey');
    this.r2BucketName = this.configService.getOrThrow<string>('r2.bucketName');
    this.r2PublicUrl = this.configService.getOrThrow<string>('r2.publicUrl').replace(/\/$/, '');
  }

  /**
   * Generate TTS audio và upload lên R2, lưu media record
   */
  async generateAndUploadAudio(text: string): Promise<{
    media_id: string;
    storage_key: string;
    url: string;
    duration_seconds: number;
  } | null> {
    try {
      // 1. Generate TTS
      this.logger.log(`[PracticeAudio] Generating TTS for text: "${text.substring(0, 50)}..."`);
      const ttsResult = await generateTTS(text);

      if (!ttsResult) {
        this.logger.error('[PracticeAudio] TTS generation failed');
        return null;
      }

      // 2. Build storage key
      const storageKey = buildPracticeAudioStorageKey('part1.mp3');
      const durationSeconds = Math.round(ttsResult.durationMs / 1000);

      // 3. Upload to R2
      const uploadResult = await this.uploadToR2(ttsResult.audioBuffer, storageKey);
      if (!uploadResult) {
        this.logger.error('[PracticeAudio] R2 upload failed');
        return null;
      }

      // 4. Create media file record
      const mediaFile = await this.mediaFileModel.create({
        filename: storageKey.split('/').pop() || 'audio.mp3',
        storage_key: storageKey,
        file_path: `/${storageKey}`,
        mime_type: 'audio/mpeg',
        file_size_bytes: ttsResult.audioBuffer.length,
        duration_seconds: durationSeconds,
        media_owner_type: MediaOwnerType.SYSTEM,
        content_type: MediaContentType.AUDIO,
        status: MediaStatus.CONFIRMED,
        source: 'PRACTICE_AUDIO',
      });

      this.logger.log(`[PracticeAudio] Created audio: ${mediaFile._id} -> ${storageKey}`);

      return {
        media_id: mediaFile._id.toString(),
        storage_key: storageKey,
        url: uploadResult.url,
        duration_seconds: durationSeconds,
      };
    } catch (error) {
      this.logger.error(`[PracticeAudio] Error: ${error}`);
      return null;
    }
  }

  /**
   * Upload buffer lên R2
   */
  private async uploadToR2(buffer: Buffer, storageKey: string): Promise<{ url: string } | null> {
    try {
      const { S3Client } = await import('@aws-sdk/client-s3');

      const client = new S3Client({
        region: 'auto',
        endpoint: `https://${this.r2AccountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: this.r2AccessKeyId,
          secretAccessKey: this.r2SecretAccessKey,
        },
      });

      await client.send(new PutObjectCommand({
        Bucket: this.r2BucketName,
        Key: storageKey,
        Body: buffer,
        ContentType: 'audio/mpeg',
      }));

      return { url: `${this.r2PublicUrl}/${storageKey}` };
    } catch (error) {
      this.logger.error(`[PracticeAudio] R2 upload error: ${error}`);
      return null;
    }
  }
}
