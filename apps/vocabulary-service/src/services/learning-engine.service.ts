/**
 * @file learning-engine.service.ts
 * @description Trung tâm điều phối học tập thích ứng đa chế độ (Adaptive Learning Engine Orchestrator)
 */

import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { ReviewSession, ReviewSessionModel, VocabSessionType } from '../schemas/review-session.schema';
import { ReviewSessionItem, ReviewSessionItemModel, LearningAnswerResult } from '../schemas/review-session-item.schema';
import { UserVocabularyProgress, UserVocabularyProgressModel } from '../schemas/user-vocabulary-progress.schema';
import { Vocabulary, VocabularyModel } from '../schemas/vocabulary.schema';
import { Flashcard, FlashcardModel } from '../schemas/flashcard.schema';
import { FlashcardDeck, FlashcardDeckModel } from '../schemas/flashcard-deck.schema';
import { FlashcardDeckEnrollment, FlashcardDeckEnrollmentModel } from '../schemas/flashcard-deck-enrollment.schema';
import { LexicalItemTopic, LexicalItemTopicModel } from '../schemas/lexical-item-topic.schema';
import { AnswerEvaluatorService } from './answer-evaluator.service';
import { DistractorEngineService } from './distractor-engine.service';
import { SrsSchedulerService } from './srs-scheduler.service';
import { ScaffoldingSelectorService } from './scaffolding-selector.service';
import { UserWrongWordService } from './user-wrong-word.service';

export interface StartLearningSessionDto {
  source_type: 'DECK' | 'TOPIC' | 'WRONG_WORDS' | 'DUE_SRS';
  source_id?: string;
  session_mode?: string; // SMART_ADAPTIVE | FLASHCARD_ONLY | QUIZ_ONLY | TYPE_ONLY | LISTEN_ONLY | CONTEXT_ONLY
  session_type?: 'LEARN_NEW' | 'REVIEW';
  session_size?: number;
}

export interface SubmitAnswerDto {
  lexical_item_id: string;
  mode: string;
  answer_raw: string;
  time_spent_seconds?: number;
}

@Injectable()
export class LearningEngineService {
  private readonly logger = new Logger(LearningEngineService.name);

  constructor(
    @InjectModel(ReviewSession.name) private readonly sessionModel: ReviewSessionModel,
    @InjectModel(ReviewSessionItem.name) private readonly sessionItemModel: ReviewSessionItemModel,
    @InjectModel(UserVocabularyProgress.name) private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(Vocabulary.name) private readonly vocabModel: VocabularyModel,
    @InjectModel(Flashcard.name) private readonly flashcardModel: FlashcardModel,
    @InjectModel(FlashcardDeck.name) private readonly deckModel: FlashcardDeckModel,
    @InjectModel(FlashcardDeckEnrollment.name) private readonly enrollmentModel: FlashcardDeckEnrollmentModel,
    @InjectModel(LexicalItemTopic.name) private readonly itemTopicModel: LexicalItemTopicModel,
    private readonly evaluator: AnswerEvaluatorService,
    private readonly distractorEngine: DistractorEngineService,
    private readonly srsScheduler: SrsSchedulerService,
    private readonly scaffoldingSelector: ScaffoldingSelectorService,
    private readonly wrongWordService: UserWrongWordService,
    private readonly outboxService: OutboxService,
    private readonly redisService: RedisService,
    private readonly discoveryClient: DiscoveryClientService,
  ) {}

