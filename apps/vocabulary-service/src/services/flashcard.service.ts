import { readVocabularyMap } from './vocabulary-reader';
import { ClientSession, Types } from 'mongoose';
import {
  assertDeckWrite,
  FREE_MAX_OWNED_DECKS,
  FREE_MAX_SAVED_DECKS,
  isVocabularyAdmin,
  requireLearner,
  validateVocabularySettings,
  escapeVocabularySearch,
} from './vocabulary-policy';
// Service quản lý các bộ thẻ Flashcard, ghi danh, chia sẻ và đánh giá cộng đồng.

import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isStaffRole, RedisService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import {
  FlashcardDeck,
  FlashcardDeckModel,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import {
  Flashcard,
  FlashcardModel,
} from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import {
  FlashcardDeckEnrollment,
  FlashcardDeckEnrollmentModel,
} from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import {
  AddFlashcardDto,
  CreateFlashcardDeckDto,
} from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';

// Match Mongoose's default JSON minimization for the Mixed settings field.
function minimizeSettings(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => {
    const minimized = minimizeSettings(item);
    return minimized === undefined && item && Object.getPrototypeOf(item) === Object.prototype
      ? {} : minimized;
  });
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const entries = Object.entries(value as Record<string, unknown>)
    .map(([key, child]) => [key, minimizeSettings(child)] as const)
    .filter(([, child]) => child !== undefined);
  return entries.length ? Object.fromEntries(entries) : undefined;
}

@Injectable()
export class FlashcardService {
  constructor(
    @InjectModel(FlashcardDeck.name)
    private readonly deckModel: FlashcardDeckModel,
    @InjectModel(Flashcard.name)
    private readonly flashcardModel: FlashcardModel,
    @InjectModel(FlashcardDeckEnrollment.name)
    private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    @Optional() private readonly redisService?: RedisService,
    @Optional()
    private readonly discoveryClientService?: DiscoveryClientService,
  ) {}

  private parseVipCache(cached: unknown): boolean {
    if (!cached) return false;
    if (cached === true || cached === 'true' || cached === '1') return true;
    if (typeof cached === 'object' && cached !== null) {
      const obj = cached as Record<string, unknown>;
      return Boolean(obj.is_premium || obj.tier === 'PREMIUM');
    }
    if (typeof cached === 'string') {
      try {
        const parsed = JSON.parse(cached);
        return Boolean(parsed?.is_premium || parsed?.tier === 'PREMIUM');
      } catch {
        return false;
      }
    }
    return false;
  }

  async isVipUser(userId?: string, role?: string): Promise<boolean> {
    if (isVocabularyAdmin(role)) return true;
    if (!userId) return false;

    if (this.redisService) {
      const cached = await this.redisService
        .get(`user:premium:${userId}`)
        .catch(() => null);
      if (this.parseVipCache(cached)) {
        return true;
      }
    }

    if (this.discoveryClientService) {
      try {
        const profile = await this.discoveryClientService
          .callService<{ is_premium?: boolean; role?: string }>(
            'user-service',
            `/users/profile/${userId}`,
            { headers: { 'x-user-id': userId } },
          )
          .catch(() => null);

        if (profile?.is_premium || isStaffRole(profile?.role)) {
          await this.redisService
            ?.set(
              `user:premium:${userId}`,
              { is_premium: true, tier: 'PREMIUM' },
              86400,
            )
            .catch(() => null);
          return true;
        }
      } catch {
        // Bỏ qua lỗi mạng nội bộ và mặc định xem như Free nếu không xác minh được VIP
      }
    }

    return false;
  }

