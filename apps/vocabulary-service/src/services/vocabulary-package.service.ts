import {
  countValidSavedVocabulary,
  publishSavedVocabularyUpdate,
  readVocabularyMap,
} from './vocabulary-reader';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { createHash } from 'crypto';
import { RedisService } from '@libs/common/src/redis/redis.service';
import {
  FlashcardDeck,
  FlashcardDeckModel,
} from '../schemas/flashcard-deck.schema';
import { FlashcardService } from './flashcard.service';
import {
  assertDeckWrite,
  isVocabularyAdmin,
  requireLearner,
  validateVocabularySettings,
} from './vocabulary-policy';

export const MAX_PERSONAL_DECK_CARDS = 100;
export const MIN_NEW_DECK_WORDS = 5;
export const MAX_TARGET_DECKS_PER_BATCH = 20;

export type DeckPackageLockReason =
  | 'ALL_DUPLICATE'
  | 'DECK_FULL'
  | 'DECK_OVERFLOW'
  | 'FREE_FORK_LIMIT';

export interface PackageDeckCheckItem {
  deck_id: string;
  name: string;
  name_vi?: string;
  creator_type: 'USER' | 'SYSTEM';
  is_owner: boolean;
  requires_fork: boolean;
  card_count: number;
  max_cards: number;
  remaining_slots: number;
  existing_count: number;
  new_count: number;
  existing_keys: string[];
  locked: boolean;
  lock_reason: DeckPackageLockReason | null;
}

