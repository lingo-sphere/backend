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
 * @file listening-part4.service.ts
 * =============================================================================
 * SERVICE: LISTENING PART 4 (Short Talks)
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing Part 4 Short Talk exercises.
 *   Each talk has 1 speaker and 3 questions.
 *
 * VIETNAMESE:
 *   Service quản lý bài tập Part 4 Bài nói ngắn.
 *   Mỗi bài nói có 1 người nói và 3 câu hỏi.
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
  ListeningTalk,
  ListeningTalkDocument,
  ListeningTalkModel,
} from '../schemas/listening-talk.schema';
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
  CreateTalkDto,
  QueryTalksDto,
  CreatePart4SessionDto,
  SubmitPart4AnswerDto,
  SubmitPart4SessionDto,
  Part4SessionResponseDto,
  Part4SessionResultDto,
  Part4TalkDto,
  Part4AnswerResultDto,
  ReplayTalkDto,
  Part4ReplayResultDto,
} from '../dto/listening-part4.dto';

import { TalkType } from '../enums/listening.enums';

// =============================================================================
// TIME PRESET CONFIG
// =============================================================================

export const PART4_TIME_PRESETS = {
  quick: {
    label: 'Luyện nhanh',
    label_en: 'Quick Practice',
    description: '45 giây/talk',
    description_en: '45 sec/talk',
    seconds: 450, // 10 talks × 45s
  },
  standard: {
    label: 'Chuẩn TOEIC',
    label_en: 'Standard TOEIC',
    description: '60 giây/talk',
    description_en: '60 sec/talk',
    seconds: 600, // 10 talks × 60s
  },
  intensive: {
    label: 'Luyện kỹ',
    label_en: 'Deep Practice',
    description: '90 giây/talk',
    description_en: '90 sec/talk',
    seconds: 900, // 10 talks × 90s
  },
} as const;

export type Part4TimePreset = keyof typeof PART4_TIME_PRESETS;

// =============================================================================
// SERVICE
// =============================================================================

