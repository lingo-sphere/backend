/**
 * @file lexical.service.ts
 * @description Service quản lý từ vựng - Sử dụng schema Vocabulary (embedded)
 *
 * Schema mới gộp lexical_items + meanings + examples thành 1 collection
 */

import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { Vocabulary, VocabularyDocument, VocabularyModel } from '@apps/vocabulary-service/src/schemas/vocabulary.schema';
import { VocabularySearchHistory, VocabularySearchHistoryDocument, VocabularySearchHistoryModel } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import { Topic, TopicDocument, TopicModel } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { LexicalItemTopic, LexicalItemTopicDocument, LexicalItemTopicModel } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia, prepareImportedMedia } from '@libs/common/src/utils/managed-media.util';
import {
  generateLookupFallbackCandidates,
  normalizeLookupQuery,
} from './lookup-normalization.util';

@Injectable()
export class LexicalService {
  private readonly logger = new Logger(LexicalService.name);

  constructor(
    private readonly discovery: DiscoveryClientService,
    @InjectModel(Vocabulary.name) private readonly vocabularyModel: VocabularyModel,
    @InjectModel(VocabularySearchHistory.name) private readonly searchHistoryModel: VocabularySearchHistoryModel,
    @InjectModel(Topic.name) private readonly topicModel: TopicModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
  ) { }

  // ==================== TOPIC SYNC HELPER ====================

  /**
   * Đồng bộ danh sách chủ đề (topics) cho từ vựng trong bảng lexical_item_topics
   */
  async syncLexicalItemTopics(lexicalItemId: string, topicIds: string[]) {
    try {
      const { Types } = await import('mongoose');
      const validTopicIds = (topicIds || []).filter((id) => Types.ObjectId.isValid(id));

      const existingLinks = await this.itemTopicModel.find({
        $or: [
          { lexical_item_id: lexicalItemId },
          ...(Types.ObjectId.isValid(lexicalItemId) ? [{ lexical_item_id: new Types.ObjectId(lexicalItemId) as any }] : []),
        ],
      }).exec();

      const existingActiveLinks = existingLinks.filter((l) => !l.isDeleted);
      const existingActiveTopicIds = existingActiveLinks.map((l) => l.topic_id.toString());

      // Gỡ bỏ các chủ đề không còn nằm trong danh sách
      const toRemove = existingActiveTopicIds.filter((tid) => !validTopicIds.includes(tid));
      for (const tid of toRemove) {
        await this.itemTopicModel.updateMany(
          {
            $or: [
              { lexical_item_id: lexicalItemId },
              ...(Types.ObjectId.isValid(lexicalItemId) ? [{ lexical_item_id: new Types.ObjectId(lexicalItemId) as any }] : []),
            ],
            topic_id: new Types.ObjectId(tid),
            isDeleted: { $ne: true },
          },
          { $set: { isDeleted: true } },
        );
        await this.topicModel.updateOne(
          { _id: new Types.ObjectId(tid), lexical_count: { $gt: 0 } },
          { $inc: { lexical_count: -1 } },
        );
      }

      // Thêm mới hoặc kích hoạt lại chủ đề
      for (let i = 0; i < validTopicIds.length; i++) {
        const tid = validTopicIds[i];
        const isPrimary = i === 0;
        const existing = existingLinks.find((l) => l.topic_id.toString() === tid);

        if (existing) {
          const wasDeleted = existing.isDeleted;
          if (wasDeleted || existing.is_primary !== isPrimary) {
            await this.itemTopicModel.updateOne(
              { _id: existing._id },
              { $set: { isDeleted: false, is_primary: isPrimary } },
            );
            if (wasDeleted) {
              await this.topicModel.updateOne(
                { _id: new Types.ObjectId(tid) },
                { $inc: { lexical_count: 1 } },
              );
            }
          }
        } else {
          await this.itemTopicModel.create({
            lexical_item_id: lexicalItemId,
            topic_id: new Types.ObjectId(tid),
            is_primary: isPrimary,
            relevance_score: 1.0,
            isDeleted: false,
          });
          await this.topicModel.updateOne(
            { _id: new Types.ObjectId(tid) },
            { $inc: { lexical_count: 1 } },
          );
        }
      }
    } catch (err: any) {
      this.logger.error(`[syncLexicalItemTopics] Lỗi khi đồng bộ topic cho từ ${lexicalItemId}: ${err?.message}`);
    }
  }

  // ==================== VOCABULARY CRUD ====================

  /** Keep meaning_index compatible with existing cards, memory and session history. */
  private async assertMeaningChanges(vocab: any, next: any[]) {
    // Allow admins to freely edit pending user-contributed words before approval
    if (!vocab?.a && !vocab?.v) return;
    const previous = vocab.m || [];
    const identity = (m: any) => JSON.stringify([String(m?.p || 'noun').toLowerCase(), String(m?.d || '').trim()]);
    const changed = previous.flatMap((meaning: any, index: number) =>
      !next[index] || identity(meaning) !== identity(next[index]) ? [index] : [],
    );
    if (!changed.length) return;
    const id = String(vocab._id);
    const { Types } = await import('mongoose');
    const ids: any[] = [id, ...(Types.ObjectId.isValid(id) ? [new Types.ObjectId(id)] : [])];
    const indexFilter = changed.includes(0)
      ? { $or: [{ meaning_index: { $in: changed } }, { meaning_index: { $exists: false } }, { meaning_index: null }] }
      : { meaning_index: { $in: changed } };
    const reference = { lexical_item_id: { $in: ids }, ...indexFilter };
    const db = this.vocabularyModel.db;
    const refs = await Promise.all([
      ...['flashcards', 'user_vocabulary_items', 'user_vocabulary_progress', 'user_wrong_words', 'review_session_items'].map(collection => db.collection(collection).findOne(reference, { projection: { _id: 1 } })),
      db.collection('review_sessions').findOne({
        $or: [
          { 'learning_state.items': { $elemMatch: reference } },
          { queue_items: { $elemMatch: reference } },
        ]
      }, { projection: { _id: 1 } }),
    ]);
    if (refs.some(Boolean)) throw new ConflictException('Không thể xóa, đổi vị trí hoặc thay định nghĩa/loại từ của nghĩa đã có thẻ hoặc lịch sử học. Hãy giữ nghĩa cũ và thêm nghĩa mới ở cuối.');
  }