function normalizeCardText(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function cardMatchesWord(
  card: any,
  word: { lexical_item_id: string; meaning_index: number },
  vocabFront?: string,
  vocabBack?: string,
): boolean {
  if (
    card.lexical_item_id &&
    String(card.lexical_item_id) === String(word.lexical_item_id) &&
    Number(card.meaning_index ?? 0) === Number(word.meaning_index)
  ) {
    return true;
  }
  if (!card.lexical_item_id && vocabFront && vocabBack) {
    return (
      normalizeCardText(card.front_text) === normalizeCardText(vocabFront) &&
      normalizeCardText(card.back_text) === normalizeCardText(vocabBack)
    );
  }
  return false;
}

@Injectable()
export class VocabularyPackageService {
  private index?: Promise<string>;
  constructor(
    @InjectModel(FlashcardDeck.name) private readonly decks: FlashcardDeckModel,
    private readonly flashcards: FlashcardService,
    @Optional() private readonly redisService?: RedisService,
  ) {}

  private parseWords(rawWords: unknown): Array<{ lexical_item_id: string; meaning_index: number }> {
    if (!Array.isArray(rawWords) || rawWords.length < 1 || rawWords.length > MAX_PERSONAL_DECK_CARDS) {
      throw new BadRequestException(
        `Cần chọn từ 1 đến ${MAX_PERSONAL_DECK_CARDS} nghĩa hợp lệ`,
      );
    }
    const words = rawWords.map((w: any) => {
      if (
        !w ||
        typeof w.lexical_item_id !== 'string' ||
        !w.lexical_item_id.trim() ||
        !Number.isInteger(w.meaning_index) ||
        w.meaning_index < 0
      ) {
        throw new BadRequestException('Từ/nghĩa không hợp lệ');
      }
      return {
        lexical_item_id: w.lexical_item_id.trim(),
        meaning_index: w.meaning_index,
      };
    });
    if (
      new Set(words.map((w) => `${w.lexical_item_id}:${w.meaning_index}`)).size !==
      words.length
    ) {
      throw new BadRequestException('Gói có từ/nghĩa trùng lặp');
    }
    return words;
  }

  async checkDecks(userId: string, input: { words?: unknown }, role?: string) {
    requireLearner(userId);
    const words = this.parseWords(input?.words);
    const db = this.decks.db;

    const [quota, ownedDecks, activeEnrollments, vocabMap] = await Promise.all([
      this.flashcards.getDeckQuotaSummary(userId, role),
      db
        .collection('flashcard_decks')
        .find({
          creator_type: 'USER',
          creator_id: userId,
          isDeleted: { $ne: true },
        })
        .sort({ updated_at: -1, created_at: -1 })
        .toArray(),
      db
        .collection('flashcard_deck_enrollments')
        .find({ user_id: userId, status: 'ACTIVE' })
        .sort({ enrolled_at: -1 })
        .toArray(),
      readVocabularyMap(
        db,
        Array.from(new Set(words.map((w) => w.lexical_item_id))),
      ),
    ]);

    const enrolledDeckIds = activeEnrollments
      .map((e: any) => e.deck_id)
      .filter(Boolean);
    const enrolledDecks = enrolledDeckIds.length
      ? await db
          .collection('flashcard_decks')
          .find({ _id: { $in: enrolledDeckIds }, isDeleted: { $ne: true } })
          .toArray()
      : [];

    const deckMap = new Map<string, any>();
    for (const d of ownedDecks) deckMap.set(String(d._id), d);
    for (const d of enrolledDecks) {
      const id = String(d._id);
      if (!deckMap.has(id)) deckMap.set(id, d);
    }

    const allDecks = [...deckMap.values()];
    if (!allDecks.length) {
      return {
        quota,
        decks: [] as PackageDeckCheckItem[],
      };
    }

    const deckObjectIds = allDecks.map((d) => d._id);
    const allCards = await db
      .collection('flashcards')
      .find(
        {
          deck_id: { $in: deckObjectIds },
          isDeleted: { $ne: true },
          status: 'ACTIVE',
        },
        {
          projection: {
            deck_id: 1,
            lexical_item_id: 1,
            meaning_index: 1,
            front_text: 1,
            back_text: 1,
          },
        },
      )
      .toArray();

    const cardsByDeck = new Map<string, any[]>();
    for (const card of allCards) {
      const key = String(card.deck_id);
      const list = cardsByDeck.get(key);
      if (list) list.push(card);
      else cardsByDeck.set(key, [card]);
    }

    const isForkQuotaBlocked =
      !quota.is_premium &&
      quota.owned_limit !== null &&
      quota.owned_count >= quota.owned_limit;

    const results: PackageDeckCheckItem[] = allDecks.map((deck) => {
      const deckId = String(deck._id);
      const creatorType: 'USER' | 'SYSTEM' =
        String(deck.creator_type || 'USER').toUpperCase() === 'SYSTEM'
          ? 'SYSTEM'
          : 'USER';
      const isOwner =
        creatorType === 'USER' && String(deck.creator_id) === userId;
      const requiresFork = !isOwner;
      const deckCards = cardsByDeck.get(deckId) || [];
      const cardCount = Math.max(deckCards.length, Number(deck.card_count || 0));

      const existingKeys: string[] = [];
      for (const word of words) {
        const vocab = vocabMap.get(word.lexical_item_id) as any;
        const meaningText = vocab?.m?.[word.meaning_index]?.d;
        const alreadyExists = deckCards.some((c) =>
          cardMatchesWord(c, word, vocab?.w, meaningText),
        );
        if (alreadyExists) {
          existingKeys.push(`${word.lexical_item_id}:${word.meaning_index}`);
        }
      }

      const existingCount = existingKeys.length;
      const newCount = words.length - existingCount;
      const remainingSlots = Math.max(0, MAX_PERSONAL_DECK_CARDS - cardCount);

      let lockReason: DeckPackageLockReason | null = null;
      if (newCount === 0) {
        lockReason = 'ALL_DUPLICATE';
      } else if (cardCount >= MAX_PERSONAL_DECK_CARDS) {
        lockReason = 'DECK_FULL';
      } else if (cardCount + newCount > MAX_PERSONAL_DECK_CARDS) {
        lockReason = 'DECK_OVERFLOW';
      } else if (requiresFork && isForkQuotaBlocked) {
        lockReason = 'FREE_FORK_LIMIT';
      }

      return {
        deck_id: deckId,
        name: deck.name,
        ...(deck.name_vi ? { name_vi: deck.name_vi } : {}),
        creator_type: creatorType,
        is_owner: isOwner,
        requires_fork: requiresFork,
        card_count: cardCount,
        max_cards: MAX_PERSONAL_DECK_CARDS,
        remaining_slots: remainingSlots,
        existing_count: existingCount,
        new_count: newCount,
        existing_keys: existingKeys,
        locked: lockReason !== null,
        lock_reason: lockReason,
      };
    });

    results.sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? 1 : -1;
      if (a.is_owner !== b.is_owner) return a.is_owner ? -1 : 1;
      return 0;
    });

    return {
      quota,
      decks: results,
    };
  }

  async apply(userId: string, input: any, role?: string) {
    requireLearner(userId);
    const rawDeckIds: string[] =
      Array.isArray(input?.deck_ids) && input.deck_ids.length > 0
        ? input.deck_ids
            .map((id: unknown) => String(id || '').trim())
            .filter(Boolean)
        : input?.deck_id
          ? [String(input.deck_id).trim()].filter(Boolean)
          : [];
    const targetDeckIds = Array.from(new Set(rawDeckIds));
    if (targetDeckIds.length > MAX_TARGET_DECKS_PER_BATCH) {
      throw new BadRequestException(
        `Chỉ có thể chọn tối đa ${MAX_TARGET_DECKS_PER_BATCH} bộ thẻ trong một lần thêm`,
      );
    }
    if (targetDeckIds.some((id) => !Types.ObjectId.isValid(id))) {
      throw new BadRequestException('Mã bộ thẻ không hợp lệ');
    }

    const hasTargetDeck = targetDeckIds.length > 0;
    const minRequired = hasTargetDeck ? 1 : MIN_NEW_DECK_WORDS;
    if (
      !input ||
      !/^[\w-]{8,100}$/.test(input.operation_id || '') ||
      !Array.isArray(input.words) ||
      input.words.length < minRequired ||
      input.words.length > MAX_PERSONAL_DECK_CARDS ||
      (input.remove_after_add !== undefined &&
        typeof input.remove_after_add !== 'boolean')
    ) {
      throw new BadRequestException(
        hasTargetDeck
          ? `Cần chọn từ 1 đến ${MAX_PERSONAL_DECK_CARDS} nghĩa và mã thao tác hợp lệ để thêm vào bộ thẻ`
          : `Tạo bộ thẻ mới cần từ ${MIN_NEW_DECK_WORDS} đến ${MAX_PERSONAL_DECK_CARDS} nghĩa và mã thao tác hợp lệ`,
      );
    }
    const words = this.parseWords(input.words);
    const data = {
      deck_ids: [...targetDeckIds].sort(),
      name: String(input.name || '').trim(),
      description: String(input.description || '').trim(),
      visibility: input.visibility || 'PRIVATE',
      settings: validateVocabularySettings(input.settings),
      words,
      remove_after_add: Boolean(input.remove_after_add),
    };
    if (
      !hasTargetDeck &&
      (!data.name ||
        data.name.length > 200 ||
        !['PUBLIC', 'PRIVATE'].includes(data.visibility))
    ) {
      throw new BadRequestException('Tên hoặc quyền bộ thẻ không hợp lệ');
    }

    const hash = createHash('sha256')
      .update(JSON.stringify(data))
      .digest('hex');
    const db = this.decks.db;
    const operations = db.collection<any>('vocabulary_operations');
    this.index ??= operations.createIndex(
      { user_id: 1, operation_id: 1 },
      { unique: true },
    );
    await this.index;

    const existing = await operations.findOne({
      user_id: userId,
      operation_id: input.operation_id,
    });
    if (existing) {
      if (existing.hash !== hash)
        throw new ConflictException('Mã thao tác đã dùng cho gói khác');
      return existing.result;
    }

    for (const targetId of targetDeckIds) {
      await this.flashcards.assertAccess(targetId, userId, role, false);
    }

    const transaction = await db.startSession();
    let result: any;
    let wasReplay = false;
    try {
      await transaction.withTransaction(async () => {
        const replay = await operations.findOne(
          { user_id: userId, operation_id: input.operation_id },
          { session: transaction },
        );
        if (replay) {
          if (replay.hash !== hash)
            throw new ConflictException('Mã thao tác đã dùng');
          result = replay.result;
          wasReplay = true;
          return;
        }

        const uniqueLexIds = Array.from(
          new Set(words.map((w) => w.lexical_item_id)),
        );
        const vocabMap = await readVocabularyMap(db, uniqueLexIds, transaction);
        const resolvedWords: Array<{
          word: { lexical_item_id: string; meaning_index: number };
          vocab: any;
          meaning: any;
        }> = [];
        for (const word of words) {
          const saved = await db
            .collection('user_vocabulary_items')
            .findOne({ user_id: userId, ...word }, { session: transaction });
          if (!saved) {
            throw new BadRequestException(
              'Có nghĩa không còn trong sổ tay của bạn',
            );
          }
          const vocab = vocabMap.get(word.lexical_item_id);
          const meaning = (vocab as any)?.m?.[word.meaning_index];
          if (!meaning) throw new BadRequestException('Nghĩa không còn hợp lệ');
          resolvedWords.push({ word, vocab, meaning });
        }

        const collection = db.collection<any>('flashcards');
        const deckResults: Array<{
          deck_id: string;
          source_deck_id: string | null;
          name: string;
          visibility: string;
          card_count: number;
          added_count: number;
          skipped_count: number;
          forked: boolean;
        }> = [];

        if (!hasTargetDeck) {
          await this.flashcards.assertCanCreatePersonalDeck(
            userId,
            role,
            transaction,
          );
          const now = new Date();
          const newDeck: any = {
            _id: new Types.ObjectId(),
            name: data.name,
            description: data.description,
            visibility: data.visibility,
            settings: data.settings,
            creator_id: userId,
            creator_type: 'USER',
            card_count: resolvedWords.length,
            total_users: 1,
            save_count: 0,
            rating_average: 0,
            rating_count: 0,
            isDeleted: false,
            created_at: now,
            updated_at: now,
          };
          await db
            .collection('flashcard_decks')
            .insertOne(newDeck, { session: transaction });

          const addedCards = resolvedWords.map(({ word, vocab, meaning }, idx) => ({
            _id: new Types.ObjectId(),
            deck_id: newDeck._id,
            ...word,
            front_text: vocab.w,
            back_text: meaning.d,
            order_index: idx + 1,
            status: 'ACTIVE',
            isDeleted: false,
            created_at: now,
          }));
          if (addedCards.length) {
            await collection.insertMany(addedCards, { session: transaction });
          }
          await db.collection('flashcard_deck_enrollments').updateOne(
            { user_id: userId, deck_id: newDeck._id },
            {
              $set: {
                status: 'ACTIVE',
                total_cards: addedCards.length,
              },
              $setOnInsert: { enrolled_at: now, progress_percent: 0 },
            },
            { upsert: true, session: transaction },
          );
          deckResults.push({
            deck_id: String(newDeck._id),
            source_deck_id: null,
            name: newDeck.name,
            visibility: newDeck.visibility,
            card_count: addedCards.length,
            added_count: addedCards.length,
            skipped_count: 0,
            forked: false,
          });
        } else {
          // Bước 1: Kiểm tra toàn bộ các bộ thẻ đích trước khi ghi để đảm bảo tính nguyên tử (atomic)
          const preparedTargets: Array<{
            deck: any;
            sourceDeckId: Types.ObjectId | null;
            sourceEnrollment: any;
            current: any[];
            added: any[];
          }> = [];

          for (const targetId of targetDeckIds) {
            const deck = await db.collection('flashcard_decks').findOne(
              {
                _id: new Types.ObjectId(targetId),
                isDeleted: { $ne: true },
              },
              { session: transaction },
            );
            if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

            const isOwner =
              deck.creator_type === 'USER' &&
              String(deck.creator_id) === userId;
            let sourceDeckId: Types.ObjectId | null = null;
            let sourceEnrollment: any = null;
            // Bộ thẻ hệ thống hoặc bộ thẻ cộng đồng đã lưu dùng Copy-on-Write (tách bản sao cá nhân) để không sửa bộ gốc.
            if (
              !isOwner &&
              (!isVocabularyAdmin(role) || deck.creator_type === 'SYSTEM')
            ) {
              sourceEnrollment = await db
                .collection('flashcard_deck_enrollments')
                .findOne(
                  {
                    user_id: userId,
                    deck_id: deck._id,
                    status: 'ACTIVE',
                  },
                  { session: transaction },
                );
              if (!sourceEnrollment) {
                assertDeckWrite(deck, userId, role);
              }
              sourceDeckId = deck._id;
            }

            const current = await collection
              .find(
                {
                  deck_id: deck._id,
                  isDeleted: { $ne: true },
                  status: 'ACTIVE',
                },
                { session: transaction },
              )
              .sort({ order_index: 1, _id: 1 })
              .toArray();

            const now = new Date();
            const added: any[] = [];
            for (const { word, vocab, meaning } of resolvedWords) {
              const duplicate = current.some((c) =>
                cardMatchesWord(c, word, vocab?.w, meaning.d),
              );
              if (!duplicate) {
                added.push({
                  _id: new Types.ObjectId(),
                  deck_id: deck._id,
                  ...word,
                  front_text: vocab.w,
                  back_text: meaning.d,
                  order_index: current.length + added.length + 1,
                  status: 'ACTIVE',
                  isDeleted: false,
                  created_at: now,
                });
              }
            }

            const deckLabel = deck.name_vi || deck.name;
            if (added.length === 0) {
              throw new ConflictException({
                code: 'ALL_WORDS_ALREADY_IN_DECK',
                deck_id: targetId,
                deck_name: deckLabel,
                message:
                  targetDeckIds.length > 1
                    ? `Tất cả các từ đã chọn đều đã có sẵn trong bộ thẻ "${deckLabel}".`
                    : words.length === 1
                      ? 'Từ này đã có sẵn trong bộ thẻ. Không thể thêm trùng lặp.'
                      : 'Tất cả các từ đã chọn đều đã có sẵn trong bộ thẻ này.',
              });
            }

            if (
              (deck.creator_type === 'USER' || Boolean(sourceDeckId)) &&
              current.length + added.length > MAX_PERSONAL_DECK_CARDS
            ) {
              throw new BadRequestException(
                targetDeckIds.length > 1
                  ? `Bộ thẻ "${deckLabel}" vượt quá giới hạn ${MAX_PERSONAL_DECK_CARDS} thẻ (hiện có ${current.length}/${MAX_PERSONAL_DECK_CARDS}, cần thêm ${added.length}).`
                  : `Bộ thẻ cá nhân tối đa ${MAX_PERSONAL_DECK_CARDS} thẻ (hiện có ${current.length}/${MAX_PERSONAL_DECK_CARDS})`,
              );
            }

            preparedTargets.push({
              deck,
              sourceDeckId,
              sourceEnrollment,
              current,
              added,
            });
          }

          // Bước 2: Kiểm tra hạn mức cộng dồn Copy-on-Write của gói Free trước khi ghi bất kỳ bộ thẻ nào
          const neededForks = preparedTargets.filter((t) =>
            Boolean(t.sourceDeckId),
          ).length;
          if (neededForks > 0) {
            const quota = await this.flashcards.getDeckQuotaSummary(
              userId,
              role,
              transaction,
            );
            if (
              !quota.is_premium &&
              quota.owned_limit !== null &&
              quota.owned_count + neededForks > quota.owned_limit
            ) {
              const remainingSlots = Math.max(
                0,
                quota.owned_limit - quota.owned_count,
              );
              throw new ForbiddenException({
                code: 'FREE_DECK_CREATE_LIMIT',
                message:
                  remainingSlots === 0
                    ? `Gói Miễn phí chỉ tạo tối đa ${quota.owned_limit} bộ thẻ cá nhân. Vui lòng nâng cấp VIP để tách bản sao và thêm từ không giới hạn!`
                    : `Gói Miễn phí chỉ còn ${remainingSlots} lượt tách bản sao cá nhân (${quota.owned_count}/${quota.owned_limit}), không đủ cho ${neededForks} bộ thẻ cộng đồng/hệ thống đã chọn. Vui lòng chọn tối đa ${remainingSlots} bộ hoặc nâng cấp VIP!`,
                owned_count: quota.owned_count,
                owned_limit: quota.owned_limit,
                needed_forks: neededForks,
                remaining_slots: remainingSlots,
              });
            }
          }

          // Bước 3: Thực thi ghi toàn bộ các bộ thẻ đích trong cùng transaction
          for (const target of preparedTargets) {
            const { sourceDeckId, sourceEnrollment, current, added } = target;
            let deck = target.deck;
            const totalCards = current.length + added.length;
            const forked = Boolean(sourceDeckId && added.length > 0);
            const now = new Date();

            if (forked && sourceDeckId) {
              const clonedDeck: any = {
                _id: new Types.ObjectId(),
                name: deck.name,
                ...(deck.name_vi ? { name_vi: deck.name_vi } : {}),
                description: deck.description || '',
                ...(deck.description_vi
                  ? { description_vi: deck.description_vi }
                  : {}),
                ...(deck.cefr_level ? { cefr_level: deck.cefr_level } : {}),
                ...(deck.topic_id ? { topic_id: deck.topic_id } : {}),
                ...(Array.isArray(deck.tags) ? { tags: deck.tags } : {}),
                settings: deck.settings || {},
                visibility: 'PRIVATE',
                creator_id: userId,
                creator_type: 'USER',
                forked_from_deck_id: sourceDeckId,
                card_count: totalCards,
                total_users: 1,
                save_count: 0,
                rating_average: 0,
                rating_count: 0,
                isDeleted: false,
                created_at: now,
                updated_at: now,
              };
              await db
                .collection('flashcard_decks')
                .insertOne(clonedDeck, { session: transaction });

              const clonedCards = current.map((c, idx) => ({
                _id: new Types.ObjectId(),
                deck_id: clonedDeck._id,
                ...(c.lexical_item_id
                  ? { lexical_item_id: c.lexical_item_id }
                  : {}),
                meaning_index: c.meaning_index ?? 0,
                front_text: c.front_text,
                back_text: c.back_text,
                ...(c.front_media_id
                  ? { front_media_id: c.front_media_id }
                  : {}),
                ...(c.back_media_id ? { back_media_id: c.back_media_id } : {}),
                ...(c.user_notes ? { user_notes: c.user_notes } : {}),
                order_index: idx + 1,
                status: 'ACTIVE',
                isDeleted: false,
                created_at: now,
              }));
              const appendedCards = added.map((c, idx) => ({
                ...c,
                deck_id: clonedDeck._id,
                order_index: clonedCards.length + idx + 1,
              }));
              if (clonedCards.length + appendedCards.length > 0) {
                await collection.insertMany([...clonedCards, ...appendedCards], {
                  session: transaction,
                });
              }

              await db.collection('flashcard_deck_enrollments').deleteOne(
                { user_id: userId, deck_id: sourceDeckId },
                { session: transaction },
              );
              const remainingUsers = await db
                .collection('flashcard_deck_enrollments')
                .countDocuments(
                  { deck_id: sourceDeckId, status: 'ACTIVE' },
                  { session: transaction },
                );
              await db.collection('flashcard_decks').updateOne(
                { _id: sourceDeckId },
                { $set: { total_users: remainingUsers } },
                { session: transaction },
              );

              const learnedCount =
                (sourceEnrollment?.learning_count || 0) +
                (sourceEnrollment?.mastered_count || 0);
              await db.collection('flashcard_deck_enrollments').updateOne(
                { user_id: userId, deck_id: clonedDeck._id },
                {
                  $set: {
                    status: 'ACTIVE',
                    total_cards: totalCards,
                    learning_count: sourceEnrollment?.learning_count || 0,
                    reviewing_count: sourceEnrollment?.reviewing_count || 0,
                    mastered_count: sourceEnrollment?.mastered_count || 0,
                    total_reviews: sourceEnrollment?.total_reviews || 0,
                    ...(sourceEnrollment?.last_review_at
                      ? { last_review_at: sourceEnrollment.last_review_at }
                      : {}),
                    progress_percent: totalCards
                      ? Math.min(
                          100,
                          Math.round((learnedCount / totalCards) * 100),
                        )
                      : 0,
                  },
                  $setOnInsert: {
                    enrolled_at: sourceEnrollment?.enrolled_at || now,
                  },
                },
                { upsert: true, session: transaction },
              );
              deck = clonedDeck;
            } else {
              if (added.length) {
                await collection.insertMany(added, { session: transaction });
              }
              await db.collection('flashcard_decks').updateOne(
                { _id: deck._id },
                {
                  $set: {
                    card_count: totalCards,
                    updated_at: now,
                  },
                },
                { session: transaction },
              );
              await db.collection('flashcard_deck_enrollments').updateOne(
                { user_id: userId, deck_id: deck._id },
                {
                  $set: {
                    status: 'ACTIVE',
                    total_cards: totalCards,
                  },
                  $setOnInsert: { enrolled_at: now, progress_percent: 0 },
                },
                { upsert: true, session: transaction },
              );
            }

            deckResults.push({
              deck_id: String(deck._id),
              source_deck_id: sourceDeckId ? String(sourceDeckId) : null,
              name: deck.name,
              visibility: deck.visibility,
              card_count: totalCards,
              added_count: added.length,
              skipped_count: words.length - added.length,
              forked,
            });
          }
        }

        // Bước 4: Chỉ xóa khỏi sổ tay 1 lần sau khi TẤT CẢ các bộ thẻ đã thêm thành công
        const removedIds: string[] = [];
        if (data.remove_after_add) {
          for (const word of words) {
            const saved = await db
              .collection('user_vocabulary_items')
              .findOne({ user_id: userId, ...word }, { session: transaction });
            if (saved) {
              removedIds.push(String(saved._id));
              await db
                .collection('user_vocabulary_items')
                .deleteOne(
                  { _id: saved._id, user_id: userId },
                  { session: transaction },
                );
            }
          }
        }

        const savedCount = await countValidSavedVocabulary(
          db,
          userId,
          transaction,
        );
        const primary = deckResults[0];
        const totalAdded = deckResults.reduce((s, r) => s + r.added_count, 0);
        const totalSkipped = deckResults.reduce(
          (s, r) => s + r.skipped_count,
          0,
        );
        const forkedCount = deckResults.filter((r) => r.forked).length;

        result = {
          deck_id: primary.deck_id,
          name: primary.name,
          visibility: primary.visibility,
          card_count: primary.card_count,
          added_count: totalAdded,
          skipped_count: totalSkipped,
          forked: forkedCount > 0,
          forked_count: forkedCount,
          target_decks_count: deckResults.length,
          results: deckResults,
          removed_ids: removedIds,
          saved_count: savedCount,
        };
        await operations.insertOne(
          {
            user_id: userId,
            operation_id: input.operation_id,
            hash,
            result,
            created_at: new Date(),
          },
          { session: transaction },
        );
      });
    } catch (error) {
      if (error.code === 11000) {
        const replay = await operations.findOne({
          user_id: userId,
          operation_id: input.operation_id,
        });
        if (replay?.hash === hash) return replay.result;
      }
      if (error.code === 20)
        throw new ServiceUnavailableException(
          'Đóng gói cần MongoDB replica set',
        );
      throw error;
    } finally {
      await transaction.endSession();
    }

    if (!wasReplay && Array.isArray(result?.removed_ids) && result.removed_ids.length > 0) {
      await publishSavedVocabularyUpdate(this.redisService, {
        user_id: userId,
        saved_count: Number(result.saved_count ?? 0),
        action: 'PACKAGED_REMOVED',
        removed_ids: result.removed_ids,
      });
    }

    return result;
  }
}