  async getFreeDeckLimits(): Promise<{
    free_owned_decks_limit: number;
    free_saved_decks_limit: number;
  }> {
    const parseLimits = (raw: unknown) => {
      if (!raw) return null;
      let obj: Record<string, unknown> | null = null;
      if (typeof raw === 'string') {
        try {
          obj = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          return null;
        }
      } else if (typeof raw === 'object') {
        obj = raw as Record<string, unknown>;
      }
      if (!obj) return null;
      const owned = Number(obj.free_owned_decks_limit);
      const saved = Number(obj.free_saved_decks_limit);
      if (Number.isFinite(owned) && owned >= 1 && Number.isFinite(saved) && saved >= 1) {
        return {
          free_owned_decks_limit: Math.round(owned),
          free_saved_decks_limit: Math.round(saved),
        };
      }
      return null;
    };

    if (this.redisService) {
      const cached = await this.redisService
        .get('config:free_vocab_limits')
        .catch(() => null);
      const parsed = parseLimits(cached);
      if (parsed) return parsed;
    }

    if (this.discoveryClientService) {
      try {
        const remote = await this.discoveryClientService
          .callService<{
            free_owned_decks_limit?: number;
            free_saved_decks_limit?: number;
          }>('ai-service', '/ai/admin/config/free-limits')
          .catch(() => null);
        const parsed = parseLimits(remote);
        if (parsed) {
          await this.redisService
            ?.set('config:free_vocab_limits', parsed, 3600)
            .catch(() => null);
          return parsed;
        }
      } catch {
        // Fallback về hằng số mặc định nếu ai-service chưa phản hồi
      }
    }

    return {
      free_owned_decks_limit: FREE_MAX_OWNED_DECKS,
      free_saved_decks_limit: FREE_MAX_SAVED_DECKS,
    };
  }

  private async getEffectiveUserDeckLimits(userId: string): Promise<{
    free_owned_decks_limit: number;
    free_saved_decks_limit: number;
  }> {
    const parse = (raw: unknown) => {
      if (!raw) return null;
      const obj = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
      if (!obj || typeof obj !== 'object') return null;
      const owned = Number((obj as any).free_owned_decks_limit ?? (obj as any).owned_decks_limit);
      const saved = Number((obj as any).free_saved_decks_limit ?? (obj as any).saved_decks_limit);
      if (Number.isFinite(owned) && owned >= 1 && Number.isFinite(saved) && saved >= 1) {
        return { free_owned_decks_limit: Math.round(owned), free_saved_decks_limit: Math.round(saved) };
      }
      return null;
    };
    if (this.redisService) {
      const userCached = await this.redisService.get(`user:vocab_limits:${userId}`).catch(() => null);
      const parsed = parse(userCached);
      if (parsed) return parsed;
    }
    if (this.discoveryClientService) {
      const remote = await this.discoveryClientService
        .callService<Record<string, unknown>>('ai-service', `/ai/internal/user-limits/${encodeURIComponent(userId)}`, { timeout: 2000 })
        .catch(() => null);
      const parsed = parse(remote);
      if (parsed) {
        await this.redisService?.set(`user:vocab_limits:${userId}`, parsed, 30).catch(() => null);
        return parsed;
      }
    }
    return this.getFreeDeckLimits();
  }

  async getDeckQuotaSummary(
    userId: string,
    role?: string,
    tx?: ClientSession,
  ) {
    const [isPremium, freeLimits] = await Promise.all([
      this.isVipUser(userId, role),
      this.getEffectiveUserDeckLimits(userId),
    ]);

    const ownedCount = await this.deckModel
      .countDocuments({
        creator_type: 'USER',
        creator_id: userId,
        isDeleted: { $ne: true },
      })
      .session(tx ?? null);

    const activeEnrollments = await this.enrollmentModel
      .find({ user_id: userId, status: 'ACTIVE' })
      .populate('deck_id')
      .session(tx ?? null)
      .lean();

    const savedCount = activeEnrollments.filter((e: any) => {
      const deckDoc = e.deck_id;
      if (!deckDoc || deckDoc.isDeleted === true) return false;
      const isOwned =
        deckDoc.creator_type === 'USER' && String(deckDoc.creator_id) === userId;
      return !isOwned;
    }).length;

    return {
      is_premium: isPremium,
      owned_count: ownedCount,
      owned_limit: isPremium ? null : freeLimits.free_owned_decks_limit,
      saved_count: savedCount,
      saved_limit: isPremium ? null : freeLimits.free_saved_decks_limit,
    };
  }

  async assertCanCreatePersonalDeck(
    userId: string,
    role?: string,
    tx?: ClientSession,
  ) {
    const quota = await this.getDeckQuotaSummary(userId, role, tx);
    const ownedLimit = quota.owned_limit ?? FREE_MAX_OWNED_DECKS;
    if (!quota.is_premium && quota.owned_count >= ownedLimit) {
      throw new ForbiddenException({
        code: 'FREE_DECK_CREATE_LIMIT',
        message: `Gói Miễn phí chỉ tạo tối đa ${ownedLimit} bộ thẻ cá nhân. Vui lòng nâng cấp VIP để tạo không giới hạn!`,
        owned_count: quota.owned_count,
        owned_limit: ownedLimit,
      });
    }
  }

