import { readVocabularyMap } from './vocabulary-reader';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { createHash } from 'crypto';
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

@Injectable()
export class VocabularyPackageService {
  private index?: Promise<string>;
  constructor(
    @InjectModel(FlashcardDeck.name) private readonly decks: FlashcardDeckModel,
    private readonly flashcards: FlashcardService,
  ) {}
  async apply(userId: string, input: any, role?: string) {
    requireLearner(userId);
    if (
      !input ||
      !/^[\w-]{8,100}$/.test(input.operation_id || '') ||
      !Array.isArray(input.words) ||
      input.words.length < 5 ||
      input.words.length > 100 ||
      (input.remove_after_add !== undefined &&
        typeof input.remove_after_add !== 'boolean')
    )
      throw new BadRequestException(
        'Gói cần từ 5 đến 100 nghĩa và mã thao tác hợp lệ',
      );
    const words = input.words.map((w) => {
      if (
        !w ||
        typeof w.lexical_item_id !== 'string' ||
        !Number.isInteger(w.meaning_index) ||
        w.meaning_index < 0
      )
        throw new BadRequestException('Từ/nghĩa không hợp lệ');
      return {
        lexical_item_id: w.lexical_item_id,
        meaning_index: w.meaning_index,
      };
    });
    if (
      new Set(words.map((w) => `${w.lexical_item_id}:${w.meaning_index}`))
        .size !== words.length
    )
      throw new BadRequestException('Gói có từ/nghĩa trùng lặp');
    const data = {
      deck_id: input.deck_id || null,
      name: String(input.name || '').trim(),
      description: String(input.description || '').trim(),
      visibility: input.visibility || 'PRIVATE',
      settings: validateVocabularySettings(input.settings),
      words,
      remove_after_add: Boolean(input.remove_after_add),
    };
    if (
      !data.deck_id &&
      (!data.name ||
        data.name.length > 200 ||
        !['PUBLIC', 'PRIVATE'].includes(data.visibility))
    )
      throw new BadRequestException('Tên hoặc quyền bộ thẻ không hợp lệ');
    const hash = createHash('sha256')
        .update(JSON.stringify(data))
        .digest('hex'),
      db = this.decks.db;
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
    if (data.deck_id)
      await this.flashcards.assertAccess(data.deck_id, userId, role, false);
    const transaction = await db.startSession();
    let result: any;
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
          return;
        }
        let deck: any = data.deck_id
          ? await db.collection('flashcard_decks').findOne(
              {
                _id: new Types.ObjectId(data.deck_id),
                isDeleted: { $ne: true },
              },
              { session: transaction },
            )
          : null;
        if (data.deck_id && !deck)
          throw new NotFoundException('Không tìm thấy bộ thẻ');
        let sourceDeckId: Types.ObjectId | null = null;
        let sourceEnrollment: any = null;
        if (deck) {
          if (deck.creator_type === 'SYSTEM' && !isVocabularyAdmin(role)) {
            throw new ForbiddenException(
              'Không thể thêm từ vào bộ thẻ của hệ thống',
            );
          }
          const isOwner =
            deck.creator_type === 'USER' && String(deck.creator_id) === userId;
          if (!isOwner && !isVocabularyAdmin(role)) {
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
        }
        if (!deck) {
          await this.flashcards.assertCanCreatePersonalDeck(
            userId,
            role,
            transaction,
          );
          deck = {
            _id: new Types.ObjectId(),
            name: data.name,
            description: data.description,
            visibility: data.visibility,
            settings: data.settings,
            creator_id: userId,
            creator_type: 'USER',
            card_count: 0,
            total_users: 1,
            save_count: 0,
            rating_average: 0,
            rating_count: 0,
            isDeleted: false,
            created_at: new Date(),
          };
          await db
            .collection('flashcard_decks')
            .insertOne(deck, { session: transaction });
        }
        const collection = db.collection<any>('flashcards');
        const current = await collection
          .find(
            { deck_id: deck._id, isDeleted: { $ne: true }, status: 'ACTIVE' },
            { session: transaction },
          )
          .sort({ order_index: 1, _id: 1 })
          .toArray();
        const added = [];
        for (const word of words) {
          const saved = await db
            .collection('user_vocabulary_items')
            .findOne({ user_id: userId, ...word }, { session: transaction });
          if (!saved)
            throw new BadRequestException(
              'Có nghĩa không còn trong sổ tay của bạn',
            );
          const vocab = (
            await readVocabularyMap(db, [word.lexical_item_id], transaction)
          ).get(word.lexical_item_id);
          const meaning = (vocab as any)?.m?.[word.meaning_index];
          if (!meaning) throw new BadRequestException('Nghĩa không còn hợp lệ');
          if (
            !current.some(
              (c) =>
                c.lexical_item_id === word.lexical_item_id &&
                (c.meaning_index || 0) === word.meaning_index,
            )
          )
            added.push({
              _id: new Types.ObjectId(),
              deck_id: deck._id,
              ...word,
              front_text: (vocab as any).w,
              back_text: meaning.d,
              order_index: current.length + added.length + 1,
              status: 'ACTIVE',
              isDeleted: false,
              created_at: new Date(),
            });
        }
        if (
          (deck.creator_type === 'USER' || Boolean(sourceDeckId)) &&
          current.length + added.length > 100
        )
          throw new BadRequestException('Bộ thẻ cá nhân tối đa 100 thẻ');
        const totalCards = current.length + added.length;
        if (sourceDeckId && added.length > 0) {
          await this.flashcards.assertCanCreatePersonalDeck(
            userId,
            role,
            transaction,
          );
          // Copy-on-Write: tách bản sao cá nhân riêng cho học viên để không làm thay đổi bộ thẻ gốc của tác giả cộng đồng
          const now = new Date();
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
            ...(c.front_media_id ? { front_media_id: c.front_media_id } : {}),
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
                  ? Math.min(100, Math.round((learnedCount / totalCards) * 100))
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
          if (added.length)
            await collection.insertMany(added, { session: transaction });
          await db.collection('flashcard_decks').updateOne(
            { _id: deck._id },
            {
              $set: {
                card_count: totalCards,
                updated_at: new Date(),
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
              $setOnInsert: { enrolled_at: new Date(), progress_percent: 0 },
            },
            { upsert: true, session: transaction },
          );
        }
        const id = String(deck._id);
        const removedIds: string[] = [];
        if (data.remove_after_add)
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
        result = {
          deck_id: id,
          name: deck.name,
          visibility: deck.visibility,
          card_count: current.length + added.length,
          added_count: added.length,
          removed_ids: removedIds,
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
    return result;
  }
}
