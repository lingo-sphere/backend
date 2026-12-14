// Seed/import scripts use the same media registration and R2 upload path as the app.
'use strict';
async function postMedia(route, body) {
  const host = ['0.0.0.0', '::'].includes(process.env.MEDIA_SERVICE_HOST) ? '127.0.0.1' : process.env.MEDIA_SERVICE_HOST || '127.0.0.1';
  const port = process.env.MEDIA_SERVICE_PORT;
  const secret = process.env.INTERNAL_GATEWAY_SECRET;
  if (!port || !secret) throw new Error('Configure MEDIA_SERVICE_PORT and INTERNAL_GATEWAY_SECRET');
  const response = await fetch(`http://${host}:${port}/media/internal/assets/${route}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-internal-secret': secret }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`Media service rejected the import (HTTP ${response.status})`);
  return result && Object.hasOwn(result, 'data') ? result.data : result;
}
async function storeMedia(input) {
  const { buffer, ...metadata } = input;
  const result = await postMedia('store', { ...metadata, source_service: 'SEED', data: Buffer.from(buffer).toString('base64') });
  if (!result?.media_id || !result.storage_key || result.storage_key.includes('://')) throw new Error('Media service did not register the asset');
  return result;
}
module.exports = { storeMedia, lookupMedia: key => postMedia('lookup', { storage_key: key }) };
