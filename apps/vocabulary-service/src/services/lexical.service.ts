// Service quản lý từ vựng, ngữ nghĩa, phiên âm IPA và các chủ đề từ vựng.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { LexicalItem, LexicalItemModel } from '@apps/vocabulary-service/src/schemas/lexical-item.schema';
import { Meaning, MeaningModel } from '@apps/vocabulary-service/src/schemas/meaning.schema';
import { ExampleSentence, ExampleSentenceModel } from '@apps/vocabulary-service/src/schemas/example-sentence.schema';
import { IpaSymbol, IpaSymbolModel } from '@apps/vocabulary-service/src/schemas/ipa-symbol.schema';
import { Topic, TopicModel } from '@apps/vocabulary-service/src/schemas/topic.schema';
import { LexicalItemTopic, LexicalItemTopicModel } from '@apps/vocabulary-service/src/schemas/lexical-item-topic.schema';
import { LexicalItemRelation, LexicalItemRelationModel } from '@apps/vocabulary-service/src/schemas/lexical-item-relation.schema';
import { VocabularySearchHistory, VocabularySearchHistoryModel } from '@apps/vocabulary-service/src/schemas/vocabulary-search-history.schema';
import { FlashcardDeck, FlashcardDeckModel } from '@apps/vocabulary-service/src/schemas/flashcard-deck.schema';
import { CreateLexicalItemDto, SearchVocabularyDto } from '@apps/vocabulary-service/src/dto/lexical-item.dto';
import { CreateIpaSymbolDto } from '@apps/vocabulary-service/src/dto/ipa-symbol.dto';
import { CreateTopicDto } from '@apps/vocabulary-service/src/dto/topic.dto';

@Injectable()
export class LexicalService {
  constructor(
    @InjectModel(LexicalItem.name) private readonly lexicalModel: LexicalItemModel,
    @InjectModel(Meaning.name) private readonly meaningModel: MeaningModel,
    @InjectModel(ExampleSentence.name) private readonly exampleModel: ExampleSentenceModel,
    @InjectModel(IpaSymbol.name) private readonly ipaModel: IpaSymbolModel,
    @InjectModel(Topic.name) private readonly topicModel: TopicModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
    @InjectModel(LexicalItemRelation.name) private readonly relationModel: LexicalItemRelationModel,
    @InjectModel(VocabularySearchHistory.name) private readonly searchHistoryModel: VocabularySearchHistoryModel,
    @InjectModel(FlashcardDeck.name) private readonly deckModel: FlashcardDeckModel,
  ) {}

  async createLexicalItem(dto: CreateLexicalItemDto) {
    const { word, word_type, cefr_level, pronunciation_us, pronunciation_uk, audio_url_us, audio_url_uk, syllables, stress_pattern, meanings } = dto;
    const wordLowercase = word.toLowerCase().trim();
    const item = await this.lexicalModel.create({
      word,
      word_lowercase: wordLowercase,
      slug: wordLowercase.replace(/\s+/g, '-'),
      word_type,
      cefr_level,
      pronunciation_us,
      pronunciation_uk,
      audio_url_us,
      audio_url_uk,
      syllables,
      stress_pattern,
      is_active: true,
    });

    if (meanings && meanings.length > 0) {
      for (let i = 0; i < meanings.length; i++) {
        const m = meanings[i];
        await this.meaningModel.create({
          lexical_item_id: item._id,
          meaning_order: i + 1,
          part_of_speech: m.part_of_speech,
          definition_en: m.definition_en,
          definition_vi: m.definition_vi,
          short_meaning_vi: m.short_meaning_vi,
          examples: m.examples,
          synonyms: m.synonyms,
          antonyms: m.antonyms,
          collocations: m.collocations,
          is_primary: i === 0,
          status: 'ACTIVE',
        });
      }
    }

    return this.getLexicalItemById(item._id.toString());
  }

  @ValidateObjectId()
  async getLexicalItemById(id: string) {
    const item = await this.lexicalModel.findById(id).exec();
    if (!item) throw new NotFoundException(`Không tìm thấy từ vựng ${id}`);

    const meanings = await this.meaningModel.find({ lexical_item_id: id }).sort({ meaning_order: 1 }).exec();
    const examples = await this.exampleModel.find({ lexical_item_id: id }).exec();
    const relations = await this.relationModel.find({ lexical_item_id: id }).exec();

    return {
      ...item.toObject(),
      meanings,
      example_sentences: examples,
      relations,
    };
  }

  async searchVocabulary(dto: SearchVocabularyDto, userId?: string) {
    const { q, cefr_level } = dto;
    const filter: Record<string, unknown> = {
      is_active: true,
    };
    if (q && q.trim()) {
      const query = q.toLowerCase().trim();
      filter.word_lowercase = { $regex: query, $options: 'i' };
    }
    if (cefr_level && cefr_level !== 'ALL') {
      filter.cefr_level = cefr_level;
    }

    const items = await this.lexicalModel.find(filter).sort({ created_at: -1 }).limit(100).exec();

    if (userId && q) {
      await this.searchHistoryModel.create({
        user_id: userId,
        search_query: q,
        results_count: items.length,
      });
    }

    return items;
  }

  async createIpaSymbol(dto: CreateIpaSymbolDto) {
    const { symbol, symbol_type, description_en, description_vi, example_word, example_word_ipa, audio_url, example_audio_url } = dto;
    return this.ipaModel.create({
      symbol,
      symbol_type,
      description_en,
      description_vi,
      example_word,
      example_word_ipa,
      audio_url,
      example_audio_url,
      status: 'ACTIVE',
    });
  }

  async getAllIpaSymbols(symbolType?: string) {
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (symbolType) filter.symbol_type = symbolType;
    return this.ipaModel.find(filter).sort({ symbol_type: 1 }).exec();
  }

  @ValidateObjectId()
  async getIpaSymbolById(id: string) {
    const ipa = await this.ipaModel.findById(id).exec();
    if (!ipa) throw new NotFoundException(`Không tìm thấy ký hiệu IPA ${id}`);
    return ipa;
  }

  async createTopic(dto: CreateTopicDto) {
    const { name_en, name_vi, slug, description_en, description_vi, parent_topic_id, cefr_level, icon_url, cover_image_url } = dto;
    return this.topicModel.create({
      name_en,
      name_vi,
      slug,
      description_en,
      description_vi,
      parent_topic_id,
      cefr_level,
      icon_url,
      cover_image_url,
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

    const itemTopics = await this.itemTopicModel.find({ topic_id: id }).populate('lexical_item_id').exec();
    const decks = await this.deckModel.find({ topic_id: id, visibility: 'PUBLIC' }).exec();

    return {
      ...topic.toObject(),
      lexical_items: itemTopics.map((it) => it.lexical_item_id),
      flashcard_decks: decks,
    };
  }
}
