/**
 * @file vocabulary-audio.service.ts
 * @description Service xử lý TTS và upload audio cho từ vựng
 * Media Service chịu trách nhiệm tạo audio và upload lên R2
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import {
  generateTTSUS,
  generateTTSUK,
  generateTTSAU,
  buildAudioStorageKey,
  TTSResult,
} from '@libs/common/src/utils/tts.util';
import { createR2Client } from '@libs/common/src';
import {
  GenerateVocabularyAudioDto,
  GenerateVocabularyAudioResultDto,
  BatchGenerateVocabularyAudioDto,
  BatchGenerateVocabularyAudioResultDto,
  VoiceAccent,
} from '@apps/media-service/src/dto/vocabulary-audio.dto';

@Injectable()
export class VocabularyAudioService {
  private readonly logger = new Logger(VocabularyAudioService.name);
  private readonly r2Context = createR2Client(this.configService);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Generate vocabulary audio (US, UK, and AU) and upload to R2
   */
  async generateVocabularyAudio(
    dto: GenerateVocabularyAudioDto,
  ): Promise<GenerateVocabularyAudioResultDto> {
    const { word, accent, cefr_level } = dto;
    const cefrLevel = cefr_level || 'B2';

    const result: GenerateVocabularyAudioResultDto = {
      success: false,
      word,
      accent: accent || VoiceAccent.US,
    };

    try {
      // Generate US audio
      if (!accent || accent === VoiceAccent.US) {
        const usResult = await this.generateAndUploadAudio(word, cefrLevel, 'us');
        if (usResult) {
          result.audio_url_us = usResult.url;
          result.duration_ms_us = usResult.durationMs;
        }
      }

      // Generate UK audio
      if (!accent || accent === VoiceAccent.UK) {
        const ukResult = await this.generateAndUploadAudio(word, cefrLevel, 'uk');
        if (ukResult) {
          result.audio_url_uk = ukResult.url;
          result.duration_ms_uk = ukResult.durationMs;
        }
      }

      // Generate AU audio
      if (accent === VoiceAccent.AU) {
        const auResult = await this.generateAndUploadAudio(word, cefrLevel, 'au');
        if (auResult) {
          result.audio_url_au = auResult.url;
          result.duration_ms_au = auResult.durationMs;
        }
      }

      result.success = !!(result.audio_url_us || result.audio_url_uk || result.audio_url_au);
    } catch (error) {
      this.logger.error(`[VocabularyAudio] Failed to generate audio for "${word}": ${error}`);
      result.error = error instanceof Error ? error.message : 'Audio generation failed';
    }

    return result;
  }

  /**
   * Batch generate vocabulary audio for multiple words
   */
  async batchGenerateVocabularyAudio(
    dto: BatchGenerateVocabularyAudioDto,
  ): Promise<BatchGenerateVocabularyAudioResultDto> {
    const results: GenerateVocabularyAudioResultDto[] = [];
    let successCount = 0;
    let failedCount = 0;

    for (const item of dto.items) {
      const result = await this.generateVocabularyAudio(item);
      results.push(result);

      if (result.success) {
        successCount++;
      } else {
        failedCount++;
      }
    }

    return {
      total: dto.items.length,
      success: successCount,
      failed: failedCount,
      results,
    };
  }

  /**
   * Generate TTS audio and upload to R2
   */
  private async generateAndUploadAudio(
    word: string,
    cefrLevel: string,
    voiceType: string,
  ): Promise<{ url: string; durationMs: number } | null> {
    try {
      // Generate TTS audio (Edge TTS Azure Neural)
      let ttsResult: TTSResult | null = null;
      const lower = (voiceType || '').toLowerCase();
      if (lower === 'us' || lower === 'en-us') {
        ttsResult = await generateTTSUS(word);
      } else if (lower === 'uk' || lower === 'en-uk') {
        ttsResult = await generateTTSUK(word);
      } else if (lower === 'au' || lower === 'en-au') {
        ttsResult = await generateTTSAU(word);
      } else {
        ttsResult = await generateTTSUS(word);
      }

      if (!ttsResult) {
        this.logger.warn(`[VocabularyAudio] TTS generation failed for "${word}" (${voiceType})`);
        return null;
      }

      // Build storage key
      const storageKey = buildAudioStorageKey(word, cefrLevel, voiceType, 'mp3');

      // Upload to R2
      const uploadedUrl = await this.uploadToR2(storageKey, ttsResult.audioBuffer);
      if (!uploadedUrl) {
        return null;
      }

      this.logger.log(`[VocabularyAudio] Successfully generated and uploaded "${word}" (${voiceType})`);
      return {
        url: uploadedUrl,
        durationMs: ttsResult.durationMs,
      };
    } catch (error) {
      this.logger.error(`[VocabularyAudio] Error generating audio for "${word}" (${voiceType}): ${error}`);
      return null;
    }
  }

  /**
   * Upload audio buffer to R2
   */
  private async uploadToR2(storageKey: string, buffer: Buffer): Promise<string | null> {
    const { s3Client, bucketName } = this.r2Context;
    if (!s3Client) {
      this.logger.warn('[VocabularyAudio] R2 client not initialized');
      return null;
    }

    const contentType = storageKey.endsWith('.mp3') ? 'audio/mpeg' : 'audio/wav';

    try {
      await s3Client.send(
        new PutObjectCommand({
          Bucket: bucketName,
          Key: storageKey,
          Body: buffer,
          ContentType: contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );

      this.logger.debug(`[VocabularyAudio] Uploaded to R2: ${storageKey}`);
      return storageKey;
    } catch (error) {
      this.logger.error(`[VocabularyAudio] R2 upload failed: ${error}`);
      return null;
    }
  }

  /**
   * Check if Edge TTS is available
   */
  isTtsAvailable(): boolean {
    return true;
  }
}