  async assertCanSaveOrEnrollDeck(
    userId: string,
    deckId: string,
    role?: string,
    tx?: ClientSession,
  ) {
    const deck = await this.deckModel
      .findById(deckId)
      .session(tx ?? null)
      .lean();
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    if (deck.creator_type === 'USER' && String(deck.creator_id) === userId) {
      return;
    }

    const alreadyEnrolled = await this.enrollmentModel
      .exists({
        user_id: userId,
        deck_id: deck._id,
        status: 'ACTIVE',
      })
      .session(tx ?? null);
    if (alreadyEnrolled) {
      return;
    }

    const quota = await this.getDeckQuotaSummary(userId, role, tx);
    const savedLimit = quota.saved_limit ?? FREE_MAX_SAVED_DECKS;
    if (!quota.is_premium && quota.saved_count >= savedLimit) {
      throw new ForbiddenException({
        code: 'FREE_DECK_SAVE_LIMIT',
        message: `Gói Miễn phí chỉ lưu/học tối đa ${savedLimit} bộ thẻ có sẵn (Hệ thống & Cộng đồng). Hãy gỡ bớt bộ đã học xong hoặc nâng cấp VIP để mở khóa không giới hạn!`,
        saved_count: quota.saved_count,
        saved_limit: savedLimit,
      });
    }
  }

  private async atomic<T>(work: (tx: ClientSession) => Promise<T>): Promise<T> {
    const tx = await this.deckModel.db.startSession();
    let result: T;
    try {
      await tx.withTransaction(async () => {
        result = await work(tx);
      });
      return result!;
    } finally {
      await tx.endSession();
    }
  }

  async assertAccess(
    id: string,
    userId?: string,
    role?: string,
    write = false,
  ) {
    const deck = await this.deckModel.findById(id);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');
    if (write) assertDeckWrite(deck, userId, role);
    else if (
      deck.visibility !== 'PUBLIC' &&
      !isVocabularyAdmin(role) &&
      (!userId || String(deck.creator_id) !== userId)
    ) {
      const retained =
        !deck.isDeleted &&
        Boolean(userId) &&
        Boolean(
          await this.enrollmentModel.exists({
            user_id: userId,
            deck_id: id,
            status: 'ACTIVE',
          }),
        );
      if (!retained)
        throw new NotFoundException('Không tìm thấy bộ thẻ bạn được phép xem');
    }
    return deck;
  }

  private async deckMetadata(dto: any, role?: string) {
    if (dto.cefr_level !== undefined && !['A1', 'A2', 'B1', 'B1-B2', 'B2', 'C1', 'C2'].includes(dto.cefr_level))
      throw new BadRequestException('Trình độ CEFR không hợp lệ');
    if (dto.is_featured !== undefined && typeof dto.is_featured !== 'boolean')
      throw new BadRequestException('Thiết lập nổi bật không hợp lệ');
    if (dto.is_featured && !isVocabularyAdmin(role))
      throw new ForbiddenException('Chỉ quản trị được chọn bộ thẻ nổi bật');
    if (dto.topic_id !== undefined && dto.topic_id !== null && dto.topic_id !== '') {
      if (!Types.ObjectId.isValid(dto.topic_id) || !await this.deckModel.db.collection('topics').findOne({ _id: new Types.ObjectId(dto.topic_id), isDeleted: { $ne: true } }))
        throw new BadRequestException('Chủ đề bộ thẻ không tồn tại');
    }
  }

