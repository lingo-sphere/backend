import { PracticeDailyLimitService } from './practice-daily-limit.service';
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { practiceMediaPayload } from '@libs/common/src/utils/practice-media.util';
/**
 * @file listening-practice.service.ts
 * =============================================================================
 * SERVICE: LISTENING PRACTICE (Base - Dictation)
 * =============================================================================
 *
 * ENGLISH:
 *   Base service for listening exercises. Handles:
 *   - Dictation exercises (fill-in-the-blank)
 *   - Transcript segments management
 *
 * VIETNAMESE:
 *   Service cơ bản cho bài tập nghe. Xử lý:
 *   - Bài tập điền từ (Dictation)
 *   - Quản lý transcript segments
 *
 * NOTE: Part 1, 2, 3, 4 đã chuyển sang service riêng:
 *   - listening-part1.service.ts (Part 1: Picture Description)
 *   - listening-part2.service.ts (Part 2: Question-Response)
 *   - listening-part3.service.ts (Part 3: Short Conversations)
 *   - listening-part4.service.ts (Part 4: Short Talks)
 *
 * =============================================================================
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService, ValidateObjectId } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

import {
  ListeningExercise,
  ListeningExerciseModel,
} from '../schemas/listening-exercise.schema';
import { TranscriptSegment, TranscriptSegmentModel } from '../schemas/transcript-segment.schema';
import { BlankConfiguration, BlankConfigurationModel } from '../schemas/blank-configuration.schema';
import { BlankDefinition, BlankDefinitionModel } from '../schemas/blank-definition.schema';
import { ListeningAttempt, ListeningAttemptModel } from '../schemas/listening-attempt.schema';
import { ListeningBlankAttempt, ListeningBlankAttemptModel } from '../schemas/listening-blank-attempt.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';

import {
  CreateListeningExerciseDto,
  CreateTranscriptSegmentDto,
  SubmitListeningDictationDto,
} from '../dto/listening-exercise.dto';

import { UserPracticeProfileService } from './user-practice-profile.service';

@Injectable()
export class ListeningPracticeService {
  private readonly logger = new Logger(ListeningPracticeService.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ListeningExercise.name)
    private readonly exerciseModel: ListeningExerciseModel,
    @InjectModel(TranscriptSegment.name)
    private readonly segmentModel: TranscriptSegmentModel,
    @InjectModel(BlankConfiguration.name)
    private readonly blankConfigModel: BlankConfigurationModel,
    @InjectModel(BlankDefinition.name)
    private readonly blankDefinitionModel: BlankDefinitionModel,
    @InjectModel(ListeningAttempt.name)
    private readonly attemptModel: ListeningAttemptModel,
    @InjectModel(ListeningBlankAttempt.name)
    private readonly blankAttemptModel: ListeningBlankAttemptModel,
    @InjectModel(PracticeItem.name)
    private readonly practiceItemModel: PracticeItemModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClient: DiscoveryClientService,
    private readonly profileService: UserPracticeProfileService,
    private readonly redisService: RedisService,
  ) {}

  // ==========================================================================
  // DICTATION EXERCISES
  // ==========================================================================

  /**
   * Create a dictation exercise
   */
  async createListeningExercise(
    dto: CreateListeningExerciseDto,
    creatorId?: string,
  ) {
    dto = practiceMediaPayload(dto);

    const {
      title,
      title_vi,
      description,
      description_vi,
      exercise_type,
      context_id,
      context_path,
      audio_url,
      audio_type,
      transcript_text,
      cefr_level,
      difficulty_level,
      target_phonemes,
      total_duration_seconds,
      instructions,
      rubric,
      tags,
      status,
    } = dto;

    return this.exerciseModel.create({
      title,
      title_vi,
      description,
      description_vi,
      exercise_type,
      context_id,
      context_path: context_path || [],
      audio_url,
      audio_type,
      transcript: transcript_text,
      cefr_level: cefr_level || 'B1',
      difficulty_level: difficulty_level || 'MEDIUM',
      target_phonemes: target_phonemes || [],
      total_duration_seconds: total_duration_seconds || 0,
      instructions: instructions || [],
      rubric: rubric || {},
      tags: tags || [],
      creator_id: creatorId,
      status: status || 'PUBLISHED',
    });
  }

  /**
   * Get all dictation exercises
   */
  async getAllListeningExercises(
    difficulty?: string,
    contextId?: string,
    page: number = 1,
    limit: number = 10,
  ) {
    const cacheKey = `practice:cache:dictation:list:${difficulty || ''}:${contextId || ''}:${page}:${limit}`;
    const cached = await this.redisService.get<any>(cacheKey);
    if (cached) return cached;

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (difficulty) filter.difficulty_level = difficulty;
    if (contextId) filter.context_id = contextId;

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

    const result = {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
    await this.redisService.set(cacheKey, result, 120);
    return result;
  }

  /**
   * Get all listening practice items (for unified query)
   */
  async getAllListeningPracticeItems(
    difficulty?: string,
    contextIds?: string[],
    cefrLevel?: string,
    page: number = 1,
    limit: number = 10,
  ) {
    const filter: Record<string, unknown> = {
      status: 'PUBLISHED',
      domain: 'LISTENING',
    };
    if (difficulty) filter.difficulty_level = difficulty;
    if (contextIds && contextIds.length > 0) {
      const trimmedIds = contextIds
        .map((id) => id.trim())
        .filter((id) => id.length === 24);
      filter.context_id = { $in: trimmedIds };
    }
    if (cefrLevel) filter.cefr_level = cefrLevel;

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.practiceItemModel
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      this.practiceItemModel.countDocuments(filter).exec(),
    ]);

    // Populate exercise info
    const exerciseIds = items
      .map((item) => item.listening_exercise_id)
      .filter(Boolean);
    const exercises = await this.exerciseModel
      .find({ _id: { $in: exerciseIds } })
      .exec();
    const exerciseMap = new Map<any, any>(exercises.map((e) => [e._id.toString(), e]));

    const result = items.map((item) => {
      const exercise = item.listening_exercise_id
        ? exerciseMap.get(item.listening_exercise_id)
        : null;
      return {
        ...item.toObject(),
        audio_media_id: exercise?.media_id || null,
        audio_duration: exercise?.duration_seconds || null,
      };
    });

    return {
      items: result,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  @ValidateObjectId()
  async getListeningExerciseById(id: string) {
    const exercise = await this.exerciseModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
    if (!exercise)
      throw new NotFoundException(`Không tìm thấy bài nghe ${id}`);
    return exercise;
  }

  // ==========================================================================
  // TRANSCRIPT SEGMENTS
  // ==========================================================================

  /**
   * Create transcript segment
   */
  async createTranscriptSegment(dto: CreateTranscriptSegmentDto) {
    dto = practiceMediaPayload(dto);
    const {
      exercise_id,
      segment_index,
      start_time,
      end_time,
      text,
      text_vi,
      speaker,
      words,
    } = dto;
    return this.segmentModel.create({
      exercise_id,
      segment_index,
      start_time,
      end_time,
      text,
      text_vi,
      speaker,
      words: words || [],
    });
  }

  // ==========================================================================
  // DICTATION SUBMISSION
  // ==========================================================================

  /**
   * Submit dictation answer
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id, exercise_id: a[1]?.exercise_id }))
  async submitListeningDictation(
    userId: string,
    dto: SubmitListeningDictationDto,
  ) {
    const { exercise_id, session_id, answers, time_spent_seconds } = dto;
    const exercise = await this.exerciseModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nghe');

    const blanks = await this.blankDefinitionModel.find({ exercise_id }).lean().exec();
    const blankMap = new Map<any, any>(blanks.map((b) => [b.blank_index, b]));
    let correctCount = 0;

    const processedAnswers = answers.map((ans) => {
      const blank = blankMap.get(ans.blank_index);
      const isCorrect =
        blank &&
        ans.user_answer?.toLowerCase().trim() ===
          blank.correct_answer?.toLowerCase().trim();
      if (isCorrect) correctCount++;
      return {
        blank_index: ans.blank_index,
        user_answer: ans.user_answer,
        correct_answer: blank?.correct_answer,
        is_correct: isCorrect || false,
      };
    });

    const attempt = await this.dailyLimits.create(userId, 'LISTENING', this.attemptModel, {
      user_id: userId,
      exercise_id,
      session_id,
      answers: processedAnswers,
      total_blanks: blanks.length,
      correct_count: correctCount,
      score_percent:
        blanks.length > 0
          ? Math.round((correctCount / blanks.length) * 100)
          : 0,
      time_spent_seconds: time_spent_seconds || 0,
      status: 'COMPLETED',
      completed_at: new Date(),
    });

    await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
      event_id: `listening:${String(attempt._id)}`,
      event: 'LISTENING_COMPLETED',
      user_id: userId,
      exercise_id,
      attempt_id: String(attempt._id),
      domain: 'LISTENING',
      score_percent: attempt.score_percent,
      duration_seconds: time_spent_seconds || 0,
    });

    try {
      await this.profileService.updateListeningStats(userId, {
        questionsAttempted: blanks.length,
        questionsCorrect: correctCount,
        scorePercent: attempt.score_percent,
        timeSpentSeconds: time_spent_seconds || 0,
        cefrLevel: exercise.cefr_level,
        part: exercise.exercise_type || 'DICTATION',
      });
    } catch (err) {
      this.logger.warn(
        '[ListeningPractice] Failed to update listening profile stats:',
        err,
      );
    }

    return attempt;
  }
}
