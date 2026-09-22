/**
 * @file audio.util.ts
 * @description Audio utility - TTS generation và R2 upload cho practice content
 *
 * ENGLISH:
 *   Shared utility for generating TTS audio and uploading to R2.
 *   Used by media-service and other services that need audio generation.
 *
 * VIETNAMESE:
 *   Utility dùng chung để tạo audio TTS và upload lên R2.
 *   Được sử dụng bởi media-service và các service khác cần tạo audio.
 */

import { Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { tmpdir } from 'os';
import { join } from 'path';
import { writeFile, readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { PutObjectCommand } from '@aws-sdk/client-s3';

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
// TTS CONFIGURATION
// ============================================================================

const TTS_MODEL_PATH = process.env.TTS_MODEL_PATH ||
  join(process.cwd(), 'libs', 'common', 'assets', 'tts-models', 'en_us', 'hfc_female', 'en_US-hfc_female-medium.onnx');

const PIPER_COMMAND = process.env.PIPER_COMMAND || 'piper';

/**
 * Get piper executable path
 */
function getPiperCommand(): string {
  const envPath = process.env.PIPER_PATH;

  if (envPath && !envPath.endsWith('.exe') && !envPath.endsWith('.cmd')) {
    const withExe = join(envPath, 'piper.exe');
    if (existsSync(withExe)) return withExe;

    const withCmd = join(envPath, 'piper.cmd');
    if (existsSync(withCmd)) return withCmd;
  }

  return envPath || PIPER_COMMAND;
}

/**
 * Get TTS model path
 */
export function getTtsModelPath(): string {
  return TTS_MODEL_PATH;
}

// ============================================================================
// TTS GENERATION
// ============================================================================

/**
 * Generate audio từ text sử dụng Piper TTS
 */
export async function generateTTS(text: string, modelPath?: string): Promise<AudioResult | null> {
  const logger = new Logger('AudioUtil');
  const model = modelPath || TTS_MODEL_PATH;

  logger.debug(`[TTS] Generating audio for: "${text.substring(0, 50)}..."`);
  logger.debug(`[TTS] Using model: ${model}`);

  const tempWavPath = join(tmpdir(), `tts_${Date.now()}.wav`);
  const tempMp3Path = join(tmpdir(), `tts_${Date.now()}.mp3`);

  try {
    // Generate WAV using Piper
    await runPiper(text, model, tempWavPath, logger);

    // Convert WAV to MP3
    await convertToMp3(tempWavPath, tempMp3Path, logger);

    // Read MP3 file
    const mp3Buffer = await readFile(tempMp3Path);
    const durationMs = Math.round(mp3Buffer.length / 16000 * 1000);

    logger.debug(`[TTS] Generated ${mp3Buffer.length} bytes, ~${durationMs}ms`);

    return {
      audioBuffer: mp3Buffer,
      durationMs,
      format: 'mp3',
    };
  } catch (error) {
    logger.error(`[TTS] Generation failed: ${error}`);
    return null;
  } finally {
    // Cleanup
    try { await unlink(tempWavPath); } catch { }
    try { await unlink(tempMp3Path); } catch { }
  }
}

/**
 * Run Piper TTS
 */
async function runPiper(
  text: string,
  modelPath: string,
  outputPath: string,
  logger: Logger,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const piperCmd = getPiperCommand();
    const piperProcess = spawn(piperCmd, [
      '--model', modelPath,
      '--output_file', outputPath,
    ], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stderr = '';

    piperProcess.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    piperProcess.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        logger.error(`[Piper] Exited with code ${code}: ${stderr}`);
        reject(new Error(`Piper exited with code ${code}`));
      }
    });

    piperProcess.on('error', (err) => {
      logger.error(`[Piper] Failed to start: ${err.message}`);
      reject(err);
    });

    piperProcess.stdin?.write(text);
    piperProcess.stdin?.end();
  });
}

/**
 * Convert WAV to MP3 using FFmpeg
 */
async function convertToMp3(
  inputPath: string,
  outputPath: string,
  logger: Logger,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpegProcess = spawn('ffmpeg', [
      '-y',
      '-i', inputPath,
      '-codec:a', 'libmp3lame',
      '-q:a', '2',
      '-ar', '44100',
      '-ac', '2',
      outputPath,
    ], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        logger.error(`[FFmpeg] Exited with code ${code}`);
        reject(new Error(`FFmpeg exited with code ${code}`));
      }
    });

    ffmpegProcess.on('error', (err) => {
      logger.error(`[FFmpeg] Failed: ${err.message}`);
      reject(err);
    });
  });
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
