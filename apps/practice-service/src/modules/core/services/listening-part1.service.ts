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
import { assertListeningTime, listeningPolicy, listeningPolicyView } from './listening-policy';
import { practiceMediaPayload, generatedPracticeKey } from '@libs/common/src/utils/practice-media.util';
/**
 * @file listening-part1.service.ts
 * =============================================================================
 * SERVICE: LISTENING PART 1 (Picture Description)
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing Part 1 Picture Description exercises.
 *   Each question has a picture and 4 response options (A, B, C, D).
 *
 * VIETNAMESE:
 *   Service quản lý bài tập Part 1 Mô tả tranh.
 *   Mỗi câu hỏi có một bức tranh và 4 đáp án (A, B, C, D).
 *
 * =============================================================================
 */

import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { OutboxService } from '@libs/common/src';

import {
  ListeningExercise,
  ListeningExerciseDocument,
  ListeningExerciseModel,
} from '../schemas/listening-exercise.schema';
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
  CreatePart1Dto,
  CreatePart1SessionDto,
  SubmitPart1AnswerDto,
  SubmitPart1SessionDto,
  Part1SessionResponseDto,
  Part1SessionResultDto,
  Part1QuestionDto,
  Part1AnswerResultDto,
  QueryPart1Dto,
} from '../dto/listening-part1.dto';

import { Part1PictureType } from '../enums/listening.enums';

// =============================================================================
// TIME PRESET CONFIG
// =============================================================================

export const PART1_TIME_PRESETS = {
  quick: {
    label: 'Luyện nhanh',
    label_en: 'Quick Practice',
    description: '5 giây/câu',
    description_en: '5 sec/question',
    seconds: 30, // 30s cho 6 câu = 5s/câu
  },
  standard: {
    label: 'Chuẩn TOEIC',
    label_en: 'Standard TOEIC',
    description: '8 giây/câu',
    description_en: '8 sec/question',
    seconds: 48, // 48s cho 6 câu = 8s/câu
  },
  intensive: {
    label: 'Luyện kỹ',
    label_en: 'Deep Practice',
    description: '10 giây/câu',
    description_en: '10 sec/question',
    seconds: 60, // 60s cho 6 câu = 10s/câu
  },
} as const;

export type Part1TimePreset = keyof typeof PART1_TIME_PRESETS;

// =============================================================================
// SERVICE
// =============================================================================

