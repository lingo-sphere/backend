/**
 * @file database-sync.service.ts
 * =============================================================================
 * SERVICE - DATABASE SYNC
 * =============================================================================
 *
 * ENGLISH:
 *   Service to sync MongoDB indexes and verify schema consistency.
 *   Run on application startup to ensure indexes are created.
 *
 * VIETNAMESE:
 *   Service để đồng bộ MongoDB indexes và xác minh tính nhất quán schema.
 *   Chạy khi ứng dụng khởi động để đảm bảo indexes được tạo.
 *
 * =============================================================================
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';

@Injectable()
export class DatabaseSyncService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseSyncService.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    await this.syncIndexes();
  }

  /**
   * Sync all indexes for practice-service collections
   */
  async syncIndexes(): Promise<void> {
    this.logger.log('🔍 [DatabaseSync] Bắt đầu đồng bộ indexes...');

    try {
      // User Practice Profiles
      await this.syncUserPracticeProfileIndexes();

      this.logger.log('✅ [DatabaseSync] Hoàn thành đồng bộ indexes!');
    } catch (error) {
      this.logger.error('❌ [DatabaseSync] Lỗi khi đồng bộ indexes:', error);
    }
  }

  /**
   * Sync indexes for user_practice_profiles collection
   */
  private async syncUserPracticeProfileIndexes(): Promise<void> {
    const collection = this.connection.collection('user_practice_profiles');

    // Get existing indexes
    const existingIndexes = await collection.indexes();
    const existingIndexNames = existingIndexes.map((idx: any) => idx.name);

    this.logger.log(`📋 [user_practice_profiles] Current indexes: ${existingIndexNames.join(', ')}`);

    // Required indexes (dùng tên index theo format MongoDB tự đặt)
    const requiredIndexes = [
      { name: 'user_id_1', key: { user_id: 1 }, unique: true },
      { name: 'grammar_weaknesses.grammar_knowledge_id_1', key: { 'grammar_weaknesses.grammar_knowledge_id': 1 } },
      { name: 'context_weaknesses.context_id_1', key: { 'context_weaknesses.context_id': 1 } },
      { name: 'last_practice_at_-1', key: { last_practice_at: -1 } },
    ];

    for (const idx of requiredIndexes) {
      if (!existingIndexNames.includes(idx.name)) {
        try {
          await collection.createIndex(idx.key, {
            name: idx.name,
            unique: idx.unique || false,
            background: true,
          });
          this.logger.log(`✅ Created index: ${idx.name}`);
        } catch (error: any) {
          if (error.code === 85 || error.code === 86) {
            // Index already exists with different options
            this.logger.warn(`⚠️ Index ${idx.name} exists with different options, dropping and recreating...`);
            try {
              await collection.dropIndex(idx.name);
            } catch (dropError: any) {
              this.logger.warn(`⚠️ Could not drop index ${idx.name}: ${dropError.message}`);
            }
            await collection.createIndex(idx.key, {
              name: idx.name,
              unique: idx.unique || false,
              background: true,
            });
            this.logger.log(`✅ Recreated index: ${idx.name}`);
          } else {
            this.logger.error(`❌ Failed to create index ${idx.name}:`, error.message);
          }
        }
      } else {
        this.logger.log(`ℹ️ Index ${idx.name} already exists, skipping.`);
      }
    }
  }

  /**
   * Get collection stats
   */
  async getCollectionStats(): Promise<Record<string, any>> {
    const collections = [
      'user_practice_profiles',
      'practice_sessions',
      'practice_attempts',
      'practice_items',
      'user_mistakes',
      'spaced_repetition_schedules',
    ];

    const stats: Record<string, any> = {};

    for (const collName of collections) {
      try {
        const collection = this.connection.collection(collName);
        const count = await collection.countDocuments();
        const indexes = await collection.indexes();
        stats[collName] = {
          documents: count,
          indexes: indexes.map((idx: any) => ({
            name: idx.name,
            key: idx.key,
            unique: idx.unique || false,
          })),
        };
      } catch (error: any) {
        stats[collName] = { error: error.message };
      }
    }

    return stats;
  }
}
