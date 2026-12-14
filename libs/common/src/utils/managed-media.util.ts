import { ServiceUnavailableException } from '@nestjs/common';
import { isExternalStorageUrl, normalizeToRelativePath } from './file-path.util';

export interface ManagedMediaReference { media_id: string; storage_key: string; file_url: string; mime_type: string }
export async function storeSystemMedia(discovery: any, input: { folder: string; filename: string; mime_type: string;
  data: string; source_service: string; content_id?: string; duration_seconds?: number }): Promise<ManagedMediaReference> {
  const result = await discovery.callService('media', '/media/internal/assets/store', {
    method: 'POST', body: input, timeout: 60000, throwOnHttpError: true,
  });
  if (!result?.media_id || !result.storage_key || result.storage_key.includes('://'))
    throw new ServiceUnavailableException('Chưa lưu được file qua media-service');
  return result;
}

export const CONTENT_MEDIA_FIELDS = ['thumbnail_url', 'document_url', 'video_url', 'theory_file_url', 'media_url', 'image_url',
  'audio_url', 'test_audio_url', 'challenge_audio_url', 'speaking_file_url', 'writing_file_url', 'final_test_audio_url',
  'final_test_speaking_file_url', 'final_test_writing_file_url', 'media_id', 'audio_media_id', 'image_media_id',
  'prompt_media_id', 'reference_media_id', 'prompt_image_id'];
const contentMediaFields = new Set(CONTENT_MEDIA_FIELDS);
for (const field of ['audio_url_us', 'audio_url_uk', 'audio_url_au', 'example_audio_url', 'example_audio_url_us', 'example_audio_url_uk', 'audio_a', 'audio_b', 'audio_segment_url', 'audio_segment_media_id', 'prompt_audio_id']) {
  contentMediaFields.add(field); CONTENT_MEDIA_FIELDS.push(field);
}
export function collectManagedMedia(content: unknown) {
  const keys = new Set<string>();
  function visit(value: unknown) {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== 'object') return;
    for (const [field, child] of Object.entries(value)) {
      if (contentMediaFields.has(field) && typeof child === 'string' && child.trim() && !isExternalStorageUrl(child)) {
        const key = normalizeToRelativePath(child); if (key) keys.add(key);
      } else if (['content', 'content_html'].includes(field) && typeof child === 'string') {
        for (const match of child.matchAll(/(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)) {
          const url = match[1].replace(/&amp;/g, '&');
          let owned = /^(?:\/?(?:api\/)?media\/stream\/|(?:courses|practice|vocabulary|audio|ipa)\/)/.test(url);
          if (/^https?:\/\//.test(url)) {
            try { owned = new URL(url).host === new URL(process.env.R2_PUBLIC_URL || '').host || /\/(?:api\/)?media\/stream\//.test(new URL(url).pathname); } catch {}
          }
          if (owned) { const key = normalizeToRelativePath(url); if (key) keys.add(key); }
        }
      } else if (child && typeof child === 'object') visit(child);
    }
  }
  visit(content); return [...keys];
}
export async function confirmContentMedia(discovery: any, content: unknown, contentId?: string) {
  const keys = collectManagedMedia(content); if (!keys.length) return;
  const result = await discovery?.callService('media', '/media/confirm', { method: 'POST', timeout: 60000,
    throwOnHttpError: true, body: { file_urls: keys, content_id: contentId } });
  if (!result || result.verifiedCount !== keys.length) throw new ServiceUnavailableException('Chưa xác nhận được đầy đủ file media; hãy thử lưu lại');
}

/** Importers retain text but never fabricate a reference to an unavailable file. */
export async function prepareImportedMedia<T>(items: T[], resolve: (keys: string[]) => Promise<{ assets: ManagedMediaReference[] }>) {
  const keys = new Set<string>();
  function visit(value: any, replace?: Map<string, ManagedMediaReference>): any {
    if (Array.isArray(value)) return value.map(v => visit(v, replace));
    if (!value || typeof value !== 'object' || value instanceof Date || value._bsontype) return value;
    const result: any = {};
    for (const [field, child] of Object.entries(value)) {
      const media = contentMediaFields.has(field) || ['us', 'uk'].includes(field) && ('w' in value || 'word' in value);
      if (media && typeof child === 'string' && child && !isExternalStorageUrl(child)) {
        const key = normalizeToRelativePath(child); keys.add(key);
        if (!replace) result[field] = child;
        else {
          const asset = replace.get(key);
          if (asset) result[field] = /_id$/.test(field) ? asset.media_id : asset.storage_key;
        }
      } else result[field] = visit(child, replace);
    }
    return result;
  }
  const copies = items.map(item => visit(item));
  if (!keys.size) return copies as T[];
  const resolved = await resolve([...keys]);
  if (!Array.isArray(resolved?.assets)) throw new ServiceUnavailableException('Chưa xác minh được media của dữ liệu nhập');
  const map = new Map(resolved.assets.map(a => [(a as ManagedMediaReference & { requested?: string }).requested || a.storage_key, a]));
  return copies.map(item => visit(item, map)) as T[];
}
