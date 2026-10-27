import { ipaMediaKey } from '@libs/common/src/utils/ipa-admin.util';
// Service tạo âm thanh phát âm TTS và tải lên Cloudflare R2 cho nội dung luyện tập.

import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import * as crypto from 'crypto';
import { generateTTS } from '@libs/common/src/utils/audio.util';
import { generateEdgeTTS } from '@libs/common/src/utils/tts.util';
import { speakingTtsHash, speakingTtsKey, speakingTtsText } from '@libs/common/src/utils/speaking-tts.util';
import { validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SpeakingTtsDto } from '../dto/speaking-tts.dto';
import { MediaFile, MediaFileModel, MediaOwnerType, MediaContentType, MediaStatus } from '@apps/media-service/src/schemas/media-file.schema';

@Injectable()
export class PracticeAudioService {
  private readonly pendingDialogue = new Map<string, Promise<object>>();

  async generateSpeakingDialogue(input: SpeakingTtsDto): Promise<any> {
    const dto = validatedInput(SpeakingTtsDto, input);
    const text = speakingTtsText(dto.text);
    if (!text) throw new BadRequestException('Lời thoại AI không được trống');
    const key = speakingTtsKey(text, dto.voice);
    const pending = this.pendingDialogue.get(key);
    if (pending) return pending;
    const promise = this.createDialogueAudio(text, dto.voice, key);
    this.pendingDialogue.set(key, promise);
    try { return await promise; } finally { this.pendingDialogue.delete(key); }
  }

  private async createDialogueAudio(text: string, voice: string, key: string) {
    const hash = speakingTtsHash(text, voice);
    const response = (media: MediaFile & { _id: unknown }, cached: boolean) => ({ media_id: String(media._id), storage_key: media.storage_key, tts_text_hash: hash, voice, duration_seconds: media.duration_seconds, cached });
    const existing = await this.mediaFileModel.collection.findOne({ storage_key: key });
    if (existing) {
      if (existing.isDeleted || existing.is_active === false || existing.is_marked_for_deletion || existing.status !== MediaStatus.CONFIRMED || existing.tts_text_hash !== hash || existing.tts_voice !== voice) throw new ServiceUnavailableException('Audio TTS cũ không khả dụng; hãy kiểm tra kho media');
      try {
        await this.s3Client.send(new HeadObjectCommand({ Bucket: this.r2BucketName, Key: key }), { abortSignal: AbortSignal.timeout(10000) });
        return response(existing as any, true);
      } catch (error: any) {
        if (error?.$metadata?.httpStatusCode !== 404 && error?.name !== 'NotFound' && error?.name !== 'NoSuchKey') throw new ServiceUnavailableException('Không kiểm tra được audio trên R2. Hãy thử lại.');
        // Restore a missing object using the same text/voice; do not return a dangling cached reference.
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        generateEdgeTTS(text, voice),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('TTS timeout')), 45000); }),
      ]);
      if (!result?.audioBuffer?.length || !Number.isFinite(result.durationMs) || result.durationMs <= 0) throw new Error('TTS không trả audio hợp lệ');
      if (!await this.uploadToR2(result.audioBuffer, key)) throw new Error('Upload R2 thất bại');
      // No full URL is written to media_files or returned to the editor.
      let media;
      try {
        media = await this.mediaFileModel.create({ filename: `${hash}.mp3`, storage_key: key, file_path: key, mime_type: 'audio/mpeg', file_size_bytes: result.audioBuffer.length, duration_seconds: result.durationMs / 1000, media_owner_type: MediaOwnerType.SYSTEM, content_type: MediaContentType.AUDIO, status: MediaStatus.CONFIRMED, source: 'SPEAKING_DIALOGUE_TTS', tts_text_hash: hash, tts_voice: voice, alt_text_en: text.slice(0, 200) });
      } catch (error: any) {
        // Another media-service instance may have generated the identical immutable asset.
        if (error?.code !== 11000) throw error;
        media = await this.mediaFileModel.findOne({ storage_key: key, status: MediaStatus.CONFIRMED, tts_text_hash: hash, tts_voice: voice, is_active: true, is_marked_for_deletion: false });
        if (!media) throw error;
      }
      return response(media, false);
    } catch (error: any) {
      this.logger.warn(`Speaking dialogue TTS failed: ${error?.message || error}`);
      throw new ServiceUnavailableException('Chưa tạo/lưu được audio TTS. Dữ liệu bài chưa thay đổi; hãy thử lại.');
    } finally { if (timer) clearTimeout(timer); }
  }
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

  async generateAndUploadAudio(
    text: string,
    category: 'listening' | 'speaking' = 'listening',
  ): Promise<{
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
      const storageKey = `practice/${category}/audio/${textHash}.mp3`;

      // 1. CACHE-ASIDE LOOKUP: Kiểm tra xem đã có audio cho nội dung này chưa
      const existingMedia = await this.mediaFileModel.findOne({
        status: MediaStatus.CONFIRMED, isDeleted: { $ne: true }, is_active: { $ne: false }, is_marked_for_deletion: { $ne: true },
        $or: [
          { storage_key: storageKey },
          { file_path: storageKey },
          { storage_key: `practice/speaking/audio/${textHash}.mp3` },
          { storage_key: `practice/listening/audio/${textHash}.mp3` },
        ],
      }).exec();

      if (existingMedia) {
        this.logger.log(`[PracticeAudio] Cache Hit for text hash ${textHash} -> ${existingMedia.storage_key}`);
        return {
          media_id: existingMedia._id.toString(),
          storage_key: ipaMediaKey(existingMedia.storage_key || existingMedia.file_path),
          url: ipaMediaKey(existingMedia.storage_key || existingMedia.file_path),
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
        url: storageKey,
        duration_seconds: durationSeconds,
        cached: false,
      };
    } catch (error: any) {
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
    } catch (error: any) {
      this.logger.error(`[PracticeAudio] R2 upload error: ${error}`);
      return null;
    }
  }
}
