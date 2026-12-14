import { Body, Controller, DynamicModule, Inject, Module } from '@nestjs/common';
import { Post } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { ObjectId } from 'mongodb';
import { MEDIA_REFERENCE_PATHS } from './utils/media-reference-paths';
import { CONTENT_MEDIA_FIELDS } from './utils/managed-media.util';

const SOURCE = 'MEDIA_REFERENCE_SOURCE';
const generic = [...CONTENT_MEDIA_FIELDS, 'avatar_url', 'file_url', 'storage_key',
  'media_id', 'audio_media_id', 'image_media_id', 'prompt_media_id', 'reference_media_id', 'prompt_image_id', 'recording_media_id',
  'recording_storage_key', 'selected_option', 'questions.media_url', 'questions.image_url', 'questions.audio_url',
  'recording_refs.storage_key', 'recording_refs.media_id', 'content_html', 'content', 'attachments.url', 'attachments.file_url',
  'attachments.storage_key', 'attachments.media_id'];
const ignored = /^(?:system\.)|(?:logs|audits|outbox_events|receipts)$/;
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Controller('internal/media')
class MediaReferenceController {
  constructor(@InjectConnection() private readonly connection: Connection, @Inject(SOURCE) private readonly source: string) {}
  @Post('references')
  async references(@Body() input: { assets: { storage_key: string; media_id?: string }[] }) {
    if (!Array.isArray(input?.assets) || input.assets.length > 30) return { complete: false, used_keys: [] };
    const assets = input.assets.filter(a => typeof a.storage_key === 'string' && a.storage_key.length < 2048);
    if (assets.length !== input.assets.length) return { complete: false, used_keys: [] };
    const db = this.connection.db;
    if (!db) return { complete: false, used_keys: [] };
    const used = new Set<string>();
    const values: (string | ObjectId)[] = [];
    const publicUrl = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    const gateway = (process.env.API_GATEWAY_URL || '').replace(/\/$/, '');
    for (const a of assets) {
      values.push(a.storage_key, '/' + a.storage_key, '/media/stream/' + a.storage_key, '/api/media/stream/' + a.storage_key);
      if (publicUrl) values.push(publicUrl + '/' + a.storage_key);
      if (gateway) values.push(gateway + '/media/stream/' + a.storage_key);
      if (a.media_id && ObjectId.isValid(a.media_id)) values.push(a.media_id, new ObjectId(a.media_id));
    }
    const regex = assets.length ? assets.map(a => escape(a.storage_key)).join('|') : null;
    if (!regex) return { complete: true, used_keys: [] };
    for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
      if (ignored.test(name)) continue;
      const paths = [...new Set([...generic, ...['snapshot', 'data', 'content_snapshot'].flatMap(prefix => generic.map(p => `${prefix}.${p}`)),
        ...(MEDIA_REFERENCE_PATHS[this.source]?.[name] || [])])];
      const clauses: any[] = paths.map(p => ({ [p]: { $in: values } }));
      for (const p of paths.filter(p => /content|html|metadata|snapshot|selected_option/.test(p))) clauses.push({ [p]: { $regex: regex } });
      // A matching document is enough to retain the batch. This deliberately
      // over-retains mixed/shared batches instead of risking another owner's asset.
      const exists = await db.collection(name).findOne({ isDeleted: { $ne: true }, $or: clauses }, { projection: { _id: 1 } });
      if (exists) { assets.forEach(a => used.add(a.storage_key)); break; }
    }
    return { complete: true, used_keys: [...used] };
  }
}

@Module({})
export class MediaReferenceModule {
  static register(source: string): DynamicModule {
    return { module: MediaReferenceModule, controllers: [MediaReferenceController], providers: [{ provide: SOURCE, useValue: source }] };
  }
}
