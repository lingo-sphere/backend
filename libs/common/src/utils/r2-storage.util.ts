// Tiện ích quản lý lưu trữ và kết nối Cloudflare R2 / S3 cho microservices.

import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { Agent as HttpsAgent } from 'https';

export interface R2ClientContext {
  s3Client: S3Client | null;
  bucketName: string;
}

export function createR2Client(configService: ConfigService): R2ClientContext {
  const accountId = configService.get<string>('r2.accountId');
  const accessKeyId = configService.get<string>('r2.accessKeyId');
  const secretAccessKey = configService.get<string>('r2.secretAccessKey');
  const bucketName = configService.get<string>('r2.bucketName');

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return { s3Client: null, bucketName: bucketName || '' };
  }

  const requestHandler = new NodeHttpHandler({
    httpsAgent: new HttpsAgent({
      keepAlive: true,
      maxSockets: 300,
      maxFreeSockets: 60,
      timeout: 60000,
    }),
    connectionTimeout: 15000,
    requestTimeout: 30000,
    socketAcquisitionWarningTimeout: 30000,
  });

  const s3Client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    requestHandler,
  });

  return { s3Client, bucketName };
}

export function extractR2StorageKey(urlOrKey?: string): string | null {
  if (!urlOrKey || typeof urlOrKey !== 'string') return null;
  const trimmed = urlOrKey.trim();
  if (!trimmed) return null;

  try {
    let raw = trimmed;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const parsedUrl = new URL(trimmed);
      raw = parsedUrl.pathname;
    }

    try {
      raw = decodeURIComponent(raw);
    } catch {
      raw = raw;
    }

    let key = raw.replace(/^\/+/, '');
    key = key.replace(/^(api\/)?media\/stream\//i, '');
    key = key.replace(/^lingosphere-media\//i, '');
    key = key.replace(/^\/+/, '');

    return key || null;
  } catch {
    const fallback = trimmed.replace(/^(api\/)?media\/stream\//i, '').replace(/^\/+/, '');
    return fallback || null;
  }
}