  private async writeVocabulary(vocab: any, data: any) {
    // Comparing hydrated arrays would reject legacy rows whose nested defaults
    // have never been persisted. Use the document version for meaning writes.
    const revision = vocab.__v === undefined ? { $exists: false } : vocab.__v;
    const updated = await this.vocabularyModel.findOneAndUpdate(
      { _id: vocab._id, ...(data.m ? { __v: revision } : {}) },
      { $set: data, ...(data.m ? { $inc: { __v: 1 } } : {}) },
    );
    if (!updated) throw new ConflictException('Từ vựng đã thay đổi. Hãy tải lại trước khi lưu.');
  }

  /**
   * Tạo vocabulary mới
   */
  async create(dto: any) {
    await confirmContentMedia(this.discovery, { ...dto, audio_url_us: dto.us ?? dto.audio_url_us, audio_url_uk: dto.uk ?? dto.audio_url_uk });
    const rawWord = dto.w || dto.word;
    if (!rawWord || !rawWord.trim()) {
      throw new BadRequestException('Vui lòng nhập từ vựng');
    }

    const wordLowercase = rawWord.toLowerCase().trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');

    // Chỉ chặn trùng với từ đang active trong kho hoặc đang chờ duyệt (không chặn từ user_private)
    const existing = await this.vocabularyModel.findOne({
      wl: wordLowercase,
      isDeleted: { $ne: true },
      $or: [{ a: true }, { src: 'user_contributed' }],
    }).lean().exec();
    if (existing) {
      throw new BadRequestException(`Từ "${rawWord}" đã tồn tại trong hệ thống`);
    }

    // Tạo slug
    const slug = wordLowercase.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

    const cefr = dto.l || dto.cefr_level || 'A1';
    const lexicalType = dto.t || dto.lexical_type || 'word';
    const pronunciation = dto.p !== undefined ? dto.p : dto.pronunciation;
    const audioUs = dto.us !== undefined ? dto.us : dto.audio_url_us;
    const audioUk = dto.uk !== undefined ? dto.uk : dto.audio_url_uk;

    // Sắp xếp meanings
    const rawMeanings = dto.m || dto.meanings || [];
    const meanings = rawMeanings.map((m: any, idx: number) => ({
      o: m.o || m.meaning_order || idx + 1,
      p: (m.p || m.part_of_speech || 'noun').toLowerCase(),
      d: m.d || m.definition_vi || m.definition_en || '',
      sm: m.sm || m.short_meaning_vi || (m.d || m.definition_vi || '').substring(0, 80),
      syn: m.syn || m.synonyms || [],
      ant: m.ant || m.antonyms || [],
      col: m.col || m.collocations || [],
      pri: m.pri !== undefined ? m.pri : (m.is_primary !== undefined ? m.is_primary : idx === 0),
      lvl: m.lvl || m.cefr_level || cefr,
      dom: m.dom || m.domain,
      ex: (m.ex || m.examples || []).map((e: any) =>
        typeof e === 'string'
          ? { e: e, v: '' }
          : { e: e.e || e.sentence_en || '', v: e.v || e.sentence_vi || '' }
      ),
    }));

    const vocabulary = await this.vocabularyModel.create({
      w: rawWord.trim(),
      wl: wordLowercase,
      s: slug,
      t: lexicalType,
      p: pronunciation,
      l: cefr,
      r: true,
      v: dto.v !== undefined ? dto.v : (dto.is_verified !== undefined ? dto.is_verified : false),
      a: dto.a !== undefined ? dto.a : (dto.is_active !== undefined ? dto.is_active : true),
      src: dto.src || dto.source || 'curated',
      us: audioUs,
      uk: audioUk,
      m: meanings,
    });

    const topicIds = dto.topic_ids || dto.topicIds;
    if (Array.isArray(topicIds) && topicIds.length > 0) {
      await this.syncLexicalItemTopics(vocabulary._id.toString(), topicIds);
    }

    return this.findById(vocabulary._id.toString());
  }