@Injectable()
export class ListeningPart1Service {
  private readonly logger = new Logger(ListeningPart1Service.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ListeningExercise.name)
    private readonly exerciseModel: ListeningExerciseModel,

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
   * Create a Part 1 Picture Description question
   */
  async createPart1(
    dto: CreatePart1Dto,
    imageBuffer?: Buffer,
    imageFilename?: string,
    creatorId?: string,
  ): Promise<{ id: string; image_url?: string; audio_url?: string }> {
    dto = practiceMediaPayload(dto);

    // Validate options
    const correctOptions = dto.options.filter((o) => o.is_correct);
    if (correctOptions.length !== 1) {
      throw new BadRequestException('Phải có đúng 1 đáp án đúng');
    }

    if (dto.options.length !== 4) {
      throw new BadRequestException('Phải có đúng 4 đáp án (A, B, C, D)');
    }

    let imageUrl: string | undefined = dto.image_url;
    let imageMediaId: string | undefined = dto.image_media_id;
    let audioUrl: string | undefined = dto.audio_url;
    let audioMediaId = dto.audio_media_id || '';
    let audioDuration = 5;

    // Upload image if provided
    if (imageBuffer) {
      try {
        const imageResult = await this.uploadImage(
          imageBuffer,
          imageFilename || 'part1.jpg',
        );
        if (imageResult) {
          imageUrl = imageResult.url;
          imageMediaId = imageResult.media_id;
        }
      } catch (err) {
        this.logger.warn('Failed to upload image:', err);
      }
    }

    // Generate audio via TTS if not provided
    if (!audioUrl) {
      try {
        const audioResult = await this.generateAudio(dto.transcript);
        if (audioResult) {
          audioUrl = audioResult.url;
          audioMediaId = audioResult.media_id;
          audioDuration = audioResult.duration;
        }
      } catch (err) {
        this.logger.warn('Failed to generate audio:', err);
      }
    }

    if (!audioUrl) throw new BadRequestException('Chưa có audio hợp lệ; tạo TTS hoặc tải audio lên trước khi lưu');

    if (!audioMediaId || !/^[a-f\d]{24}$/i.test(audioMediaId)) throw new BadRequestException('Audio phải có media ID hợp lệ; tải audio lên hoặc tạo TTS trước khi lưu');

    // Create ListeningExercise
    const exercise = await this.exerciseModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      domain: 'LISTENING',
      exercise_type: 'PICTURE_DESCRIPTION',
      toeic_part: 1,
      media_id: audioMediaId,
      audio_url: audioUrl,
      duration_seconds: audioDuration,
      transcript: dto.transcript,
      transcript_vi: dto.transcript_vi,
      image_media_id: imageMediaId,
      image_url: imageUrl,
      picture_type: dto.picture_type,
      options: dto.options.map((o) => ({
        key: o.key,
        text: o.text,
        text_vi: o.text_vi,
        is_correct: o.is_correct,
      })),
      correct_answer: dto.correct_answer,
      explanation: dto.explanation,
      explanation_vi: dto.explanation_vi,
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      cefr_level: dto.cefr_level || 'B1',
      context_id: dto.context_id,
      settings: {
        allow_replay: dto.allow_replay ?? true,
        time_per_question: 8,
      },
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    // Create PracticeItem
    await this.practiceItemModel.create({
      domain: 'LISTENING',
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PICTURE_DESCRIPTION',
      question_text_en: dto.transcript,
      question_text_vi: dto.transcript_vi,
      instruction_en:
        'Look at the picture and listen. Then choose the best answer.',
      instruction_vi: 'Nhìn tranh và nghe cẩn thận. Chọn đáp án đúng nhất.',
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
      listening_exercise_id: exercise._id.toString(),
      image_media_id: imageMediaId,
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      cefr_level: dto.cefr_level || 'B1',
      toeic_part: 1,
      context_id: dto.context_id,
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    return {
      id: exercise._id.toString(),
      image_url: imageUrl,
      audio_url: audioUrl,
    };
  }

  /**
   * Batch create Part 1 questions
   */
  async batchCreatePart1(
    dtos: CreatePart1Dto[],
    creatorId?: string,
  ): Promise<{ created: number; failed: number }> {
    let created = 0;
    let failed = 0;

    for (const dto of dtos) {
      try {
        await this.createPart1(dto, undefined, undefined, creatorId);
        created++;
      } catch (err: any) {
        this.logger.error(`Failed to create Part 1: ${err?.message || err}`);
        failed++;
      }
    }

    return { created, failed };
  }

  // ==========================================================================
  // READ
  // ==========================================================================

  /**
   * Get all Part 1 questions
   */
  async getAllPart1Questions(
    query: QueryPart1Dto,
  ): Promise<{ items: any[]; pagination: any }> {
    const filter: Record<string, any> = {
      status: 'PUBLISHED',
      $or: [{ toeic_part: 1 }, { toeic_part: { $exists: false } }],
      isDeleted: { $ne: true },
      exercise_type: 'PICTURE_DESCRIPTION',
    };

    const pictureTypes = parseCsvFilter(query.picture_type);
    if (pictureTypes.length) filter.picture_type = toMongoStringFilter(pictureTypes);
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

    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.exerciseModel.collection
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.exerciseModel.collection.countDocuments(filter),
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
   * Get Part 1 question by ID
   */
  async getPart1ById(id: string): Promise<any> {
    const question = await this.exerciseModel
      .findOne({
        _id: id,
        status: 'PUBLISHED',
        exercise_type: 'PICTURE_DESCRIPTION',
      })
      .lean()
      .exec();
    if (!question) {
      throw new NotFoundException(`Không tìm thấy câu hỏi ${id}`);
    }
    return question;
  }

  // ==========================================================================
  // SESSION
  // ==========================================================================

  /**
   * Create a Part 1 practice session
   */
  async createSession(
    userId: string,
    dto: CreatePart1SessionDto,
  ): Promise<Part1SessionResponseDto> {
    const {
      limit = 6,
      difficulty,
      cefr_level,
      context_id,
      random = true,
      time_preset = 'standard',
    } = dto;

    // Get time settings
    const timeConfig =
      PART1_TIME_PRESETS[time_preset as Part1TimePreset] ||
      PART1_TIME_PRESETS.standard;
    let totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;
    let timePerQuestion = Math.ceil(totalTimeSeconds / limit);

    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      $or: [{ toeic_part: 1 }, { toeic_part: { $exists: false } }],
      isDeleted: { $ne: true },
      exercise_type: 'PICTURE_DESCRIPTION',
    };

    const difficulties = parseCsvFilter(difficulty);
    if (difficulties.length) filter.difficulty_level = toMongoStringFilter(difficulties);
    const cefrLevels = parseCsvFilter(cefr_level);
    if (cefrLevels.length) filter.cefr_level = toMongoStringFilter(cefrLevels);
    const pictureTypes = parseCsvFilter(dto.picture_type);
    if (pictureTypes.length) filter.picture_type = toMongoStringFilter(pictureTypes);
    if (dto.exercise_ids?.length)
      filter._id = {
        $in: dto.exercise_ids.map((id) => new Types.ObjectId(id)),
      };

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

    // Query exercises
    let exercises: any[] = await this.exerciseModel.collection
      .find(filter)
      .toArray();

    if (
      dto.exercise_ids?.length &&
      exercises.length !== dto.exercise_ids.length
    )
      throw new NotFoundException(
        'Bài đã chọn không còn khả dụng hoặc không khớp bộ lọc',
      );
    if (dto.exercise_ids?.length)
      exercises.sort(
        (a, b) =>
          dto.exercise_ids!.indexOf(String(a._id)) -
          dto.exercise_ids!.indexOf(String(b._id)),
      );

    if (exercises.length === 0) {
      throw new NotFoundException('Không tìm thấy câu hỏi Part 1 nào phù hợp');
    }

    const actualLimit = Math.min(limit, exercises.length);

    // Fair distribution selection
    if (!dto.exercise_ids?.length && random && exercises.length > actualLimit) {
      exercises = await this.fairDistributionSelection(
        userId,
        exercises,
        actualLimit,
      );
    } else if (!dto.exercise_ids?.length && random) {
      exercises = this.shuffleArray(exercises);
    }

    // Limit
    exercises = exercises.slice(0, actualLimit);

    const policy = listeningPolicy(exercises, 1, time_preset, dto.custom_time_seconds);
    totalTimeSeconds = policy.total_seconds;
    timePerQuestion = Math.ceil(totalTimeSeconds / exercises.length);

    const sessionContextId = requestedContexts.length === 1 ? requestedContexts[0] : undefined;
    const sessionCefrLevel = cefrLevels.length === 1 ? cefrLevels[0] : undefined;

    const session = await this.dailyLimits.create(userId, 'LISTENING', this.sessionModel, {
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: requestedContexts.length > 0 ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'PICTURE_DESCRIPTION',
      context_id: sessionContextId,
      cefr_level: sessionCefrLevel,
      exercise_ids: exercises.map((e) => e._id.toString()),
      question_ids: [],
      total_questions: exercises.length,
      answered_questions: 0,
      correct_answers: 0,
      score_percent: 0,
      status: 'IN_PROGRESS',
      started_at: new Date(),
      time_spent_seconds: totalTimeSeconds,
      metadata: {
        listening_policy: policy,
        toeic_part: 1,
        exercise_type: 'PICTURE_DESCRIPTION',
        time_preset,
      },
    });

    // Build response
    const part1Questions: Part1QuestionDto[] = exercises.map((e, index) => ({
      question_index: index,
      question_id: e._id.toString(),
      image_url: e.image_url || '',
      image_media_id: e.image_media_id || '',
      audio_media_id: e.media_id || '',
      audio_url: e.audio_url || '',
      audio_duration_seconds: e.duration_seconds,
      transcript: e.transcript || '',
      picture_type: e.picture_type,
      options:
        e.options?.map((o) => ({
          key: o.key,
          text: o.text,
          text_vi: o.text_vi,
        })) || [],
      time_limit_seconds: timePerQuestion,
    }));

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 1,
      context_id: session.context_id,
      total_questions: exercises.length,
      questions: part1Questions,
      answers: {},
      status: session.status,
      started_at: session.started_at,
      time_preset,
      time_preset_label: timeConfig.label,
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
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
  ): Promise<Part1SessionResponseDto> {
    if (!userId || !Types.ObjectId.isValid(sessionId))
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    const query: any = {
      _id: sessionId,
      domain: 'LISTENING',
      exercise_type: 'PICTURE_DESCRIPTION',
    };
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get exercises
    const exerciseIds = session.exercise_ids || [];
    const exercises = await this.exerciseModel.collection
      .find({ _id: { $in: exerciseIds.map((id) => new Types.ObjectId(id)) } })
      .toArray();

    const exerciseMap = new Map<any, any>(
      exercises.map((e) => [e._id.toString(), e]),
    );

    const timeConfig = PART1_TIME_PRESETS.standard;
    const totalTimeSeconds = session.time_spent_seconds || 48;
    const timePerQuestion = Math.ceil(
      totalTimeSeconds / session.total_questions,
    );

    const part1Questions: Part1QuestionDto[] = session.exercise_ids.map(
      (id, index) => {
        const e = exerciseMap.get(id.toString());
        return {
          question_index: index,
          question_id: id.toString(),
          image_url: e?.image_url || '',
          image_media_id: e?.image_media_id || '',
          audio_media_id: e?.media_id || '',
          audio_url: e?.audio_url || '',
          audio_duration_seconds: e?.duration_seconds || 0,
          transcript: e?.transcript || '',
          picture_type: e?.picture_type,
          options:
            e?.options?.map((o) => ({
              key: o.key,
              text: o.text,
              text_vi: o.text_vi,
            })) || [],
          time_limit_seconds: timePerQuestion,
        };
      },
    );

    const metadata = (session.metadata as any) || {};
    const timePreset = metadata.time_preset || 'standard';

    return listeningPolicyView({
      session_id: session._id.toString(),
      user_id: session.user_id,
      part_number: 1,
      context_id: session.context_id,
      total_questions: session.total_questions,
      questions: part1Questions,
      answers: (session as any).answers || {},
      status: session.status,
      started_at: session.started_at,
      time_preset: timePreset,
      time_preset_label:
        PART1_TIME_PRESETS[timePreset as Part1TimePreset]?.label ||
        'Chuẩn TOEIC',
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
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
    dto: SubmitPart1AnswerDto,
  ): Promise<Part1AnswerResultDto> {
    const { session_id, question_index, answer } = dto;
    if (!userId || !Types.ObjectId.isValid(session_id))
      throw new NotFoundException('Không tìm thấy phiên luyện tập');

    const session = await this.sessionModel
      .findOne({
        _id: session_id,
        user_id: userId,
        domain: 'LISTENING',
        exercise_type: 'PICTURE_DESCRIPTION',
      })
      .lean()
      .exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (session.status !== 'IN_PROGRESS') {
      throw new BadRequestException(
        'Phiên đã kết thúc, không thể nộp câu trả lời',
      );
    }

    const exerciseId = session.exercise_ids?.[question_index];
    if (!exerciseId) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const exercise = await this.exerciseModel
      .findById(exerciseId)
      .lean()
      .exec();
    if (!exercise) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const userAnswer = answer.toUpperCase().trim();
    const correctAnswer = (exercise.correct_answer || 'A').toUpperCase().trim();
    const isCorrect = userAnswer === correctAnswer;

    // Update session
    const answers = (session as any).answers || {};
    answers[question_index.toString()] = answer;

    const answeredCount = Object.keys(answers).length;
    const correctCount = await this.countCorrectAnswers(session, answers);

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: answeredCount,
      correct_answers: correctCount,
    });

    return {
      success: true,
      question_index,
      is_correct: isCorrect,
      correct_answer: exercise.options?.find(
        (o) => o.key.toUpperCase() === correctAnswer,
      )?.text,
      explanation: exercise.explanation,
      explanation_vi: exercise.explanation_vi,
    };
  }

  /**
   * Submit session (final)
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart1SessionDto,
  ): Promise<Part1SessionResultDto> {
    const { session_id, answers: providedAnswers, skipped_indices = [] } = dto;
    if (!userId || !Types.ObjectId.isValid(session_id))
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    const transaction = await this.sessionModel.db.startSession();
    let result: Part1SessionResultDto;
    let effects: {
      partAttemptId: string;
      contextId?: string;
      cefr?: string;
    } | null = null;
    try {
      await transaction.withTransaction(async () => {
        effects = null;
        const session = await this.sessionModel
          .findOne({
            _id: session_id,
            user_id: userId,
            domain: 'LISTENING',
            exercise_type: 'PICTURE_DESCRIPTION',
          })
          .session(transaction)
          .lean()
          .exec();
        if (!session)
          throw new NotFoundException('Không tìm thấy phiên luyện tập');
        const saved = (session.metadata as any)?.part1_result;
        if (session.status === 'COMPLETED' && saved) {
          result = saved;
          return;
        }
        if (dto.expected_draft_revision !== undefined && ((session.metadata as any)?.listening_draft?.revision || 0) !== dto.expected_draft_revision) throw new ConflictException('Tiến độ đã thay đổi trước khi nộp. Hãy tải bản đã lưu.');
        if (session.status !== 'IN_PROGRESS')
          throw new BadRequestException('Phiên đã kết thúc');
        assertListeningTime(session, providedAnswers);
        const answers: Record<string, string> = {
          ...(session.answers || {}),
          ...((session.metadata as any)?.listening_draft?.answers || {}),
          ...(providedAnswers || {}),
        };
        for (const [index, answer] of Object.entries(answers)) {
          if (
            !/^(0|[1-9]\d*)$/.test(index) ||
            Number(index) >= session.total_questions ||
            typeof answer !== 'string' ||
            !['A', 'B', 'C', 'D', '__SKIPPED__'].includes(answer)
          )
            throw new BadRequestException(
              'Đáp án hoặc chỉ số câu hỏi không hợp lệ',
            );
        }
        if (
          skipped_indices.some(
            (index) =>
              !Number.isInteger(index) ||
              index < 0 ||
              index >= session.total_questions,
          )
        )
          throw new BadRequestException('Chỉ số câu bỏ qua không hợp lệ');
        for (const index of skipped_indices)
          if (!answers[String(index)]) answers[String(index)] = '__SKIPPED__';
        // Serialize submissions of this session; a competing transaction retries and reads the cached result.
        await this.sessionModel.updateOne(
          { _id: session._id },
          { $set: { 'metadata.part1_submitting': true } },
          { session: transaction },
        );
        const dtoTime = Number(dto.total_time_seconds);
        const draftElapsed = Number(
          (session.metadata as any)?.listening_draft?.elapsed_seconds,
        );
        const totalTimeSeconds = Math.max(
          0,
          Math.round(
            Number.isFinite(dtoTime) && dtoTime > 0
              ? dtoTime
              : Number.isFinite(draftElapsed) && draftElapsed > 0
              ? draftElapsed
              : 0,
          ),
        );
        const totalQuestions = Math.max(1, session.total_questions);
        const details: any[] = [];
        let correctCount = 0,
          incorrectCount = 0,
          skippedCount = 0;
        for (let i = 0; i < session.total_questions; i++) {
          const exercise = await this.exerciseModel.collection.findOne(
            { _id: new Types.ObjectId(session.exercise_ids[i]) },
            { session: transaction },
          );
          if (!exercise)
            throw new NotFoundException(
              'Không tìm thấy nội dung câu hỏi của phiên',
            );
          const answer = answers[String(i)] || '__SKIPPED__';
          const isSkipped = answer === '__SKIPPED__';
          const userAnswer = isSkipped ? '' : answer;
          const correctAnswer = (exercise.correct_answer || 'A')
            .toUpperCase()
            .trim();
          const isCorrect = !isSkipped && userAnswer === correctAnswer;
          if (isSkipped) skippedCount++;
          else if (isCorrect) correctCount++;
          else incorrectCount++;
          const questionTimeSpentSeconds =
            Math.floor(totalTimeSeconds / totalQuestions) +
            (i < totalTimeSeconds % totalQuestions ? 1 : 0);
          details.push({
            question_index: i,
            question_id: String(exercise._id),
            image_url: exercise.image_url || '',
            transcript: exercise.transcript || '',
            user_answer: userAnswer,
            correct_answer:
              exercise.options?.find(
                (option: any) => option.key === correctAnswer,
              )?.text || correctAnswer,
            is_correct: isCorrect,
            explanation: exercise.explanation,
            explanation_vi: exercise.explanation_vi,
          });
          await this.attemptModel.create(
            [
              {
                user_id: userId,
                session_id,
                question_id: String(exercise._id),
                exercise_id: String(exercise._id),
                user_answer: userAnswer,
                correct_answer: correctAnswer,
                is_correct: isCorrect,
                was_skipped: isSkipped,
                question_index: i,
                time_spent_seconds: questionTimeSpentSeconds,
                domain: 'LISTENING',
                classification_snapshot: {
                  domain: 'LISTENING',
                  exercise_type: 'PICTURE_DESCRIPTION',
                  context_id: exercise.context_id || session.context_id,
                  cefr_level: exercise.cefr_level || session.cefr_level,
                },
              },
            ],
            { session: transaction },
          );
        }
        const scorePercent = Math.round(
          (correctCount / session.total_questions) * 100,
        );
        result = {
          session_id,
          part_number: 1,
          total_questions: session.total_questions,
          correct_count: correctCount,
          incorrect_count: incorrectCount,
          skipped_count: skippedCount,
          score_percent: scorePercent,
          total_time_seconds: totalTimeSeconds,
          status: 'COMPLETED',
          completed_at: new Date(),
          details,
        };
        const [partAttempt] = await this.partAttemptModel.create(
          [
            {
              user_id: userId,
              session_id,
              part_number: 1,
              answers: details.map((detail, idx) => ({
                question_index: detail.question_index,
                item_id: detail.question_id,
                item_type: 'PICTURE_DESCRIPTION',
                user_answer: detail.user_answer,
                correct_answer: detail.correct_answer,
                is_correct: detail.is_correct,
                was_skipped: detail.user_answer === '',
                time_spent_seconds:
                  Math.floor(totalTimeSeconds / totalQuestions) +
                  (idx < totalTimeSeconds % totalQuestions ? 1 : 0),
                context_id: session.context_id,
              })),
              total_questions: session.total_questions,
              correct_count: correctCount,
              incorrect_count: incorrectCount,
              skipped_count: skippedCount,
              score_percent: scorePercent,
              total_time_seconds: result.total_time_seconds,
              avg_time_per_question:
                result.total_time_seconds / totalQuestions,
              status: 'COMPLETED',
            },
          ],
          { session: transaction },
        );
        await this.sessionModel.updateOne(
          { _id: session._id },
          {
            $set: {
              status: 'COMPLETED',
              completed_at: result.completed_at,
              answers,
              answered_questions: session.total_questions - skippedCount,
              correct_answers: correctCount,
              score_percent: scorePercent,
              time_spent_seconds: result.total_time_seconds,
              'metadata.part1_result': result,
            },
            $unset: { 'metadata.part1_submitting': '' },
          },
          { session: transaction },
        );
      for (const detail of result!.details.filter((row) => !row.is_correct && row.user_answer)) {
          const exercise = await this.exerciseModel.collection.findOne({
            _id: new Types.ObjectId(detail.question_id),
          }, { session: transaction });
          if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe Part 1');
          const transcriptText = String(exercise?.transcript || detail.transcript || '').trim();
          const optionsSummary = Array.isArray(exercise?.options)
            ? exercise.options
                .filter((option: any) => typeof option?.text === 'string' && option.text.trim())
                .map((option: any) => `${option.key}. ${option.text.trim()}`)
                .join('\n')
            : '';
          const fallbackContext =
            optionsSummary ||
            String(exercise?.description || exercise?.title || '').trim();
          await this.mistakeService.createMistake({
            user_id: userId,
            question_id: detail.question_id,
            source_type: 'PRACTICE_SESSION',
            source_id: session_id,
            source_title: 'Part 1 - Picture Description',
            question_text: detail.transcript || 'Nghe và chọn mô tả phù hợp với hình ảnh',
            question_text_vi: exercise?.transcript_vi,
            options: exercise?.options?.map((option: any) => ({
              key: option.key,
              text: option.text,
            })),
            question_data: {
              ...(transcriptText
                ? { transcript: transcriptText.slice(0, 4000) }
                : fallbackContext
                ? { context: fallbackContext.slice(0, 4000) }
                : {}),
              listening_review: { part: 1, audio_url: exercise?.audio_url, image_url: detail.image_url, questions: [{ question_text: 'Chọn mô tả phù hợp với hình ảnh', options: exercise?.options || [], correct_answer: exercise?.correct_answer, user_answer: detail.user_answer, was_incorrect: true }] },
            },
            user_answer: detail.user_answer,
            correct_answer: detail.correct_answer,
            explanation: detail.explanation,
            explanation_vi: detail.explanation_vi,
            classification_snapshot: {
              domain: 'LISTENING',
              exercise_type: 'PICTURE_DESCRIPTION',
              context_id: exercise.context_id || session.context_id,
              cefr_level: exercise.cefr_level || session.cefr_level,
              listening_exercise_id: detail.question_id,
            },
            topic_name_vi: 'Part 1 - Picture Description',
          }, transaction);
      }
        effects = {
          partAttemptId: String(partAttempt._id),
          contextId: session.context_id,
          cefr: session.cefr_level,
        };
      });
    } catch (error: any) {
      if (
        error?.code === 20 ||
        /Transaction numbers are only allowed/.test(error?.message || '')
      )
        throw new ServiceUnavailableException(
          'Lưu kết quả Part 1 cần MongoDB replica set/Atlas',
        );
      throw error;
    } finally {
      await transaction.endSession();
    }
    // Keep existing profile/outbox/mistake integrations after the result and attempts commit.
    if (effects) {
      try {
        await this.outboxService.createEvent(
          'user_queue',
          'PRACTICE_COMPLETED',
          {
            event: 'PRACTICE_COMPLETED',
            event_id: `LISTENING_PART1:${userId}:${effects.partAttemptId}`,
            user_id: userId,
            exercise_id: effects.partAttemptId,
            session_id,
            domain: 'LISTENING',
            toeic_part: 1,
            context_id: effects.contextId,
            overall_score: result!.score_percent,
            duration_seconds: result!.total_time_seconds,
          },
        );
      } catch (error: any) {
        this.logger.warn('Failed to send outbox event:', error);
      }
      try {
        await this.profileService.updateListeningStats(userId, {
          questionsAttempted: result!.total_questions,
          questionsCorrect: result!.correct_count,
          scorePercent: result!.score_percent,
          timeSpentSeconds: result!.total_time_seconds,
          cefrLevel: effects.cefr,
          part: 'PART1',
        });
      } catch (error: any) {
        this.logger.warn('Failed to update profile:', error);
      }
    }
    return result!;
  }

  // ==========================================================================
  // HELPERS
  // ==========================================================================

  /**
   * Fair distribution selection
   */
  private async fairDistributionSelection(
    userId: string,
    exercises: any[],
    limit: number,
  ): Promise<any[]> {
    const attemptStats = await loadAttemptStatsByExerciseId(
      this.attemptModel,
      userId,
      exercises.map((e) => e._id),
      'LISTENING',
    );
    return selectFairRandom(
      exercises,
      limit,
      (e) => String(e._id),
      attemptStats,
    );
  }

  /**
   * Count correct answers
   */
  private async countCorrectAnswers(
    session: any,
    answers: Record<string, string>,
  ): Promise<number> {
    let count = 0;

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()];
      if (!answer || answer === '__SKIPPED__') continue;

      const exerciseId = session.exercise_ids?.[i];
      if (!exerciseId) continue;

      const exercise = await this.exerciseModel
        .findById(exerciseId)
        .lean()
        .exec();
      if (!exercise) continue;

      if (
        answer.toUpperCase().trim() ===
        (exercise.correct_answer || 'A').toUpperCase().trim()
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
   * Upload image to media service
   */
  private async uploadImage(
    buffer: Buffer,
    filename: string,
  ): Promise<{ url: string; media_id: string } | null> {
    try {
      const formData = new FormData();
      const blob = new Blob([buffer as any], { type: 'image/jpeg' });
      formData.append('file', blob, filename || 'part1.jpg');
      formData.append('media_owner_type', 'SYSTEM');
      formData.append('content_type', 'IMAGE');

      const result = await this.discoveryClient.callService<{
        id: string;
        url: string;
        storage_key: string;
      }>('media', '/media/upload', {
        method: 'POST',
        body: formData,
      });

      if (result) {
        return {
          url: generatedPracticeKey(result),
          media_id: result.id,
        };
      }
    } catch (err) {
      this.logger.error('Failed to upload image:', err);
    }
    return null;
  }

  /**
   * Generate audio via TTS
   */
  private async generateAudio(
    text: string,
  ): Promise<{ url: string; media_id: string; duration: number } | null> {
    try {
      const result = await this.discoveryClient.callService<{
        storage_key: string;
        media_id: string;
        url: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (result) {
        return {
          url: generatedPracticeKey(result),
          media_id: result.media_id,
          duration: result.duration_seconds,
        };
      }
    } catch (err) {
      this.logger.error('Failed to generate audio:', err);
    }
    return null;
  }
}
