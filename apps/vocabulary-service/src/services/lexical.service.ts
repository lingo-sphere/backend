// Service quản lý từ vựng, ngữ nghĩa và các chủ đề từ vựng.
// LƯU Ý: Không chứa logic AI/TTS/R2 - chỉ CRUD và business logic thuần túy.
// Vocabulary ingestion (AI generation + audio) được xử lý bởi VocabularyIngestionService.

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { LexicalItem, LexicalItemDocument } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import { Meaning, MeaningDocument } from '@apps/vocabulary-service/src/schemas/meaning.schema';
import { ExampleSentence, ExampleSentenceDocument } from '@apps/vocabulary-service/src/schemas/example-sentence.schema';
import { Topic, TopicModel } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { LexicalItemTopic, LexicalItemTopicModel } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { VocabularySearchHistory, VocabularySearchHistoryModel } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import {
  CreateLexicalItemDto,
  UpdateLexicalItemDto,
  SearchVocabularyDto,
  PaginatedResult,
  CreateMeaningDto,
  UpdateMeaningDto,
  CreateExampleDto,
  UpdateExampleDto,
  ReorderMeaningsDto,
  GetByCefrLevelDto,
  GetByLexicalTypeDto,
  GetRandomWordsDto,
} from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';

@Injectable()
export class LexicalService {
  private readonly logger = new Logger(LexicalService.name);

  constructor(
    @InjectModel(LexicalItem.name) private readonly lexicalModel: Model<LexicalItemDocument>,
    @InjectModel(Meaning.name) private readonly meaningModel: Model<MeaningDocument>,
    @InjectModel(ExampleSentence.name) private readonly exampleModel: Model<ExampleSentenceDocument>,
    @InjectModel(Topic.name) private readonly topicModel: TopicModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
    @InjectModel(VocabularySearchHistory.name) private readonly searchHistoryModel: VocabularySearchHistoryModel,
  ) {}

  // ==================== LEXICAL ITEM CRUD ====================

  /**
   * Tạo lexical item mới với các meanings và examples
   */
  async createLexicalItem(dto: CreateLexicalItemDto) {
    const wordLowercase = dto.word.toLowerCase().trim();

    // Kiểm tra từ đã tồn tại chưa
    const existing = await this.lexicalModel.findOne({ word_lowercase: wordLowercase });
    if (existing) {
      throw new BadRequestException(`Từ "${dto.word}" đã tồn tại trong hệ thống`);
    }

    const item = await this.lexicalModel.create({
      word: dto.word.trim(),
      word_lowercase: wordLowercase,
      slug: wordLowercase.replace(/\s+/g, '-'),
      lexical_type: dto.lexical_type || 'word',
      cefr_level: dto.cefr_level,
      pronunciation_us: dto.pronunciation_us,
      pronunciation_uk: dto.pronunciation_uk,
      audio_url_us: dto.audio_url_us,
      audio_url_uk: dto.audio_url_uk,
      syllables: dto.syllables,
      stress_pattern: dto.stress_pattern,
      frequency_rank: dto.frequency_rank,
      is_active: true,
      is_verified: false,
    });

    // Tạo meanings
    if (dto.meanings && dto.meanings.length > 0) {
      for (let i = 0; i < dto.meanings.length; i++) {
        const m = dto.meanings[i];
        await this.meaningModel.create({
          lexical_item_id: item._id,
          meaning_order: i + 1,
          part_of_speech: m.part_of_speech,
          definition_en: m.definition_en,
          definition_vi: m.definition_vi,
          short_meaning_vi: m.short_meaning_vi,
          definition_note: m.definition_note,
          cefr_level: m.cefr_level || dto.cefr_level,
          domain: m.domain,
          is_primary: i === 0,
          status: 'ACTIVE',
        });
        // Examples được tạo riêng trong bảng example_sentences
      }
    }

    return this.getLexicalItemById(item._id.toString());
  }

  /**
   * Lấy chi tiết lexical item bao gồm tất cả meanings và examples
   */
  @ValidateObjectId()
  async getLexicalItemById(id: string) {
    const item = await this.lexicalModel.findById(id).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);