  /**
   * Khởi tạo phiên học tập mới (Session Orchestration)
   */
  async startSession(userId: string, dto: StartLearningSessionDto) {
    const { source_type, source_id, session_size = 15 } = dto;
    const session_mode = dto.session_mode || (source_type === 'DECK' ? 'FLASHCARD_ONLY' : 'SMART_ADAPTIVE');
    let targetVocabIds: string[] = [];
    let inferredSessionType = dto.session_type || VocabSessionType.REVIEW;

    // 1. Tải danh sách từ vựng theo nguồn
    if (source_type === 'WRONG_WORDS') {
      targetVocabIds = await this.wrongWordService.getActiveWrongVocabIds(userId, session_size);
      inferredSessionType = VocabSessionType.REVIEW;
    } else if (source_type === 'DUE_SRS') {
      const dueRecords = await this.progressModel
        .find({ user_id: userId, due_at: { $lte: new Date() }, isDeleted: false })
        .sort({ due_at: 1 })
        .limit(session_size)
        .select('lexical_item_id')
        .lean()
        .exec();
      targetVocabIds = dueRecords.map((r: any) => r.lexical_item_id.toString());
      inferredSessionType = VocabSessionType.REVIEW;
    } else if (source_type === 'DECK' && source_id) {
      let cards = await this.flashcardModel
        .find({ deck_id: source_id, status: 'ACTIVE' })
        .limit(session_size)
        .lean()
        .exec();

      if (!cards || cards.length === 0) {
        cards = await this.flashcardModel
          .find({ deck_id: source_id })
          .limit(session_size)
          .lean()
          .exec();
      }

      targetVocabIds = cards
        .map((c: any) => (c.lexical_item_id ? c.lexical_item_id.toString() : c._id ? c._id.toString() : null))
        .filter(Boolean);
      inferredSessionType = dto.session_type || VocabSessionType.LEARN_NEW;
    } else if (source_type === 'TOPIC' && source_id) {
      const itemTopics = await this.itemTopicModel
        .find({ topic_id: source_id, isDeleted: false })
        .limit(session_size)
        .select('lexical_item_id')
        .lean()
        .exec();
      targetVocabIds = itemTopics.map((it: any) => it.lexical_item_id.toString());
      inferredSessionType = dto.session_type || VocabSessionType.LEARN_NEW;
    }

    if (!targetVocabIds || targetVocabIds.length === 0) {
      throw new BadRequestException('Không tìm thấy từ vựng nào cho phiên học này');
    }

    // Nếu là phiên ôn tập (REVIEW), đảo ngẫu nhiên thứ tự các câu hỏi (Fisher-Yates Shuffle)
    // để mỗi lần ôn tập người học có trải nghiệm mới, không bị học vẹt theo thứ tự cố định
    if (inferredSessionType === VocabSessionType.REVIEW) {
      for (let i = targetVocabIds.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [targetVocabIds[i], targetVocabIds[j]] = [targetVocabIds[j], targetVocabIds[i]];
      }
    }

    // 2. Khởi tạo hàng đợi động (Dynamic Queue)
    const queueItems = targetVocabIds.map((id) => ({
      lexical_item_id: id,
      stage: inferredSessionType === VocabSessionType.REVIEW ? 'REVIEW' : 'NEW',
      consecutive_correct: 0,
      is_resolved: false,
      incorrect_attempts: 0,
    }));

    // 3. Tạo Session trong database
    const session = await this.sessionModel.create({
      user_id: userId,
      deck_id: source_type === 'DECK' ? source_id : undefined,
      topic_id: source_type === 'TOPIC' ? source_id : undefined,
      session_type: inferredSessionType,
      session_mode,
      source_lexical_items: targetVocabIds,
      queue_items: queueItems,
      total_cards: targetVocabIds.length,
      started_at: new Date(),
      status: 'IN_PROGRESS',
    });

    // 4. Nếu học theo bộ thẻ (DECK), tự động lưu bộ thẻ về danh sách "Bộ thẻ của tôi" của người dùng
    if (source_type === 'DECK' && source_id) {
      try {
        await this.enrollmentModel.findOneAndUpdate(
          { user_id: userId, deck_id: source_id },
          {
            $setOnInsert: {
              user_id: userId,
              deck_id: source_id,
              total_cards: targetVocabIds.length,
              status: 'ACTIVE',
              progress_percent: 0,
              learning_count: 0,
              mastered_count: 0,
              total_reviews: 0,
              accuracy_percent: 0,
              enrolled_at: new Date(),
            },
          },
          { upsert: true, new: true },
        );
      } catch (err: unknown) {
        this.logger.warn(`Lỗi auto-enroll deck ${source_id}: ${(err as Error)?.message}`);
      }
    }

    return {
      session_id: session._id.toString(),
      total_items: targetVocabIds.length,
      session_type: inferredSessionType,
      session_mode,
    };
  }

