/**
 * @file lexical.service.ts
 * @description Service quản lý từ vựng - Sử dụng schema Vocabulary (embedded)
 *
 * Schema mới gộp lexical_items + meanings + examples thành 1 collection
 */

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { Vocabulary, VocabularyDocument, VocabularyModel } from '@apps/vocabulary-service/src/schemas/vocabulary.schema';
import { VocabularySearchHistory, VocabularySearchHistoryDocument, VocabularySearchHistoryModel } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';

@Injectable()
export class LexicalService {
  private readonly logger = new Logger(LexicalService.name);

  constructor(
    @InjectModel(Vocabulary.name) private readonly vocabularyModel: VocabularyModel,
    @InjectModel(VocabularySearchHistory.name) private readonly searchHistoryModel: VocabularySearchHistoryModel,
  ) { }

  // ==================== VOCABULARY CRUD ====================

  /**
   * Tạo vocabulary mới
   */
  async create(dto: {
    w: string;
    p?: string;
    l?: string;
    us?: string;
    uk?: string;
    m?: Array<{
      o?: number;
      p?: string;
      d: string;
      sm?: string;
      syn?: string[];
      ant?: string[];
      col?: string[];
      pri?: boolean;
      lvl?: string;
      dom?: string;
      ex?: Array<{ e: string; v: string }>;
    }>;
  }) {
    const wordLowercase = dto.w.toLowerCase().trim();

    // Kiểm tra từ đã tồn tại chưa
    const existing = await this.vocabularyModel.findOne({ wl: wordLowercase });
    if (existing) {
      throw new BadRequestException(`Từ "${dto.w}" đã tồn tại trong hệ thống`);
    }

    // Tạo slug
    const slug = wordLowercase.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

    // Sắp xếp meanings
    const meanings = (dto.m || []).map((m, idx) => ({
      o: m.o || idx + 1,
      p: m.p || 'noun',
      d: m.d,
      sm: m.sm || m.d.substring(0, 80),
      syn: m.syn || [],
      ant: m.ant || [],
      col: m.col || [],
      pri: m.pri ?? (idx === 0),
      lvl: m.lvl || dto.l || 'A1',
      dom: m.dom,
      ex: (m.ex || []).map(e => ({
        e: e.e,
        v: e.v,
      })),
    }));

    const vocabulary = await this.vocabularyModel.create({
      w: dto.w.trim(),
      wl: wordLowercase,
      s: slug,
      t: 'word',
      p: dto.p,
      l: dto.l || 'A1',
      r: true,
      v: false,
      a: true,
      us: dto.us,
      uk: dto.uk,
      m: meanings,
    });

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
    return this.formatResponse(vocab);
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
    const vocab = await this.vocabularyModel.findOne({ wl: word.toLowerCase() });
    if (!vocab) {
      throw new NotFoundException(`Không tìm thấy từ "${word}"`);
    }
    return this.formatResponse(vocab);
  }

  /**
   * Cập nhật vocabulary
   */
  @ValidateObjectId()
  async update(id: string, dto: {
    w?: string;
    t?: string;
    p?: string;
    l?: string;
    v?: boolean;
    a?: boolean;
    us?: string;
    uk?: string;
    m?: Array<any>;
  }) {
    const vocab = await this.findVocabByIdRaw(id);
    if (!vocab || vocab.isDeleted) {
      throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);
    }

    const updateData: any = {};

    if (dto.w !== undefined) {
      updateData.w = dto.w.trim();
      updateData.wl = dto.w.toLowerCase().trim();
      updateData.s = dto.w.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    }
    if (dto.t !== undefined) updateData.t = dto.t;
    if (dto.p !== undefined) updateData.p = dto.p;
    if (dto.l !== undefined) updateData.l = dto.l;
    if (dto.v !== undefined) updateData.v = dto.v;
    if (dto.a !== undefined) updateData.a = dto.a;
    if (dto.us !== undefined) updateData.us = dto.us;
    if (dto.uk !== undefined) updateData.uk = dto.uk;
    if (dto.m !== undefined) updateData.m = dto.m;

    await this.vocabularyModel.findByIdAndUpdate(id, updateData);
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
    l?: string;
    t?: string;
    p?: string;
    page?: number;
    limit?: number;
    sort_by?: string;
    sort_order?: 'asc' | 'desc';
    view?: 'full' | 'summary' | 'minimal';
    cursor?: string;
  }) {
    const {
      q,
      l,
      t,
      page = 1,
      limit = 20,
      sort_order = 'asc',
      view = 'full',
      cursor,
    } = dto;

    const filter: any = { isDeleted: { $ne: true }, a: true };

    if (q && q.trim()) {
      // Ưu tiên exact match trước, rồi prefix, rồi contains
      const searchTerm = q.trim().toLowerCase()
      // Tìm exact match hoặc bắt đầu bằng từ đó
      filter.wl = { $regex: `^${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, $options: 'i' }
    }
    if (l && l !== 'ALL') {
      filter.l = l.toUpperCase();
    }
    if (t) {
      filter.t = t;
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

    // Sort theo bảng chữ cái (wl = word_lowercase)
    const sortOptions: any = { wl: sort_order === 'desc' ? -1 : 1 };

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

    await this.vocabularyModel.findByIdAndUpdate(id, { m: meanings });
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

    const meanings = [...vocab.m];
    if (dto.p !== undefined) meanings[meaningIndex].p = dto.p;
    if (dto.d !== undefined) {
      meanings[meaningIndex].d = dto.d;
      meanings[meaningIndex].sm = dto.sm || dto.d.substring(0, 80);
    }
    if (dto.sm !== undefined) meanings[meaningIndex].sm = dto.sm;

    await this.vocabularyModel.findByIdAndUpdate(id, { m: meanings });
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

    const meanings = vocab.m.filter((_, i) => i !== meaningIndex);
    meanings.forEach((m, i) => {
      m.o = i + 1;
      m.pri = i === 0;
    });

    await this.vocabularyModel.findByIdAndUpdate(id, { m: meanings });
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

    const meanings = [...vocab.m];
    meanings[meaningIndex].ex = [...(meanings[meaningIndex].ex || []), { e: dto.e, v: dto.v }];

    await this.vocabularyModel.findByIdAndUpdate(id, { m: meanings });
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
    const normalizedQuery = query.trim().toLowerCase();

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
    });

    if (exactMatch) {
      results.push(this.formatLookupResult(exactMatch, 'exact'));
      seen.add(exactMatch.wl);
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

  /**
   * Xóa các records cũ, chỉ giữ 10 records gần nhất
   */
  private async pruneSearchHistory(userId: string, keepCount: number = 10) {
    const count = await this.searchHistoryModel.countDocuments({ user_id: userId });
    if (count > keepCount) {
      // Lấy 10 records gần nhất
      const recentRecords = await this.searchHistoryModel
        .find({ user_id: userId })
        .sort({ created_at: -1 })
        .limit(keepCount)
        .select('_id')
        .lean();

      const recentIds = recentRecords.map(r => r._id);

      // Xóa các records không trong top 10
      await this.searchHistoryModel.deleteMany({
        user_id: userId,
        _id: { $nin: recentIds },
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
