/**
 * @file video-transcoder.service.ts
 * @description Service xử lý nén và phân đoạn video HLS (Adaptive Bitrate 1080p, 720p, 360p)
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import ffmpeg from 'fluent-ffmpeg';
import * as ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

export interface HlsRendition {
  id: string;
  label: string;
  height: number;
  videoBitrate: string;
  audioBitrate: string;
  bandwidth: number;
  crf: number;
}

export interface HlsTranscodeResult {
  masterUrl: string;
  qualities: Record<string, string>;
  totalSegmentsCount: number;
}

export const HLS_RENDITIONS: HlsRendition[] = [
  {
    id: '1080p',
    label: '1080p Full HD',
    height: 1080,
    videoBitrate: '3500k',
    audioBitrate: '128k',
    bandwidth: 3800000,
    crf: 20,
  },
  {
    id: '720p',
    label: '720p HD',
    height: 720,
    videoBitrate: '1800k',
    audioBitrate: '96k',
    bandwidth: 2000000,
    crf: 22,
  },
  {
    id: '360p',
    label: '360p Mobile',
    height: 360,
    videoBitrate: '450k',
    audioBitrate: '64k',
    bandwidth: 550000,
    crf: 26,
  },
];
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
  { id: '720p', label: '720p HD', height: 720, videoBitrate: '1800k', audioBitrate: '128k' },
  { id: '480p', label: '480p SD', height: 480, videoBitrate: '900k', audioBitrate: '96k' },
  { id: '360p', label: '360p Mobile', height: 360, videoBitrate: '450k', audioBitrate: '64k' },
];

@Injectable()
export class VideoTranscoderService implements OnModuleInit {
  private readonly logger = new Logger(VideoTranscoderService.name);

  onModuleInit() {
    try {
      if (ffmpegInstaller && ffmpegInstaller.path) {
        ffmpeg.setFfmpegPath(ffmpegInstaller.path);
        this.logger.log(`[VideoTranscoderService] FFmpeg engine đã khởi tạo: ${ffmpegInstaller.path}`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[VideoTranscoderService] Không thể cấu hình FFmpeg binary: ${msg}`);
    }
  }

  async transcodeToHls(
    inputBuffer: Buffer,
    folder: string,
    s3Client: S3Client,
    bucketName: string,
    publicUrl: string,
    renditions: HlsRendition[] = HLS_RENDITIONS,
  ): Promise<HlsTranscodeResult> {
    const tempDir = os.tmpdir();
    const jobId = `${Date.now()}_${uuidv4().substring(0, 8)}`;
    const tempInputPath = path.join(tempDir, `input_${jobId}.mp4`);
    const tempHlsDir = path.join(tempDir, `hls_${jobId}`);

    await fs.promises.writeFile(tempInputPath, new Uint8Array(inputBuffer));
    await fs.promises.mkdir(tempHlsDir, { recursive: true });

    const activeRenditions: HlsRendition[] = [];

    try {
      await Promise.all(
        renditions.map(async (rendition) => {
          const renditionDir = path.join(tempHlsDir, rendition.id);
          await fs.promises.mkdir(renditionDir, { recursive: true });

          const playlistPath = path.join(renditionDir, 'playlist.m3u8');
          const segmentPattern = path.join(renditionDir, 'seg_%03d.ts');
          const bufSize = `${parseInt(rendition.videoBitrate, 10) * 2}k`;

          try {
            await new Promise<void>((resolve, reject) => {
              ffmpeg(tempInputPath)
                .outputOptions([
                  `-vf scale=-2:${rendition.height}`,
                  '-c:v libx264',
                  `-crf ${rendition.crf}`,
                  `-maxrate ${rendition.videoBitrate}`,
                  `-bufsize ${bufSize}`,
                  '-pix_fmt yuv420p',
                  '-c:a aac',
                  `-b:a ${rendition.audioBitrate}`,
                  '-preset veryfast',
                  '-g 48',
                  '-keyint_min 48',
                  '-sc_threshold 0',
                  '-hls_time 4',
                  '-hls_list_size 0',
                  `-hls_segment_filename ${segmentPattern}`,
                  '-f hls',
                ])
                .output(playlistPath)
                .on('end', () => resolve())
                .on('error', (err: Error) => reject(err))
                .run();
            });

            if (fs.existsSync(playlistPath)) {
              activeRenditions.push(rendition);
              this.logger.log(`[VideoTranscoderService] Transcode thành công rendition ${rendition.id}`);
            }
          } catch (renditionError: unknown) {
            const msg = renditionError instanceof Error ? renditionError.message : String(renditionError);
            this.logger.warn(`[VideoTranscoderService] Lỗi transcode rendition ${rendition.id}: ${msg}`);
          }
        }),
      );

      if (activeRenditions.length === 0) {
        throw new Error('Không thể tạo bất kỳ rendition HLS nào');
      }

      // Sắp xếp thứ tự độ phân giải cao nhất xuống thấp nhất
      activeRenditions.sort((a, b) => b.height - a.height);

      let masterContent = '#EXTM3U\n#EXT-X-VERSION:3\n';
      for (const ren of activeRenditions) {
        const width = Math.round((ren.height * 16) / 9);
        masterContent += `#EXT-X-STREAM-INF:BANDWIDTH=${ren.bandwidth},RESOLUTION=${width}x${ren.height},NAME="${ren.label}"\n`;
        masterContent += `${ren.id}/playlist.m3u8\n`;
      }

      const masterPlaylistPath = path.join(tempHlsDir, 'master.m3u8');
      await fs.promises.writeFile(masterPlaylistPath, masterContent, 'utf8');

      let uploadedSegmentsCount = 0;
      const uploadQueue: Array<{ filePath: string; storageKey: string; contentType: string }> = [];

      uploadQueue.push({
        filePath: masterPlaylistPath,
        storageKey: `${folder}/hls/master.m3u8`,
        contentType: 'application/vnd.apple.mpegurl',
      });

      for (const ren of activeRenditions) {
        const renditionDir = path.join(tempHlsDir, ren.id);
        const files = await fs.promises.readdir(renditionDir);

        for (const f of files) {
          const filePath = path.join(renditionDir, f);
          const isPlaylist = f.endsWith('.m3u8');
          const isSegment = f.endsWith('.ts');

          if (isPlaylist || isSegment) {
            uploadQueue.push({
              filePath,
              storageKey: `${folder}/hls/${ren.id}/${f}`,
              contentType: isPlaylist ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
            });
          }
        }
      }

      const BATCH_SIZE = 16;
      for (let i = 0; i < uploadQueue.length; i += BATCH_SIZE) {
        const batch = uploadQueue.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async (item) => {
            const fileBuffer = await fs.promises.readFile(item.filePath);
            await s3Client.send(
              new PutObjectCommand({
                Bucket: bucketName,
                Key: item.storageKey,
                Body: fileBuffer,
                ContentType: item.contentType,
              }),
            );
            if (item.filePath.endsWith('.ts')) {
              uploadedSegmentsCount++;
            }
          }),
        );
      }

      const qualities: Record<string, string> = {
        auto: `${publicUrl}/${folder}/hls/master.m3u8`,
      };

      for (const ren of activeRenditions) {
        qualities[ren.id] = `${publicUrl}/${folder}/hls/${ren.id}/playlist.m3u8`;
      }

      return {
        masterUrl: `${publicUrl}/${folder}/hls/master.m3u8`,
        qualities,
        totalSegmentsCount: uploadedSegmentsCount,
      };
    } finally {
      await fs.promises.unlink(tempInputPath).catch(() => {});
      await fs.promises.rm(tempHlsDir, { recursive: true, force: true }).catch(() => {});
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