  /**
   * Lấy câu hỏi tiếp theo trong phiên (Adaptive Pull - Không lộ đáp án đúng)
   */
  async getNextQuestion(userId: string, sessionId: string, overrideMode?: string, targetVocabId?: string) {
    const session = await this.sessionModel.findOne({ _id: sessionId, user_id: userId });
    if (!session) throw new NotFoundException('Không tìm thấy phiên học');
    if (session.status === 'COMPLETED') {
      return { is_completed: true };
    }

    if (overrideMode) {
      session.session_mode = overrideMode;
    }

    // 1. Kiểm tra các item chưa hoàn thành (chưa resolved)
    const uncompletedItems = session.queue_items.filter((item) => !item.is_resolved);
    if (uncompletedItems.length === 0) {
      session.status = 'COMPLETED';
      await session.save();
      return { is_completed: true };
    }

    // 2. Thuật toán chọn câu hỏi tiếp theo (Two-Pass Round-Robin Queue):
    // Ưu tiên 0: Nếu có targetVocabId (do người dùng chuyển chế độ tại câu hiện tại), giữ nguyên đúng câu này
    let pendingItem = targetVocabId
      ? uncompletedItems.find((item) => item.lexical_item_id.toString() === targetVocabId.toString())
      : null;

    // Ưu tiên 1: Các từ chưa được hỏi lần nào (Vòng 1: First Pass) theo đúng thứ tự ban đầu
    if (!pendingItem) {
      pendingItem = uncompletedItems.find((item) => !item.last_asked_at);
    }

    // Ưu tiên 2: Nếu tất cả đã qua Vòng 1, bốc từ có last_asked_at cũ nhất (xa nhất)
    if (!pendingItem) {
      pendingItem = [...uncompletedItems].sort((a, b) => {
        const timeA = a.last_asked_at ? new Date(a.last_asked_at).getTime() : 0;
        const timeB = b.last_asked_at ? new Date(b.last_asked_at).getTime() : 0;
        return timeA - timeB;
      })[0];
    }

    if (!pendingItem) {
      return { is_completed: true };
    }

    // Cập nhật mốc thời gian vừa hỏi để đảm bảo xoay vòng
    pendingItem.last_asked_at = new Date();
    session.markModified('queue_items');
    await session.save();

    const vocabId = pendingItem.lexical_item_id;
    let [vocab, progress] = await Promise.all([
      this.vocabModel.findById(vocabId).lean().exec(),
      this.progressModel.findOne({ user_id: userId, lexical_item_id: vocabId }).lean().exec(),
    ]);

    // Fallback: Nếu không tìm thấy trong vocabularies (thẻ custom user tự tạo trực tiếp trên Flashcard)
    if (!vocab) {
      const card = await this.flashcardModel.findById(vocabId).lean().exec();
      if (card && card.front_text) {
        vocab = {
          _id: card._id.toString(),
          w: card.front_text,
          wl: card.front_text.toLowerCase(),
          p: card.user_notes?.split('•')?.[0]?.trim() || '',
          us: card.audio_url || '',
          uk: card.audio_url || '',
          m: [
            {
              d: card.back_text || '',
              p: card.user_notes?.split('•')?.[1]?.trim() || 'noun',
              ex: [],
            },
          ],
        } as any;
      }
    }

    if (!vocab) {
      pendingItem.is_resolved = true;
      await session.save();
      return this.getNextQuestion(userId, sessionId);
    }

    // Chọn mode bài tập dựa trên thuật toán Scaffolding Fading
    const selectedMode = this.scaffoldingSelector.selectExerciseMode(
      progress,
      session.session_mode,
      pendingItem.stage,
      pendingItem.consecutive_correct,
      pendingItem.incorrect_attempts,
      session.session_type,
      session.deck_id ? 'DECK' : undefined,
    );

    const primaryMeaning: any = (vocab as any)?.m?.[0] || {};
    const audioUrl = vocab.us || vocab.uk || '';
    const audioUrlUs = vocab.us || '';
    const audioUrlUk = vocab.uk || '';

    const itemIndex = session.queue_items.findIndex(
      (i) => i.lexical_item_id.toString() === vocabId.toString(),
    );
    const currentIndex = itemIndex >= 0 ? itemIndex + 1 : 1;
    const isRelearning = session.queue_items.every((i) => Boolean(i.last_asked_at)) && uncompletedItems.length > 0;

    const responsePayload: any = {
      is_completed: false,
      session_id: sessionId,
      lexical_item_id: vocab._id.toString(),
      mode: selectedMode,
      progress: {
        resolved: session.queue_items.filter((i) => i.is_resolved).length,
        total: session.total_cards,
        current_index: currentIndex,
        is_relearning: isRelearning,
        unresolved_count: uncompletedItems.length,
      },
      prompt: {
        word: selectedMode !== 'REVERSE' && selectedMode !== 'TYPE_WORD' ? vocab.w : undefined,
        part_of_speech: primaryMeaning.p || 'noun',
        ipa: vocab.p,
        meaning_vi: selectedMode === 'REVERSE' || selectedMode === 'TYPE_WORD' || selectedMode === 'FLASHCARD' ? primaryMeaning.d : undefined,
        audio_url: audioUrl,
        audio_url_us: audioUrlUs,
        audio_url_uk: audioUrlUk,
      },
    };

    // Render bài tập theo từng dạng
    if (selectedMode === 'FLASHCARD') {
      responsePayload.prompt.examples = primaryMeaning.ex || [];
      responsePayload.prompt.word = vocab.w;
      responsePayload.prompt.meaning_vi = primaryMeaning.d;
    } else if (selectedMode === 'MULTIPLE_CHOICE') {
      responsePayload.options = await this.distractorEngine.generateOptions(vocab, 0, false, session.deck_id);
    } else if (selectedMode === 'REVERSE') {
      responsePayload.options = await this.distractorEngine.generateOptions(vocab, 0, true, session.deck_id);
      responsePayload.prompt.meaning_vi = primaryMeaning.d;
    } else if (selectedMode === 'TYPE_WORD') {
      responsePayload.prompt.meaning_vi = primaryMeaning.d;
      responsePayload.prompt.first_letter_hint = vocab.w ? vocab.w.charAt(0) : '';
      responsePayload.prompt.word_length = vocab.w ? vocab.w.length : 0;
    } else if (selectedMode === 'LISTEN_TYPE') {
      responsePayload.prompt.audio_url = audioUrl;
      responsePayload.prompt.word_length = vocab.w ? vocab.w.length : 0;
    } else if (selectedMode === 'CONTEXT') {
      const example = primaryMeaning.ex?.[0];
      if (example && example.e) {
        // Hỗ trợ cả dạng gốc và biến thể chia thì / số nhiều (ed, d, ing, s, es)
        const escapedWord = vocab.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const inflectionRegex = new RegExp(`\\b${escapedWord}(?:ed|d|ing|s|es)?\\b`, 'gi');
        let replacedSentence = example.e.replace(inflectionRegex, '[___]');

        if (!replacedSentence.includes('[___]')) {
          const looseRegex = new RegExp(escapedWord, 'gi');
          replacedSentence = example.e.replace(looseRegex, '[___]');
        }

        if (replacedSentence.includes('[___]')) {
          responsePayload.prompt.context_sentence_en = replacedSentence;
          responsePayload.prompt.context_sentence_vi = example.v;
        } else {
          // Fallback về trắc nghiệm nếu không tạo được khoảng trống
          responsePayload.mode = 'MULTIPLE_CHOICE';
          responsePayload.options = await this.distractorEngine.generateOptions(vocab, 0, false, session.deck_id);
        }
      } else {
        // Fallback về trắc nghiệm nếu không có câu ví dụ
        responsePayload.mode = 'MULTIPLE_CHOICE';
        responsePayload.options = await this.distractorEngine.generateOptions(vocab, 0, false, session.deck_id);
      }
    }

    return responsePayload;
  }

