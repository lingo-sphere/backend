/**
 * @file distractor-engine.service.ts
 * @description Động cơ sinh đáp án nhiễu thông minh (5-Tier Ranking Distractor Engine)
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Vocabulary, VocabularyModel } from '../schemas/vocabulary.schema';
import { LexicalItemTopic, LexicalItemTopicModel } from '../schemas/lexical-item-topic.schema';
import { LexicalItemRelation, LexicalItemRelationModel } from '../schemas/lexical-item-relation.schema';
import { Flashcard, FlashcardModel } from '../schemas/flashcard.schema';

export interface DistractorOption {
  id: string;
  text: string;       // Tiếng Việt (nếu MC xuôi) hoặc Tiếng Anh (nếu Reverse)
  word?: string;
  meaning_vi?: string;
}

@Injectable()
export class DistractorEngineService {
  private readonly logger = new Logger(DistractorEngineService.name);

  constructor(
    @InjectModel(Vocabulary.name) private readonly vocabModel: VocabularyModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
    @InjectModel(LexicalItemRelation.name) private readonly itemRelationModel: LexicalItemRelationModel,
    @InjectModel(Flashcard.name) private readonly flashcardModel: FlashcardModel,
  ) { }

  /**
   * Sinh danh sách các lựa chọn (gồm 1 đáp án đúng + 3 distractors được xáo trộn)
   * @param targetVocab Từ vựng mục tiêu
   * @param meaningIndex Index của nghĩa đang học (mặc định 0)
   * @param isReverse Nếu true: Hỏi tiếng Việt, đáp án chọn từ tiếng Anh (Reverse MC)
   * @param deckId Deck ID nếu có
   */
  async generateOptions(
    targetVocab: any,
    meaningIndex: number = 0,
    isReverse: boolean = false,
    deckId?: string,
  ): Promise<DistractorOption[]> {
    const targetMeaning = targetVocab.m?.[meaningIndex] || targetVocab.m?.[0] || {};
    const targetPos = targetMeaning.p || 'noun';
    const targetCefr = targetVocab.l || 'A1';
    const targetId = targetVocab._id.toString();

    // 1. Lấy danh sách synonyms đã biết để tránh sinh đáp án gây nhầm lẫn
    const knownSynonyms = new Set<string>();
    if (Array.isArray(targetMeaning.syn)) {
      targetMeaning.syn.forEach((s: string) => knownSynonyms.add(s.toLowerCase().trim()));
    }

    try {
      const relations = await this.itemRelationModel
        .find({ lexical_item_id: targetId, relation_type: 'SYNONYM', isDeleted: false })
        .populate('related_item_id')
        .lean()
        .exec();

      relations.forEach((r: any) => {
        if (r.related_item_id?.w) {
          knownSynonyms.add(r.related_item_id.w.toLowerCase().trim());
        }
      });
    } catch (err: unknown) {
      this.logger.warn(`Không thể lấy quan hệ synonym: ${(err as Error)?.message}`);
    }

    // 2. Lấy Topic IDs liên quan của target vocab
    let topicIds: string[] = [];
    try {
      const itemTopics = await this.itemTopicModel
        .find({ lexical_item_id: targetId, isDeleted: false })
        .lean()
        .exec();
      topicIds = itemTopics.map((it: any) => it.topic_id.toString());
    } catch (err: unknown) {
      this.logger.warn(`Không thể lấy topic của từ vựng: ${(err as Error)?.message}`);
    }

    // 3. Tiến hành tìm Distractor qua 5 Tier
    const pickedDistractors: any[] = [];
    const pickedIds = new Set<string>([targetId]);

    const isValidCandidate = (cand: any): boolean => {
      if (!cand || !cand._id) return false;
      const cId = cand._id.toString();
      if (pickedIds.has(cId)) return false;
      if (cand.wl === targetVocab.wl) return false;

      // Không trùng từ trong danh sách synonyms
      if (knownSynonyms.has(cand.w?.toLowerCase().trim())) return false;

      const candMeaning = cand.m?.[0];
      if (!candMeaning || !candMeaning.d) return false;

      // Không trùng nghĩa tiếng Việt
      if (candMeaning.d.toLowerCase().trim() === targetMeaning.d?.toLowerCase().trim()) return false;

      return true;
    };

    // --- TIER 1: Cùng POS + Cùng CEFR + Cùng Topic ---
    if (topicIds.length > 0) {
      const topicItemDocs = await this.itemTopicModel
        .find({ topic_id: { $in: topicIds }, lexical_item_id: { $ne: targetId }, isDeleted: false })
        .limit(30)
        .lean()
        .exec();

      const candidateIds = topicItemDocs.map((doc: any) => doc.lexical_item_id);
      if (candidateIds.length > 0) {
        const tier1Candidates = await this.vocabModel
          .find({
            _id: { $in: candidateIds },
            l: targetCefr,
            'm.p': targetPos,
            isDeleted: false,
            a: true,
          })
          .limit(10)
          .lean()
          .exec();

        for (const cand of tier1Candidates) {
          if (pickedDistractors.length >= 3) break;
          if (isValidCandidate(cand)) {
            pickedDistractors.push(cand);
            pickedIds.add(cand._id.toString());
          }
        }
      }
    }

    // --- TIER 2: Cùng POS + Cùng CEFR (Tận dụng index idx_cefr_pos) ---
    if (pickedDistractors.length < 3) {
      const tier2Candidates = await this.vocabModel
        .find({
          _id: { $nin: Array.from(pickedIds) },
          l: targetCefr,
          'm.p': targetPos,
          isDeleted: false,
          a: true,
        })
        .limit(15)
        .lean()
        .exec();

      for (const cand of tier2Candidates) {
        if (pickedDistractors.length >= 3) break;
        if (isValidCandidate(cand)) {
          pickedDistractors.push(cand);
          pickedIds.add(cand._id.toString());
        }
      }
    }

    // --- TIER 3: Cùng Deck nếu có ---
    if (pickedDistractors.length < 3 && deckId) {
      const deckCards = await this.flashcardModel
        .find({ deck_id: deckId, isDeleted: false })
        .limit(20)
        .populate('lexical_item_id')
        .lean()
        .exec();

      for (const card of deckCards) {
        if (pickedDistractors.length >= 3) break;
        const cand = card.lexical_item_id as any;
        if (isValidCandidate(cand)) {
          pickedDistractors.push(cand);
          pickedIds.add(cand._id.toString());
        }
      }
    }

    // --- TIER 4 & 5: Fallback rộng cùng CEFR hoặc bất kỳ ---
    if (pickedDistractors.length < 3) {
      const fallbackCandidates = await this.vocabModel
        .find({
          _id: { $nin: Array.from(pickedIds) },
          isDeleted: false,
          a: true,
        })
        .limit(20)
        .lean()
        .exec();

      for (const cand of fallbackCandidates) {
        if (pickedDistractors.length >= 3) break;
        if (isValidCandidate(cand)) {
          pickedDistractors.push(cand);
          pickedIds.add(cand._id.toString());
        }
      }
    }

    // 4. Định dạng Options (gồm target và distractors)
    const correctOption: DistractorOption = {
      id: targetId,
      text: isReverse ? targetVocab.w : (targetMeaning.d || targetVocab.w),
      word: targetVocab.w,
      meaning_vi: targetMeaning.d,
    };

    const distractorOptions: DistractorOption[] = pickedDistractors.map((cand) => {
      const m = cand.m?.[0] || {};
      return {
        id: cand._id.toString(),
        text: isReverse ? cand.w : (m.d || cand.w),
        word: cand.w,
        meaning_vi: m.d,
      };
    });

    const allOptions = [correctOption, ...distractorOptions];

    // Xáo trộn các phương án bằng thuật toán Fisher-Yates Shuffle chuẩn
    for (let i = allOptions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
    }

    return allOptions;
  }
}