  /**
   * Tìm vocabulary theo ID
   * Note: Dùng raw collection vì soft-delete plugin có thể filter document
   */
  @ValidateObjectId()
  async findById(id: string) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }
    const formatted: any = this.formatResponse(vocab);

    // Lấy thông tin topics liên kết
    try {
      const { Types } = await import('mongoose');
      const itemTopics: any[] = await this.itemTopicModel.find({
        $or: [
          { lexical_item_id: id },
          ...(Types.ObjectId.isValid(id) ? [{ lexical_item_id: new Types.ObjectId(id) as any }] : [])
        ],
        isDeleted: { $ne: true },
      }).lean().exec();

      if (itemTopics.length > 0) {
        const topicObjectIds = itemTopics
          .map((it: any) => it.topic_id?.toString())
          .filter(Boolean)
          .map((tid: string) => new Types.ObjectId(tid));

        const topics: any[] = await this.topicModel.find({
          _id: { $in: topicObjectIds },
          isDeleted: { $ne: true },
        }).lean().exec();

        const topicMap = new Map<string, any>(topics.map((t: any) => [t._id.toString(), t]));

        formatted.topic_ids = itemTopics.map((it: any) => it.topic_id?.toString());
        formatted.topics = itemTopics.map((it: any) => {
          const tId = it.topic_id?.toString();
          const t = topicMap.get(tId);
          return {
            _id: tId,
            id: tId,
            name_en: t?.name_en || '',
            name_vi: t?.name_vi || '',
            slug: t?.slug || '',
            cefr_level: t?.cefr_level || '',
            is_primary: Boolean(it.is_primary),
          };
        });
      } else {
        formatted.topic_ids = [];
        formatted.topics = [];
      }
    } catch (err: any) {
      this.logger.error(`Error loading topics for vocab ${id}: ${err.message}`);
      formatted.topic_ids = [];
      formatted.topics = [];
    }

    return formatted;
  }

  /**
   * Helper: Tìm vocabulary theo ID, bypass soft-delete plugin filter
   */
  private async findVocabByIdRaw(id: string): Promise<any> {
    const { Types } = await import('mongoose');
    let vocab: any = null;

    try {
      const objectId = new Types.ObjectId(id);
      vocab = await this.vocabularyModel.findOne({ _id: objectId }).exec();
      this.logger.log(`[findVocabByIdRaw] Method 1 - vocab.w=${vocab?.w}, vocab.p=${vocab?.p}`);
    } catch (e) {
      this.logger.error(`[findById] Invalid ObjectId: ${id}`);
    }

    // Fallback: raw collection nếu soft-delete plugin filter ra
    if (!vocab) {
      this.logger.log(`[findVocabByIdRaw] Method 1 failed, trying raw collection`);
      const rawDoc = await this.vocabularyModel.db.collection('vocabularies').findOne({ _id: id as any });
      this.logger.log(`[findVocabByIdRaw] Raw doc found: ${rawDoc ? 'YES w=' + rawDoc.w + ', p=' + rawDoc.p : 'NO'}`);
      if (rawDoc) {
        vocab = await this.vocabularyModel.hydrate(rawDoc);
      }
    }

    return vocab;
  }

  /**
   * Tìm vocabulary theo word
   */
  async findByWord(word: string) {
    const query = word.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const vocab = await this.vocabularyModel.findOne({ wl: query, a: true, isDeleted: { $ne: true } })
      || await this.vocabularyModel.findOne({ search_aliases: query, a: true, isDeleted: { $ne: true } }).sort({ wl: -1 });
    if (!vocab) {
      throw new NotFoundException(`Không tìm thấy từ "${word}"`);
    }
    return this.formatResponse(vocab);
  }

  /**
   * Cập nhật vocabulary
   */
  @ValidateObjectId()
  async update(id: string, dto: any) {
    await confirmContentMedia(this.discovery, { ...dto, audio_url_us: dto.us ?? dto.audio_url_us, audio_url_uk: dto.uk ?? dto.audio_url_uk }, id);
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    const updateData: any = {};

    const wordVal = dto.w !== undefined ? dto.w : dto.word;
    if (wordVal !== undefined) {
      updateData.w = wordVal.trim();
      updateData.wl = wordVal.toLowerCase().trim();
      updateData.s = wordVal.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    }
    const tVal = dto.t !== undefined ? dto.t : dto.lexical_type;
    if (tVal !== undefined) updateData.t = tVal;
    const pVal = dto.p !== undefined ? dto.p : dto.pronunciation;
    if (pVal !== undefined) updateData.p = pVal;
    const lVal = dto.l !== undefined ? dto.l : dto.cefr_level;
    if (lVal !== undefined) updateData.l = lVal;
    if (dto.v !== undefined) updateData.v = dto.v;
    if (dto.a !== undefined) updateData.a = dto.a;
    const usVal = dto.us !== undefined ? dto.us : dto.audio_url_us;
    if (usVal !== undefined) updateData.us = usVal;
    const ukVal = dto.uk !== undefined ? dto.uk : dto.audio_url_uk;
    if (ukVal !== undefined) updateData.uk = ukVal;

    const rawMeanings = dto.m !== undefined ? dto.m : dto.meanings;
    if (rawMeanings !== undefined && !Array.isArray(rawMeanings)) throw new BadRequestException('Danh sách nghĩa không hợp lệ');
    if (rawMeanings !== undefined && Array.isArray(rawMeanings)) {
      updateData.m = rawMeanings.map((m: any, idx: number) => ({
        o: m.o || m.meaning_order || idx + 1,
        p: (m.p || m.part_of_speech || 'noun').toLowerCase(),
        d: m.d || m.definition_vi || m.definition_en || '',
        sm: m.sm || m.short_meaning_vi || (m.d || m.definition_vi || '').substring(0, 80),
        syn: m.syn || m.synonyms || [],
        ant: m.ant || m.antonyms || [],
        col: m.col || m.collocations || [],
        pri: m.pri !== undefined ? m.pri : (m.is_primary !== undefined ? m.is_primary : idx === 0),
        lvl: m.lvl || m.cefr_level || updateData.l || 'A1',
        dom: m.dom || m.domain || null,
        ex: (m.ex || m.examples || []).map((e: any) =>
          typeof e === 'string'
            ? { e: e, v: '' }
            : { e: e.e || e.sentence_en || '', v: e.v || e.sentence_vi || '' }
        ),
      }));
    }

    if (Object.keys(updateData).length > 0) {
      if (updateData.m) await this.assertMeaningChanges(vocab, updateData.m);
      await this.writeVocabulary(vocab, updateData);
    }

    const topicIds = dto.topic_ids !== undefined ? dto.topic_ids : dto.topicIds;
    if (topicIds !== undefined && Array.isArray(topicIds)) {
      await this.syncLexicalItemTopics(id, topicIds);
    }

    return this.findById(id);
  }

  /**
   * Xóa mềm vocabulary
   */
  @ValidateObjectId()
  async delete(id: string) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    await this.vocabularyModel.findByIdAndUpdate(id, {
      isDeleted: true,
      deletedAt: new Date(),
      a: false,
    });

    return { success: true, message: `Đã xóa từ "${vocab.w}"` };
  }

  /**
   * Người học đóng góp từ mới vào từ điển (chờ admin duyệt, mặc định a=false, v=false)
   */
  async contribute(dto: any) {
    const rawWord = dto.w || dto.word;
    if (!rawWord || !rawWord.trim()) {
      throw new BadRequestException('Vui lòng nhập từ vựng');
    }

    const wordLowercase = rawWord.toLowerCase().trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
    const existing = await this.vocabularyModel.findOne({
      wl: wordLowercase,
      isDeleted: { $ne: true },
      $or: [{ a: true }, { src: 'user_contributed' }],
    }).lean().exec();
    if (existing) {
      if (existing.a) {
        throw new ConflictException(`Từ "${rawWord.trim()}" đã có trong từ điển hệ thống`);
      }
      throw new ConflictException(`Từ "${rawWord.trim()}" đã được đóng góp và đang chờ quản trị viên duyệt`);
    }

    const rawMeanings = dto.m || dto.meanings || [];
    if (!Array.isArray(rawMeanings) || rawMeanings.length === 0) {
      throw new BadRequestException('Vui lòng nhập ít nhất 1 nghĩa cho từ vựng');
    }

    return this.create({
      ...dto,
      w: rawWord.trim(),
      v: false,
      a: false,
      src: 'user_contributed',
    });
  }

  /**
   * Danh sách từ vựng do người dùng đóng góp đang chờ duyệt (Admin)
   */
  async listPendingContributions(dto: { q?: string; page?: number; limit?: number }) {
    const page = Math.max(1, Number(dto.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(dto.limit) || 20));
    const filter: any = {
      isDeleted: { $ne: true },
      a: false,
      src: 'user_contributed',
    };

    if (dto.q && dto.q.trim()) {
      const searchTerm = dto.q.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
      filter.wl = { $regex: this.escapeRegex(searchTerm), $options: 'i' };
    }

    const [docs, total] = await Promise.all([
      this.vocabularyModel
        .find(filter)
        .sort({ created_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.vocabularyModel.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => this.formatResponse(d)),
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Admin duyệt từ vựng đóng góp vào kho từ điển chính thức
   */
  @ValidateObjectId()
  async approveContribution(id: string) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }
    if (!Array.isArray(vocab.m) || vocab.m.length === 0) {
      throw new BadRequestException('Từ vựng cần có ít nhất 1 nghĩa trước khi duyệt');
    }

    const duplicateActive = await this.vocabularyModel.findOne({
      _id: { $ne: vocab._id },
      wl: vocab.wl,
      a: true,
      isDeleted: { $ne: true },
    }).lean().exec();
    if (duplicateActive) {
      throw new ConflictException(`Từ "${vocab.w}" đã tồn tại trong kho từ điển chính thức`);
    }

    await this.vocabularyModel.collection.updateOne(
      { _id: vocab._id },
      { $set: { a: true, v: true, updated_at: new Date() } },
    );

    return this.findById(id);
  }

  /**
   * Admin từ chối đưa vào từ điển chung, giữ riêng trong sổ tay của người đã tạo (src = 'user_private')
   */
  @ValidateObjectId()
  async rejectContribution(id: string) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }
    if (vocab.a) {
      throw new BadRequestException('Từ vựng đã được duyệt chính thức, không thể từ chối');
    }

    const idStr = String(vocab._id);
    await Promise.all([
      this.vocabularyModel.collection.updateOne(
        { _id: vocab._id },
        { $set: { a: false, v: false, src: 'user_private', updated_at: new Date() } },
      ),
      this.itemTopicModel.deleteMany({ lexical_item_id: idStr }),
    ]);

    return {
      success: true,
      message: `Đã từ chối đưa "${vocab.w}" vào từ điển chung (vẫn giữ riêng trong sổ tay người tạo)`,
    };
  }

  /**
   * Nhập hàng loạt từ vựng từ CSV / Excel / JSON (Admin)
   */
  async bulkImport(items: any[]) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('Danh sách từ vựng nhập vào không được rỗng');
    }
    if (items.length > 200) {
      throw new BadRequestException('Mỗi lượt nhập tối đa 200 từ vựng');
    }
    items = await prepareImportedMedia(items, async keys => {
      const result = await this.discovery.callService<{ assets: any[] }>('media', '/media/internal/assets/resolve-many', {
        method: 'POST', timeout: 60000, throwOnHttpError: true, body: { keys },
      });
      if (!result) throw new BadRequestException('Media-service chưa sẵn sàng để kiểm tra dữ liệu nhập');
      return result;
    });

    let success = 0;
    let duplicate = 0;
    let failed = 0;
    const createdItems: Array<{
      id: string;
      word: string;
      cefr_level: string;
      needs_audio_us: boolean;
      needs_audio_uk: boolean;
    }> = [];
    const errors: Array<{ index: number; word: string; reason: string }> = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i] || {};
      const rawWord = String(item.w || item.word || '').trim();
      if (!rawWord) {
        failed++;
        errors.push({ index: i, word: '', reason: 'Thiếu từ vựng' });
        continue;
      }

      const wordLowercase = rawWord.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
      const existing = await this.vocabularyModel
        .findOne({
          wl: wordLowercase,
          isDeleted: { $ne: true },
          $or: [{ a: true }, { src: 'user_contributed' }],
        })
        .lean()
        .exec();

      if (existing) {
        duplicate++;
        errors.push({ index: i, word: rawWord, reason: 'Từ đã tồn tại trong hệ thống' });
        continue;
      }

      const rawMeanings = Array.isArray(item.m) ? item.m : Array.isArray(item.meanings) ? item.meanings : [];
      const hasValidMeaning = rawMeanings.some(
        (m: any) => String(m?.d || m?.definition_vi || m?.definition_en || m?.sm || m?.short_meaning_vi || '').trim().length > 0,
      );
      if (!hasValidMeaning) {
        failed++;
        errors.push({ index: i, word: rawWord, reason: 'Thiếu định nghĩa hợp lệ' });
        continue;
      }

      try {
        const created = await this.create({
          ...item,
          w: rawWord,
          v: item.v !== undefined ? item.v : true,
          a: item.a !== undefined ? item.a : true,
          src: item.src || item.source || 'curated',
        });
        success++;
        createdItems.push({
          id: created.id,
          word: created.word || rawWord,
          cefr_level: created.cefr_level || 'B1',
          needs_audio_us: !created.audio_url_us,
          needs_audio_uk: !created.audio_url_uk,
        });
      } catch (err: any) {
        failed++;
        errors.push({
          index: i,
          word: rawWord,
          reason: err?.message || 'Lỗi tạo từ vựng',
        });
      }
    }

    return {
      total: items.length,
      success,
      duplicate,
      failed,
      createdItems,
      errors,
    };
  }

  /**
   * Lấy chi tiết vocabulary theo ID (alias cho findById)
   */
  async getLexicalItemById(id: string) {
    return this.findById(id);
  }

  // Debug method
  async debugVocab(id: string) {
    const { Types } = await import('mongoose');

    const result: any = {
      originalId: id,
      idLength: id.length,
      isValidObjectId: Types.ObjectId.isValid(id),
    };

    // Try findById
    try {
      const byFindById = await this.vocabularyModel.findById(id).lean().exec();
      result.byFindById = byFindById ? { _id: byFindById._id?.toString(), w: byFindById.w } : null;
    } catch (e: any) {
      result.byFindByIdError = e.message;
    }

    // Try findOne by _id string
    try {
      const byStringId = await this.vocabularyModel.findOne({ _id: id }).lean().exec();
      result.byStringId = byStringId ? { _id: byStringId._id?.toString(), w: byStringId.w } : null;
    } catch (e: any) {
      result.byStringIdError = e.message;
    }

    // Try findOne by id field
    try {
      const byIdField = await this.vocabularyModel.findOne({ id: id }).lean().exec();
      result.byIdField = byIdField ? { _id: byIdField._id?.toString(), w: byIdField.w } : null;
    } catch (e: any) {
      result.byIdFieldError = e.message;
    }

    // Sample some documents to see the format
    const samples = await this.vocabularyModel.find().limit(3).lean().exec();
    result.sampleDocs = samples.map(s => ({
      _id: s._id?.toString(),
      _idLength: s._id?.toString()?.length,
      w: s.w
    }));

    return result;
  }

  /**
   * Cập nhật vocabulary (alias cho update)
   */
  @ValidateObjectId()
  async updateLexicalItem(id: string, dto: any) {
    return this.update(id, dto);
  }

  /**
   * Xóa vocabulary (alias cho delete)
   */
  @ValidateObjectId()
  async deleteLexicalItem(id: string) {
    return this.delete(id);
  }

  // ==================== LIST & SEARCH ====================

  /**
   * Danh sách vocabulary với phân trang
   */
  async list(dto: {
    q?: string;
    search?: string;
    l?: string;
    cefr_level?: string;
    t?: string;
    lexical_type?: string;
    p?: string;
    part_of_speech?: string;
    page?: number;
    limit?: number;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    view?: 'full' | 'summary' | 'minimal';
    cursor?: string;
  }) {
    const rawSearch = dto.q || dto.search;
    const effectiveLevel = dto.l || dto.cefr_level;
    const effectiveType = dto.t || dto.lexical_type;
    const page = Math.max(1, Number(dto.page) || 1);
    const limit = Math.max(1, Number(dto.limit) || 10);
    const sort_order = dto.sort_order || 'asc';
    const view = dto.view || 'full';
    const cursor = dto.cursor;

    const filter: any = { isDeleted: { $ne: true }, a: true };

    if (rawSearch && rawSearch.trim()) {
      const searchTerm = rawSearch.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
      const prefix = { $regex: `^${this.escapeRegex(searchTerm)}`, $options: 'i' };
      filter.$or = [{ wl: prefix }, { search_aliases: prefix }];
    }
    const effectiveLevels = parseCsvFilter(effectiveLevel).map((lv) => lv.toUpperCase());
    if (effectiveLevels.length > 0) {
      filter.l = toMongoStringFilter(effectiveLevels);
    }
    if (effectiveType) {
      filter.t = effectiveType;
    }

    // Projection - chỉ lấy fields cần thiết
    // Full view: lấy tất cả fields (không cần projection)
    const projection: any = {};
    if (view === 'minimal') {
      projection.w = 1;
      projection.wl = 1;
      projection.l = 1;
      projection._id = 1;
    } else if (view === 'summary') {
      projection.w = 1;
      projection.wl = 1;
      projection.p = 1;
      projection.l = 1;
      projection.t = 1;
      projection._id = 1;
    }
    // view = 'full' → projection = {} (lấy tất cả)

    // Cursor-based pagination
    if (cursor) {
      filter._id = { $gt: cursor };
    }

    const sortDirection = sort_order === 'desc' ? -1 : 1;
    let sortField = 'wl';
    if (dto.sort_by === 'cefr' || dto.sort_by === 'cefr_level' || dto.sort_by === 'l') {
      sortField = 'l';
    } else if (dto.sort_by === 'lexical_type' || dto.sort_by === 't') {
      sortField = 't';
    } else if (dto.sort_by === 'created_at' || dto.sort_by === 'createdAt') {
      sortField = 'created_at';
    } else {
      sortField = 'wl';
    }
    const sortOptions: any = { [sortField]: sortDirection };

    const query = this.vocabularyModel
      .find(filter, projection)
      .sort(sortOptions)
      .limit(limit);

    // Skip cho pagination
    if (!cursor && page > 1) {
      query.skip((page - 1) * limit);
    }

    const [data, total] = await Promise.all([
      query.exec(),
      this.vocabularyModel.countDocuments(filter),
    ]);

    // Get next cursor
    const nextCursor = data.length > 0 ? data[data.length - 1]._id.toString() : null;

    return {
      data: data.map(v => this.formatResponse(v, { view })),
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
      has_next: page < Math.ceil(total / limit) || !!nextCursor,
      has_prev: page > 1,
      next_cursor: nextCursor,
      loaded: data.length,
    };
  }

  // ==================== MEANING OPERATIONS ====================

  /**
   * Thêm meaning vào vocabulary
   */
  @ValidateObjectId()
  async addMeaning(id: string, dto: {
    p?: string;
    d: string;
    sm?: string;
    ex?: Array<{ e: string; v: string }>;
  }) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    const meaningOrder = (vocab.m?.length || 0) + 1;
    const newMeaning = {
      o: meaningOrder,
      p: dto.p || 'noun',
      d: dto.d,
      sm: dto.sm || dto.d.substring(0, 80),
      syn: [],
      ant: [],
      col: [],
      pri: meaningOrder === 1,
      lvl: vocab.l,
      dom: null,
      ex: (dto.ex || []).map(e => ({ e: e.e, v: e.v })),
    };

    const meanings = [...(vocab.m || []), newMeaning];

    if (meaningOrder === 1) {
      meanings.forEach((m, i) => m.pri = i === 0);
    }

    await this.writeVocabulary(vocab, { m: meanings });
    return this.findById(id);
  }

  /**
   * Cập nhật meaning
   */
  @ValidateObjectId()
  async updateMeaning(id: string, meaningIndex: number, dto: {
    p?: string;
    d?: string;
    sm?: string;
  }) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    if (!vocab.m || !vocab.m[meaningIndex]) {
      throw new NotFoundException(`Không tìm thấy nghĩa thứ ${meaningIndex + 1}`);
    }

    const meanings = vocab.m.map((m: any) => m.toObject ? m.toObject() : { ...m });
    if (dto.p !== undefined) meanings[meaningIndex].p = dto.p;
    if (dto.d !== undefined) {
      meanings[meaningIndex].d = dto.d;
      meanings[meaningIndex].sm = dto.sm || dto.d.substring(0, 80);
    }
    if (dto.sm !== undefined) meanings[meaningIndex].sm = dto.sm;

    await this.assertMeaningChanges(vocab, meanings);
    await this.writeVocabulary(vocab, { m: meanings });
    return this.findById(id);
  }

  /**
   * Xóa meaning
   */
  @ValidateObjectId()
  async deleteMeaning(id: string, meaningIndex: number) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    if (!vocab.m || !vocab.m[meaningIndex]) {
      throw new NotFoundException(`Không tìm thấy nghĩa thứ ${meaningIndex + 1}`);
    }

    const meanings = vocab.m.filter((_, i) => i !== meaningIndex).map((m: any) => m.toObject ? m.toObject() : { ...m });
    meanings.forEach((m, i) => {
      m.o = i + 1;
      m.pri = i === 0;
    });

    await this.assertMeaningChanges(vocab, meanings);
    await this.writeVocabulary(vocab, { m: meanings });
    return this.findById(id);
  }

  /**
   * Thêm example vào meaning
   */
  @ValidateObjectId()
  async addExample(id: string, meaningIndex: number, dto: { e: string; v: string }) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    if (!vocab.m || !vocab.m[meaningIndex]) {
      throw new NotFoundException(`Không tìm thấy nghĩa thứ ${meaningIndex + 1}`);
    }

    const meanings = vocab.m.map((m: any) => m.toObject ? m.toObject() : { ...m });
    meanings[meaningIndex].ex = [...(meanings[meaningIndex].ex || []), { e: dto.e, v: dto.v }];

    await this.writeVocabulary(vocab, { m: meanings });
    return this.findById(id);
  }

  // ==================== FORMAT RESPONSE ====================

  /**
   * Format response - chuyển đổi từ internal format sang API response
   */
  private formatResponse(vocab: any, options?: { view?: 'full' | 'summary' | 'minimal' }) {
    const view = options?.view || 'full';

    // Minimal view
    if (view === 'minimal') {
      return {
        _id: vocab._id,
        word: vocab.w,
        cefr_level: vocab.l,
      };
    }

    // Summary view
    if (view === 'summary') {
      return {
        _id: vocab._id,
        word: vocab.w,
        word_lowercase: vocab.wl,
        pronunciation: vocab.p,
        cefr_level: vocab.l,
        lexical_type: vocab.t,
        primary_meaning: vocab.m?.find((m: any) => m.pri) || vocab.m?.[0] || null,
      };
    }

    // Full view
    const meanings_count = vocab.m?.length || 0;
    const examples_count = vocab.m?.reduce((sum: number, m: any) => sum + (m.ex?.length || 0), 0) || 0;

    return {
      id: vocab._id?.toString(),
      _id: vocab._id,
      word: vocab.w,
      word_lowercase: vocab.wl,
      slug: vocab.s,
      lexical_type: vocab.t,
      pronunciation: vocab.p,
      cefr_level: vocab.l,
      is_root_word: vocab.r,
      is_verified: vocab.v,
      is_active: vocab.a,
      source: vocab.src,
      base_word: vocab.base_word,
      search_aliases: vocab.search_aliases || [],
      usage_patterns: vocab.usage_patterns || [],
      audio_url_us: vocab.us,
      audio_url_uk: vocab.uk,
      meanings: (vocab.m || []).map((m: any) => ({
        meaning_order: m.o,
        part_of_speech: m.p,
        definition_en: m.d,  // Backend trả về dưới tên definition_en
        definition_vi: m.d,
        short_meaning_vi: m.sm,
        synonyms: m.syn || [],
        antonyms: m.ant || [],
        collocations: m.col || [],
        is_primary: m.pri,
        cefr_level: m.lvl,
        domain: m.dom,
        examples: (m.ex || []).map((ex: any) => ({
          sentence_en: ex.e,
          sentence_vi: ex.v,
        })),
      })),
      meanings_count,
      examples_count,
      created_at: vocab.created_at,
      updated_at: vocab.updated_at,
    };
  }

  // ==================== LOOKUP (Autocomplete) ====================

  /**
   * Tìm kiếm nhanh cho autocomplete/dropdown
   * Priority: EXACT > PREFIX > FUZZY
   * - Exact: wl === query
   * - Prefix: wl starts with query
   * - Fuzzy: Levenshtein distance <= 1
   */
  async lookup(query: string, limit: number = 8) {
    // Normalize query
    const normalizedQuery = normalizeLookupQuery(query);

    if (!normalizedQuery || normalizedQuery.length < 2) {
      return { query: normalizedQuery, results: [], total: 0 };
    }

    const results: any[] = [];
    const seen = new Set<string>();

    // 1. EXACT MATCH - Ưu tiên cao nhất
    const exactMatch = await this.vocabularyModel.findOne({
      wl: normalizedQuery,
      a: true,
      isDeleted: { $ne: true },
    }) || await this.vocabularyModel.findOne({
      search_aliases: normalizedQuery,
      a: true,
      isDeleted: { $ne: true },
    }).sort({ wl: -1 });

    if (exactMatch) {
      results.push(this.formatLookupResult(exactMatch, 'exact'));
      seen.add(exactMatch.wl);
    }

    // 1.5. LEMMA & UK/US SPELLING FALLBACK - Khi người học bấm vào từ chia thì, số nhiều, sở hữu cách hoặc biến thể Anh–Mỹ
    if (!exactMatch && results.length < limit) {
      const fallbackCandidates = generateLookupFallbackCandidates(normalizedQuery);
      if (fallbackCandidates.length > 0) {
        const candidateRank = new Map<string, number>();
        fallbackCandidates.forEach((cand, idx) => candidateRank.set(cand, idx));

        const fallbackDocs = await this.vocabularyModel
          .find({
            $or: [
              { wl: { $in: fallbackCandidates } },
              { search_aliases: { $in: fallbackCandidates } },
            ],
            a: true,
            isDeleted: { $ne: true },
          })
          .exec();

        fallbackDocs.sort((a, b) => {
          const rankOf = (doc: any) => {
            const wlRank = candidateRank.get(doc.wl);
            if (wlRank !== undefined) return wlRank;
            const aliasRanks = (doc.search_aliases || [])
              .map((al: string) => candidateRank.get(al))
              .filter((r: number | undefined): r is number => r !== undefined);
            return aliasRanks.length > 0 ? Math.min(...aliasRanks) + 0.5 : Number.MAX_SAFE_INTEGER;
          };
          return rankOf(a) - rankOf(b);
        });

        for (const vocab of fallbackDocs) {
          if (results.length >= limit) break;
          if (!seen.has(vocab.wl)) {
            results.push(this.formatLookupResult(vocab, 'exact'));
            seen.add(vocab.wl);
          }
        }
      }
    }

    // 2. PREFIX SEARCH - Tìm các từ bắt đầu bằng query
    if (results.length < limit) {
      const prefixMatches = await this.vocabularyModel
        .find({
          wl: { $regex: `^${this.escapeRegex(normalizedQuery)}`, $options: 'i' },
          a: true,
          isDeleted: { $ne: true },
        })
        .sort({ wl: 1 })
        .limit(limit - results.length)
        .exec();

      for (const vocab of prefixMatches) {
        if (!seen.has(vocab.wl)) {
          results.push(this.formatLookupResult(vocab, 'prefix'));
          seen.add(vocab.wl);
        }
      }
    }

    // Usage patterns and their aliases may place an object between the verb
    // and particle: "put someone up to something" -> "put up to".
    // Keep canonical prefix matches ahead of alias suggestions.
    if (results.length < limit) {
      const aliasMatches = await this.vocabularyModel
        .find({
          search_aliases: { $regex: `^${this.escapeRegex(normalizedQuery)}`, $options: 'i' },
          wl: { $nin: [...seen] },
          a: true,
          isDeleted: { $ne: true },
        })
        .sort({ wl: 1 })
        .limit(limit - results.length)
        .exec();
      for (const vocab of aliasMatches) {
        if (!seen.has(vocab.wl)) {
          results.push(this.formatLookupResult(vocab, 'prefix'));
          seen.add(vocab.wl);
        }
      }
    }

    // 3. FUZZY SEARCH - Chỉ khi prefix không đủ kết quả hoặc query có vẻ là typo
    // Chỉ chạy fuzzy cho query >= 4 ký tự
    if (results.length < limit && normalizedQuery.length >= 4) {
      // Tìm các từ có độ dài gần với query (length diff <= 2)
      const minLen = Math.max(2, normalizedQuery.length - 2);
      const maxLen = normalizedQuery.length + 2;

      const fuzzyMatches = await this.vocabularyModel
        .find({
          wl: {
            $regex: `^${this.escapeRegex(normalizedQuery.charAt(0))}`, // Cùng chữ cái đầu
            $options: 'i',
          },
          a: true,
          isDeleted: { $ne: true },
          $expr: {
            $and: [
              { $gte: [{ $strLenCP: '$wl' }, minLen] },
              { $lte: [{ $strLenCP: '$wl' }, maxLen] },
            ],
          },
        })
        .limit(50) // Giới hạn để filter bằng JS
        .exec();

      // Filter fuzzy bằng JS (đơn giản hơn index)
      for (const vocab of fuzzyMatches) {
        if (seen.has(vocab.wl)) continue;
        if (results.length >= limit) break;

        const distance = this.levenshteinDistance(normalizedQuery, vocab.wl);
        if (distance <= 1) {
          results.push(this.formatLookupResult(vocab, 'fuzzy'));
          seen.add(vocab.wl);
        }
      }
    }

    return {
      query: normalizedQuery,
      results,
      total: results.length,
    };
  }

  /**
   * Format vocabulary thành lookup result (nhẹ)
   */
  private formatLookupResult(vocab: any, matchType: 'exact' | 'prefix' | 'fuzzy') {
    // Lấy primary meaning hoặc meaning đầu tiên
    const primaryMeaning = vocab.m?.find((m: any) => m.pri) || vocab.m?.[0];

    // Lấy short meaning trước, fallback sang definition
    const meaning = primaryMeaning?.sm || primaryMeaning?.d || '';

    // Lấy các part of speech duy nhất
    const pos = [...new Set(vocab.m?.map((m: any) => m.p) || [])];

    return {
      id: vocab._id?.toString() || vocab.id,
      word: vocab.w,
      ipa: vocab.p || undefined,
      pos,
      cefr: vocab.l || undefined,
      meaning,
      matchType,
    };
  }

  /**
   * Escape special regex characters
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Calculate Levenshtein distance
   */
  private levenshteinDistance(a: string, b: string): number {
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  // ==================== SEARCH HISTORY ====================

  /**
   * Lấy lịch sử tìm kiếm của user
   */
  async getSearchHistory(userId: string, limit: number = 10) {
    const history = await this.searchHistoryModel
      .find({ user_id: userId, isDeleted: { $ne: true } })
      .sort({ created_at: -1 })
      .limit(limit)
      .exec();

    return {
      results: history.map((h) => ({
        _id: h._id?.toString(),
        vocabularyId: h.clicked_item_id,
        searchQuery: h.search_query,
        searchType: h.search_type,
        searchedAt: (h as VocabularySearchHistoryDocument & { created_at?: Date }).created_at,
      })),
      total: history.length,
    };
  }

  /**
   * Lưu lịch sử tìm kiếm (upsert - không tạo duplicate)
   * Tự động giới hạn chỉ 10 records gần nhất
   */
  async saveSearchHistory(userId: string, dto: {
    vocabularyId?: string;
    searchQuery?: string;
    searchType?: string;
  }) {
    // Chỉ lưu khi có vocabularyId hoặc searchQuery
    if (!dto.vocabularyId && !dto.searchQuery) {
      return { success: true, message: 'No data to save' };
    }

    // Nếu có vocabularyId, upsert theo user_id + clicked_item_id
    if (dto.vocabularyId) {
      const existing = await this.searchHistoryModel.findOne({
        user_id: userId,
        clicked_item_id: dto.vocabularyId,
      });

      if (existing) {
        // Update existing record - đưa lên đầu (update created_at)
        (existing as any).search_query = dto.searchQuery || existing.search_query;
        (existing as any).search_type = dto.searchType || existing.search_type;
        (existing as any).results_count = (existing.results_count || 0) + 1;
        (existing as any).created_at = new Date();
        await existing.save();
        await this.pruneSearchHistory(userId);
        return { success: true, id: existing._id?.toString() };
      }

      // Create new record
      const newHistory = await this.searchHistoryModel.create({
        user_id: userId,
        search_query: dto.searchQuery || '',
        results_count: 1,
        clicked_item_id: dto.vocabularyId,
        search_type: dto.searchType || 'EXACT',
      });

      // Prune old records
      await this.pruneSearchHistory(userId);

      return { success: true, id: newHistory._id?.toString() };
    }

    // Nếu chỉ có searchQuery (không click vào vocabulary)
    const newHistory = await this.searchHistoryModel.create({
      user_id: userId,
      search_query: dto.searchQuery,
      results_count: 0,
      search_type: dto.searchType || 'EXACT',
    });

    // Prune old records
    await this.pruneSearchHistory(userId);

    return { success: true, id: newHistory._id?.toString() };
  }

  private async pruneSearchHistory(userId: string, keepCount: number = 10) {
    const count = await this.searchHistoryModel.countDocuments({ user_id: userId });
    if (count > keepCount) {
      const recentRecords = await this.searchHistoryModel
        .find({ user_id: userId })
        .sort({ created_at: -1 })
        .limit(keepCount)
        .select('_id')
        .lean();

      const recentIds = recentRecords.map((r) => r._id);
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);

      await this.searchHistoryModel.deleteMany({
        user_id: userId,
        _id: { $nin: recentIds },
        created_at: { $lt: cutoffTime },
      });
    }
  }

  /**
   * Xóa một lịch sử tìm kiếm
   */
  @ValidateObjectId()
  async deleteSearchHistory(userId: string, historyId: string) {
    const history = await this.searchHistoryModel.findOne({
      _id: historyId as any,
      user_id: userId,
    });

    if (!history) {
      throw new NotFoundException('Không tìm thấy lịch sử tìm kiếm');
    }

    await this.searchHistoryModel.softDelete({ _id: historyId });
    return { success: true };
  }

  /**
   * Xóa tất cả lịch sử tìm kiếm của user
   */
  async clearSearchHistory(userId: string) {
    await this.searchHistoryModel.updateMany(
      { user_id: userId, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date() } },
    );
    return { success: true, message: 'Đã xóa lịch sử tìm kiếm' };
  }
}
