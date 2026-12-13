import { AiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DiscoveryClientService } from '@libs/config/src';
import { WritingTask } from '@libs/common/src/utils/writing-grading.util';
import { createHash } from 'crypto';
import sharp from 'sharp';

export interface WritingImage {
  mime_type: 'image/jpeg';
  data: string;
  sha256: string;
  bytes: number;
  width: number;
  height: number;
}

/** Bounded, short-lived asset cache; learner text and credentials never enter it. */
@Injectable()
export class WritingImageService {
  private readonly cache = new Map<string, { expires: number; image: WritingImage }>();
  private readonly pending = new Map<string, Promise<WritingImage>>();
  constructor(private readonly discovery: DiscoveryClientService) {}

  @AiStage('WRITING_IMAGE_PREPARATION', 'MEDIA')
  async load(task: WritingTask): Promise<WritingImage | undefined> {
    if (task.exercise_type !== 'DESCRIBE_PICTURE') return undefined;
    if (task.task_image?.data) return this.optimize(task.task_image);
    if (!task.task_image_id) return undefined; // Legacy description-only exercises remain explicit.
    if (!/^[a-f\d]{24}$/i.test(task.task_image_id)) throw new ServiceUnavailableException('WRITING_IMAGE_INVALID');
    const id = task.task_image_id;
    const cached = this.cache.get(id);
    if (cached && cached.expires > Date.now()) return cached.image;
    if (this.pending.has(id)) return this.pending.get(id)!;
    const request = this.fetch(id);
    this.pending.set(id, request);
    try {
      const image = await request;
      this.cache.delete(id);
      while (this.cache.size >= 64) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(id, { expires: Date.now() + 30 * 60_000, image });
      return image;
    } finally { this.pending.delete(id); }
  }

  private async fetch(id: string) {
    try {
      const source = await this.discovery.callService<{ data: string; mime_type: string }>(
        'media', `/media/files/${encodeURIComponent(id)}/assessment-image`, { timeout: 10_000 },
      );
      return await this.optimize(source);
    } catch { throw new ServiceUnavailableException('Không tải được ảnh để chấm Writing. Bài viết được giữ lại; hãy thử lại.'); }
  }

  async optimize(source: { data: string; mime_type: string }): Promise<WritingImage> {
    if (!source || !['image/jpeg', 'image/png', 'image/webp'].includes(source.mime_type) ||
      typeof source.data !== 'string' || source.data.length > Math.ceil(5 * 1024 * 1024 / 3) * 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(source.data)) throw new ServiceUnavailableException('WRITING_IMAGE_INVALID');
    const buffer = Buffer.from(source.data, 'base64');
    if (!buffer.length || buffer.length > 5 * 1024 * 1024) throw new ServiceUnavailableException('WRITING_IMAGE_TOO_LARGE');
    const { data, info } = await sharp(buffer, { limitInputPixels: 40_000_000, animated: false })
      .rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 78 }).toBuffer({ resolveWithObject: true });
    if (data.length > 1024 * 1024) throw new ServiceUnavailableException('WRITING_IMAGE_TOO_LARGE');
    return { mime_type: 'image/jpeg', data: data.toString('base64'), sha256: createHash('sha256').update(data).digest('hex'),
      bytes: data.length, width: info.width, height: info.height };
  }
}
