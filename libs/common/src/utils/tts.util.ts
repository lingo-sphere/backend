/**
 * @file tts.util.ts
 * @description Text-to-Speech utility - Piper TTS local với FFmpeg conversion
 */

import { Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { writeFile, readFile, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve } from 'path';

export interface TTSResult {
  audioBuffer: Buffer;
  durationMs: number;
  format: string;
}

/**
 * Get piper executable path from env or use system PATH
 */
function getPiperCommand(): string {
  const envPath = process.env.PIPER_COMMAND || process.env.PIPER_PATH || 'piper';

  // If envPath points to a directory, find piper.exe in it
  if (envPath && !envPath.endsWith('.exe') && !envPath.endsWith('.cmd')) {
    // Try adding .exe
    const withExe = join(envPath, 'piper.exe');
    if (existsSync(withExe)) {
      return withExe;
    }
    // Try with .cmd (for Windows Python scripts)
    const withCmd = join(envPath, 'piper.cmd');
    if (existsSync(withCmd)) {
      return withCmd;
    }
    // Try just piper in that directory
    const justPiper = join(envPath, 'piper');
    if (existsSync(justPiper)) {
      return justPiper;
    }
  }

  return envPath;
}

/**
 * Generate audio sử dụng Piper TTS local và convert sang MP3 bằng FFmpeg
 */
export async function generateTTS(
  text: string,
  modelPath: string,
): Promise<TTSResult | null> {
  const logger = new Logger('TTS');

  logger.debug(`[TTS] Generating audio for: "${text}"`);
  logger.debug(`[TTS] Using model: ${modelPath}`);
  logger.debug(`[TTS] Using piper command: ${getPiperCommand()}`);

  // Generate WAV from Piper
  const wavBuffer = await generateWavFromPiper(text, modelPath, logger);
  if (!wavBuffer) {
    return null;
  }

  // Convert WAV to MP3 using FFmpeg
  const mp3Buffer = await convertWavToMp3(wavBuffer, logger);
  if (!mp3Buffer) {
    return null;
  }

  const durationMs = Math.round(wavBuffer.length / 44100 * 1000);
  logger.debug(`[TTS] Generated ${mp3Buffer.length} bytes, ~${durationMs}ms`);

  return {
    audioBuffer: mp3Buffer,
    durationMs,
    format: 'mp3',
  };
}

/**
 * Generate WAV audio từ Piper TTS
 */
async function generateWavFromPiper(
  text: string,
  modelPath: string,
  logger: Logger,
): Promise<Buffer | null> {
  return new Promise((resolve) => {
    const piperCmd = getPiperCommand();

    // Try to find piper in common locations if not in PATH
    let finalPiperCmd = piperCmd;

    // If just 'piper', try to find it in common locations
    if (piperCmd === 'piper') {
      const possiblePaths = [
        join(process.cwd(), 'node_modules', '.bin', 'piper'),
        join(process.cwd(), 'bin', 'piper.exe'),
        join(process.cwd(), 'piper.exe'),
        'D:\\ffmpeg\\piper.exe',
        join(dirname(modelPath), '..', '..', 'piper.exe'),
      ];

      for (const p of possiblePaths) {
        if (existsSync(p)) {
          finalPiperCmd = p;
          break;
        }
      }
    }

    logger.debug(`[TTS] Final piper path: ${finalPiperCmd}`);

    const piperProcess = spawn(finalPiperCmd, [
      '--model', modelPath,
      '--output_file', '-',
    ], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Collect chunks
    const chunks: Buffer[] = [];
    let stderr = '';

    piperProcess.stdout?.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });

    piperProcess.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    piperProcess.on('close', (code) => {
      if (code === 0 && chunks.length > 0) {
        const result = Buffer.concat(chunks.map((chunk) => Uint8Array.from(chunk)));
        logger.debug(`[TTS] WAV generated: ${result.length} bytes`);
        resolve(result);
      } else {
        logger.error(`[TTS] Piper exited with code ${code}: ${stderr}`);
        resolve(null);
      }
    });

    piperProcess.on('error', (err) => {
      logger.error(`[TTS] Failed to start piper: ${err.message}`);
      logger.error(`[TTS] Piper command used: ${finalPiperCmd}`);
      logger.error('[TTS] Solutions:');
      logger.error('[TTS] 1. pip install piper-tts');
      logger.error('[TTS] 2. Download piper.exe from https://github.com/rhasspy/piper/releases');
      logger.error('[TTS] 3. Set PIPER_PATH in .env to full path of piper.exe');
      resolve(null);
    });

    piperProcess.stdin?.write(text);
    piperProcess.stdin?.end();
  });
}

/**
 * Convert WAV buffer to MP3 using FFmpeg
 */
async function convertWavToMp3(
  wavBuffer: Buffer,
  logger: Logger,
): Promise<Buffer | null> {
  const tempWavPath = join(tmpdir(), `tts_${Date.now()}.wav`);
  const tempMp3Path = join(tmpdir(), `tts_${Date.now()}.mp3`);

  try {
    // Write WAV to temp file
    await writeFile(
      tempWavPath,
      new Uint8Array(wavBuffer),
    );

    // Convert to MP3 using FFmpeg
    const converted = await runFfmpeg(tempWavPath, tempMp3Path, logger);

    if (!converted) {
      return null;
    }

    // Read MP3 file
    const mp3Buffer = await readFile(tempMp3Path);

    // Cleanup temp files
    await unlink(tempWavPath).catch(() => { });
    await unlink(tempMp3Path).catch(() => { });

    return mp3Buffer;
  } catch (error) {
    logger.error(`[TTS] FFmpeg conversion failed: ${error}`);
    await unlink(tempWavPath).catch(() => { });
    await unlink(tempMp3Path).catch(() => { });
    return null;
  }
}

/**
 * Run FFmpeg to convert audio
 */
function runFfmpeg(inputPath: string, outputPath: string, logger: Logger): Promise<boolean> {
  return new Promise((resolve) => {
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

    let stderr = '';

    ffmpegProcess.stderr?.on('data', (data: Buffer) => {
      stderr += data.toString();
    });

    ffmpegProcess.on('close', (code) => {
      if (code === 0) {
        logger.debug('[TTS] FFmpeg converted successfully');
        resolve(true);
      } else {
        logger.error(`[TTS] FFmpeg exited with code ${code}: ${stderr}`);
        resolve(false);
      }
    });

    ffmpegProcess.on('error', (err) => {
      logger.error(`[TTS] FFmpeg error: ${err.message}`);
      resolve(false);
    });
  });
}

/**
 * Generate TTS cho US voice
 */
export async function generateTTSUS(
  text: string,
  modelsPath: string,
): Promise<TTSResult | null> {
  const modelPath = join(modelsPath, 'en_us', 'hfc_female', 'en_US-hfc_female-medium.onnx');
  return generateTTS(text, modelPath);
}

/**
 * Generate TTS cho UK voice
 */
export async function generateTTSUK(
  text: string,
  modelsPath: string,
): Promise<TTSResult | null> {
  const modelPath = join(modelsPath, 'en_uk', 'alan', 'en_GB-alan-medium.onnx');
  return generateTTS(text, modelPath);
}

export function buildAudioStorageKey(
  word: string,
  cefrLevel: string,
  voiceType: 'us' | 'uk',
  format: string = 'mp3',
): string {
  const slug = word.toLowerCase().replace(/\s+/g, '-');
  const firstChar = word[0].toLowerCase();
  return `audio/vocabulary/${voiceType}/${cefrLevel.toLowerCase()}/${firstChar}/${slug}.${format}`;
}