  async createFlashcardDeck(dto: CreateFlashcardDeckDto, creatorId?: string, role?: string) {
    if (
      !dto.name?.trim() ||
      dto.name.length > 200 ||
      !['PUBLIC', 'PRIVATE'].includes(
        (dto.visibility || 'PRIVATE').toUpperCase(),
      )
    )
      throw new BadRequestException('Tên hoặc quyền bộ thẻ không hợp lệ');
    await this.deckMetadata(dto, role);
    const system = !creatorId || isVocabularyAdmin(role);
    return this.atomic(async (tx) => {
      if (!system && creatorId) {
        await this.assertCanCreatePersonalDeck(creatorId, role, tx);
      }
      const [deck] = await this.deckModel.create(
        [
          {
            name: dto.name.trim(),
            name_vi: dto.name_vi,
            description: dto.description,
            description_vi: dto.description_vi,
            topic_id: dto.topic_id || undefined,
            cefr_level: dto.cefr_level,
            tags: dto.tags,
            visibility: (dto.visibility || 'PRIVATE').toUpperCase(),
            settings: validateVocabularySettings(dto.settings),
            is_featured: isVocabularyAdmin(role) && Boolean(dto.is_featured),
            creator_id: creatorId,
            creator_type: system ? 'SYSTEM' : 'USER',
            total_users: system ? 0 : 1,
          },
        ],
        { session: tx },
      );
      if (creatorId && !system)
        await this.enrollmentModel.create(
          [
            {
              user_id: creatorId,
              deck_id: deck._id,
              total_cards: 0,
              status: 'ACTIVE',
            },
          ],
          { session: tx },
        );
      return deck;
    });
  }

  @ValidateObjectId()
  async updateFlashcardDeck(
    id: string,
    dto: any,
    userId?: string,
    role?: string,
  ) {
    let deck = await this.deckModel.findById(id).exec();
    let actualDeckId = id;

    // Fallback nếu id truyền vào là enrollment_id
    if (!deck) {
      const enrollment = await this.enrollmentModel.findById(id).exec();
      if (enrollment && enrollment.deck_id) {
        actualDeckId = enrollment.deck_id.toString();
        deck = await this.deckModel.findById(actualDeckId).exec();
      }
    }

    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);

    // Kiểm tra quyền sở hữu nếu có userId và deck có creator_id
    assertDeckWrite(deck, userId, role);

    if (!dto || typeof dto !== 'object' || Array.isArray(dto))
      throw new BadRequestException('Dữ liệu bộ thẻ không hợp lệ');
    await this.deckMetadata(dto, role);
    if (dto.is_featured !== undefined && !isVocabularyAdmin(role))
      throw new ForbiddenException('Chỉ quản trị được đổi thiết lập nổi bật');
    for (const key of ['name', 'name_vi', 'description', 'description_vi'])
      if (
        dto[key] !== undefined &&
        (typeof dto[key] !== 'string' ||
          dto[key].length > (key.startsWith('name') ? 200 : 5000))
      )
        throw new BadRequestException('Tên hoặc mô tả bộ thẻ không hợp lệ');
    if (dto.name !== undefined && !dto.name.trim())
      throw new BadRequestException('Tên bộ thẻ không được trống');
    if (
      dto.visibility !== undefined &&
      !['PUBLIC', 'PRIVATE'].includes(dto.visibility)
    )
      throw new BadRequestException('Quyền bộ thẻ không hợp lệ');
    if (dto.visibility) {
      const vis = String(dto.visibility).toUpperCase();
      if (vis === 'PUBLIC' && deck.forked_from_deck_id && !isVocabularyAdmin(role)) {
        throw new ForbiddenException(
          'Bộ thẻ được tùy biến từ bộ thẻ cộng đồng chỉ dùng riêng tư, không thể công khai lại',
        );
      }
      if (vis === 'PUBLIC' || vis === 'PRIVATE') {
        deck.visibility = vis;
      }
    }
    if (dto.name !== undefined) deck.name = dto.name;
    if (dto.name_vi !== undefined) deck.name_vi = dto.name_vi;
    if (dto.description !== undefined) deck.description = dto.description;
    if (dto.description_vi !== undefined)
      deck.description_vi = dto.description_vi;
    if (dto.tags !== undefined) deck.tags = dto.tags;
    if (dto.topic_id !== undefined) deck.topic_id = dto.topic_id || null;
    if (dto.cefr_level !== undefined) deck.cefr_level = dto.cefr_level;
    if (dto.is_featured !== undefined) deck.is_featured = dto.is_featured;
    if (dto.settings !== undefined)
      deck.settings = {
        ...deck.settings,
        ...validateVocabularySettings(dto.settings),
      };