@Injectable()
export class ListeningPart4Service {
  private readonly logger = new Logger(ListeningPart4Service.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ListeningTalk.name)
    private readonly talkModel: ListeningTalkModel,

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
   * Create a Part 4 Talk
   */
  async createTalk(
    dto: CreateTalkDto,
    creatorId?: string,
  ): Promise<{ id: string; audio_url?: string }> {
    dto = practiceMediaPayload(dto);

    // Validate questions
    if (!dto.questions || dto.questions.length !== 3) {
      throw new BadRequestException('Phải có đúng 3 câu hỏi cho mỗi bài nói');
    }

    // Validate correct answers
    const correctAnswers = dto.questions.filter(
      (q) => q.options.filter((o) => o.is_correct).length === 1,
    );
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

    // Create Talk
    const talk = await this.talkModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      domain: 'LISTENING',
      exercise_type: 'SHORT_TALK',
      toeic_part: 4,
      talk_type: dto.talk_type,
      audio_url: audioUrl || '',
      duration_seconds: dto.audio_duration_seconds || 55,
      speaker_gender: dto.speaker_gender,
      speaker_name: dto.speaker_name,
      speaker_role: dto.speaker_role,
      transcript: dto.transcript,
      transcript_vi: dto.transcript_vi,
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
        exercise_type: 'SHORT_TALK',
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
          talk_id: talk._id.toString(),
          question_index: question.question_index,
        },
        listening_talk_id: talk._id.toString(),
        context_id: dto.context_id,
        cefr_level: dto.cefr_level || 'B1',
        difficulty_level: dto.difficulty_level || 'MEDIUM',
        toeic_part: 4,
        status: 'PUBLISHED',
        creator_id: creatorId,
      });
    }

    return {
      id: talk._id.toString(),
      audio_url: audioUrl,
    };
  }

  // ==========================================================================
  // READ
  // ==========================================================================

  /**
   * Get all talks
   */
  async getAllTalks(
    query: QueryTalksDto,
  ): Promise<{ items: any[]; pagination: any }> {
    const filter: Record<string, any> = {
      status: 'PUBLISHED',
      toeic_part: 4,
    };

    const talkTypes = parseCsvFilter(query.talk_type);
    if (talkTypes.length) filter.talk_type = toMongoStringFilter(talkTypes);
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
      this.talkModel.collection.find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.talkModel.collection.countDocuments(filter),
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
   * Get talk by ID
   */
  async getTalkById(id: string): Promise<any> {
    const talk = await this.talkModel.findOne({ _id: id, status: 'PUBLISHED' }).lean().exec();
    if (!talk) {
      throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    }
    return talk;
  }

  // ==========================================================================
  // SESSION
  // ==========================================================================

  /**
   * Create a Part 4 practice session
   */
  async createSession(
    userId: string,
    dto: CreatePart4SessionDto,
  ): Promise<Part4SessionResponseDto> {
    const {
      limit = 10,
      talk_types,
      difficulty,
      cefr_level,
      context_id,
      random = true,
      time_preset = 'standard',
    } = dto;

    // Get time settings
    const timeConfig =
      PART4_TIME_PRESETS[time_preset as Part4TimePreset] ||
      PART4_TIME_PRESETS.standard;
    let totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;

    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      isDeleted: { $ne: true },
      toeic_part: 4,
    };

    if (talk_types && talk_types.length > 0) {
      filter.talk_type = { $in: talk_types };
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

    // Query talks
    let talks: any[] = await this.talkModel.collection.find(filter).toArray();
    if (dto.exercise_ids?.length && talks.length !== dto.exercise_ids.length) throw new NotFoundException('Bài đã chọn không còn khả dụng hoặc không khớp bộ lọc');
    if (dto.exercise_ids?.length) talks.sort((a, b) => dto.exercise_ids!.indexOf(String(a._id)) - dto.exercise_ids!.indexOf(String(b._id)));

    if (talks.length === 0) {
      throw new NotFoundException('Không tìm thấy bài nói Part 4 nào phù hợp');
    }

    const actualLimit = Math.min(limit, talks.length);

    // Fair distribution random selection (unseen talks first, no omissions)
    if (!dto.exercise_ids?.length && random && talks.length > actualLimit) {
      const attemptStats = await loadAttemptStatsByExerciseId(
        this.attemptModel,
        userId,
        talks.map((t) => t._id),
        'LISTENING',
      );
      talks = selectFairRandom(
        talks,
        actualLimit,
        (t) => String(t._id),
        attemptStats,
      );
    } else if (!dto.exercise_ids?.length && random) {
      talks = this.shuffleArray(talks).slice(0, actualLimit);
    } else {
      talks = talks.slice(0, actualLimit);
    }

    if (talks.some(row => row.questions?.length !== 3 || [0, 1, 2].some(index => !row.questions.some(question => question.question_index === index)))) throw new BadRequestException('Bài phải có đủ ba câu hỏi');

    const policy = listeningPolicy(talks, 4, time_preset, dto.custom_time_seconds);
    totalTimeSeconds = policy.total_seconds;

    const sessionContextId = requestedContexts.length === 1 ? requestedContexts[0] : undefined;
    const sessionCefrLevel = cefrLevels.length === 1 ? cefrLevels[0] : undefined;

    const session = await this.dailyLimits.create(userId, 'LISTENING', this.sessionModel, {
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: requestedContexts.length > 0 ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'SHORT_TALK',
      context_id: sessionContextId,
      cefr_level: sessionCefrLevel,
      exercise_ids: talks.map((t) => t._id.toString()),
      question_ids: [],
      total_questions: talks.length * 3,
      answered_questions: 0,
      correct_answers: 0,
      score_percent: 0,
      status: 'IN_PROGRESS',
      started_at: new Date(),
      time_spent_seconds: totalTimeSeconds,
      metadata: {
        listening_policy: policy,
        toeic_part: 4,
        total_time_seconds: totalTimeSeconds,
        exercise_type: 'SHORT_TALK',
        time_preset,
        talk_types,
      },
    });

    // Build response
    const part4Talks: Part4TalkDto[] = talks.map((t, index) => ({
      talk_index: index,
      talk_id: t._id.toString(),
      title: t.title,
      talk_type: t.talk_type,
      audio_url: t.audio_url,
      duration_seconds: t.duration_seconds,
      speaker_gender: t.speaker_gender,
      speaker_name: t.speaker_name,
      speaker_role: t.speaker_role,
      image_url: t.image_url,
      image_media_id: t.image_media_id,
      questions: t.questions.map((q) => ({
        question_index: q.question_index,
        question_id: `${t._id}_${q.question_index}`,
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
    }));

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 4,
      context_id: session.context_id,
      total_talks: talks.length,
      total_questions: talks.length * 3,
      talks: part4Talks,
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
  ): Promise<Part4SessionResponseDto> {
    const query: any = ownedPartSession(sessionId, userId, 4);
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get talks
    const talkIds = session.exercise_ids || [];
    const talks = await this.talkModel.collection.find({ _id: { $in: talkIds.map(id => new Types.ObjectId(id)) } }).toArray();

    const talkMap = new Map<any, any>(talks.map((t) => [t._id.toString(), t]));

    const metadata = (session.metadata as any) || {};
    const timePreset = metadata.time_preset || 'standard';
    const timeConfig = PART4_TIME_PRESETS[timePreset as Part4TimePreset] || PART4_TIME_PRESETS.standard;
    const totalTimeSeconds = session.time_spent_seconds || timeConfig.seconds;

    const part4Talks: Part4TalkDto[] = session.exercise_ids
      .map((id, index) => {
        const t = talkMap.get(id.toString());
        if (!t) return null;

        return {
          talk_index: index,
          talk_id: t._id.toString(),
          title: t.title,
          talk_type: t.talk_type,
          audio_url: t.audio_url,
          duration_seconds: t.duration_seconds,
          speaker_gender: t.speaker_gender,
          speaker_name: t.speaker_name,
          speaker_role: t.speaker_role,
          image_url: t.image_url,
          image_media_id: t.image_media_id,
          questions: t.questions.map((q) => ({
            question_index: q.question_index,
            question_id: `${t._id}_${q.question_index}`,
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
      })
      .filter(Boolean);

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 4,
      context_id: session.context_id,
      total_talks: part4Talks.length,
      total_questions: part4Talks.length * 3,
      talks: part4Talks,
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
    dto: SubmitPart4AnswerDto,
  ): Promise<Part4AnswerResultDto> {
    const { session_id, talk_index, question_index, answer } = dto;

    const session = await this.sessionModel.findOne(ownedPartSession(session_id, userId, 4)).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Phiên đã kết thúc, không thể nộp câu trả lời',
      );
    }

    const talkId = session.exercise_ids?.[talk_index];
    if (!talkId) {
      throw new NotFoundException('Không tìm thấy bài nói');
    }

    const talk = await this.talkModel.findById(talkId).lean().exec();
    if (!talk) {
      throw new NotFoundException('Không tìm thấy bài nói');
    }

    const question = talk.questions.find(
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
    answers[`${talk_index}_${question_index}`] = answer;

    const answeredCount = Object.keys(answers).length;

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: answeredCount,
    });

    return {
      success: true,
      talk_index,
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
   * Replay talk
   */
  async replayTalk(dto: ReplayTalkDto, userId?: string): Promise<Part4ReplayResultDto> {
    const { session_id, talk_index } = dto;

    const session = await this.sessionModel.findOne(ownedPartSession(session_id, userId, 4)).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const talkId = session.exercise_ids?.[talk_index];
    if (!talkId) {
      throw new NotFoundException('Không tìm thấy bài nói');
    }

    const talk = await this.talkModel.findById(talkId).lean().exec();
    if (!talk) {
      throw new NotFoundException('Không tìm thấy bài nói');
    }

    const config = (session as any).metadata?.listening_policy?.groups[talk_index] || talk.settings || {};
    const remaining = await reserveListeningReplay(this.sessionModel, ownedPartSession(session_id, userId, 4), session, talk_index, config);
    if (remaining === null) return { success: false, audio_url: '', remaining_replays: 0, message: 'Đã hết lượt phát lại' };

    return {
      success: true,
      audio_url: config.media?.audio_url || talk.audio_url,
      remaining_replays: remaining,
    };
  }

  /**
   * Submit session (final)
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart4SessionDto,
  ): Promise<Part4SessionResultDto> {
    return finishListeningPart(4, userId, dto, { sessions: this.sessionModel, source: this.talkModel, items: this.practiceItemModel, attempts: this.attemptModel, partAttempts: this.partAttemptModel, mistakes: this.mistakeService, profile: this.profileService, outbox: this.outboxService, logger: this.logger });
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
