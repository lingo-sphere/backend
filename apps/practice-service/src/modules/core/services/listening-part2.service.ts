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
import { listeningPolicy, listeningPolicyView } from './listening-policy';
import { practiceMediaPayload, generatedPracticeKey } from '@libs/common/src/utils/practice-media.util';
import { finishListeningPart, ownedPartSession } from './listening-part-submit';
/**
 * @file listening-part2.service.ts
 * =============================================================================
 * SERVICE: LISTENING PART 2 (Question-Response)
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing Part 2 Question-Response exercises.
 *   Each question has 3 response options (A, B, C).
 *
 * VIETNAMESE:
 *   Service quản lý bài tập Part 2 Question-Response.
 *   Mỗi câu hỏi có 3 đáp án phản hồi (A, B, C).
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
  ListeningQuestionResponse,
  ListeningQuestionResponseDocument,
  ListeningQuestionResponseModel,
} from '../schemas/listening-question-response.schema';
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
  CreateQuestionResponseDto,
  QueryQuestionResponsesDto,
  CreatePart2SessionDto,
  SubmitPart2AnswerDto,
  SubmitPart2SessionDto,
  Part2SessionResponseDto,
  Part2SessionResultDto,
  Part2QuestionDto,
  Part2AnswerResultDto,
} from '../dto/listening-part2.dto';

import {
  Part2QuestionType,
  Part2AudioMode,
  DistractorType,
} from '../enums/listening.enums';

// =============================================================================
// TIME PRESET CONFIG
// =============================================================================

export const PART2_TIME_PRESETS = {
  quick: {
    label: 'Luyện nhanh',
    label_en: 'Quick Practice',
    description: '8 giây/câu',
    description_en: '8 sec/question',
    seconds: 200, // 200s cho 25 câu = 8s/câu
  },
  standard: {
    label: 'Chuẩn TOEIC',
    label_en: 'Standard TOEIC',
    description: '10 giây/câu',
    description_en: '10 sec/question',
    seconds: 250, // 250s cho 25 câu = 10s/câu
  },
  intensive: {
    label: 'Luyện kỹ',
    label_en: 'Deep Practice',
    description: '15 giây/câu',
    description_en: '15 sec/question',
    seconds: 375, // 375s cho 25 câu = 15s/câu
  },
} as const;

export type Part2TimePreset = keyof typeof PART2_TIME_PRESETS;

// =============================================================================
// SERVICE
// =============================================================================

@Injectable()
export class ListeningPart2Service {
  private readonly logger = new Logger(ListeningPart2Service.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ListeningQuestionResponse.name)
    private readonly questionResponseModel: ListeningQuestionResponseModel,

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
   * Create a Part 2 Question-Response
   */
  async createQuestionResponse(
    dto: CreateQuestionResponseDto,
    creatorId?: string,
  ): Promise<{ id: string; audio_url: string; practice_item_id: string }> {
    dto = practiceMediaPayload(dto);

    // Validate options
    const correctOptions = dto.options.filter((o) => o.is_correct);
    if (correctOptions.length !== 1) {
      throw new BadRequestException('Phải có đúng 1 đáp án đúng');
    }

    if (dto.options.length !== 3) {
      throw new BadRequestException('Phải có đúng 3 đáp án (A, B, C)');
    }

    // Generate audio via TTS
    let audioUrl = dto.options[0]?.audio_url || '';
    let audioDuration = 5; // Default

    if (!audioUrl) {
      try {
        const audioResult = await this.generateAudio(dto.transcript);
        if (audioResult) {
          audioUrl = audioResult.url;
          audioDuration = audioResult.duration;
        }
      } catch (err) {
        this.logger.warn('Failed to generate audio:', err);
      }
    }

    if (!audioUrl) throw new BadRequestException('Chưa có audio hợp lệ; tạo TTS hoặc tải audio lên trước khi lưu');

    // Create QuestionResponse
    const questionResponse = await this.questionResponseModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      domain: 'LISTENING',
      exercise_type: 'QUESTION_RESPONSE',
      toeic_part: 2,
      question_type: dto.question_type,
      audio_url: audioUrl,
      audio_duration_seconds: audioDuration,
      transcript: dto.transcript,
      transcript_vi: dto.transcript_vi,
      options: dto.options.map((o) => ({
        key: o.key,
        text: o.text,
        text_vi: o.text_vi,
        audio_url: o.audio_url,
        is_correct: o.is_correct,
      })),
      correct_answer: dto.correct_answer,
      distractors:
        dto.distractors?.map((d) => ({
          option_key: d.option_key,
          type: d.type,
          reason: d.reason,
          reason_vi: d.reason_vi,
        })) || [],
      explanation: dto.explanation,
      explanation_vi: dto.explanation_vi,
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      cefr_level: dto.cefr_level || 'B1',
      context_id: dto.context_id,
      settings: {
        audio_mode: dto.audio_mode || Part2AudioMode.FULL_AUDIO,
        allow_replay: dto.allow_replay ?? false,
        auto_advance: true,
        time_per_question: 10,
      },
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    // Create PracticeItem
    const practiceItem = await this.practiceItemModel.create({
      domain: 'LISTENING',
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'QUESTION_RESPONSE',
      question_text_en: dto.transcript,
      question_text_vi: dto.transcript_vi,
      question_data: {
        options: dto.options.map((o) => ({
          key: o.key,
          text: o.text,
          text_vi: o.text_vi,
          is_correct: o.is_correct,
        })),
        explanation: dto.explanation,
        explanation_vi: dto.explanation_vi,
      },
      listening_question_response_id: questionResponse._id.toString(),
      context_id: dto.context_id,
      cefr_level: dto.cefr_level || 'B1',
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      toeic_part: 2,
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    return {
      id: questionResponse._id.toString(),
      audio_url: audioUrl,
      practice_item_id: practiceItem._id.toString(),
    };
  }

  /**
   * Batch create Part 2 questions
   */
  async batchCreateQuestionResponses(
    dtos: CreateQuestionResponseDto[],
    creatorId?: string,
  ): Promise<{ created: number; failed: number; items: any[] }> {
    const items: any[] = [];
    let created = 0;
    let failed = 0;

    for (const dto of dtos) {
      try {
        const result = await this.createQuestionResponse(dto, creatorId);
        items.push(result);
        created++;
      } catch (err: any) {
        this.logger.error(`Failed to create question: ${err?.message || err}`);
        failed++;
      }
    }

    return { created, failed, items };
  }

  // ==========================================================================
  // READ
  // ==========================================================================

  /**
   * Get all Part 2 questions with filtering
   */
  async getAllQuestionResponses(
    query: QueryQuestionResponsesDto,
  ): Promise<{ items: any[]; pagination: any }> {
    const filter: Record<string, any> = { status: 'PUBLISHED', isDeleted: { $ne: true } };

    const questionTypes = parseCsvFilter(query.question_type);
    if (questionTypes.length) filter.question_type = toMongoStringFilter(questionTypes);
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
          ],
        },
      ];
    }

    filter.isDeleted = { $ne: true };
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.questionResponseModel.collection.find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.questionResponseModel.collection.countDocuments(filter),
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
   * Get Part 2 question by ID
   */
  async getQuestionResponseById(id: string): Promise<any> {
    const question = await this.questionResponseModel.findOne({ _id: id, status: 'PUBLISHED' }).lean().exec();
    if (!question) {
      throw new NotFoundException(`Không tìm thấy câu hỏi ${id}`);
    }
    return question;
  }

  // ==========================================================================
  // SESSION
  // ==========================================================================

  /**
   * Create a Part 2 practice session
   */
  async createSession(
    userId: string,
    dto: CreatePart2SessionDto,
  ): Promise<Part2SessionResponseDto> {
    const {
      limit = 25,
      question_types,
      difficulty,
      cefr_level,
      context_id,
      random = true,
      time_preset = 'standard',
    } = dto;

    // Get time settings
    const timeConfig = PART2_TIME_PRESETS[time_preset as Part2TimePreset] || PART2_TIME_PRESETS.standard;
    let totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;
    let timePerQuestion = Math.ceil(totalTimeSeconds / limit);

    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      isDeleted: { $ne: true },
      toeic_part: 2,
    };

    if (question_types && question_types.length > 0) {
      filter.question_type = { $in: question_types };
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
          ],
        },
      ];
    }

    // Query questions
    let questions: any[] = await this.questionResponseModel.collection.find(filter).toArray();
    if (dto.exercise_ids?.length && questions.length !== dto.exercise_ids.length) throw new NotFoundException('Bài đã chọn không còn khả dụng hoặc không khớp bộ lọc');
    if (dto.exercise_ids?.length) questions.sort((a, b) => dto.exercise_ids!.indexOf(String(a._id)) - dto.exercise_ids!.indexOf(String(b._id)));

    if (questions.length === 0) {
      throw new NotFoundException('Không tìm thấy câu hỏi Part 2 nào phù hợp');
    }

    const actualLimit = Math.min(limit, questions.length);

    // Fair distribution selection
    if (!dto.exercise_ids?.length && random && questions.length > actualLimit) {
      questions = await this.fairDistributionSelection(
        userId,
        questions,
        actualLimit,
      );
    } else if (!dto.exercise_ids?.length && random) {
      questions = this.shuffleArray(questions);
    }

    // Limit
    questions = questions.slice(0, actualLimit);

    const policy = listeningPolicy(questions, 2, time_preset, dto.custom_time_seconds);
    totalTimeSeconds = policy.total_seconds;
    timePerQuestion = Math.ceil(totalTimeSeconds / questions.length);

    const sessionContextId = requestedContexts.length === 1 ? requestedContexts[0] : undefined;
    const sessionCefrLevel = cefrLevels.length === 1 ? cefrLevels[0] : undefined;

    const session = await this.dailyLimits.create(userId, 'LISTENING', this.sessionModel, {
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: requestedContexts.length > 0 ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'QUESTION_RESPONSE',
      context_id: sessionContextId,
      cefr_level: sessionCefrLevel,
      exercise_ids: questions.map((q) => q._id.toString()),
      question_ids: [], // Will be populated from PracticeItems
      total_questions: questions.length,
      answered_questions: 0,
      correct_answers: 0,
      score_percent: 0,
      status: 'IN_PROGRESS',
      started_at: new Date(),
      time_spent_seconds: totalTimeSeconds,
      metadata: {
        listening_policy: policy,
        toeic_part: 2,
        total_time_seconds: totalTimeSeconds,
        exercise_type: 'QUESTION_RESPONSE',
        time_preset,
        question_types,
      },
    });

    // Build response
    const part2Questions: Part2QuestionDto[] = questions.map((q, index) => ({
      question_index: index,
      question_id: q._id.toString(),
      audio_url: q.audio_url,
      audio_duration_seconds: q.audio_duration_seconds,
      transcript: q.transcript,
      question_type: q.question_type,
      options: q.options.map((o) => ({
        key: o.key,
        text: o.text,
        text_vi: o.text_vi,
      })),
      time_limit_seconds: timePerQuestion,
    }));

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 2,
      context_id: session.context_id,
      total_questions: questions.length,
      questions: part2Questions,
      answers: {},
      status: session.status,
      started_at: session.started_at,
      time_preset,
      time_preset_label: timeConfig.label,
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
      settings: {
        allow_replay: false, // Part 2: no replay
        auto_advance: true,
      },
    }, policy);
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<Part2SessionResponseDto> {
    const query: any = ownedPartSession(sessionId, userId, 2);
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get questions
    const questionIds = session.exercise_ids || [];
    const questions = await this.questionResponseModel.collection.find({ _id: { $in: questionIds.map(id => new Types.ObjectId(id)) } }).toArray();

    const questionMap = new Map<any, any>(
      questions.map((q) => [q._id.toString(), q]),
    );

    const timeConfig = PART2_TIME_PRESETS.standard;
    const totalTimeSeconds = session.time_spent_seconds || 250;
    const timePerQuestion = Math.ceil(totalTimeSeconds / session.total_questions);

    const part2Questions: Part2QuestionDto[] = session.exercise_ids.map(
      (id, index) => {
        const q = questionMap.get(id.toString());
        return {
          question_index: index,
          question_id: id.toString(),
          audio_url: q?.audio_url || '',
          audio_duration_seconds: q?.audio_duration_seconds || 0,
          transcript: q?.transcript || '',
          question_type: q?.question_type,
          options:
            q?.options.map((o) => ({
              key: o.key,
              text: o.text,
              text_vi: o.text_vi,
            })) || [],
          time_limit_seconds: timePerQuestion,
        };
      },
    );

    const metadata = session.metadata as any || {};
    const timePreset = metadata.time_preset || 'standard';

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 2,
      context_id: session.context_id,
      total_questions: session.total_questions,
      questions: part2Questions,
      answers: (session as any).answers || {},
      status: session.status,
      started_at: session.started_at,
      time_preset: timePreset,
      time_preset_label: PART2_TIME_PRESETS[timePreset as Part2TimePreset]?.label || 'Chuẩn TOEIC',
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
      settings: {
        allow_replay: false,
        auto_advance: true,
      },
    }, (session.metadata as any)?.listening_policy, (session.metadata as any)?.media_state);
  }

  /**
   * Submit single answer
   */
  async submitAnswer(
    userId: string | undefined,
    dto: SubmitPart2AnswerDto,
  ): Promise<Part2AnswerResultDto> {
    const { session_id, question_index, answer } = dto;

    const session = await this.sessionModel.findOne(ownedPartSession(session_id, userId, 2)).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Phiên đã kết thúc, không thể nộp câu trả lời');
    }

    const questionId = session.exercise_ids?.[question_index];
    if (!questionId) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const question = await this.questionResponseModel.findById(questionId).lean().exec();
    if (!question) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const userAnswer = answer.toUpperCase().trim();
    const correctAnswer = question.correct_answer.toUpperCase().trim();
    const isCorrect = userAnswer === correctAnswer;

    // Update session answers
    const answers = (session as any).answers || {};
    answers[question_index.toString()] = answer;

    const answeredCount = Object.keys(answers).length;
    const correctCount = await this.countCorrectAnswers(session, answers);

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: answeredCount,
      correct_answers: correctCount,
    });

    // Find distractor reason if wrong
    let distractorReason: string | undefined;
    if (!isCorrect) {
      const distractor = question.distractors?.find(
        (d) => d.option_key.toUpperCase() === userAnswer,
      );
      distractorReason = distractor?.reason;
    }

    return {
      success: true,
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
   * Submit session (final)
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart2SessionDto,
  ): Promise<Part2SessionResultDto> {
    return finishListeningPart(2, userId, dto, { sessions: this.sessionModel, source: this.questionResponseModel, items: this.practiceItemModel, attempts: this.attemptModel, partAttempts: this.partAttemptModel, mistakes: this.mistakeService, profile: this.profileService, outbox: this.outboxService, logger: this.logger });
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  /**
   * Fair distribution selection - prioritize less attempted questions
   */
  private async fairDistributionSelection(
    userId: string,
    questions: any[],
    limit: number,
  ): Promise<any[]> {
    const attemptStats = await loadAttemptStatsByExerciseId(
      this.attemptModel,
      userId,
      questions.map((q) => q._id),
      'LISTENING',
    );
    return selectFairRandom(
      questions,
      limit,
      (q) => String(q._id),
      attemptStats,
    );
  }

  /**
   * Count correct answers in session
   */
  private async countCorrectAnswers(
    session: any,
    answers: Record<string, string>,
  ): Promise<number> {
    let count = 0;

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()];
      if (!answer || answer === '__SKIPPED__') continue;

      const questionId = session.exercise_ids?.[i];
      if (!questionId) continue;

      const question = await this.questionResponseModel
        .findById(questionId)
        .lean()
        .exec();
      if (!question) continue;

      if (
        answer.toUpperCase().trim() ===
        question.correct_answer.toUpperCase().trim()
      ) {
        count++;
      }
    }

    return count;
  }

  /**
   * Shuffle array
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Generate audio via TTS
   */
  private async generateAudio(
    text: string,
  ): Promise<{ url: string; duration: number } | null> {
    try {
      const result = await this.discoveryClient.callService<{
        media_id: string;
        url: string;
        storage_key: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (result) {
        return {
          url: generatedPracticeKey(result),
          duration: result.duration_seconds,
        };
      }
    } catch (err) {
      this.logger.error('Failed to generate audio:', err);
    }
    return null;
  }
}