    await deck.save();
    return deck;
  }

  @ValidateObjectId()
  async getDeckSaversCount(id: string, userId?: string, role?: string) {
    let deck = await this.deckModel.findById(id).exec();
    let actualDeckId = id;

    // Fallback nếu tham số truyền vào là enrollment_id
    if (!deck) {
      const enrollment = await this.enrollmentModel.findById(id).exec();
      if (enrollment && enrollment.deck_id) {
        actualDeckId = enrollment.deck_id.toString();
        deck = await this.deckModel.findById(actualDeckId).exec();
      }
    }

    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);

    await this.assertAccess(actualDeckId, userId, role);

    // Đếm số học viên đang lưu (ngoại trừ chính chủ sở hữu deck)
    const count = await this.enrollmentModel.countDocuments({
      deck_id: actualDeckId,
      user_id: { $ne: deck.creator_id },
      status: 'ACTIVE',
    });

    return {
      deck_id: actualDeckId,
      savers_count: count,
    };
  }

  async getAllFlashcardDecks(topicId?: string, cefrLevel?: string) {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.deckModel.find(filter).sort({ is_featured: -1, created_at: -1 }).exec();
  }

  async getAdminFlashcardDecks(userId?: string, role?: string) {
    requireLearner(userId);
    if (!isVocabularyAdmin(role)) throw new ForbiddenException('Chỉ quản trị được xem danh sách quản lý bộ thẻ');
    return this.deckModel.find({}).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getFlashcardDeckById(id: string, userId?: string, role?: string) {
    let deck = await this.deckModel.findById(id).exec();
    let actualDeckId = id;

    // Fallback nếu tham số truyền vào là enrollment_id thay vì deck_id
    if (!deck) {
      const enrollment = await this.enrollmentModel.findById(id).exec();
      if (enrollment && enrollment.deck_id) {
        actualDeckId = enrollment.deck_id.toString();
        deck = await this.deckModel.findById(actualDeckId).exec();
      }
    }

    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);

    await this.assertAccess(actualDeckId, userId, role);
    const cards = await this.flashcardModel
      .find({ deck_id: actualDeckId, status: 'ACTIVE' })
      .sort({ order_index: 1 })
      .exec();

    const words = await readVocabularyMap(
      this.deckModel.db,
      cards
        .map((card) => String(card.lexical_item_id))
        .filter((id) => id !== 'undefined'),
    );
    const mappedCards = cards.map((c: any) => {
      const vocab = words.get(String(c.lexical_item_id));
      const meaning = vocab?.m?.[c.meaning_index ?? 0];
      if (vocab && typeof vocab === 'object' && vocab.w) {
        return {
          ...c.toObject(),
          lexical_item_id: vocab,
          front_text: c.front_text || vocab.w,
          back_text: c.back_text || meaning?.d || '',
          lexical_item: {
            word: vocab.w,
            pronunciation_us: vocab.p || '',
            word_type: meaning?.p || 'noun',
            meaning_vi: meaning?.d || '',
            example_sentence: meaning?.ex?.[0]?.e || '',
            example_meaning_vi: meaning?.ex?.[0]?.v || '',
            audio_url_us: vocab.us || '',
            audio_url_uk: vocab.uk || '',
            cefr_level: vocab.l || 'B1',
          },
        };
      }
      return c;
    });
    return { ...deck.toObject(), cards: mappedCards };
  }

  @ValidateObjectId()
  async addCardToDeck(
    deckId: string,
    dto: AddFlashcardDto,
    userId?: string,
    role?: string,
  ) {
    return this.atomic(async (tx) => {
      const deck = await this.deckModel.findById(deckId).session(tx);
      if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');
      assertDeckWrite(deck, userId, role);
      const meaning = dto.meaning_index ?? 0;
      if (!Number.isInteger(meaning) || meaning < 0)
        throw new BadRequestException('Nghĩa không hợp lệ');
      if (dto.lexical_item_id) {
        const vocab = (
          await readVocabularyMap(this.deckModel.db, [dto.lexical_item_id], tx)
        ).get(dto.lexical_item_id);
        if (!vocab?.m?.[meaning])
          throw new BadRequestException('Từ/nghĩa không tồn tại');
        const existing = await this.flashcardModel
          .findOne({
            deck_id: deckId,
            lexical_item_id: dto.lexical_item_id,
            meaning_index: meaning,
          })
          .session(tx);
        if (existing) return existing;
      } else if (!dto.front_text?.trim() || !dto.back_text?.trim())
        throw new BadRequestException('Thẻ tùy chỉnh cần cả hai mặt');
      const count = await this.flashcardModel
        .countDocuments({ deck_id: deckId, status: 'ACTIVE' })
        .session(tx);
      if (deck.creator_type === 'USER' && count >= 100)
        throw new BadRequestException('Bộ thẻ cá nhân tối đa 100 thẻ');
      const [card] = await this.flashcardModel.create(
        [
          {
            deck_id: deckId,
            lexical_item_id: dto.lexical_item_id,
            meaning_index: meaning,
            front_text: dto.front_text,
            back_text: dto.back_text,
            front_media_id: dto.front_media_id,
            back_media_id: dto.back_media_id,
            user_notes: dto.user_notes,
            order_index: count + 1,
            status: 'ACTIVE',
          },
        ],
        { session: tx },
      );
      await this.deckModel.updateOne(
        { _id: deckId },
        { $set: { card_count: count + 1 } },
        { session: tx },
      );
      return card;
    });
  }

  @ValidateObjectId()
  async removeCardFromDeck(
    deckId: string,
    cardId: string,
    userId?: string,
    role?: string,
  ) {
    return this.atomic(async (tx) => {
      const deck = await this.deckModel.findById(deckId).session(tx);
      if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');
      assertDeckWrite(deck, userId, role);
      await this.flashcardModel.deleteOne(
        { _id: cardId, deck_id: deckId },
        { session: tx },
      );
      const count = await this.flashcardModel
        .countDocuments({ deck_id: deckId, status: 'ACTIVE' })
        .session(tx);
      await this.deckModel.updateOne(
        { _id: deckId },
        { $set: { card_count: count } },
        { session: tx },
      );
      return { success: true, message: 'Đã xóa thẻ khỏi bộ thẻ' };
    });
  }

  @ValidateObjectId()
  async enrollDeck(userId: string, deckId: string, role?: string) {
    requireLearner(userId);
    await this.assertAccess(deckId, userId, role);
    return this.atomic(async (tx) => {
      await this.assertCanSaveOrEnrollDeck(userId, deckId, role, tx);
      const deck = await this.deckModel.findById(deckId).session(tx);
      if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');
      const enrollment = await this.enrollmentModel.findOneAndUpdate(
        { user_id: userId, deck_id: deckId },
        { $set: { status: 'ACTIVE', total_cards: deck.card_count } },
        { upsert: true, new: true, session: tx },
      );
      const count = await this.enrollmentModel
        .countDocuments({ deck_id: deckId, status: 'ACTIVE' })
        .session(tx);
      await this.deckModel.updateOne(
        { _id: deckId },
        { $set: { total_users: count } },
        { session: tx },
      );
      return enrollment;
    });
  }

  @ValidateObjectId()
  async deleteFlashcardDeck(id: string, userId?: string, role?: string) {
    const deck = await this.deckModel.findById(id).exec();
    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);

    assertDeckWrite(deck, userId, role);

    // Đếm số lượng học viên khác đang lưu và học bộ thẻ này (không tính tác giả)
    const effectiveCreatorId = userId || deck.creator_id;
    const otherSaversCount = await this.enrollmentModel.countDocuments({
      deck_id: id,
      user_id: { $ne: effectiveCreatorId },
      status: 'ACTIVE',
    });

    // Luôn xóa enrollment của chính tác giả (nếu có)
    if (effectiveCreatorId) {
      await this.enrollmentModel.deleteMany({
        deck_id: id,
        user_id: effectiveCreatorId,
      });
    }

    // HƯỚNG A: Nếu có học viên khác đang học, ẩn khỏi kho công khai và tách tác giả
    // để không làm mất tiến độ ghi nhớ SRS của các học viên đó
    if (otherSaversCount > 0) {
      deck.visibility = 'PRIVATE';
      deck.creator_id = undefined;
      deck.creator_type = 'COMMUNITY_ORPHAN';
      deck.total_users = otherSaversCount;
      await deck.save();

      return {
        message:
          'Đã xóa bộ thẻ khỏi tài khoản của bạn. Bộ thẻ được giữ lại riêng cho các học viên đang theo học.',
        deck_id: id,
        retained_for_learners: true,
        savers_count: otherSaversCount,
      };
    }

    // Nếu không có ai khác theo học: Xóa vĩnh viễn
    deck.isDeleted = true;
    deck.deletedAt = new Date();
    await deck.save();

    await this.flashcardModel.updateMany(
      { deck_id: id },
      { $set: { isDeleted: true, status: 'INACTIVE', deletedAt: new Date() } },
    );

    await this.enrollmentModel.deleteMany({ deck_id: id });

    return {
      message: 'Đã xóa vĩnh viễn bộ thẻ thành công',
      deck_id: id,
      retained_for_learners: false,
      savers_count: 0,
    };
  }

  @ValidateObjectId()
  async unenrollDeck(userId: string, deckId: string) {
    requireLearner(userId);
    return this.atomic(async (tx) => {
      await this.enrollmentModel.deleteOne(
        { user_id: userId, deck_id: deckId },
        { session: tx },
      );
      const count = await this.enrollmentModel
        .countDocuments({ deck_id: deckId, status: 'ACTIVE' })
        .session(tx);
      await this.deckModel.updateOne(
        { _id: deckId },
        { $set: { total_users: count } },
        { session: tx },
      );
      return {
        message: 'Đã xóa bộ thẻ khỏi danh sách của bạn',
        deck_id: deckId,
      };
    });
  }

  @ValidateObjectId()
  async getUserDeckEnrollments(userId: string) {
    const enrollments = await this.enrollmentModel
      .find({ user_id: userId, status: 'ACTIVE' })
      .populate('deck_id')
      .exec();

    const enrolledDeckIdSet = new Set<string>();

    const enrolledList = enrollments
      .filter((e: any) => Boolean(e.deck_id && e.deck_id.isDeleted !== true))
      .map((e: any) => {
        const deckDoc = e.deck_id;
        const deckObj =
          typeof deckDoc?.toObject === 'function'
            ? deckDoc.toObject()
            : deckDoc;
        const deckIdStr = deckObj?._id?.toString() || deckObj?._id;
        if (deckIdStr) enrolledDeckIdSet.add(deckIdStr);

        return {
          ...deckObj,
          _id: deckIdStr,
          enrollment_id: e._id?.toString() || e._id,
          enrolled_at: e.enrolled_at,
          progress_percent: e.progress_percent,
          learning_count: e.learning_count,
          reviewing_count: e.reviewing_count,
          mastered_count: e.mastered_count,
          total_reviews: e.total_reviews,
          accuracy_percent: e.accuracy_percent,
        };
      });

    // Lấy thêm các bộ thẻ do chính user này tạo (kể cả PUBLIC lẫn PRIVATE) nếu chưa có trong danh sách enrolled
    const myCreatedDecks = await this.deckModel
      .find({ creator_id: userId, isDeleted: { $ne: true } })
      .sort({ created_at: -1 })
      .exec();

    const createdList = myCreatedDecks
      .filter((d) => !enrolledDeckIdSet.has(d._id.toString()))
      .map((d: any) => {
        const deckObj = typeof d?.toObject === 'function' ? d.toObject() : d;
        return {
          ...deckObj,
          _id: deckObj._id.toString(),
          progress_percent: 0,
          learning_count: 0,
          reviewing_count: 0,
          mastered_count: 0,
          total_reviews: 0,
          accuracy_percent: 0,
        };
      });

    return [...createdList, ...enrolledList];
  }

  async explorePublicDecks(
    search?: string,
    topicId?: string,
    cefrLevel?: string,
    sortBy?: 'rating' | 'popular' | 'newest',
  ) {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (search) {
      filter.$or = [
        {
          name: {
            $regex: escapeVocabularySearch(search.slice(0, 200)),
            $options: 'i',
          },
        },
        {
          name_vi: {
            $regex: escapeVocabularySearch(search.slice(0, 200)),
            $options: 'i',
          },
        },
        {
          description: {
            $regex: escapeVocabularySearch(search.slice(0, 200)),
            $options: 'i',
          },
        },
      ];
    }

    let sort: Record<string, 1 | -1> = sortBy ? { created_at: -1 } : { is_featured: -1, total_users: -1, save_count: -1, created_at: -1 };
    if (sortBy === 'rating') sort = { rating_average: -1, rating_count: -1 };
    if (sortBy === 'popular') sort = { total_users: -1, save_count: -1 };

    // This endpoint only serializes the results; avoid hydrating hundreds of
    // Mongoose documents on every public catalogue request.
    const decks = await this.deckModel.find(filter).sort(sort).lean().exec();
    // Hydrated documents apply schema/plugin defaults to legacy rows; preserve
    // that public response contract without allocating document instances.
    return decks.map((deck) => {
      const result = this.deckModel.applyDefaults(deck);
      const settings = minimizeSettings(result.settings);
      if (settings === undefined) delete result.settings;
      else result.settings = settings as Record<string, unknown>;
      return result;
    });
  }

  @ValidateObjectId()
  async rateFlashcardDeck(
    userId: string,
    deckId: string,
    rating: number,
    review?: string,
    role?: string,
  ) {
    requireLearner(userId);
    await this.assertAccess(deckId, userId, role);
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      (review !== undefined &&
        (typeof review !== 'string' || review.length > 2000))
    )
      throw new BadRequestException('Đánh giá phải là số nguyên từ 1 đến 5');
    return this.atomic(async (tx) => {
      const baselines = this.deckModel.db.collection<any>(
        'flashcard_rating_baselines',
      );
      let baseline = await baselines.findOne({ _id: deckId }, { session: tx });
      if (!baseline) {
        const deck = await this.deckModel.findById(deckId).session(tx);
        baseline = {
          _id: deckId,
          count: deck?.rating_count || 0,
          total: (deck?.rating_average || 0) * (deck?.rating_count || 0),
        };
        await baselines.insertOne(baseline, { session: tx });
      }
      const ratings = this.deckModel.db.collection<any>('flashcard_ratings');
      await ratings.updateOne(
        { _id: `${userId}:${deckId}` },
        {
          $set: {
            user_id: userId,
            deck_id: deckId,
            rating,
            review: review || '',
            updated_at: new Date(),
          },
        },
        { upsert: true, session: tx },
      );
      const rows = await ratings
        .find({ deck_id: deckId }, { session: tx })
        .toArray();
      const average = Number(
        (
          (baseline.total + rows.reduce((sum, r) => sum + r.rating, 0)) /
          (baseline.count + rows.length)
        ).toFixed(1),
      );
      await this.deckModel.updateOne(
        { _id: deckId },
        {
          $set: {
            rating_average: average,
            rating_count: baseline.count + rows.length,
          },
        },
        { session: tx },
      );
      return {
        message: 'Đã lưu đánh giá',
        deck_id: deckId,
        rating_average: average,
        rating_count: baseline.count + rows.length,
      };
    });
  }

  @ValidateObjectId()
  async forkFlashcardDeck(userId: string, deckId: string, role?: string) {
    requireLearner(userId);
    await this.assertAccess(deckId, userId, role);
    return this.atomic(async (tx) => {
      await this.assertCanCreatePersonalDeck(userId, role, tx);
      const source = await this.deckModel.findById(deckId).session(tx);
      if (!source) throw new NotFoundException('Không tìm thấy bộ thẻ');
      const cards = await this.flashcardModel
        .find({ deck_id: deckId, status: 'ACTIVE' })
        .session(tx)
        .lean();
      const [forked] = await this.deckModel.create(
        [
          {
            name: `${source.name} (Bản sao)`,
            description: source.description,
            creator_id: userId,
            creator_type: 'USER',
            forked_from_deck_id: deckId,
            topic_id: source.topic_id,
            cefr_level: source.cefr_level,
            tags: source.tags,
            settings: source.settings,
            visibility: 'PRIVATE',
            card_count: cards.length,
            total_users: 1,
          },
        ],
        { session: tx },
      );
      if (cards.length)
        await this.flashcardModel.insertMany(
          cards.map(({ _id, ...card }: any) => ({
            ...card,
            deck_id: String(forked._id),
          })),
          { session: tx },
        );
      await this.enrollmentModel.create(
        [
          {
            user_id: userId,
            deck_id: forked._id,
            total_cards: cards.length,
            status: 'ACTIVE',
          },
        ],
        { session: tx },
      );
      await this.deckModel.updateOne(
        { _id: deckId },
        { $inc: { save_count: 1 } },
        { session: tx },
      );
      return {
        message: 'Đã sao chép bộ thẻ về thư viện cá nhân',
        forked_deck: forked,
      };
    });
  }
}
