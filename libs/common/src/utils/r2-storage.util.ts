// Tiện ích quản lý lưu trữ và kết nối Cloudflare R2 / S3 cho microservices.

import { ConfigService } from '@nestjs/config';
import { DeleteObjectsCommand, ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { NodeHttpHandler } from '@smithy/node-http-handler';
import { Agent as HttpsAgent } from 'https';
import { Logger } from '@nestjs/common';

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

export async function deleteR2Objects(
  s3Client: S3Client | null,
  bucketName: string,
  storageKeys: string[],
  logger?: Logger,
): Promise<void> {
  if (!s3Client || !bucketName || storageKeys.length === 0) return;

  const uniqueKeys = Array.from(new Set(storageKeys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;

  for (let i = 0; i < uniqueKeys.length; i += 1000) {
    const batch = uniqueKeys.slice(i, i + 1000).map((Key) => ({ Key }));
    try {
      await s3Client.send(
        new DeleteObjectsCommand({
          Bucket: bucketName,
          Delete: { Objects: batch, Quiet: true },
        }),
      );
    } catch (err: unknown) {
      if (logger) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.warn(`[R2 Deletion Warning] Không thể xóa file trên R2: ${msg}`);
      }
    }
  }
}

export async function deleteR2ByPrefix(
  s3Client: S3Client | null,
  bucketName: string,
  prefix: string,
  logger?: Logger,
): Promise<number> {
  if (
    !s3Client ||
    !bucketName ||
    !prefix ||
    prefix.trim() === '' ||
    prefix === '/' ||
    prefix === 'courses' ||
    prefix === 'courses/'
  ) {
    return 0;
  }

  const cleanPrefix = prefix.replace(/^\/+/, '');
  if (!cleanPrefix || cleanPrefix === 'courses' || cleanPrefix === 'courses/') return 0;

  let totalDeleted = 0;
  let continuationToken: string | undefined = undefined;

  try {
    do {
      const listCommand = new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: cleanPrefix,
        ContinuationToken: continuationToken,
      });

      const listRes = await s3Client.send(listCommand);
      const objects = listRes.Contents || [];

      if (objects.length > 0) {
        const deleteKeys = objects
          .map((obj) => obj.Key)
          .filter((key): key is string => Boolean(key));

        if (deleteKeys.length > 0) {
          await deleteR2Objects(s3Client, bucketName, deleteKeys, logger);
          totalDeleted += deleteKeys.length;
        }
      }

      continuationToken = listRes.IsTruncated ? listRes.NextContinuationToken : undefined;
    } while (continuationToken);
  } catch (err: unknown) {
    if (logger) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.warn(`[R2 Prefix Deletion Warning] Lỗi xóa prefix ${cleanPrefix}: ${msg}`);
    }
  }

  return totalDeleted;
}
