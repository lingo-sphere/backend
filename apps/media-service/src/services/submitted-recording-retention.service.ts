import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { MediaFile } from '../schemas/media-file.schema';
import { MediaStorageService } from './media-storage.service';
import { DiscoveryClientService } from '@libs/config/src';

@Injectable()
export class SubmittedRecordingRetentionService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(SubmittedRecordingRetentionService.name);
  constructor(@InjectModel(MediaFile.name) private readonly media: Model<any>, private readonly storage: MediaStorageService,
    private readonly discovery: DiscoveryClientService) {}
  async onModuleInit() {
    await this.media.collection.createIndex({ user_id: 1, recording_source: 1, recording_request: 1, recording_turn: 1 },
      { unique: true, partialFilterExpression: { recording_source: { $type: 'string' } } });
    await this.media.collection.createIndex({ recording_expires_at: 1, recording_deleted_at: 1 });
    this.timer = setInterval(() => void this.sweep().catch(() => this.logger.warn('Recording retention worker will retry')), 60000); this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  private origin(row: any) {
    if (row.recording_source === 'PRACTICE') return { service: 'practice', prefix: '/practice/internal/submitted-recordings' };
    if (row.recording_source === 'COURSE') return { service: 'progress-service', prefix: '/progress/internal/submitted-recordings' };
    throw new Error('UNKNOWN_RECORDING_SOURCE');
  }
  private payload(row: any) { return { user_id: row.user_id, exercise_id: row.recording_exercise, source_id: row.recording_request, media_id: String(row._id) }; }
  private async notify(row: any) {
    const origin = this.origin(row);
    const result = await this.discovery.callService<any>(origin.service, `${origin.prefix}/expired`, { method: 'POST', timeout: 20000, body: this.payload(row) });
    if (result?.cleaned) await this.media.collection.updateOne({ _id: row._id, recording_deleted_at: { $exists: true } }, { $set: { recording_refs_cleaned: true } });
  }
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const files = this.media.collection;
      // Interrupted DELETE may have succeeded on R2; retry the same idempotent key.
      await files.updateMany({ recording_delete_started_at: { $lt: new Date(Date.now() - 10 * 60000) }, recording_deleted_at: { $exists: false } },
        { $unset: { recording_delete_token: '', recording_delete_started_at: '' } });
      const pending = await files.find({ recording_deleted_at: { $exists: true }, $or: [{ recording_refs_cleaned: false }, { recording_quota_released: { $ne: true } }] }).limit(20).toArray();
      for (const row of pending) { try { await this.storage.settleDeletedRecording(row); await this.notify(row); } catch { this.logger.warn('Recording reference cleanup will retry'); } }
      const due = await files.find({ user_content_type: 'SPEAKING_RECORDING', recording_source: { $in: ['PRACTICE', 'COURSE'] },
        recording_expires_at: { $lte: new Date() }, recording_deleted_at: { $exists: false },
        $or: [{ recording_checked_at: { $exists: false } }, { recording_checked_at: { $lt: new Date(Date.now() - 86400000) } }] })
        .sort({ recording_checked_at: 1, _id: 1 }).limit(20).toArray();
      for (const row of due) {
        const source = this.origin(row);
        let preview: any;
        try { preview = await this.discovery.callService<any>(source.service, `${source.prefix}/policy`, { method: 'POST', timeout: 10000, body: this.payload(row) }); }
        catch { preview = null; }
        if (preview?.allow_deletion !== true) {
          await files.updateOne({ _id: row._id }, { $set: { recording_checked_at: new Date() } });
          continue;
        }
        const token = randomUUID();
        const locked = await files.updateOne({ _id: row._id, recording_delete_token: { $exists: false }, recording_deleted_at: { $exists: false },
          $or: [{ recording_hold_until: { $exists: false } }, { recording_hold_until: { $lte: new Date() } }] },
          { $set: { recording_delete_token: token, recording_delete_started_at: new Date() } });
        if (!locked.modifiedCount) continue;
        try {
          const origin = this.origin(row);
          const policy = await this.discovery.callService<any>(origin.service, `${origin.prefix}/policy`, { method: 'POST', timeout: 10000, body: this.payload(row) });
          // Fail closed: no deletion on network errors, missing ownership or ambiguous policy.
          if (policy?.allow_deletion === true) { await this.storage.deleteSubmittedRecording(row, token); await this.notify(row); }
        } catch { this.logger.warn('Submitted recording retained; policy or R2 cleanup unavailable'); }
        finally { await files.updateOne({ _id: row._id, recording_delete_token: token }, { $set: { recording_checked_at: new Date() }, $unset: { recording_delete_token: '', recording_delete_started_at: '' } }); }
      }
    } finally { this.running = false; }
  }
}
