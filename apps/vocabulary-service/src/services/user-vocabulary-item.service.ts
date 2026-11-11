import { readVocabularyMap } from './vocabulary-reader';
import { escapeVocabularySearch, requireLearner } from './vocabulary-policy';
/**
 * @file user-vocabulary-item.service.ts
 * @description Service quản lý user vocabulary items (saved meanings)
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  UserVocabularyItem,
  UserVocabularyItemDocument,
} from '@apps/vocabulary-service/src/schemas/user-vocabulary-item.schema';
import {
  Vocabulary,
  VocabularyDocument,
} from '@apps/vocabulary-service/src/schemas/vocabulary.schema';

@Injectable()
export class UserVocabularyItemService {
  private readonly logger = new Logger(UserVocabularyItemService.name);

  constructor(
    @InjectModel(UserVocabularyItem.name)
    private readonly userVocabularyItemModel: Model<UserVocabularyItemDocument>,
    @InjectModel(Vocabulary.name)
    private readonly vocabularyModel: Model<VocabularyDocument>,
  ) {}

  /**
   * Lưu một meaning vào danh sách đã lưu
   */
  async saveVocabulary(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ) {
    // Query directly as string - _id in DB is string, not ObjectId
    const vocab = (
      await readVocabularyMap(this.vocabularyModel.db, [lexicalItemId])
    ).get(lexicalItemId);

    if (!vocab) {
      throw new NotFoundException(
        `Không tìm thấy từ vựng với ID: ${lexicalItemId}`,
      );
    }

    // Validate meaning_index hợp lệ
    requireLearner(userId);
    if (
      !Number.isInteger(meaningIndex) ||
      meaningIndex < 0 ||
      meaningIndex >= (vocab.m?.length || 0)
    ) {
      throw new BadRequestException(
        `Meaning index không hợp lệ. Chỉ có ${vocab.m?.length || 0} meanings.`,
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
      { upsert: true, new: true, runValidators: true },
    );

    this.logger.log(
      `User ${userId} saved vocabulary ${lexicalItemId} meaning ${meaningIndex}`,
    );

    return {
      success: true,
      saved_id: saved._id?.toString(),
      message: 'Đã lưu từ vựng',
    };
  }

  /**
   * Xóa một meaning khỏi danh sách đã lưu
   */
  async unsaveVocabulary(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ) {
    requireLearner(userId);
    if (!Number.isInteger(meaningIndex) || meaningIndex < 0)
      throw new BadRequestException('Nghĩa không hợp lệ');
    await this.userVocabularyItemModel.deleteOne({
      user_id: userId,
      lexical_item_id: lexicalItemId,
      meaning_index: meaningIndex,
    });

    this.logger.log(
      `User ${userId} unsaved vocabulary ${lexicalItemId} meaning ${meaningIndex}`,
    );

    return { success: true, message: 'Đã bỏ lưu từ vựng' };
  }

  /**
   * Lấy danh sách từ đã lưu của user (có pagination)
   */
  async getSavedVocabulary(userId: string, page = 1, limit = 20, search = '') {
    requireLearner(userId);
    page = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    limit = Number.isFinite(limit)
      ? Math.max(1, Math.min(100, Math.floor(limit)))
      : 20;
    const pipeline: any[] = [
      { $match: { user_id: userId } },
      {
        $lookup: {
          from: 'vocabularies',
          let: { id: '$lexical_item_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: [{ $toString: '$_id' }, '$$id'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'vocab',
        },
      },
      { $unwind: '$vocab' },
      { $set: { meaning: { $arrayElemAt: ['$vocab.m', '$meaning_index'] } } },
      { $match: { meaning: { $ne: null, $exists: true } } },
    ];
    if (search.trim()) {
      const regex = escapeVocabularySearch(search.trim().slice(0, 200));
      pipeline.push({
        $match: {
          $or: [
            { 'vocab.w': { $regex: regex, $options: 'i' } },
            { 'meaning.d': { $regex: regex, $options: 'i' } },
            { 'meaning.sm': { $regex: regex, $options: 'i' } },
            { 'meaning.p': { $regex: regex, $options: 'i' } },
          ],
        },
      });
    }
    pipeline.push(
      { $sort: { saved_at: -1, _id: -1 } },
      {
        $facet: {
          items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
          count: [{ $count: 'total' }],
        },
      },
    );
    const [result] = await this.userVocabularyItemModel.aggregate(pipeline);
    const total = result?.count[0]?.total || 0;
    return {
      items: (result?.items || []).map((saved: any) => ({
        saved_id: String(saved._id),
        lexical_item_id: saved.lexical_item_id,
        word: saved.vocab.w,
        ipa: saved.vocab.p,
        part_of_speech: saved.meaning.p || '',
        cefr: saved.vocab.l,
        meaning_index: saved.meaning_index,
        meaning: saved.meaning.sm || saved.meaning.d || '',
        examples: (saved.meaning.ex || [])
          .slice(0, 2)
          .map((ex: any) => ({ en: ex.e, vi: ex.v })),
        audio_us: saved.vocab.us,
        audio_uk: saved.vocab.uk,
        saved_at: saved.saved_at,
      })),
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Kiểm tra một meaning có được lưu không
   */
  async isVocabularySaved(
    userId: string,
    lexicalItemId: string,
    meaningIndex: number,
  ): Promise<boolean> {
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
  async getSavedMeaningIndices(
    userId: string,
    lexicalItemId: string,
  ): Promise<number[]> {
    const savedItems = await this.userVocabularyItemModel
      .find({ user_id: userId, lexical_item_id: lexicalItemId })
      .lean()
      .exec();
    return savedItems.map((item) => item.meaning_index);
  }
}
