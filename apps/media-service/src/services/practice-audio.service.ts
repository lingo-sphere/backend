// Service tạo âm thanh phát âm TTS và tải lên Cloudflare R2 cho nội dung luyện tập.

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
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

  async generateAndUploadAudio(text: string): Promise<{
    media_id: string;
    storage_key: string;
    url: string;
    duration_seconds: number;
  } | null> {
    try {
      this.logger.log(`[PracticeAudio] Generating TTS for text: "${text.substring(0, 50)}..."`);
      const ttsResult = await generateTTS(text);

      if (!ttsResult) {
        this.logger.error('[PracticeAudio] TTS generation failed');
        return null;
      }

      const storageKey = buildPracticeAudioStorageKey('part1.mp3');
      const durationSeconds = Math.round(ttsResult.durationMs / 1000);

      const uploadResult = await this.uploadToR2(ttsResult.audioBuffer, storageKey);
      if (!uploadResult) {
        this.logger.error('[PracticeAudio] R2 upload failed');
        return null;
      }

      const mediaFile = await this.mediaFileModel.create({
        filename: storageKey.split('/').pop() || 'audio.mp3',
        storage_key: storageKey,
        file_path: storageKey,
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
        url: storageKey,
        duration_seconds: durationSeconds,
      };
    } catch (error) {
      this.logger.error(`[PracticeAudio] Error: ${error}`);
      return null;
    }
  }

  private async uploadToR2(buffer: Buffer, storageKey: string): Promise<{ url: string } | null> {
    try {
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
