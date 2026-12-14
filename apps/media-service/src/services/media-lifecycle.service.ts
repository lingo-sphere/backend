import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ObjectId } from 'mongodb';
import { InjectModel } from '@nestjs/mongoose';
import { MediaFile, MediaFileModel } from '../schemas/media-file.schema';
import { MediaStorageService } from './media-storage.service';
import { DiscoveryClientService } from '@libs/config/src';
import { RabbitMQService } from '@libs/common/src/rabbitmq/rabbitmq.service';

export const MEDIA_LIFECYCLE_QUEUE = 'media.lifecycle';
@Injectable()
export class MediaLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaLifecycleService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(@InjectModel(MediaFile.name) private readonly files: MediaFileModel, private readonly storage: MediaStorageService,
    private readonly discovery: DiscoveryClientService, private readonly rabbit: RabbitMQService) {}
  async onModuleInit() {
    await this.rabbit.consume<any>(MEDIA_LIFECYCLE_QUEUE, async message => {
      if (message.event !== 'MEDIA_RELEASE' || !['COURSE', 'VOCABULARY', 'EXAM', 'PRACTICE'].includes(message.source_service) || !Array.isArray(message.file_keys)) return;
      const keys = [...new Set(message.file_keys.filter((k: unknown) => typeof k === 'string' &&
        /^(courses|vocabulary|audio|ipa|practice|exam-audio|exam-question-audio|exam-question-image|toeic_2025)\//.test(k) && !k.split('/').includes('..')))];
      if (!keys.length) return;
      await this.files.collection.updateMany({ storage_key: { $in: keys }, media_owner_type: 'SYSTEM',
        user_content_type: { $ne: 'SPEAKING_RECORDING' } }, { $set: { cleanup_requested_at: new Date(), cleanup_source: message.source_service },
        ...(message.content_id ? { $pull: { content_ids: String(message.content_id) } } : {}) } as any);
    });
    this.timer = setInterval(() => void this.sweep().catch(() => this.logger.warn('Media cleanup will retry')), 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  async deleteFile(id: string, userId?: string, role?: string) {
    if (!ObjectId.isValid(id)) throw new BadRequestException('Mã media không hợp lệ');
    const row = await this.files.findById(id).lean();
    if (!row) throw new NotFoundException('Không tìm thấy media');
    if (role !== 'ADMIN' && (!userId || row.user_id !== userId)) throw new ForbiddenException('Media không thuộc tài khoản hiện tại');
    if (row.recording_source) throw new ForbiddenException('Bản thu đã nộp được quản lý cùng bài làm');
    if (row.reference_hold_until && new Date(row.reference_hold_until).getTime() > Date.now()) throw new ConflictException('Media vừa được gắn với nội dung đang lưu');
    const token = randomUUID();
    const lease = await this.files.collection.updateOne({ _id: row._id,
      $or: [{ is_marked_for_deletion: { $ne: true } }, { deletion_lease_until: { $lt: new Date() } }],
      ...((row as any).updated_at ? { updated_at: (row as any).updated_at } : {}) }, { $set: {
        is_marked_for_deletion: true, deletion_lease_token: token, deletion_lease_until: new Date(Date.now() + 120000),
        cleanup_requested_at: new Date(), cleanup_source: 'MEDIA',
      } });
    if (!lease.matchedCount) throw new ConflictException('Media đang thay đổi; hãy thử lại');
    try {
      const used = await this.files.db.collection('media_collection_files').findOne({ media_id: row._id, isDeleted: { $ne: true } });
      if (used) throw new ConflictException('Media đang được dùng trong bộ sưu tập');
      const responses = await Promise.all(['course', 'exam', 'practice', 'vocabulary', 'progress', 'user', 'community', 'ai'].map(service =>
        this.discovery.callService<{ complete: boolean; used_keys: string[] }>(service, '/internal/media/references', {
          method: 'POST', timeout: 20000, body: { assets: [{ storage_key: row.storage_key, media_id: String(row._id) }] },
        }).catch(() => null)));
      if (!responses.every(r => r?.complete === true && Array.isArray(r.used_keys))) throw new ConflictException('Chưa xác minh được đầy đủ tham chiếu; media được giữ để thử lại');
      if (responses.some(r => r.used_keys.includes(row.storage_key))) throw new ConflictException('Media vẫn đang được sử dụng trong nội dung');
      return await this.storage.deleteFile(id, userId, role, true);
    } finally { await this.files.collection.updateOne({ _id: row._id, deletion_lease_token: token }, {
      $set: { is_marked_for_deletion: false }, $unset: { deletion_lease_token: '', deletion_lease_until: '' },
    }); }
  }
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.files.collection.find({ cleanup_requested_at: { $exists: true },
        cleanup_source: { $in: ['COURSE', 'VOCABULARY', 'EXAM', 'PRACTICE', 'MEDIA'] }, isDeleted: { $ne: true },
        $or: [{ cleanup_checked_at: { $exists: false } }, { cleanup_checked_at: { $lt: new Date(Date.now() - 3600000) } }] })
        .sort({ cleanup_checked_at: 1 }).limit(5).toArray();
      for (const row of rows) {
        await this.files.collection.updateOne({ _id: row._id }, { $set: { cleanup_checked_at: new Date() } });
        if (['DELETING', 'DELETED'].includes(row.upload_state) && row.cleanup_verified_at) {
          try { await this.storage.deleteFile(String(row._id), undefined, 'ADMIN', true); }
          catch { this.logger.warn('Interrupted media deletion will retry'); }
          continue;
        }
        try { await this.deleteFile(String(row._id), undefined, 'ADMIN'); }
        catch { this.logger.debug('Media retained until every reference is released'); }
      }
    } finally { this.running = false; }
  }
}
