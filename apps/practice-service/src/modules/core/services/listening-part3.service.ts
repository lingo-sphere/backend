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
  ) {}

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

    if (query.conversation_type) filter.conversation_type = query.conversation_type;
    if (query.difficulty) filter.difficulty_level = query.difficulty;
    if (query.cefr_level) filter.cefr_level = query.cefr_level;
    if (query.context_id) filter.context_id = query.context_id;

    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.conversationModel
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.conversationModel.countDocuments(filter).exec(),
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
    const conversation = await this.conversationModel.findById(id).lean().exec();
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
    const totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;

    // Build filter
    const filter: Record<string, any> = {
      status: 'PUBLISHED',
      toeic_part: 3,
    };

    if (conversation_types && conversation_types.length > 0) {
      filter.conversation_type = { $in: conversation_types };
    }
    if (difficulty) filter.difficulty_level = difficulty;
    if (cefr_level) filter.cefr_level = cefr_level;

    // Get context descendants
    if (context_id) {
      const descendantIds =
        await this.contextService.getContextDescendantIds(context_id);
      const contextIds = descendantIds.map((id) =>
        Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : id,
      );
      filter.context_id = { $in: contextIds };
    }

    // Query conversations
    let conversations = await this.conversationModel
      .find(filter)
      .lean()
      .exec();

    if (conversations.length === 0) {
      throw new NotFoundException('Không tìm thấy hội thoại Part 3 nào phù hợp');
    }

    const actualLimit = Math.min(limit, conversations.length);

    // Random selection
    if (random && conversations.length > actualLimit) {
      conversations = this.shuffleArray(conversations).slice(0, actualLimit);
    } else if (random) {
      conversations = this.shuffleArray(conversations).slice(0, actualLimit);
    } else {
      conversations = conversations.slice(0, actualLimit);
    }

    // Create session
    const session = await this.sessionModel.create({
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: context_id ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'SHORT_CONVERSATION',
      context_id,
      cefr_level,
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
        toeic_part: 3,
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

    return {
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
    };
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<Part3SessionResponseDto> {
    const query: any = { _id: sessionId };
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get conversations
    const conversationIds = session.exercise_ids || [];
    const conversations = await this.conversationModel
      .find({ _id: { $in: conversationIds } })
      .lean()
      .exec();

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

    return {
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
    };
  }

  /**
   * Submit single answer
   */
  async submitAnswer(
    userId: string | undefined,
    dto: SubmitPart3AnswerDto,
  ): Promise<Part3AnswerResultDto> {
    const { session_id, conversation_index, question_index, answer } = dto;

    const session = await this.sessionModel.findById(session_id).lean().exec();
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
  ): Promise<ReplayResultDto> {
    const { session_id, conversation_index } = dto;

    const session = await this.sessionModel.findById(session_id).lean().exec();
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

    // Track replays in session metadata
    const metadata = (session as any).metadata || {};
    const replays = metadata.replays || {};
    const currentReplays = replays[conversation_index.toString()] || 0;
    const maxReplays = 1;

    if (currentReplays >= maxReplays) {
      return {
        success: false,
        audio_url: '',
        remaining_replays: 0,
        message: 'Đã hết lượt phát lại',
      };
    }

    // Increment replay count
    replays[conversation_index.toString()] = currentReplays + 1;
    await this.sessionModel.findByIdAndUpdate(session_id, {
      'metadata.replays': replays,
    });

    return {
      success: true,
      audio_url: conversation.audio_url,
      remaining_replays: maxReplays - currentReplays - 1,
    };
  }

  /**
   * Submit session (final)
   */
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart3SessionDto,
  ): Promise<Part3SessionResultDto> {
    const { session_id, answers: providedAnswers, skipped_indices = [] } = dto;

    const session = await this.sessionModel.findById(session_id).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Merge answers
    const answers = {
      ...((session as any).answers || {}),
      ...(providedAnswers || {}),
    };

    // Mark skipped
    for (const idx of skipped_indices) {
      if (!answers[idx]) {
        answers[idx] = '__SKIPPED__';
      }
    }

    // Grade all questions
    const details: any[] = [];
    const questionTypeBreakdown: Record<string, any> = {};
    const conversationResults: any[] = [];
    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;

    for (let convIdx = 0; convIdx < session.exercise_ids.length; convIdx++) {
      const conversationId = session.exercise_ids[convIdx];
      const conversation = await this.conversationModel
        .findById(conversationId)
        .lean()
        .exec();
      if (!conversation) continue;

      let convCorrect = 0;

      for (let qIdx = 0; qIdx < 3; qIdx++) {
        const answer = answers[`${convIdx}_${qIdx}`] || '__SKIPPED__';
        const question = conversation.questions.find(
          (q) => q.question_index === qIdx,
        );
        if (!question) continue;

        const userAnswer =
          answer === '__SKIPPED__' ? '' : answer.toUpperCase().trim();
        const correctAnswer = question.correct_answer.toUpperCase().trim();
        const isCorrect =
          answer !== '__SKIPPED__' && userAnswer === correctAnswer;
        const isSkipped = answer === '__SKIPPED__';

        if (isSkipped) skippedCount++;
        else if (isCorrect) {
          correctCount++;
          convCorrect++;
        } else incorrectCount++;

        // Breakdown by question type
        const qt = question.question_type;
        if (!questionTypeBreakdown[qt]) {
          questionTypeBreakdown[qt] = { total: 0, correct: 0 };
        }
        questionTypeBreakdown[qt].total++;
        if (isCorrect) questionTypeBreakdown[qt].correct++;

        const correctOption = question.options.find(
          (o) => o.key.toUpperCase() === correctAnswer,
        );

        details.push({
          conversation_index: convIdx,
          conversation_id: conversation._id.toString(),
          question_index: qIdx,
          question_text: question.question_text,
          question_type: question.question_type,
          user_answer: userAnswer,
          correct_answer: correctOption?.text || correctAnswer,
          is_correct: isCorrect,
          explanation: question.explanation,
          explanation_vi: question.explanation_vi,
        });

        // Record PracticeAttempt
        await this.attemptModel.create({
          user_id: userId || session.user_id,
          session_id: session_id,
          question_id: `${conversation._id}_${qIdx}`,
          exercise_id: conversation._id.toString(),
          user_answer: userAnswer,
          correct_answer: correctAnswer,
          is_correct: isCorrect,
          was_skipped: isSkipped,
          question_index: convIdx * 3 + qIdx,
          domain: 'LISTENING',
          classification_snapshot: {
            domain: 'LISTENING',
            exercise_type: 'SHORT_CONVERSATION',
            context_id: conversation.context_id,
            cefr_level: conversation.cefr_level,
          },
        });

        // Record mistake
        if (!isCorrect && userId && !isSkipped) {
          try {
            await this.mistakeService.createMistake({
              user_id: userId,
              question_id: `${conversation._id}_${qIdx}`,
              source_type: 'LISTENING_PART3',
              source_id: session_id,
              source_title: `Part 3 - ${conversation.title}`,
              question_text: question.question_text,
              question_text_vi: question.question_text_vi,
              options: question.options.map((o) => ({
                key: o.key,
                text: o.text,
              })),
              user_answer: userAnswer,
              correct_answer: correctAnswer,
              explanation: question.explanation,
              explanation_vi: question.explanation_vi,
              classification_snapshot: {
                domain: 'LISTENING',
                exercise_type: 'SHORT_CONVERSATION',
                context_id: conversation.context_id,
                cefr_level: conversation.cefr_level,
              },
              topic_name_vi: `Part 3 - ${conversation.conversation_type}`,
            });
          } catch (err) {
            this.logger.warn('Failed to record mistake:', err);
          }
        }
      }

      conversationResults.push({
        conversation_index: convIdx,
        conversation_id: conversation._id.toString(),
        title: conversation.title,
        correct_count: convCorrect,
        total_count: 3,
        score_percent: Math.round((convCorrect / 3) * 100),
      });
    }

    const scorePercent =
      session.total_questions > 0
        ? Math.round((correctCount / session.total_questions) * 100)
        : 0;

    // Update session
    await this.sessionModel.findByIdAndUpdate(session_id, {
      status: 'COMPLETED',
      completed_at: new Date(),
      answers,
      answered_questions: session.total_questions - skippedCount,
      correct_answers: correctCount,
      score_percent: scorePercent,
    });

    // Create ListeningPartAttempt
    const partAttempt = await this.partAttemptModel.create({
      user_id: userId || session.user_id,
      session_id: session_id,
      part_number: 3,
      answers: details.map((d) => ({
        question_index: d.question_index,
        item_id: d.conversation_id,
        item_type: 'CONVERSATION',
        question_id: d.question_id,
        user_answer: d.user_answer,
        correct_answer: d.correct_answer,
        is_correct: d.is_correct,
        was_skipped: d.user_answer === '',
        time_spent_seconds: 0,
        question_type: d.question_type,
        context_id: session.context_id,
      })),
      total_questions: session.total_questions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      score_percent: scorePercent,
      question_type_breakdown: questionTypeBreakdown,
      status: 'COMPLETED',
    });

    // Send outbox event
    if (userId) {
      try {
        await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
          event: 'PRACTICE_COMPLETED',
          event_id: `LISTENING_PART3:${userId}:${partAttempt._id}`,
          user_id: userId,
          exercise_id: partAttempt._id.toString(),
          session_id,
          domain: 'LISTENING',
          toeic_part: 3,
          context_id: session.context_id,
          xp_earned: Math.round(scorePercent / 10),
          overall_score: scorePercent,
          duration_seconds: dto.total_time_seconds || 0,
        });
      } catch (err) {
        this.logger.warn('Failed to send outbox event:', err);
      }

      // Update profile
      try {
        await this.profileService.updateListeningStats(userId, {
          questionsAttempted: session.total_questions,
          questionsCorrect: correctCount,
          scorePercent,
          timeSpentSeconds: dto.total_time_seconds || 0,
          cefrLevel: session.cefr_level,
          part: 'PART3',
        });
      } catch (err) {
        this.logger.warn('Failed to update profile:', err);
      }
    }

    // Format breakdown
    const formattedBreakdown: Record<string, any> = {};
    for (const [type, data] of Object.entries(questionTypeBreakdown)) {
      const d = data as any;
      formattedBreakdown[type] = {
        total: d.total,
        correct: d.correct,
        percent: d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0,
      };
    }

    return {
      session_id,
      part_number: 3,
      total_conversations: session.exercise_ids.length,
      total_questions: session.total_questions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      score_percent: scorePercent,
      total_time_seconds: dto.total_time_seconds || 0,
      status: 'COMPLETED',
      completed_at: new Date(),
      question_type_breakdown: formattedBreakdown,
      conversation_results: conversationResults,
      details,
    };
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
        url: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (result) {
        return { url: result.url };
      }
    } catch (err) {
      this.logger.error('Failed to generate audio:', err);
    }
    return null;
  }
}
