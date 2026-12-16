import { PracticeDailyLimitService } from './practice-daily-limit.service';
import { AiWorkflow } from '@libs/common/src/utils/ai-telemetry.util';
import {
  parseCsvFilter,
  toMongoStringFilter,
} from '@libs/common/src/utils/multi-filter.util';
import {
  loadAttemptStatsByExerciseId,
  selectFairRandom,
} from '../utils/fair-random-selection';
import { listeningPolicy, listeningPolicyView, reserveListeningReplay } from './listening-policy';
import { practiceMediaPayload, generatedPracticeKey } from '@libs/common/src/utils/practice-media.util';
import { finishListeningPart, ownedPartSession } from './listening-part-submit';
/**
 * @file listening-part3.service.ts
 * =============================================================================
 * SERVICE: LISTENING PART 3 (Short Conversations)
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing Part 3 Short Conversation exercises.
 *   Each conversation has 2 speakers and 3 questions.
 *
 * VIETNAMESE:
 *   Service quản lý bài tập Part 3 Hội thoại ngắn.
 *   Mỗi hội thoại có 2 người nói và 3 câu hỏi.
 *
 * =============================================================================
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { OutboxService } from '@libs/common/src';

import {
  ListeningConversation,
  ListeningConversationDocument,
  ListeningConversationModel,
} from '../schemas/listening-conversation.schema';
import {
  PracticeItem,
  PracticeItemModel,
} from '../schemas/practice-item.schema';
import {
  PracticeSession,
  PracticeSessionModel,
} from '../schemas/practice-session.schema';
import {
  PracticeAttempt,
  PracticeAttemptModel,
} from '../schemas/practice-attempt.schema';
import {
  ListeningPartAttempt,
  ListeningPartAttemptModel,
} from '../schemas/listening-part-attempt.schema';

import { ContextService } from '../../taxonomy/services/context.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { DiscoveryClientService } from '@libs/config/src';

import {
  CreateConversationDto,
  QueryConversationsDto,
  CreatePart3SessionDto,
  SubmitPart3AnswerDto,
  SubmitPart3SessionDto,
  Part3SessionResponseDto,
  Part3SessionResultDto,
  Part3ConversationDto,
  Part3AnswerResultDto,
  ReplayConversationDto,
  ReplayResultDto,
} from '../dto/listening-part3.dto';

import { ConversationType } from '../enums/listening.enums';

// =============================================================================
// TIME PRESET CONFIG
// =============================================================================

export const PART3_TIME_PRESETS = {
  quick: {
    label: 'Luyện nhanh',
    label_en: 'Quick Practice',
    description: '45 giây/conversation',
    description_en: '45 sec/conversation',
    seconds: 585, // 13 conv × 45s
  },
  standard: {
    label: 'Chuẩn TOEIC',
    label_en: 'Standard TOEIC',
    description: '60 giây/conversation',
    description_en: '60 sec/conversation',
    seconds: 780, // 13 conv × 60s
  },
  intensive: {
    label: 'Luyện kỹ',
    label_en: 'Deep Practice',
    description: '90 giây/conversation',
    description_en: '90 sec/conversation',
    seconds: 1170, // 13 conv × 90s
  },
} as const;

export type Part3TimePreset = keyof typeof PART3_TIME_PRESETS;

// =============================================================================
// SERVICE
// =============================================================================

@Injectable()
export class ListeningPart3Service {
  private readonly logger = new Logger(ListeningPart3Service.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ListeningConversation.name)
    private readonly conversationModel: ListeningConversationModel,

    @InjectModel(PracticeItem.name)
    private readonly practiceItemModel: PracticeItemModel,

    @InjectModel(PracticeSession.name)
    private readonly sessionModel: PracticeSessionModel,

    @InjectModel(PracticeAttempt.name)
    private readonly attemptModel: PracticeAttemptModel,

    @InjectModel(ListeningPartAttempt.name)
    private readonly partAttemptModel: ListeningPartAttemptModel,

    @Inject(forwardRef(() => ContextService))
    private readonly contextService: ContextService,

    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,

    private readonly profileService: UserPracticeProfileService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClient: DiscoveryClientService,
  ) { }

  // ==========================================================================
  // CREATE
  // ==========================================================================

  /**
   * Create a Part 3 Conversation
   */
  async createConversation(
    dto: CreateConversationDto,
    creatorId?: string,
  ): Promise<{ id: string; audio_url?: string }> {
    dto = practiceMediaPayload(dto);

    // Validate questions
    if (!dto.questions || dto.questions.length !== 3) {
      throw new BadRequestException('Phải có đúng 3 câu hỏi cho mỗi hội thoại');
    }

    // Validate correct answers
    const correctAnswers = dto.questions.filter((q) => q.options.filter((o) => o.is_correct).length === 1);
    if (correctAnswers.length !== 3) {
      throw new BadRequestException('Mỗi câu hỏi phải có đúng 1 đáp án đúng');
    }

    // Generate audio if not provided
    let audioUrl = dto.audio_url;
    if (!audioUrl) {
      try {
        const audioResult = await this.generateAudio(dto.transcript);
        if (audioResult) {
          audioUrl = audioResult.url;
        }
      } catch (err) {
        this.logger.warn('Failed to generate audio:', err);
      }
    }

    if (!audioUrl) throw new BadRequestException('Chưa có audio hợp lệ; tạo TTS hoặc tải audio lên trước khi lưu');

    // Create Conversation
    const conversation = await this.conversationModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      domain: 'LISTENING',
      exercise_type: 'SHORT_CONVERSATION',
      toeic_part: 3,
      conversation_type: dto.conversation_type,
      audio_url: audioUrl || '',
      duration_seconds: dto.audio_duration_seconds || 45,
      speaker_1: dto.speaker_1,
      speaker_2: dto.speaker_2,
      speaker_1_name: dto.speaker_1_name,
      speaker_2_name: dto.speaker_2_name,
      transcript: dto.transcript,
      transcript_vi: dto.transcript_vi,
      segments: dto.segments || [],
      image_url: dto.image_url,
      image_media_id: dto.image_media_id,
      context_id: dto.context_id,
      context_path: dto.context_path || [],
      questions: dto.questions.map((q) => ({
        question_index: q.question_index,
        question_text: q.question_text,
        question_text_vi: q.question_text_vi,
        question_type: q.question_type,
        options: q.options.map((o) => ({
          key: o.key,
          text: o.text,
          text_vi: o.text_vi,
          is_correct: o.is_correct,
        })),
        correct_answer: q.correct_answer,
        explanation: q.explanation,
        explanation_vi: q.explanation_vi,
      })),
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      cefr_level: dto.cefr_level || 'B1',
      settings: {
        allow_replay: dto.allow_replay ?? true,
        replay_limit: dto.replay_limit ?? 1,
        time_per_question: 8,
      },
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    // Create PracticeItems for each question
    for (const question of dto.questions) {
      await this.practiceItemModel.create({
        domain: 'LISTENING',
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SHORT_CONVERSATION',
        question_text_en: question.question_text,
        question_text_vi: question.question_text_vi,
        question_data: {
          options: question.options.map((o) => ({
            key: o.key,
            text: o.text,
            text_vi: o.text_vi,
            is_correct: o.is_correct,
          })),
          explanation: question.explanation,
          explanation_vi: question.explanation_vi,
          conversation_id: conversation._id.toString(),
          question_index: question.question_index,
        },
        listening_conversation_id: conversation._id.toString(),
        context_id: dto.context_id,
        cefr_level: dto.cefr_level || 'B1',
        difficulty_level: dto.difficulty_level || 'MEDIUM',
        toeic_part: 3,
        status: 'PUBLISHED',
        creator_id: creatorId,
      });
    }

    return {
      id: conversation._id.toString(),
      audio_url: audioUrl,
    };
  }

  // ==========================================================================
  // READ
  // ==========================================================================

  /**
   * Get all conversations
   */
  async getAllConversations(
    query: QueryConversationsDto,
  ): Promise<{ items: any[]; pagination: any }> {
    const filter: Record<string, any> = {
      status: 'PUBLISHED',
      toeic_part: 3,
    };

    const conversationTypes = parseCsvFilter(query.conversation_type);
    if (conversationTypes.length) filter.conversation_type = toMongoStringFilter(conversationTypes);
    const difficulties = parseCsvFilter(query.difficulty);
    if (difficulties.length) filter.difficulty_level = toMongoStringFilter(difficulties);
    const cefrLevels = parseCsvFilter(query.cefr_level);
    if (cefrLevels.length) filter.cefr_level = toMongoStringFilter(cefrLevels);
    const requestedContexts = parseCsvFilter(query.context_id);
    if (requestedContexts.length) {
      const descendantGroups = await Promise.all(
        requestedContexts.map((id) => this.contextService.getContextDescendantIds(id)),
      );
      const uniqueIds = Array.from(new Set(descendantGroups.flat()));
      const contextIds = uniqueIds.flatMap((id) =>
        Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
      );
      filter.context_id = { $in: contextIds };
    }
    const requestedGrammarIds = parseCsvFilter(query.grammar_knowledge_id);
    if (requestedGrammarIds.length) {
      const grammarIds = requestedGrammarIds.flatMap((id) =>
        Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
      );
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { grammar_knowledge_id: { $in: grammarIds } },
            { target_grammar_knowledge_ids: { $in: grammarIds } },
            { 'questions.grammar_knowledge_id': { $in: grammarIds } },
          ],
        },
      ];
    }

    filter.isDeleted = { $ne: true };
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.conversationModel.collection.find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.conversationModel.collection.countDocuments(filter),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get conversation by ID
   */
  async getConversationById(id: string): Promise<any> {
    const conversation = await this.conversationModel.findOne({ _id: id, status: 'PUBLISHED' }).lean().exec();
    if (!conversation) {
      throw new NotFoundException(`Không tìm thấy hội thoại ${id}`);
    }
    return conversation;
  }

  // ==========================================================================
  // SESSION
  // ==========================================================================

  /**
   * Create a Part 3 practice session
   */
  async createSession(
    userId: string,
    dto: CreatePart3SessionDto,
  ): Promise<Part3SessionResponseDto> {
    const {
      limit = 13,
      conversation_types,
      difficulty,
      cefr_level,
      context_id,
      random = true,
      time_preset = 'standard',
    } = dto;

    // Get time settings
    const timeConfig =
      PART3_TIME_PRESETS[time_preset as Part3TimePreset] ||
      PART3_TIME_PRESETS.standard;
    let totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;

    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      isDeleted: { $ne: true },
      toeic_part: 3,
    };

    if (conversation_types && conversation_types.length > 0) {
      filter.conversation_type = { $in: conversation_types };
    }
    const difficulties = parseCsvFilter(difficulty);
    if (difficulties.length) filter.difficulty_level = toMongoStringFilter(difficulties);
    const cefrLevels = parseCsvFilter(cefr_level);
    if (cefrLevels.length) filter.cefr_level = toMongoStringFilter(cefrLevels);

    if (dto.exercise_ids?.length) filter._id = { $in: dto.exercise_ids.map(id => new Types.ObjectId(id)) };

    const requestedContexts = parseCsvFilter(context_id);
    if (requestedContexts.length) {
      const descendantGroups = await Promise.all(
        requestedContexts.map((id) => this.contextService.getContextDescendantIds(id)),
      );
      const uniqueIds = Array.from(new Set(descendantGroups.flat()));
      const contextIds = uniqueIds.flatMap((id) =>
        Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
      );
      filter.context_id = { $in: contextIds };
    }
    const requestedGrammarIds = parseCsvFilter(dto?.grammar_knowledge_id);
    if (requestedGrammarIds.length) {
      const grammarIds = requestedGrammarIds.flatMap((id) =>
        Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
      );
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { grammar_knowledge_id: { $in: grammarIds } },
            { target_grammar_knowledge_ids: { $in: grammarIds } },
            { 'questions.grammar_knowledge_id': { $in: grammarIds } },
          ],
        },
      ];
    }

    // Query conversations
    let conversations: any[] = await this.conversationModel.collection.find(filter).toArray();
    if (dto.exercise_ids?.length && conversations.length !== dto.exercise_ids.length) throw new NotFoundException('Bài đã chọn không còn khả dụng hoặc không khớp bộ lọc');
    if (dto.exercise_ids?.length) conversations.sort((a, b) => dto.exercise_ids!.indexOf(String(a._id)) - dto.exercise_ids!.indexOf(String(b._id)));

    if (conversations.length === 0) {
      throw new NotFoundException('Không tìm thấy hội thoại Part 3 nào phù hợp');
    }

    const actualLimit = Math.min(limit, conversations.length);

    // Fair distribution random selection (unseen conversations first, no omissions)
    if (!dto.exercise_ids?.length && random && conversations.length > actualLimit) {
      const attemptStats = await loadAttemptStatsByExerciseId(
        this.attemptModel,
        userId,
        conversations.map((c) => c._id),
        'LISTENING',
      );
      conversations = selectFairRandom(
        conversations,
        actualLimit,
        (c) => String(c._id),
        attemptStats,
      );
    } else if (!dto.exercise_ids?.length && random) {
      conversations = this.shuffleArray(conversations).slice(0, actualLimit);
    } else {
      conversations = conversations.slice(0, actualLimit);
    }

    if (conversations.some(row => row.questions?.length !== 3 || [0, 1, 2].some(index => !row.questions.some(question => question.question_index === index)))) throw new BadRequestException('Bài phải có đủ ba câu hỏi');

    const policy = listeningPolicy(conversations, 3, time_preset, dto.custom_time_seconds);
    totalTimeSeconds = policy.total_seconds;

    const sessionContextId = requestedContexts.length === 1 ? requestedContexts[0] : undefined;
    const sessionCefrLevel = cefrLevels.length === 1 ? cefrLevels[0] : undefined;

    const session = await this.dailyLimits.create(userId, 'LISTENING', this.sessionModel, {
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: requestedContexts.length > 0 ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'SHORT_CONVERSATION',
      context_id: sessionContextId,
      cefr_level: sessionCefrLevel,
      exercise_ids: conversations.map((c) => c._id.toString()),
      question_ids: [],
      total_questions: conversations.length * 3,
      answered_questions: 0,
      correct_answers: 0,
      score_percent: 0,
      status: 'IN_PROGRESS',
      started_at: new Date(),
      time_spent_seconds: totalTimeSeconds,
      metadata: {
        listening_policy: policy,
        toeic_part: 3,
        total_time_seconds: totalTimeSeconds,
        exercise_type: 'SHORT_CONVERSATION',
        time_preset,
        conversation_types,
      },
    });

    // Build response
    const part3Conversations: Part3ConversationDto[] = conversations.map(
      (c, index) => ({
        conversation_index: index,
        conversation_id: c._id.toString(),
        title: c.title,
        conversation_type: c.conversation_type,
        audio_url: c.audio_url,
        duration_seconds: c.duration_seconds,
        speaker_1: c.speaker_1,
        speaker_2: c.speaker_2,
        speaker_1_name: c.speaker_1_name,
        speaker_2_name: c.speaker_2_name,
        image_url: c.image_url,
        image_media_id: c.image_media_id,
        questions: c.questions.map((q) => ({
          question_index: q.question_index,
          question_id: `${c._id}_${q.question_index}`,
          question_text: q.question_text,
          question_text_vi: q.question_text_vi,
          question_type: q.question_type,
          options: q.options.map((o) => ({
            key: o.key,
            text: o.text,
            text_vi: o.text_vi,
          })),
        })),
        replay_remaining: 1,
      }),
    );

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 3,
      context_id: session.context_id,
      total_conversations: conversations.length,
      total_questions: conversations.length * 3,
      conversations: part3Conversations,
      answers: {},
      status: session.status,
      started_at: session.started_at,
      time_preset,
      time_preset_label: timeConfig.label,
      total_time_seconds: totalTimeSeconds,
      settings: {
        allow_replay: true,
        replay_limit: 1,
      },
    }, policy);
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<Part3SessionResponseDto> {
    const query: any = ownedPartSession(sessionId, userId, 3);
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get conversations
    const conversationIds = session.exercise_ids || [];
    const conversations = await this.conversationModel.collection.find({ _id: { $in: conversationIds.map(id => new Types.ObjectId(id)) } }).toArray();

    const conversationMap = new Map<any, any>(
      conversations.map((c) => [c._id.toString(), c]),
    );

    const metadata = (session.metadata as any) || {};
    const timePreset = metadata.time_preset || 'standard';
    const timeConfig = PART3_TIME_PRESETS[timePreset as Part3TimePreset] || PART3_TIME_PRESETS.standard;
    const totalTimeSeconds = session.time_spent_seconds || timeConfig.seconds;

    const part3Conversations: Part3ConversationDto[] = session.exercise_ids.map(
      (id, index) => {
        const c = conversationMap.get(id.toString());
        if (!c) return null;

        return {
          conversation_index: index,
          conversation_id: c._id.toString(),
          title: c.title,
          conversation_type: c.conversation_type,
          audio_url: c.audio_url,
          duration_seconds: c.duration_seconds,
          speaker_1: c.speaker_1,
          speaker_2: c.speaker_2,
          speaker_1_name: c.speaker_1_name,
          speaker_2_name: c.speaker_2_name,
          image_url: c.image_url,
          image_media_id: c.image_media_id,
          questions: c.questions.map((q) => ({
            question_index: q.question_index,
            question_id: `${c._id}_${q.question_index}`,
            question_text: q.question_text,
            question_text_vi: q.question_text_vi,
            question_type: q.question_type,
            options: q.options.map((o) => ({
              key: o.key,
              text: o.text,
              text_vi: o.text_vi,
            })),
          })),
          replay_remaining: 1,
        };
      },
    ).filter(Boolean);

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 3,
      context_id: session.context_id,
      total_conversations: part3Conversations.length,
      total_questions: part3Conversations.length * 3,
      conversations: part3Conversations,
      answers: (session as any).answers || {},
      status: session.status,
      started_at: session.started_at,
      time_preset: timePreset,
      time_preset_label: timeConfig.label,
      total_time_seconds: totalTimeSeconds,
      settings: {
        allow_replay: true,
        replay_limit: 1,
      },
    }, (session.metadata as any)?.listening_policy, (session.metadata as any)?.media_state);
  }

  /**
   * Submit single answer
   */
  async submitAnswer(
    userId: string | undefined,
    dto: SubmitPart3AnswerDto,
  ): Promise<Part3AnswerResultDto> {
    const { session_id, conversation_index, question_index, answer } = dto;

    const session = await this.sessionModel.findOne(ownedPartSession(session_id, userId, 3)).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Phiên đã kết thúc, không thể nộp câu trả lời',
      );
    }

    const conversationId = session.exercise_ids?.[conversation_index];
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy hội thoại');
    }

    const conversation = await this.conversationModel
      .findById(conversationId)
      .lean()
      .exec();
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy hội thoại');
    }

    const question = conversation.questions.find(
      (q) => q.question_index === question_index,
    );
    if (!question) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const userAnswer = answer.toUpperCase().trim();
    const correctAnswer = question.correct_answer.toUpperCase().trim();
    const isCorrect = userAnswer === correctAnswer;

    // Update session
    const answers = (session as any).answers || {};
    answers[`${conversation_index}_${question_index}`] = answer;

    const answeredCount = Object.keys(answers).length;

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: answeredCount,
    });

    return {
      success: true,
      conversation_index,
      question_index,
      is_correct: isCorrect,
      correct_answer: question.options.find(
        (o) => o.key.toUpperCase() === correctAnswer,
      )?.text,
      explanation: question.explanation,
      explanation_vi: question.explanation_vi,
    };
  }

  /**
   * Replay conversation
   */
  async replayConversation(
    dto: ReplayConversationDto,
    userId?: string,
  ): Promise<ReplayResultDto> {
    const { session_id, conversation_index } = dto;

    const session = await this.sessionModel.findOne(ownedPartSession(session_id, userId, 3)).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const conversationId = session.exercise_ids?.[conversation_index];
    if (!conversationId) {
      throw new NotFoundException('Không tìm thấy hội thoại');
    }

    const conversation = await this.conversationModel
      .findById(conversationId)
      .lean()
      .exec();
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy hội thoại');
    }

    const config = (session as any).metadata?.listening_policy?.groups[conversation_index] || conversation.settings || {};
    const remaining = await reserveListeningReplay(this.sessionModel, ownedPartSession(session_id, userId, 3), session, conversation_index, config);
    if (remaining === null) return { success: false, audio_url: '', remaining_replays: 0, message: 'Đã hết lượt phát lại' };

    return {
      success: true,
      audio_url: config.media?.audio_url || conversation.audio_url,
      remaining_replays: remaining,
    };
  }

  /**
   * Submit session (final)
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart3SessionDto,
  ): Promise<Part3SessionResultDto> {
    return finishListeningPart(3, userId, dto, { sessions: this.sessionModel, source: this.conversationModel, items: this.practiceItemModel, attempts: this.attemptModel, partAttempts: this.partAttemptModel, mistakes: this.mistakeService, profile: this.profileService, outbox: this.outboxService, logger: this.logger });
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  private async generateAudio(
    text: string,
  ): Promise<{ url: string } | null> {
    try {
      const result = await this.discoveryClient.callService<{
        storage_key: string;
        url: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (result) {
        return { url: generatedPracticeKey(result) };
      }
    } catch (err) {
      this.logger.error('Failed to generate audio:', err);
    }
    return null;
  }
}
