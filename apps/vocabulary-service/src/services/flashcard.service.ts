// Service quản lý các bộ thẻ Flashcard, ghi danh, chia sẻ và đánh giá cộng đồng.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { FlashcardDeck, FlashcardDeckModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { Flashcard, FlashcardModel } from '@apps/vocabulary-service/src/schemas/flashcard.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck-enrollment.schema';
import { AddFlashcardDto, CreateFlashcardDeckDto } from '@apps/vocabulary-service/src/dto/flashcard-deck.dto';

@Injectable()
export class FlashcardService {
  constructor(
    @InjectModel(FlashcardDeck.name) private readonly deckModel: FlashcardDeckModel,
    @InjectModel(Flashcard.name) private readonly flashcardModel: FlashcardModel,
    @InjectModel(FlashcardDeckEnrollment.name) private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
  ) { }

  async createFlashcardDeck(dto: CreateFlashcardDeckDto, creatorId?: string) {
    const { name, name_vi, description, description_vi, topic_id, cefr_level, tags, visibility } = dto;
    return this.deckModel.create({
      name,
      name_vi,
      description,
      description_vi,
      topic_id,
      cefr_level,
      tags,
      visibility,
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
    });
  }

  async getAllFlashcardDecks(topicId?: string, cefrLevel?: string) {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    return this.deckModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getFlashcardDeckById(id: string) {
    const [deck, cards] = await Promise.all([
      this.deckModel.findById(id).exec(),
      this.flashcardModel.find({ deck_id: id, status: 'ACTIVE' }).populate('lexical_item_id').sort({ order_index: 1 }).exec(),
    ]);
    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);
    return { ...deck.toObject(), cards };
  }

  @ValidateObjectId()
  async addCardToDeck(deckId: string, dto: AddFlashcardDto) {
    const { lexical_item_id, meaning_index, front_text, back_text, front_media_id, back_media_id, user_notes } = dto;
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const card = await this.flashcardModel.create({
      deck_id: deckId,
      lexical_item_id,
      meaning_index,
      front_text,
      back_text,
      front_media_id,
      back_media_id,
      user_notes,
      order_index: deck.card_count + 1,
      status: 'ACTIVE',
    });

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { card_count: 1 } });
    return card;
  }

  @ValidateObjectId()
  async enrollDeck(userId: string, deckId: string) {
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const enrollment = await this.enrollmentModel.findOneAndUpdate(
      { user_id: userId, deck_id: deckId },
      {
        $setOnInsert: {
          user_id: userId,
          deck_id: deckId,
          total_cards: deck.card_count,
          status: 'ACTIVE',
        },
      },
      { upsert: true, new: true },
    );

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { total_users: 1 } });
    return enrollment;
  }

  @ValidateObjectId()
  async getUserDeckEnrollments(userId: string) {
    return this.enrollmentModel.find({ user_id: userId, status: 'ACTIVE' }).populate('deck_id').exec();
  }

  async explorePublicDecks(search?: string, topicId?: string, cefrLevel?: string, sortBy: 'rating' | 'popular' | 'newest' = 'popular') {
    const filter: Record<string, unknown> = { visibility: 'PUBLIC' };
    if (topicId) filter.topic_id = topicId;
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { name_vi: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    let sort: Record<string, 1 | -1> = { created_at: -1 };
    if (sortBy === 'rating') sort = { rating_average: -1, rating_count: -1 };
    if (sortBy === 'popular') sort = { total_users: -1, save_count: -1 };

    return this.deckModel.find(filter).sort(sort).exec();
  }

  @ValidateObjectId()
  async rateFlashcardDeck(userId: string, deckId: string, rating: number, review?: string) {
    const deck = await this.deckModel.findById(deckId);
    if (!deck) throw new NotFoundException('Không tìm thấy bộ thẻ');

    const validRating = Math.max(1, Math.min(5, Number(rating)));
    const currentTotal = deck.rating_average * deck.rating_count;
    const newCount = deck.rating_count + 1;
    const newAverage = Number(((currentTotal + validRating) / newCount).toFixed(1));

    deck.rating_average = newAverage;
    deck.rating_count = newCount;
    await deck.save();

    return {
      message: 'Đánh giá bộ thẻ thành công',
      deck_id: deckId,
      rating_average: deck.rating_average,
      rating_count: deck.rating_count,
    };
  }

  @ValidateObjectId()
  async forkFlashcardDeck(userId: string, deckId: string) {
    const sourceDeck = await this.deckModel.findById(deckId);
    if (!sourceDeck) throw new NotFoundException('Không tìm thấy bộ thẻ gốc');

    const sourceCards = await this.flashcardModel.find({ deck_id: deckId, status: 'ACTIVE' }).exec();

    const forkedDeck = await this.deckModel.create({
      name: `${sourceDeck.name} (Bản sao)`,
      name_vi: sourceDeck.name_vi ? `${sourceDeck.name_vi} (Bản sao)` : undefined,
      description: sourceDeck.description,
      creator_id: userId,
      creator_type: 'USER',
      topic_id: sourceDeck.topic_id,
      cefr_level: sourceDeck.cefr_level,
      tags: sourceDeck.tags,
      visibility: 'PRIVATE',
      card_count: sourceCards.length,
      rating_average: 5.0,
      rating_count: 0,
      total_users: 1,
    });

    for (const card of sourceCards) {
      await this.flashcardModel.create({
        deck_id: String(forkedDeck._id),
        lexical_item_id: card.lexical_item_id,
        meaning_index: card.meaning_index,
        front_text: card.front_text,
        back_text: card.back_text,
        front_media_id: card.front_media_id,
        back_media_id: card.back_media_id,
        user_notes: card.user_notes,
        order_index: card.order_index,
      });
    }

    await this.deckModel.findByIdAndUpdate(deckId, { $inc: { save_count: 1 } });
    await this.enrollDeck(userId, String(forkedDeck._id));

    return {
      message: 'Đã sao chép bộ thẻ về thư viện cá nhân thành công',
      forked_deck: forkedDeck,
    };
  }
}
