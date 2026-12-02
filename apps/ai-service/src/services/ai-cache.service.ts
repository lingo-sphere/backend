/**
 * @file ai-cache.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-cache
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as crypto from 'crypto';
import { AiCache, AiCacheDocument, AiCacheType } from '@apps/ai-service/src/schemas/ai-cache.schema';

@Injectable()
export class AiCacheService {
  private readonly logger = new Logger(AiCacheService.name);

  constructor(
    @InjectModel(AiCache.name) private readonly aiCacheModel: Model<AiCacheDocument>,
  ) {}

  generateHash(input: any): string {
    const raw = typeof input === 'string' ? input : JSON.stringify(input);
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  async getCachedResponse<T = any>(cacheType: AiCacheType, requestPayload: any): Promise<T | null> {
    const requestHash = this.generateHash(requestPayload);
    const cacheKey = `${cacheType.toLowerCase()}:${requestHash}`;

    try {
      const entry = await this.aiCacheModel.findOne({
        cache_key: cacheKey,
        is_active: true,
        $or: [{ expires_at: { $gt: new Date() } }, { expires_at: { $exists: false } }],
      });

      if (entry) {

        this.aiCacheModel.updateOne({ _id: entry._id }, { $inc: { hit_count: 1 }, $set: { last_hit_at: new Date() } }).exec();
        return entry.response_data as T;
      }
    } catch (err: any) {
      this.logger.warn(`Lỗi đọc cache AI: ${err.message}`);
    }

    return null;
  }

  async setCachedResponse(
    cacheType: AiCacheType,
    requestPayload: any,
    responseData: any,
    ttlSeconds: number = 86400,
  ): Promise<void> {
    const requestHash = this.generateHash(requestPayload);
    const cacheKey = `${cacheType.toLowerCase()}:${requestHash}`;
    const safeTtlSeconds = Math.max(86400, ttlSeconds);
    const expiresAt = new Date(Date.now() + safeTtlSeconds * 1000);

    try {
      await this.aiCacheModel.findOneAndUpdate(
        { cache_key: cacheKey },
        {
          $set: {
            cache_type: cacheType,
            request_hash: requestHash,
            request_data: requestPayload,
            response_data: responseData,
            ttl_seconds: safeTtlSeconds,
            expires_at: expiresAt,
            is_active: true,
            last_hit_at: new Date(),
          },
          $inc: { hit_count: 1 },
        },
        { upsert: true, new: true },
      );
    } catch (err: any) {
      this.logger.warn(`Lỗi lưu cache AI: ${err.message}`);
    }
  }
}