  /**
   * Nộp câu trả lời để Server tự chấm (Server-side Grading & Queue Update)
   */
  async submitAnswer(userId: string, sessionId: string, dto: SubmitAnswerDto) {
    const { lexical_item_id, mode, answer_raw, time_spent_seconds = 3 } = dto;
    const session = await this.sessionModel.findOne({ _id: sessionId, user_id: userId });
    if (!session) throw new NotFoundException('Không tìm thấy phiên học');

    let vocab = await this.vocabModel.findById(lexical_item_id).lean().exec();
    if (!vocab) {
      const card = await this.flashcardModel.findById(lexical_item_id).lean().exec();
      if (card && card.front_text) {
        vocab = {
          _id: card._id.toString(),
          w: card.front_text,
          wl: card.front_text.toLowerCase(),
          p: card.user_notes?.split('•')?.[0]?.trim() || '',
          us: card.audio_url || '',
          uk: card.audio_url || '',
          m: [{ d: card.back_text || '', p: 'noun', ex: [] }],
        } as any;
      }
    }
    if (!vocab) throw new NotFoundException('Không tìm thấy từ vựng');

    const primaryMeaning: any = (vocab as any)?.m?.[0] || {};
    const acceptedVariants = [
      ...(primaryMeaning.syn || []),
      primaryMeaning.sm || '',
    ].filter(Boolean);

    const rawAnswer = (answer_raw ?? (dto as any).flashcard_rating ?? '').toString().trim();

    // 1. Chấm điểm bằng Server Evaluator
    let evalResult;
    if (mode === 'FLASHCARD') {
      // Flashcard dựa trên Self-rating: 'again' | 'hard' | 'good' | 'easy' | 'master'
      const quality = rawAnswer.toLowerCase();
      const isMaster = quality === 'master';
      const isAgain = quality === 'again';
      const isCorrect = !isAgain; // 'hard', 'good', 'easy', 'master' đều là ghi nhớ thành công!
      evalResult = {
        result: isCorrect ? LearningAnswerResult.CORRECT : LearningAnswerResult.INCORRECT,
        is_correct: isCorrect,
        is_near_correct: false,
        mistake_type: isCorrect ? 'NONE' : 'MEANING',
        edit_distance: 0,
        srs_grade: isMaster ? 5 : (quality === 'easy' ? 4 : (quality === 'good' ? 3 : (quality === 'hard' ? 2 : 1))),
        message: isMaster
          ? 'Đã đánh dấu Thành thạo! 🎯'
          : (quality === 'easy'
              ? 'Dễ (1-7 ngày)! 🎉'
              : (quality === 'good'
                  ? 'Tốt (1-4 ngày)! 👍'
                  : (quality === 'hard'
                      ? 'Khó (1-3 ngày)!'
                      : 'Học lại (10 phút)!'))),
      };
    } else if (mode === 'MULTIPLE_CHOICE' || mode === 'REVERSE') {
      // Trắc nghiệm: So khớp Option ID hoặc chính xác text
      const isChoiceCorrect = rawAnswer === vocab._id.toString() || rawAnswer.toLowerCase() === vocab.w.toLowerCase();
      const isReverse = mode === 'REVERSE';
      const expectedAnswerText = isReverse ? vocab.w : (primaryMeaning.d || vocab.w);
      evalResult = {
        result: isChoiceCorrect ? LearningAnswerResult.CORRECT : LearningAnswerResult.INCORRECT,
        is_correct: isChoiceCorrect,
        is_near_correct: false,
        mistake_type: isChoiceCorrect ? 'NONE' : 'MEANING',
        edit_distance: 0,
        srs_grade: isChoiceCorrect ? 3 : 1,
        message: isChoiceCorrect ? 'Chính xác! 🎉' : `Chưa chính xác! Đáp án đúng là: ${expectedAnswerText}`,
      };
    } else {
      // TYPE_WORD, LISTEN_TYPE, CONTEXT: Đi qua Levenshtein & Normalizer
      evalResult = this.evaluator.evaluate(rawAnswer, vocab.w, acceptedVariants, mode);
    }

    const cognitiveWeight = this.srsScheduler.getCognitiveWeight(mode);

    // 2. Ghi nhận Learning Evidence vào ReviewSessionItem
    await this.sessionItemModel.create({
      review_session_id: sessionId,
      lexical_item_id,
      review_mode: mode,
      user_answer: answer_raw,
      correct_answer: vocab.w,
      result: evalResult.result,
      is_correct: evalResult.is_correct,
      mistake_type: evalResult.mistake_type,
      edit_distance: evalResult.edit_distance,
      evidence_weight: cognitiveWeight,
      srs_grade: evalResult.srs_grade,
      time_spent_seconds,
    });

    // 3. Cập nhật Queue trong Session
    const queueItem = session.queue_items.find((i) => i.lexical_item_id.toString() === lexical_item_id);
    if (queueItem) {
      queueItem.last_asked_at = new Date();

      if (evalResult.is_correct) {
        queueItem.consecutive_correct += 1;
        if (queueItem.stage === 'NEW') {
          queueItem.stage = 'LEARNING';
        }

        const isMaster = (rawAnswer || '').toLowerCase() === 'master';
        const isEasy = (rawAnswer || '').toLowerCase() === 'easy';
        const isAgain = (rawAnswer || '').toLowerCase() === 'again';
        const isFlashcardOnly = session.session_mode === 'FLASHCARD_ONLY';
        const isReviewSession = session.session_type === 'REVIEW';

        // Tiêu chuẩn hoàn thành (Resolved):
        // 1. Chế độ Flashcard: Bất kỳ đánh giá thành công nào ('hard', 'good', 'easy', 'master') đều là ghi nhớ thành công
        // 2. Chế độ bài tập khác (Quiz, Reverse, Type, Listen, Context): Làm đúng là hoàn thành
        // 3. Hoặc consecutive_correct >= 2
        const isFlashcardSuccess = mode === 'FLASHCARD' && !isAgain;

        if (
          isFlashcardSuccess ||
          isMaster ||
          isEasy ||
          isFlashcardOnly ||
          isReviewSession ||
          mode !== 'FLASHCARD' ||
          queueItem.consecutive_correct >= 2
        ) {
          queueItem.is_resolved = true;
          queueItem.stage = 'MASTERED';
        }

        if (isMaster) {
          // Lưu trực tiếp vào SRS database trạng thái MASTERED
          await this.progressModel.findOneAndUpdate(
            { user_id: userId, lexical_item_id },
            {
              $set: {
                status: 'MASTERED',
                repetitions: 5,
                interval_days: 30,
                due_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
                due_type: 'REVIEW',
                last_reviewed_at: new Date(),
              },
              $inc: { total_reviews: 1, total_correct: 1 },
            },
            { upsert: true },
          );
        }

        // Nếu là phiên ôn từ sai, cập nhật phục hồi
        await this.wrongWordService.recordCorrectReview(userId, lexical_item_id);
      } else {
        // Làm sai, Suýt đúng (NEAR_CORRECT), hoặc chọn "Học lại (10 phút)"
        queueItem.consecutive_correct = 0;
        queueItem.incorrect_attempts += 1;
        queueItem.is_resolved = false;
        queueItem.stage = 'WEAK';

        const isAgain = (rawAnswer || '').toLowerCase() === 'again';
        if (isAgain) {
          // Lên lịch ôn ngắt quãng đúng 10 phút sau
          await this.progressModel.findOneAndUpdate(
            { user_id: userId, lexical_item_id },
            {
              $set: {
                status: 'LEARNING',
                repetitions: 0,
                interval_days: 0,
                due_at: new Date(Date.now() + 10 * 60 * 1000),
                due_type: 'RELEARNING',
                last_reviewed_at: new Date(),
              },
              $inc: { total_reviews: 1, total_incorrect: 1, lapses: 1 },
            },
            { upsert: true },
          );
        }

        // Đưa từ vào Sổ từ sai (Quota 100)
        await this.wrongWordService.recordWrongWord(
          userId,
          lexical_item_id,
          mode,
          evalResult.mistake_type,
        );
      }
    }

    session.markModified('queue_items');
    await session.save();

    return {
      result: evalResult.result,
      is_correct: evalResult.is_correct,
      is_near_correct: evalResult.is_near_correct,
      word: vocab.w,
      correct_answer: vocab.w,
      meaning_vi: primaryMeaning.d,
      message: evalResult.message,
      progress: {
        resolved: session.queue_items.filter((i) => i.is_resolved).length,
        total: session.total_cards,
      },
    };
  }

