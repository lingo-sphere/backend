/**
 * @file video-transcoder.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ video-transcoder
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import ffmpeg from 'fluent-ffmpeg';
import * as ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';

export interface TranscodeProfile {
  id: string;
  label: string;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
}

export interface TranscodeResult {
  quality: string;
  buffer: Buffer;
  sizeBytes: number;
}

export const DEFAULT_TRANSCODE_PROFILES: TranscodeProfile[] = [
  { id: '720p', label: '720p HD', height: 720, videoBitrate: '1200k', audioBitrate: '128k' },
  { id: '480p', label: '480p SD', height: 480, videoBitrate: '600k', audioBitrate: '96k' },
  { id: '360p', label: '360p Mobile', height: 360, videoBitrate: '350k', audioBitrate: '64k' },
];

@Injectable()
export class VideoTranscoderService implements OnModuleInit {
  private readonly logger = new Logger(VideoTranscoderService.name);

  onModuleInit() {
    try {
      if (ffmpegInstaller && ffmpegInstaller.path) {
        ffmpeg.setFfmpegPath(ffmpegInstaller.path);
        this.logger.log(`[VideoTranscoderService] FFmpeg engine đã được khởi tạo: ${ffmpegInstaller.path}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[VideoTranscoderService] Không thể cấu hình FFmpeg binary: ${msg}`);
    }
  }

  async transcodeRendition(
    inputPath: string,
    profile: TranscodeProfile,
  ): Promise<TranscodeResult | null> {
    const tempDir = os.tmpdir();
    const tempOutputPath = path.join(tempDir, `out_${profile.id}_${Date.now()}_${uuidv4().substring(0, 8)}.mp4`);

    try {
      await new Promise<void>((resolve, reject) => {
        ffmpeg(inputPath)
          .outputOptions([
            `-vf scale=-2:${profile.height}`,
            `-b:v ${profile.videoBitrate}`,
            '-c:a aac',
            `-b:a ${profile.audioBitrate}`,
            '-preset ultrafast',
            '-movflags +faststart',
          ])
          .output(tempOutputPath)
          .on('end', () => resolve())
          .on('error', (err: Error) => reject(err))
          .run();
      });

      if (fs.existsSync(tempOutputPath)) {
        const buffer = await fs.promises.readFile(tempOutputPath);
        const sizeBytes = buffer.length;
        await fs.promises.unlink(tempOutputPath).catch(() => {});
        return {
          quality: profile.id,
          buffer,
          sizeBytes,
        };
      }
      return null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[VideoTranscoderService] Lỗi khi nén profile ${profile.id}: ${msg}`);
      await fs.promises.unlink(tempOutputPath).catch(() => {});
      return null;
    }
  }

  async transcodeAllProfiles(
    inputBuffer: Buffer,
    profiles: TranscodeProfile[] = DEFAULT_TRANSCODE_PROFILES,
  ): Promise<TranscodeResult[]> {
    const tempDir = os.tmpdir();
    const tempInputPath = path.join(tempDir, `input_${Date.now()}_${uuidv4().substring(0, 8)}.mp4`);
    const results: TranscodeResult[] = [];

    try {
      await fs.promises.writeFile(tempInputPath, new Uint8Array(inputBuffer));

      for (const profile of profiles) {
        const res = await this.transcodeRendition(tempInputPath, profile);
        if (res) {
          results.push(res);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`[VideoTranscoderService] Lỗi pipeline transcode: ${msg}`);
    } finally {
      await fs.promises.unlink(tempInputPath).catch(() => {});
    }

    return results;
  }
}
