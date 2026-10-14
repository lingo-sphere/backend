/**
 * @file user-vocabulary-item.service.ts
 * @description Service quản lý user vocabulary items (saved meanings)
 */

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserVocabularyItem, UserVocabularyItemDocument } from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
import { Vocabulary, VocabularyDocument } from '@apps/vocabulary-service/src/schemas/vocabulary.schema';

@Injectable()
export class UserVocabularyItemService {
  private readonly logger = new Logger(UserVocabularyItemService.name);

  constructor(
    @InjectModel(UserVocabularyItem.name)
    private readonly userVocabularyItemModel: Model<UserVocabularyItemDocument>,
    @InjectModel(Vocabulary.name)
    private readonly vocabularyModel: Model<VocabularyDocument>,
  ) { }

  /**
   * Lưu một meaning vào danh sách đã lưu
   */
  async saveVocabulary(userId: string, lexicalItemId: string, meaningIndex: number) {
    // Query directly as string - _id in DB is string, not ObjectId
    const vocab = await this.vocabularyModel.collection.findOne({ _id: lexicalItemId } as any);

    if (!vocab) {
      throw new NotFoundException(`Không tìm thấy từ vựng với ID: ${lexicalItemId}`);
    }

    // Validate meaning_index hợp lệ
    if (meaningIndex < 0 || meaningIndex >= (vocab.m?.length || 0)) {
      throw new BadRequestException(
        `Meaning index không hợp lệ. Chỉ có ${vocab.m?.length || 0} meanings.`
      );
    }

    // Upsert
    const saved = await this.userVocabularyItemModel.findOneAndUpdate(
      {
        user_id: userId,
        lexical_item_id: lexicalItemId,
        meaning_index: meaningIndex,
      },
      {
        $setOnInsert: {
          user_id: userId,
          lexical_item_id: lexicalItemId,
          meaning_index: meaningIndex,
          saved_at: new Date(),
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    this.logger.log(`User ${userId} saved vocabulary ${lexicalItemId} meaning ${meaningIndex}`);

    return {
      success: true,
      saved_id: saved._id?.toString(),
      message: 'Đã lưu từ vựng',
    };
  }

  /**
   * Xóa một meaning khỏi danh sách đã lưu
   */
  async unsaveVocabulary(userId: string, lexicalItemId: string, meaningIndex: number) {
    const result = await this.userVocabularyItemModel.deleteOne({
      user_id: userId,
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });

    if (result.deletedCount === 0) {
      throw new NotFoundException('Không tìm thấy từ đã lưu');
    }

    this.logger.log(`User ${userId} unsaved vocabulary ${lexicalItemId} meaning ${meaningIndex}`);

    return { success: true, message: 'Đã bỏ lưu từ vựng' };
  }

  /**
   * Lấy danh sách từ đã lưu của user (có pagination)
   */
  async getSavedVocabulary(userId: string, page: number = 1, limit: number = 20) {
    const skip = (page - 1) * limit;

    // Query saved items
    const [savedItems, total] = await Promise.all([
      this.userVocabularyItemModel
        .find({ user_id: userId })
        .sort({ saved_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.userVocabularyItemModel.countDocuments({ user_id: userId }),
    ]);

    // Log for debugging
    this.logger.log(`[getSavedVocabulary] Found ${savedItems.length} items (total=${total})`);
    if (savedItems.length > 0) {
      this.logger.log(`[getSavedVocabulary] First item: lexical_item_id="${savedItems[0].lexical_item_id}"`);
    }

    if (savedItems.length === 0) {
      return {
        items: [],
        pagination: { page, limit, total: 0, total_pages: 0 },
      };
    }

    // Lấy vocabularies tương ứng
    const lexicalItemIds = savedItems.map(item => item.lexical_item_id);
    const collection = this.vocabularyModel.db.collection('vocabularies');

    // Query vocabularies - thử nhiều cách
    let vocabularies: any[] = [];

    // Cách 1: Query bằng ObjectId
    const objectIds = lexicalItemIds
      .map(id => {
        try { return new Types.ObjectId(id); } catch { return null; }
      })
      .filter((id): id is Types.ObjectId => id !== null);

    if (objectIds.length > 0) {
      vocabularies = await collection.find({ _id: { $in: objectIds } as any }).toArray();
      this.logger.log(`[getSavedVocabulary] Query by ObjectId: found ${vocabularies.length} vocabs`);
    }

    // Cách 2: Query bằng string ID nếu cách 1 không được
    if (vocabularies.length === 0) {
      vocabularies = await collection.find({ _id: { $in: lexicalItemIds as any } }).toArray();
      this.logger.log(`[getSavedVocabulary] Query by string ID: found ${vocabularies.length} vocabs`);
    }

    // Build map để lookup nhanh
    const vocabMap = new Map<string, any>();
    vocabularies.forEach(v => {
      vocabMap.set(String(v._id), v);
    });

    // Build response
    const items = savedItems.map(saved => {
      const vocab = vocabMap.get(saved.lexical_item_id);

      if (!vocab) {
        this.logger.warn(`[getSavedVocabulary] Vocab not found for id="${saved.lexical_item_id}"`);
        return null;
      }

      const meaning = vocab.m?.[saved.meaning_index];
      if (!meaning) {
        this.logger.warn(`[getSavedVocabulary] Meaning ${saved.meaning_index} not found in vocab ${saved.lexical_item_id}`);
        return null;
      }

      return {
        saved_id: saved._id?.toString(),
        lexical_item_id: saved.lexical_item_id,
        word: vocab.w,
        ipa: vocab.p || undefined,
        part_of_speech: meaning.p || 'noun',
        cefr: vocab.l || undefined,
        meaning_index: saved.meaning_index,
        meaning: meaning.sm || meaning.d || '',
        examples: (meaning.ex || []).slice(0, 2).map((ex: any) => ({
          en: ex.e,
          vi: ex.v,
        })),
        audio_us: vocab.us || undefined,
        audio_uk: vocab.uk || undefined,
        saved_at: saved.saved_at,
      };
    }).filter(Boolean);

    this.logger.log(`[getSavedVocabulary] Built ${items.length} response items`);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Kiểm tra một meaning có được lưu không
   */
  async isVocabularySaved(userId: string, lexicalItemId: string, meaningIndex: number): Promise<boolean> {
    const count = await this.userVocabularyItemModel.countDocuments({
      user_id: userId,
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });
    return count > 0;
  }

  /**
   * Lấy danh sách saved meaning indices cho một vocabulary
   */
  async getSavedMeaningIndices(userId: string, lexicalItemId: string): Promise<number[]> {
    const savedItems = await this.userVocabularyItemModel
      .find({ user_id: userId, lexical_item_id: lexicalItemId })
      .lean()
      .exec();
    return savedItems.map(item => item.meaning_index);
  }
}