  /**
   * Tổng kết và kết thúc phiên học (Flush SRS & Cập nhật Thời gian phân tầng)
   */
  async completeSession(userId: string, sessionId: string) {
    const session = await this.sessionModel.findOne({ _id: sessionId, user_id: userId });
    if (!session) throw new NotFoundException('Không tìm thấy phiên học');

    const items = await this.sessionItemModel.find({ review_session_id: sessionId }).lean().exec();

    // 1. Xác định tổng số từ duy nhất của phiên học
    const targetVocabIds = session.source_lexical_items?.length
      ? session.source_lexical_items.map((id: any) => id.toString())
      : session.queue_items.map((i: any) => i.lexical_item_id.toString());
    const totalWords = session.total_cards || targetVocabIds.length || (items.length ? new Set(items.map((i) => i.lexical_item_id.toString())).size : 1);

    // 2. Tính số từ duy nhất đã vượt qua thành công (không đếm lặp khi làm lại hoặc chuyển chế độ)
    const passedVocabIds = new Set<string>();
    for (const item of items) {
      if (item.is_correct) {
        passedVocabIds.add(item.lexical_item_id.toString());
      }
    }
    session.queue_items.forEach((qi: any) => {
      if (qi.is_resolved) {
        passedVocabIds.add(qi.lexical_item_id.toString());
      }
    });

    const correctWordsCount = Math.min(totalWords, passedVocabIds.size);
    const nearCorrectCount = items.filter((i) => i.result === LearningAnswerResult.NEAR_CORRECT).length;
    const incorrectWordsCount = Math.max(0, totalWords - correctWordsCount);
    const accuracy = totalWords > 0 ? Math.min(100, Math.round((correctWordsCount / totalWords) * 100)) : 0;

    const endedAt = new Date();
    const durationSeconds = Math.max(
      1,
      Math.round((endedAt.getTime() - new Date(session.started_at).getTime()) / 1000),
    );

    const isLearnNew = session.session_type === VocabSessionType.LEARN_NEW;
    const learningTime = isLearnNew ? durationSeconds : 0;
    const reviewTime = !isLearnNew ? durationSeconds : 0;
    const xpEarned = correctWordsCount * 5;

    // 1. Cập nhật Session
    await this.sessionModel.findByIdAndUpdate(sessionId, {
      $set: {
        status: 'COMPLETED',
        ended_at: endedAt,
        duration_seconds: durationSeconds,
        learning_time_seconds: learningTime,
        review_time_seconds: reviewTime,
        cards_reviewed: totalWords,
        correct_count: correctWordsCount,
        near_correct_count: nearCorrectCount,
        incorrect_count: incorrectWordsCount,
        accuracy_percent: accuracy,
        xp_earned: xpEarned,
      },
    });

    // 2. Cập nhật Single Memory State (SRS) cho từng từ vựng
    const uniqueVocabIds = Array.from(new Set(items.map((i) => i.lexical_item_id.toString())));
    for (const vId of uniqueVocabIds) {
      const vocabItems = items.filter((i) => i.lexical_item_id.toString() === vId);
      const lastItem = vocabItems[vocabItems.length - 1];
      const isWordPassed = lastItem.is_correct;

      const progress = await this.progressModel.findOne({ user_id: userId, lexical_item_id: vId });
      const srsCalc = this.srsScheduler.calculateNextReview({
        grade: lastItem.srs_grade || (isWordPassed ? 3 : 1),
        repetitions: progress?.repetitions || 0,
        interval_days: progress?.interval_days || 0,
        ease_factor: progress?.ease_factor || 2.5,
        lapses: progress?.lapses || 0,
        evidence_weight: lastItem.evidence_weight || 1.0,
      });

      const mistakeTags: string[] = progress?.weakness_tags || [];
      if (!isWordPassed && lastItem.mistake_type && !mistakeTags.includes(lastItem.mistake_type)) {
        mistakeTags.push(lastItem.mistake_type);
      }

      await this.progressModel.findOneAndUpdate(
        { user_id: userId, lexical_item_id: vId },
        {
          $inc: {
            total_reviews: 1,
            total_correct: isWordPassed ? 1 : 0,
            total_incorrect: isWordPassed ? 0 : 1,
          },
          $set: {
            status: srsCalc.status,
            repetitions: srsCalc.repetitions,
            interval_days: srsCalc.interval_days,
            ease_factor: srsCalc.ease_factor,
            lapses: srsCalc.lapses,
            due_at: srsCalc.due_at,
            due_type: srsCalc.due_type,
            last_mistake_type: lastItem.mistake_type,
            weakness_tags: mistakeTags,
            last_reviewed_at: new Date(),
          },
        },
        { upsert: true },
      );
    }

    // 3. Cập nhật Realtime Redis Daily Counter (Tách riêng Learning vs Review)
    try {
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      const dailyKey = `vocab:daily:${userId}:${todayStr}`;
      const existing = (await this.redisService.get<any>(dailyKey)) || {
        words_reviewed: 0,
        correct_count: 0,
        total_sessions: 0,
        active_study_seconds: 0,
        learning_seconds: 0,
        review_seconds: 0,
      };

      existing.words_reviewed += totalWords;
      existing.correct_count += correctWordsCount;
      existing.total_sessions += 1;
      existing.active_study_seconds = (existing.active_study_seconds || 0) + durationSeconds;
      existing.learning_seconds = (existing.learning_seconds || 0) + learningTime;
      existing.review_seconds = (existing.review_seconds || 0) + reviewTime;

      await this.redisService.set(dailyKey, existing, 172800);
    } catch (err: unknown) {
      this.logger.warn(`Lỗi ghi Redis Daily: ${(err as Error)?.message}`);
    }

    // 4. Phát sự kiện Outbox để đồng bộ sang user-service (Dashboard tổng quát) & practice-service (User Practice Profile)
    await this.outboxService.createEvent('user_queue', 'VOCABULARY_SESSION_COMPLETED', {
      event: 'VOCABULARY_SESSION_COMPLETED',
      user_id: userId,
      session_id: sessionId,
      session_type: session.session_type,
      duration_seconds: durationSeconds,
      learning_time_seconds: learningTime,
      review_time_seconds: reviewTime,
      vocab_reviewed: totalWords,
      correct_count: correctWordsCount,
      accuracy_percent: accuracy,
      xp_earned: xpEarned,
      timestamp: new Date().toISOString(),
    });

    // 5. Đồng bộ trực tiếp sang practice-service để cập nhật User Practice Profile & Daily Stats
    try {
      await this.discoveryClient.callService('practice', '/practice/internal/vocabulary-stats', {
        method: 'POST',
        body: {
          userId,
          sessionType: session.session_type,
          durationSeconds,
          learningTimeSeconds: learningTime,
          reviewTimeSeconds: reviewTime,
          wordsCount: totalWords,
          correctCount: correctWordsCount,
        },
      });
    } catch (err: unknown) {
      this.logger.warn(`Không thể đồng bộ thống kê sang practice-service: ${(err as Error)?.message}`);
    }

    // 6. Cập nhật tiến độ bộ thẻ trong danh sách "Bộ thẻ của tôi" (FlashcardDeckEnrollment)
    if (session.deck_id) {
      try {
        const deckCards = await this.flashcardModel
          .find({ deck_id: session.deck_id, status: 'ACTIVE' })
          .select('lexical_item_id')
          .lean()
          .exec();

        const totalCards = deckCards.length || session.total_cards;
        const vocabIdsInDeck = deckCards
          .map((c: any) => c.lexical_item_id?.toString() || c._id?.toString())
          .filter(Boolean);

        const progressList = await this.progressModel
          .find({
            user_id: userId,
            lexical_item_id: { $in: vocabIdsInDeck },
          })
          .lean()
          .exec();

        const masteredCount = progressList.filter((p: any) => p.status === 'MASTERED').length;
        const learningCount = progressList.filter((p: any) => p.status === 'LEARNING' || p.status === 'REVIEW').length;
        const progressPercent = totalCards > 0
          ? Math.min(100, Math.round(((masteredCount + learningCount) / totalCards) * 100))
          : 0;

        await this.enrollmentModel.findOneAndUpdate(
          { user_id: userId, deck_id: session.deck_id },
          {
            $set: {
              total_cards: totalCards,
              learning_count: learningCount,
              mastered_count: masteredCount,
              progress_percent: progressPercent,
              last_review_at: endedAt,
              status: 'ACTIVE',
            },
            $inc: {
              total_reviews: 1,
            },
          },
          { upsert: true },
        );
      } catch (err: unknown) {
        this.logger.warn(`Lỗi cập nhật tiến độ enrollment cho deck ${session.deck_id}: ${(err as Error)?.message}`);
      }
    }

    return {
      session_id: sessionId,
      session_type: session.session_type,
      duration_seconds: durationSeconds,
      learning_time_seconds: learningTime,
      review_time_seconds: reviewTime,
      total_words: totalWords,
      correct_count: correctWordsCount,
      near_correct_count: nearCorrectCount,
      accuracy_percent: accuracy,
      xp_earned: xpEarned,
    };
  }
}
