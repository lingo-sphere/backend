// Service quản lý các bộ thẻ Flashcard, ghi danh, chia sẻ và đánh giá cộng đồng.

import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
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
    const deck = await this.deckModel.create({
      name,
      name_vi,
      description,
      description_vi,
      topic_id,
      cefr_level,
      tags,
      visibility: (visibility || 'PRIVATE').toUpperCase(),
      creator_id: creatorId,
      creator_type: creatorId ? 'USER' : 'SYSTEM',
    });

    if (creatorId) {
      try {
        await this.enrollmentModel.create({
          user_id: creatorId,
          deck_id: deck._id,
          total_cards: 0,
          status: 'ACTIVE',
        });
      } catch (err) {
        // Bỏ qua lỗi duplicate nếu đã có
      }
    }

    return deck;
  }

  @ValidateObjectId()
  async updateFlashcardDeck(id: string, dto: any, userId?: string) {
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
    if (userId && deck.creator_id && deck.creator_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa bộ thẻ này');
    }

    if (dto.visibility) {
      const vis = String(dto.visibility).toUpperCase();
      if (vis === 'PUBLIC' || vis === 'PRIVATE') {
        deck.visibility = vis;
      }
    }
    if (dto.name !== undefined) deck.name = dto.name;
    if (dto.name_vi !== undefined) deck.name_vi = dto.name_vi;
    if (dto.description !== undefined) deck.description = dto.description;
    if (dto.description_vi !== undefined) deck.description_vi = dto.description_vi;
    if (dto.tags !== undefined) deck.tags = dto.tags;

    await deck.save();
    return deck;
  }

  @ValidateObjectId()
  async getDeckSaversCount(id: string) {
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
    return this.deckModel.find(filter).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getFlashcardDeckById(id: string) {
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

    const cards = await this.flashcardModel
      .find({ deck_id: actualDeckId, status: 'ACTIVE' })
      .populate('lexical_item_id')
      .sort({ order_index: 1 })
      .exec();

    const mappedCards = cards.map((c: any) => {
      const vocab = c.lexical_item_id;
      if (vocab && typeof vocab === 'object' && vocab.w) {
        return {
          ...c.toObject(),
          front_text: c.front_text || vocab.w,
          back_text: c.back_text || vocab.m?.[0]?.d || '',
          lexical_item: {
            word: vocab.w,
            pronunciation_us: vocab.p || '',
            word_type: vocab.m?.[0]?.p || 'noun',
            meaning_vi: vocab.m?.[0]?.d || '',
            example_sentence: vocab.m?.[0]?.ex?.[0]?.e || '',
            example_meaning_vi: vocab.m?.[0]?.ex?.[0]?.v || '',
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
  async removeCardFromDeck(deckId: string, cardId: string) {
    const deck = await this.deckModel.findById(deckId).exec();
    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${deckId}`);

    const card = await this.flashcardModel.findOne({
      _id: cardId,
      deck_id: deckId,
    }).exec();

    if (!card) throw new NotFoundException(`Không tìm thấy thẻ ${cardId} trong bộ thẻ ${deckId}`);

    await this.flashcardModel.deleteOne({ _id: cardId });
    await this.deckModel.findByIdAndUpdate(deckId, {
      $inc: { card_count: -1 },
    });

    return { success: true, message: 'Đã xóa thẻ khỏi bộ thẻ' };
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
  async deleteFlashcardDeck(id: string, userId?: string) {
    const deck = await this.deckModel.findById(id).exec();
    if (!deck) throw new NotFoundException(`Không tìm thấy bộ thẻ ${id}`);

    if (userId && deck.creator_id && deck.creator_id !== userId) {
      throw new ForbiddenException('Bạn không có quyền xóa bộ thẻ này');
    }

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
    await this.enrollmentModel.findOneAndDelete({
      user_id: userId,
      deck_id: deckId,
    });

    await this.deckModel.findByIdAndUpdate(deckId, {
      $inc: { total_users: -1 },
    });

    return { message: 'Đã xóa bộ thẻ khỏi danh sách của bạn', deck_id: deckId };
  }

  @ValidateObjectId()
  async getUserDeckEnrollments(userId: string) {
    const enrollments = await this.enrollmentModel
      .find({ user_id: userId, status: 'ACTIVE' })
      .populate('deck_id')
      .exec();

    const enrolledDeckIdSet = new Set<string>();

    const enrolledList = enrollments
      .filter((e) => e.deck_id)
      .map((e: any) => {
        const deckDoc = e.deck_id;
        const deckObj = typeof deckDoc?.toObject === 'function' ? deckDoc.toObject() : deckDoc;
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
