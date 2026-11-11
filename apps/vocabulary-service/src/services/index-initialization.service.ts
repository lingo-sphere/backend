/**
 * @file index-initialization.service.ts
 * @description Service tự động tạo MongoDB indexes khi app khởi động
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import { UserVocabularyItem, UserVocabularyItemDocument } from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';

@Injectable()
export class IndexInitializationService implements OnModuleInit {
  private readonly logger = new Logger(IndexInitializationService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(UserVocabularyItem.name) private readonly userVocabularyItemModel: Model<UserVocabularyItemDocument>,
  ) {}

  async onModuleInit() {
    // Wait for connection to be ready
    await this.waitForConnection();
    await this.createUserVocabularyItemsIndexes();
  }

  private async waitForConnection(maxWaitMs = 10000): Promise<void> {
    const start = Date.now();
    while (!this.connection.readyState || this.connection.readyState !== 1) {
      if (Date.now() - start > maxWaitMs) {
        throw new Error('MongoDB connection timeout');
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  private async createUserVocabularyItemsIndexes() {
    try {
      const collection = this.connection.db.collection('user_vocabulary_items');
      this.logger.log('Creating indexes for user_vocabulary_items...');

      // Unique compound index: (user_id, lexical_item_id, meaning_index)
      await collection.createIndex(
        { user_id: 1, lexical_item_id: 1, meaning_index: 1 },
        { unique: true, name: 'user_lexical_meaning_unique' }
      );
      this.logger.log('✅ Created unique index: user_id + lexical_item_id + meaning_index');

      // Index for fetching saved items by user, sorted by saved_at
      await collection.createIndex(
        { user_id: 1, saved_at: -1 },
        { name: 'user_saved_at_desc' }
      );
      this.logger.log('✅ Created index: user_id + saved_at (desc)');

      // Index for checking if a specific meaning is saved
      await collection.createIndex(
        { user_id: 1, lexical_item_id: 1 },
        { name: 'user_lexical_lookup' }
      );
      this.logger.log('✅ Created index: user_id + lexical_item_id');

      this.logger.log('✨ All indexes for user_vocabulary_items created successfully!');
    } catch (error: any) {
      // Index already exists - that's fine
      if (error.code === 85 || error.code === 86) {
        this.logger.log('Indexes already exist, skipping...');
      } else {
        this.logger.warn(`Failed to create user_vocabulary_items indexes: ${error.message}`);
      }
    }
  }
}
