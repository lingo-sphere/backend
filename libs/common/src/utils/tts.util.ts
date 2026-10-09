/**
 * @file tts.util.ts
 * @description Text-to-Speech utility - Sử dụng Microsoft Edge TTS chất lượng cao (Azure Neural Voice)
 */

import { Logger } from '@nestjs/common';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export interface TTSResult {
  audioBuffer: Buffer;
  durationMs: number;
  format: string;
}

export const TTS_VOICES = {
  US: 'en-US-JennyNeural',
  UK: 'en-GB-SoniaNeural',
  AU: 'en-AU-NatashaNeural',
} as const;

/**
 * Generate audio sử dụng Microsoft Edge TTS (Azure Neural Voice)
 * Âm thanh trong trẻo 24kHz 48kbps MP3 chuẩn phòng thu, không có tạp âm hay rè
 */
export async function generateEdgeTTS(
  text: string,
  voice: string = TTS_VOICES.US,
): Promise<TTSResult | null> {
  const logger = new Logger('EdgeTTS');
  logger.debug(`[EdgeTTS] Generating audio for: "${text}" with voice: ${voice}`);

  return new Promise(async (resolve) => {
    try {
      const tts = new MsEdgeTTS();
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

      const { audioStream } = tts.toStream(text);
      const chunks: Buffer[] = [];

      audioStream.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });

      audioStream.on('end', () => {
        const audioBuffer = Buffer.concat(chunks.map((c) => Uint8Array.from(c)));
        // 48kbps = 6,000 bytes/giây
        const durationMs = Math.round((audioBuffer.length / 6000) * 1000);
        logger.debug(`[EdgeTTS] Generated ${audioBuffer.length} bytes, ~${durationMs}ms`);

        resolve({
          audioBuffer,
          durationMs,
          format: 'mp3',
        });
      });

      audioStream.on('error', (err: any) => {
        logger.error(`[EdgeTTS] Stream error: ${err.message || err}`);
        resolve(null);
      });
    } catch (error: any) {
      logger.error(`[EdgeTTS] Failed to generate TTS: ${error.message || error}`);
      resolve(null);
    }
  });
}

/**
 * Generate TTS cho giọng US (American English - Jenny Neural)
 */
export async function generateTTSUS(text: string): Promise<TTSResult | null> {
  return generateEdgeTTS(text, TTS_VOICES.US);
}

/**
 * Generate TTS cho giọng UK (British English - Sonia Neural)
 */
export async function generateTTSUK(text: string): Promise<TTSResult | null> {
  return generateEdgeTTS(text, TTS_VOICES.UK);
}

/**
 * Generate TTS cho giọng AU (Australian English - Natasha Neural)
 */
export async function generateTTSAU(text: string): Promise<TTSResult | null> {
  return generateEdgeTTS(text, TTS_VOICES.AU);
}

/**
 * Generate TTS chung (mặc định US nếu không chỉ định)
 */
export async function generateTTS(
  text: string,
  voice: string = TTS_VOICES.US,
): Promise<TTSResult | null> {
  return generateEdgeTTS(text, voice);
}

/**
 * Chuẩn hóa accent code sang chuẩn IETF (en-US, en-UK, en-AU)
 */
export function normalizeAccentTag(accentOrVoice: string): string {
  const lower = (accentOrVoice || '').toLowerCase().replace('_', '-');
  if (lower === 'us' || lower === 'en-us') return 'en-US';
  if (lower === 'uk' || lower === 'en-uk' || lower === 'en-gb') return 'en-UK';
  if (lower === 'au' || lower === 'en-au') return 'en-AU';
  return accentOrVoice;
}

/**
 * Cấu trúc key R2 chuẩn hóa:
 * vocabulary/audio/en-US/B1/a/aasvogel.mp3
 * vocabulary/audio/en-UK/B1/a/aasvogel.mp3
 * vocabulary/audio/en-AU/B1/a/aasvogel.mp3 (trong tương lai)
 */
export function buildAudioStorageKey(
  word: string,
  cefrLevel: string,
  voiceType: string,
  format: string = 'mp3',
): string {
  const slug = word.toLowerCase().replace(/\s+/g, '-');
  const firstChar = word[0].toLowerCase();
  const accentTag = normalizeAccentTag(voiceType);
  return `vocabulary/audio/${accentTag}/${cefrLevel.toUpperCase()}/${firstChar}/${slug}.${format}`;
}

