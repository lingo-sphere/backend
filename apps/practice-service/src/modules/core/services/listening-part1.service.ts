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
  ) {}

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
    let audioDuration = 5;

    // Upload image if provided
    if (imageBuffer) {
      try {
        const imageResult = await this.uploadImage(imageBuffer, imageFilename || 'part1.jpg');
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
          audioDuration = audioResult.duration;
        }
      } catch (err) {
        this.logger.warn('Failed to generate audio:', err);
      }
    }

    // Create ListeningExercise
    const exercise = await this.exerciseModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      domain: 'LISTENING',
      exercise_type: 'PICTURE_DESCRIPTION',
      toeic_part: 1,
      media_id: '',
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
      instruction_en: 'Look at the picture and listen. Then choose the best answer.',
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
      toeic_part: 1,
      exercise_type: 'PICTURE_DESCRIPTION',
    };

    if (query.picture_type) filter.picture_type = query.picture_type;
    if (query.difficulty) filter.difficulty_level = query.difficulty;
    if (query.cefr_level) filter.cefr_level = query.cefr_level;
    if (query.context_id) filter.context_id = query.context_id;

    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.exerciseModel
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.exerciseModel.countDocuments(filter).exec(),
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
    const question = await this.exerciseModel.findById(id).lean().exec();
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
    const totalTimeSeconds = dto.custom_time_seconds || timeConfig.seconds;
    const timePerQuestion = Math.ceil(totalTimeSeconds / limit);

    // Build filter
    const filter: Record<string, any> = {
      status: 'PUBLISHED',
      toeic_part: 1,
      exercise_type: 'PICTURE_DESCRIPTION',
    };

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

    // Query exercises
    let exercises = await this.exerciseModel
      .find(filter)
      .lean()
      .exec();

    if (exercises.length === 0) {
      throw new NotFoundException('Không tìm thấy câu hỏi Part 1 nào phù hợp');
    }

    const actualLimit = Math.min(limit, exercises.length);

    // Fair distribution selection
    if (random && exercises.length > actualLimit) {
      exercises = await this.fairDistributionSelection(userId, exercises, actualLimit);
    } else if (random) {
      exercises = this.shuffleArray(exercises);
    }

    // Limit
    exercises = exercises.slice(0, actualLimit);

    // Create session
    const session = await this.sessionModel.create({
      user_id: userId,
      domain: 'LISTENING',
      practice_mode: context_id ? 'CONTEXT' : 'RANDOM',
      exercise_type: 'PICTURE_DESCRIPTION',
      context_id,
      cefr_level,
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

    return {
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
    };
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<Part1SessionResponseDto> {
    const query: any = { _id: sessionId };
    if (userId) query.user_id = userId;

    const session = await this.sessionModel.findOne(query).lean().exec();
    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get exercises
    const exerciseIds = session.exercise_ids || [];
    const exercises = await this.exerciseModel
      .find({ _id: { $in: exerciseIds } })
      .lean()
      .exec();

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

    return {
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
    };
  }

  /**
   * Submit single answer
   */
  async submitAnswer(
    userId: string | undefined,
    dto: SubmitPart1AnswerDto,
  ): Promise<Part1AnswerResultDto> {
    const { session_id, question_index, answer } = dto;

    const session = await this.sessionModel.findById(session_id).lean().exec();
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

    const exercise = await this.exerciseModel.findById(exerciseId).lean().exec();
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
  async submitSession(
    userId: string | undefined,
    dto: SubmitPart1SessionDto,
  ): Promise<Part1SessionResultDto> {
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
      if (!answers[idx.toString()]) {
        answers[idx.toString()] = '__SKIPPED__';
      }
    }

    // Grade all questions
    const details: any[] = [];
    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()] || '__SKIPPED__';
      const exerciseId = session.exercise_ids?.[i];

      if (!exerciseId) continue;

      const exercise = await this.exerciseModel
        .findById(exerciseId)
        .lean()
        .exec();
      if (!exercise) continue;

      const userAnswer =
        answer === '__SKIPPED__' ? '' : answer.toUpperCase().trim();
      const correctAnswer = (exercise.correct_answer || 'A')
        .toUpperCase()
        .trim();
      const isCorrect =
        answer !== '__SKIPPED__' && userAnswer === correctAnswer;

      const isSkipped = answer === '__SKIPPED__';

      if (isSkipped) {
        skippedCount++;
      } else if (isCorrect) {
        correctCount++;
      } else {
        incorrectCount++;
      }

      // Get correct option text
      const correctOption = exercise.options?.find(
        (o) => o.key.toUpperCase() === correctAnswer,
      );

      details.push({
        question_index: i,
        question_id: exercise._id.toString(),
        image_url: exercise.image_url || '',
        transcript: exercise.transcript || '',
        user_answer: userAnswer,
        correct_answer: correctOption?.text || correctAnswer,
        is_correct: isCorrect,
        explanation: exercise.explanation,
        explanation_vi: exercise.explanation_vi,
      });

      // Record PracticeAttempt
      await this.attemptModel.create({
        user_id: userId || session.user_id,
        session_id: session_id,
        question_id: exercise._id.toString(),
        exercise_id: exercise._id.toString(),
        user_answer: userAnswer,
        correct_answer: correctAnswer,
        is_correct: isCorrect,
        was_skipped: isSkipped,
        question_index: i,
        domain: 'LISTENING',
        classification_snapshot: {
          domain: 'LISTENING',
          exercise_type: 'PICTURE_DESCRIPTION',
          context_id: exercise.context_id,
          cefr_level: exercise.cefr_level,
        },
      });

      // Record mistake if wrong
      if (!isCorrect && userId) {
        try {
          await this.mistakeService.createMistake({
            user_id: userId,
            question_id: exercise._id.toString(),
            source_type: 'LISTENING_PART1',
            source_id: session_id,
            source_title: 'Part 1 - Picture Description',
            question_text: exercise.transcript,
            question_text_vi: exercise.transcript_vi,
            options: exercise.options?.map((o) => ({
              key: o.key,
              text: o.text,
            })),
            user_answer: userAnswer,
            correct_answer: correctAnswer,
            explanation: exercise.explanation,
            explanation_vi: exercise.explanation_vi,
            classification_snapshot: {
              domain: 'LISTENING',
              exercise_type: 'PICTURE_DESCRIPTION',
              context_id: exercise.context_id,
              cefr_level: exercise.cefr_level,
            },
            topic_name_vi: 'Part 1 - Picture Description',
          });
        } catch (err) {
          this.logger.warn('Failed to record mistake:', err);
        }
      }
    }

    // Calculate score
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
      part_number: 1,
      answers: details.map((d) => ({
        question_index: d.question_index,
        item_id: d.question_id,
        item_type: 'PICTURE_DESCRIPTION',
        user_answer: d.user_answer,
        correct_answer: d.correct_answer,
        is_correct: d.is_correct,
        was_skipped: d.user_answer === '',
        time_spent_seconds: 0,
        context_id: session.context_id,
      })),
      total_questions: session.total_questions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      score_percent: scorePercent,
      status: 'COMPLETED',
    });

    // Send outbox event
    if (userId) {
      try {
        await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
          event: 'PRACTICE_COMPLETED',
          event_id: `LISTENING_PART1:${userId}:${partAttempt._id}`,
          user_id: userId,
          exercise_id: partAttempt._id.toString(),
          session_id,
          domain: 'LISTENING',
          toeic_part: 1,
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
          part: 'PART1',
        });
      } catch (err) {
        this.logger.warn('Failed to update profile:', err);
      }
    }

    return {
      session_id,
      part_number: 1,
      total_questions: session.total_questions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      score_percent: scorePercent,
      total_time_seconds: dto.total_time_seconds || 0,
      status: 'COMPLETED',
      completed_at: new Date(),
      details,
    };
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
    const exerciseIds = exercises.map((e) => e._id.toString());

    const attemptStats = await this.attemptModel.aggregate([
      {
        $match: {
          user_id: userId,
          question_id: { $in: exerciseIds },
          domain: 'LISTENING',
        },
      },
      {
        $group: {
          _id: '$question_id',
          attemptCount: { $sum: 1 },
        },
      },
    ]);

    const attemptMap = new Map<string, number>();
    for (const stat of attemptStats) {
      attemptMap.set(stat._id.toString(), stat.attemptCount);
    }

    const exercisesWithAttempts = exercises.map((e) => ({
      exercise: e,
      attempts: attemptMap.get(e._id.toString()) || 0,
    }));

    exercisesWithAttempts.sort((a, b) => {
      if (a.attempts !== b.attempts) {
        return a.attempts - b.attempts;
      }
      return Math.random() - 0.5;
    });

    return exercisesWithAttempts.map((e) => e.exercise);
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
          url: result.url,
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
  ): Promise<{ url: string; duration: number } | null> {
    try {
      const result = await this.discoveryClient.callService<{
        url: string;
        duration_seconds: number;
      }>('media', '/media/practice/audio/generate', {
        method: 'POST',
        body: { text },
      });

      if (result) {
        return {
          url: result.url,
          duration: result.duration_seconds,
        };
      }
    } catch (err) {
      this.logger.error('Failed to generate audio:', err);
    }
    return null;
  }
}
