/**
 * @file audio.util.ts
 * @description Audio utility - TTS generation (Edge TTS Azure Neural) và R2 upload cho practice content
 */

import { Logger } from '@nestjs/common';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { generateEdgeTTS, TTS_VOICES } from './tts.util';

export interface AudioResult {
  audioBuffer: Buffer;
  durationMs: number;
  format: string;
}

export interface R2UploadResult {
  storageKey: string;
  url: string;
  fileSize: number;
}

// ============================================================================
// TTS GENERATION (Edge TTS Azure Neural)
// ============================================================================

import axios from 'axios';

export async function generateGoogleTTS(text: string): Promise<AudioResult | null> {
  const logger = new Logger('AudioUtil');
  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=en&client=tw-ob`;
    const res = await axios.get(url, {
      responseType: 'arraybuffer',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
      timeout: 10000,
    });
    const audioBuffer = Buffer.from(res.data);
    const durationMs = Math.round((audioBuffer.length / 4000) * 1000);
    return {
      audioBuffer,
      durationMs,
      format: 'mp3',
    };
  } catch (err: any) {
    logger.error(`[GoogleTTS] Generation error: ${err.message || err}`);
    return null;
  }
}

/**
 * Generate audio từ text sử dụng Microsoft Edge TTS chất lượng cao (fallback Google TTS)
 */
export async function generateTTS(text: string, voice?: string): Promise<AudioResult | null> {
  const logger = new Logger('AudioUtil');
  logger.debug(`[TTS] Generating audio for: "${text.substring(0, 50)}..."`);

  try {
    const result = await generateEdgeTTS(text, voice || TTS_VOICES.US);
    if (result && result.audioBuffer && result.audioBuffer.length > 0) {
      return {
        audioBuffer: result.audioBuffer,
        durationMs: result.durationMs,
        format: result.format,
      };
    }
  } catch (edgeErr: any) {
    logger.warn(`[TTS] Edge TTS failed (${edgeErr.message}), falling back to Google TTS...`);
  }

  // Fallback to Google TTS
  return generateGoogleTTS(text);
}

// ============================================================================
// STORAGE KEY BUILDER
// ============================================================================

/**
 * Build storage key cho practice listening audio
 */
export function buildPracticeAudioStorageKey(filename: string): string {
  const timestamp = Date.now();
  const ext = filename.endsWith('.mp3') ? '.mp3' : '.mp3';
  return `practice/listening/audio/${timestamp}${ext}`;
}

/**
 * Build storage key cho practice listening image
 */
export function buildPracticeImageStorageKey(filename: string): string {
  const timestamp = Date.now();
  const ext = filename.includes('.') ? filename.substring(filename.lastIndexOf('.')) : '.jpg';
  const baseName = filename.includes('.')
    ? filename.substring(0, filename.lastIndexOf('.'))
    : filename;
  return `practice/listening/image/${timestamp}-${baseName}${ext}`;
}

/**
 * Build storage key generic
 */
export function buildStorageKey(category: string, subcategory: string, filename: string): string {
  const timestamp = Date.now();
  return `${category}/${subcategory}/${timestamp}-${filename}`;
}

// ============================================================================
// R2 UPLOAD
// ============================================================================

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
}

/**
 * Upload buffer to R2
 */
export async function uploadToR2(
  buffer: Buffer,
  storageKey: string,
  contentType: string,
  r2Config: R2Config,
): Promise<R2UploadResult | null> {
  const logger = new Logger('AudioUtil');

  try {
    const { S3Client } = await import('@aws-sdk/client-s3');

    const client = new S3Client({
      region: 'auto',
      endpoint: `https://${r2Config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: r2Config.accessKeyId,
        secretAccessKey: r2Config.secretAccessKey,
      },
    });

    await client.send(new PutObjectCommand({
      Bucket: r2Config.bucketName,
      Key: storageKey,
      Body: buffer,
      ContentType: contentType,
    }));

    const url = `${r2Config.publicUrl}/${storageKey}`;

    logger.debug(`[R2] Uploaded: ${storageKey}`);

    return {
      storageKey,
      url,
      fileSize: buffer.length,
    };
  } catch (error) {
    logger.error(`[R2] Upload failed: ${error}`);
    return null;
  }
}
