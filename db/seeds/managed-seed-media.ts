import { prepareImportedMedia } from '../../libs/common/src/utils/managed-media.util';

/** Seeded paths are hints; only media-service can turn them into file references. */
export async function prepareSeedMedia<T>(items: T[]): Promise<T[]> {
  return prepareImportedMedia(items, async keys => {
    const host = ['0.0.0.0', '::'].includes(process.env.MEDIA_SERVICE_HOST || '') ? '127.0.0.1' : process.env.MEDIA_SERVICE_HOST || '127.0.0.1';
    const port = process.env.MEDIA_SERVICE_PORT, secret = process.env.INTERNAL_GATEWAY_SECRET;
    if (!port || !secret) throw new Error('Cần cấu hình media-service trước khi nạp đường dẫn seed');
    const response = await fetch(`http://${host}:${port}/media/internal/assets/resolve-many`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': secret }, body: JSON.stringify({ keys }), signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error('Media-service chưa xác nhận được dữ liệu seed');
    const body = await response.json(); return body && Object.prototype.hasOwnProperty.call(body, 'data') ? body.data : body;
  });
}