    // Lấy tất cả meanings
    const meanings = await this.meaningModel
      .find({ lexical_item_id: id, isDeleted: { $ne: true } })
      .sort({ meaning_order: 1 })
      .exec();

    // Lấy examples cho từng meaning
    const meaningsWithExamples = await Promise.all(
      meanings.map(async (m) => {
        const examples = await this.exampleModel
          .find({ meaning_id: m._id, isDeleted: { $ne: true } })
          .exec();
        return {
          ...m.toObject(),
          examples,
        };
      })
    );

    return {
      ...item.toObject(),
      meanings: meaningsWithExamples,
      meanings_count: meanings.length,
    };
  }

  /**
   * Cập nhật lexical item
   */
  @ValidateObjectId()
  async updateLexicalItem(id: string, dto: UpdateLexicalItemDto) {
    const item = await this.lexicalModel.findById(id).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);

    const updateData: Record<string, unknown> = {};

    if (dto.word !== undefined) {
      updateData.word = dto.word.trim();
      updateData.word_lowercase = dto.word.toLowerCase().trim();
      updateData.slug = dto.word.toLowerCase().trim().replace(/\s+/g, '-');
    }
    if (dto.lexical_type !== undefined) updateData.lexical_type = dto.lexical_type;
    if (dto.cefr_level !== undefined) updateData.cefr_level = dto.cefr_level;
    if (dto.pronunciation_us !== undefined) updateData.pronunciation_us = dto.pronunciation_us;
    if (dto.pronunciation_uk !== undefined) updateData.pronunciation_uk = dto.pronunciation_uk;
    if (dto.audio_url_us !== undefined) updateData.audio_url_us = dto.audio_url_us;
    if (dto.audio_url_uk !== undefined) updateData.audio_url_uk = dto.audio_url_uk;
    if (dto.syllables !== undefined) updateData.syllables = dto.syllables;
    if (dto.stress_pattern !== undefined) updateData.stress_pattern = dto.stress_pattern;
    if (dto.frequency_rank !== undefined) updateData.frequency_rank = dto.frequency_rank;
    if (dto.is_verified !== undefined) updateData.is_verified = dto.is_verified;
    if (dto.is_active !== undefined) updateData.is_active = dto.is_active;

    await this.lexicalModel.findByIdAndUpdate(id, updateData).exec();
    return this.getLexicalItemById(id);
  }

  /**
   * Xóa mềm lexical item
   */
  @ValidateObjectId()
  async deleteLexicalItem(id: string) {
    const item = await this.lexicalModel.findById(id).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);

    // Soft delete lexical item
    await this.lexicalModel.findByIdAndUpdate(id, { isDeleted: true, deletedAt: new Date() }).exec();

    // Soft delete all meanings
    await this.meaningModel.updateMany(
      { lexical_item_id: id },
      { isDeleted: true, deletedAt: new Date() }
    ).exec();

    // Soft delete all examples
    await this.exampleModel.updateMany(
      { lexical_item_id: id },
      { isDeleted: true }
    ).exec();

    return { success: true, message: `Đã xóa từ "${item.word}" và tất cả nghĩa, ví dụ liên quan` };
  }

  /**
   * List lexical items với pagination và filters
   * Trả về kèm meanings_count và examples_count
   */
  async listLexicalItems(dto: SearchVocabularyDto): Promise<PaginatedResult<LexicalItem>> {
    const {
      q,
      cefr_level,
      lexical_type,
      topic_id,
      page = 1,
      limit = 20,
      sort_by = 'created_at',
      sort_order = 'desc',
    } = dto;

    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };

    if (q && q.trim()) {
      filter.word_lowercase = { $regex: q.trim(), $options: 'i' };
    }
    if (cefr_level && cefr_level !== 'ALL') {
      filter.cefr_level = cefr_level;
    }
    if (lexical_type) {
      filter.lexical_type = lexical_type;
    }
    if (topic_id) {
      const itemTopics = await this.itemTopicModel.find({ topic_id }).exec();
      filter._id = { $in: itemTopics.map((it) => it.lexical_item_id) };
    }

    const skip = (page - 1) * limit;
    const sortDirection = sort_order === 'asc' ? 1 : -1;
    const sortOptions: Record<string, 1 | -1> = { [sort_by]: sortDirection };

    // Use aggregation to get counts for meanings and examples
    const items = await this.lexicalModel.aggregate([
      { $match: filter },
      { $sort: sortOptions },
      { $skip: skip },
      { $limit: limit },
      {
        $lookup: {
          from: 'meanings',
          let: { itemId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$lexical_item_id', '$$itemId'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'meanings_data',
        },
      },
      {
        $lookup: {
          from: 'example_sentences',
          let: { itemId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$lexical_item_id', '$$itemId'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'examples_data',
        },
      },
      {
        $addFields: {
          meanings_count: { $size: '$meanings_data' },
          examples_count: { $size: '$examples_data' },
        },
      },
      {
        $project: {
          meanings_data: 0,
          examples_data: 0,
        },
      },
    ]);

    const total = await this.lexicalModel.countDocuments(filter);
    const totalPages = Math.ceil(total / limit);

    return {
      data: items,
      total,
      page,
      limit,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1,
    };
  }

  /**
   * Lấy lexical items theo CEFR level
   */
  async getLexicalItemsByCefrLevel(dto: GetByCefrLevelDto) {
    const { cefr_level, page = 1, limit = 20 } = dto;

    const validLevels = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    if (!validLevels.includes(cefr_level.toUpperCase())) {
      throw new BadRequestException(`CEFR level không hợp lệ. Chỉ chấp nhận: ${validLevels.join(', ')}`);
    }

    const filter = { cefr_level: cefr_level.toUpperCase(), isDeleted: { $ne: true } };
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.lexicalModel.find(filter).sort({ frequency_rank: 1 }).skip(skip).limit(limit).exec(),
      this.lexicalModel.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: items,
      total,
      page,
      limit,
      cefr_level: cefr_level.toUpperCase(),
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1,
    };
  }

  /**
   * Lấy lexical items theo lexical type
   */
  async getLexicalItemsByLexicalType(dto: GetByLexicalTypeDto) {
    const { lexical_type, page = 1, limit = 20 } = dto;

    const filter = { lexical_type, isDeleted: { $ne: true } };
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.lexicalModel.find(filter).sort({ word_lowercase: 1 }).skip(skip).limit(limit).exec(),
      this.lexicalModel.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      data: items,
      total,
      page,
      limit,
      lexical_type,
      total_pages: totalPages,
      has_next: page < totalPages,
      has_prev: page > 1,
    };
  }

  /**
   * Lấy từ ngẫu nhiên
   */
  async getRandomWords(dto: GetRandomWordsDto) {
    const { count = 10, cefr_level, lexical_type } = dto;

    const filter: Record<string, unknown> = { isDeleted: { $ne: true }, is_active: true };
    if (cefr_level) filter.cefr_level = cefr_level.toUpperCase();
    if (lexical_type) filter.lexical_type = lexical_type;

    const total = await this.lexicalModel.countDocuments(filter);
    if (total === 0) {
      return { data: [], total: 0 };
    }

    // Lấy ngẫu nhiên từ database
    const randomItems = await this.lexicalModel.aggregate([
      { $match: filter },
      { $sample: { size: Math.min(count, total) } },
    ]);

    return { data: randomItems, total: randomItems.length };
  }

  /**
   * Search từ vựng
   * Trả về kèm meanings_count và examples_count cho admin frontend
   */
  async searchVocabulary(dto: SearchVocabularyDto, userId?: string) {
    const { q, cefr_level, page = 1, limit = 50 } = dto;
    const filter: Record<string, unknown> = {
      is_active: true,
      isDeleted: { $ne: true },
    };

    if (q && q.trim()) {
      filter.word_lowercase = { $regex: q.trim(), $options: 'i' };
    }
    if (cefr_level && cefr_level !== 'ALL') {
      filter.cefr_level = cefr_level;
    }

    // Use aggregation to get counts for meanings and examples
    const items = await this.lexicalModel.aggregate([
      { $match: filter },
      { $sort: { frequency_rank: 1 } },
      { $limit: limit },
      {
        $lookup: {
          from: 'meanings',
          let: { itemId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$lexical_item_id', '$$itemId'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'meanings_data',
        },
      },
      {
        $lookup: {
          from: 'example_sentences',
          let: { itemId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$lexical_item_id', '$$itemId'] },
                isDeleted: { $ne: true },
              },
            },
          ],
          as: 'examples_data',
        },
      },
      {
        $addFields: {
          meanings_count: { $size: '$meanings_data' },
          examples_count: { $size: '$examples_data' },
        },
      },
      {
        $project: {
          meanings_data: 0,
          examples_data: 0,
        },
      },
    ]);

    if (userId && q) {
      await this.searchHistoryModel.create({
        user_id: userId,
        search_query: q,
        results_count: items.length,
      });
    }

    return items;
  }

  /**
   * Kiểm tra từ đã tồn tại chưa
   */
  async exists(word: string): Promise<boolean> {
    const wordLowercase = word.toLowerCase().trim();
    const existing = await this.lexicalModel.findOne({
      word_lowercase: wordLowercase,
      isDeleted: { $ne: true },
    });
    return !!existing;
  }

  // ==================== MEANING CRUD ====================

  /**
   * Thêm meaning mới vào lexical item
   */
  @ValidateObjectId()
  async addMeaningToLexicalItem(lexicalItemId: string, dto: CreateMeaningDto) {
    const item = await this.lexicalModel.findById(lexicalItemId).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${lexicalItemId}`);

    // Đếm số meanings hiện tại để xác định order
    const count = await this.meaningModel.countDocuments({ lexical_item_id: lexicalItemId });
    const meaningOrder = count + 1;

    const meaning = await this.meaningModel.create({
      lexical_item_id: lexicalItemId,
      meaning_order: meaningOrder,
      part_of_speech: dto.part_of_speech,
      definition_en: dto.definition_en,
      definition_vi: dto.definition_vi,
      short_meaning_vi: dto.short_meaning_vi,
      definition_note: dto.definition_note,
      cefr_level: dto.cefr_level,
      domain: dto.domain,
      is_primary: meaningOrder === 1,
      status: 'ACTIVE',
    });
    // Examples được tạo riêng trong bảng example_sentences

    return this.getMeaningById(meaning._id.toString());
  }

  /**
   * Lấy meaning theo ID
   */
  @ValidateObjectId()
  async getMeaningById(id: string) {
    const meaning = await this.meaningModel.findById(id).exec();
    if (!meaning) throw new NotFoundException(`Không tìm thấy nghĩa ${id}`);

    const examples = await this.exampleModel
      .find({ meaning_id: id, isDeleted: { $ne: true } })
      .exec();

    return { ...meaning.toObject(), examples };
  }

  /**
   * Cập nhật meaning
   */
  @ValidateObjectId()
  async updateMeaning(id: string, dto: UpdateMeaningDto) {
    const meaning = await this.meaningModel.findById(id).exec();
    if (!meaning) throw new NotFoundException(`Không tìm thấy nghĩa ${id}`);

    const updateData: Record<string, unknown> = {};
    if (dto.part_of_speech !== undefined) updateData.part_of_speech = dto.part_of_speech;
    if (dto.definition_en !== undefined) updateData.definition_en = dto.definition_en;
    if (dto.definition_vi !== undefined) updateData.definition_vi = dto.definition_vi;
    if (dto.short_meaning_vi !== undefined) updateData.short_meaning_vi = dto.short_meaning_vi;
    if (dto.definition_note !== undefined) updateData.definition_note = dto.definition_note;
    if (dto.cefr_level !== undefined) updateData.cefr_level = dto.cefr_level;
    if (dto.domain !== undefined) updateData.domain = dto.domain;
    if (dto.is_primary !== undefined) updateData.is_primary = dto.is_primary;
    if (dto.status !== undefined) updateData.status = dto.status;

    await this.meaningModel.findByIdAndUpdate(id, updateData).exec();
    return this.getMeaningById(id);
  }

  /**
   * Xóa meaning
   */
  @ValidateObjectId()
  async deleteMeaning(id: string) {
    const meaning = await this.meaningModel.findById(id).exec();
    if (!meaning) throw new NotFoundException(`Không tìm thấy nghĩa ${id}`);

    // Soft delete meaning
    await this.meaningModel.findByIdAndUpdate(id, { isDeleted: true, deletedAt: new Date() }).exec();

    // Soft delete examples liên quan
    await this.exampleModel.updateMany(
      { meaning_id: id },
      { isDeleted: true }
    ).exec();

    return { success: true, message: 'Đã xóa nghĩa và các ví dụ liên quan' };
  }

  /**
   * Sắp xếp lại thứ tự meanings
   */
  @ValidateObjectId()
  async reorderMeanings(lexicalItemId: string, dto: ReorderMeaningsDto) {
    const item = await this.lexicalModel.findById(lexicalItemId).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${lexicalItemId}`);

    const { meaning_ids } = dto;

    // Cập nhật order cho từng meaning
    for (let i = 0; i < meaning_ids.length; i++) {
      await this.meaningModel.findByIdAndUpdate(meaning_ids[i], {
        meaning_order: i + 1,
        is_primary: i === 0,
      }).exec();
    }

    return this.getLexicalItemById(lexicalItemId);
  }

  // ==================== EXAMPLE CRUD ====================

  /**
   * Thêm example vào meaning
   */
  @ValidateObjectId()
  async addExampleToMeaning(meaningId: string, dto: CreateExampleDto) {
    const meaning = await this.meaningModel.findById(meaningId).exec();
    if (!meaning) throw new NotFoundException(`Không tìm thấy nghĩa ${meaningId}`);

    const example = await this.exampleModel.create({
      lexical_item_id: meaning.lexical_item_id,
      meaning_id: meaningId,
      sentence_en: dto.sentence_en,
      sentence_vi: dto.sentence_vi,
      usage_notes: dto.usage_notes,
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      status: 'ACTIVE',
    });

    return example;
  }

  /**
   * Cập nhật example
   */
  @ValidateObjectId()
  async updateExample(id: string, dto: UpdateExampleDto) {
    const example = await this.exampleModel.findById(id).exec();
    if (!example) throw new NotFoundException(`Không tìm thấy ví dụ ${id}`);

    const updateData: Record<string, unknown> = {};
    if (dto.sentence_en !== undefined) updateData.sentence_en = dto.sentence_en;
    if (dto.sentence_vi !== undefined) updateData.sentence_vi = dto.sentence_vi;
    if (dto.usage_notes !== undefined) updateData.usage_notes = dto.usage_notes;
    if (dto.difficulty_level !== undefined) updateData.difficulty_level = dto.difficulty_level;
    if (dto.audio_url !== undefined) updateData.audio_url = dto.audio_url;
    if (dto.is_verified !== undefined) updateData.is_verified = dto.is_verified;

    await this.exampleModel.findByIdAndUpdate(id, updateData).exec();
    return this.exampleModel.findById(id).exec();
  }

  /**
   * Xóa example
   */
  @ValidateObjectId()
  async deleteExample(id: string) {
    const example = await this.exampleModel.findById(id).exec();
    if (!example) throw new NotFoundException(`Không tìm thấy ví dụ ${id}`);

    await this.exampleModel.findByIdAndUpdate(id, { isDeleted: true }).exec();
    return { success: true, message: 'Đã xóa ví dụ' };
  }

  // ==================== TOPICS ====================

  async createTopic(dto: CreateTopicDto) {
    return this.topicModel.create({
      name_en: dto.name_en,
      name_vi: dto.name_vi,
      slug: dto.slug,
      description_en: dto.description_en,
      description_vi: dto.description_vi,
      parent_topic_id: dto.parent_topic_id,
      cefr_level: dto.cefr_level,
      icon_url: dto.icon_url,
      cover_image_url: dto.cover_image_url,
      status: 'ACTIVE',
    });
  }

  async getAllTopics(cefrLevel?: string) {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.topicModel.find(filter).sort({ display_order: 1 }).exec();
  }

  @ValidateObjectId()
  async getTopicById(id: string) {
    const topic = await this.topicModel.findById(id).exec();
    if (!topic) throw new NotFoundException(`Không tìm thấy chủ đề ${id}`);

    const itemTopics = await this.itemTopicModel.find({ topic_id: id }).exec();
    return { ...topic.toObject(), lexical_items_count: itemTopics.length };
  }
}
