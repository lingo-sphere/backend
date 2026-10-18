/**
 * @file listening-dictation.service.ts
 * =============================================================================
 * SERVICE: LISTENING DICTATION
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing long audio dictation exercises.
 *   Audio is split into segments, users fill in blanks at 3 difficulty levels.
 *
 * VIETNAMESE:
 *   Service quản lý bài tập nghe-dictation với audio dài.
 *   Audio được chia thành các đoạn, user điền blanks ở 3 mức khó.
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
  ListeningDictation,
  ListeningDictationDocument,
  ListeningDictationModel,
  DEFAULT_DICTATION_DIFFICULTY,
} from '../schemas/dictation.schema';
import {
  DictationSegment,
  DictationSegmentDocument,
  DictationSegmentModel,
  SegmentBlank,
} from '../schemas/dictation-segment.schema';
import {
  DictationAttempt,
  DictationAttemptDocument,
  DictationAttemptModel,
} from '../schemas/dictation-attempt.schema';

import { ContextService } from '../../taxonomy/services/context.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { DiscoveryClientService } from '@libs/config/src';

import {
  CreateDictationDto,
  ParseAudioDto,
  CreateDictationSessionDto,
  SubmitSegmentAnswerDto,
  ReplaySegmentDto,
  UseHintDto,
  SubmitDictationDto,
  QueryDictationsDto,
  DictationDifficulty,
  DictationSessionResponseDto,
  DictationResultDto,
  SegmentResponseDto,
  BlankPreviewDto,
  BlankAnswerResultDto,
  SegmentResultDto,
} from '../dto/dictation.dto';

// =============================================================================
// CONSTANTS
// =============================================================================

const MAX_HINTS_PER_SEGMENT = 3;

@Injectable()
export class ListeningDictationService {
  private readonly logger = new Logger(ListeningDictationService.name);

  constructor(
    @InjectModel(ListeningDictation.name)
    private readonly dictationModel: ListeningDictationModel,

    @InjectModel(DictationSegment.name)
    private readonly segmentModel: DictationSegmentModel,

    @InjectModel(DictationAttempt.name)
    private readonly attemptModel: DictationAttemptModel,

    @Inject(forwardRef(() => ContextService))
    private readonly contextService: ContextService,

    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,

    private readonly profileService: UserPracticeProfileService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClient: DiscoveryClientService,
  ) {}

  // ==========================================================================
  // CREATE / UPDATE
  // ==========================================================================

  /**
   * Create a dictation exercise
   */
  async createDictation(
    dto: CreateDictationDto,
    creatorId?: string,
  ): Promise<{ id: string; total_segments: number }> {
    // Count words from transcript
    const totalWords = dto.transcript
      ? dto.transcript.split(/\s+/).filter(Boolean).length
      : 0;

    // Calculate total words from segments
    const segmentWordCounts = dto.segments.map((s) =>
      s.text.split(/\s+/).filter(Boolean).length,
    );
    const calculatedWords = segmentWordCounts.reduce((a, b) => a + b, 0);

    // Merge difficulty settings with defaults
    const difficultySettings = dto.difficulty_settings || DEFAULT_DICTATION_DIFFICULTY;

    // Create dictation
    const dictation = await this.dictationModel.create({
      title: dto.title,
      title_vi: dto.title_vi,
      description: dto.description,
      description_vi: dto.description_vi,
      domain: 'LISTENING',
      exercise_type: 'DICTATION',
      audio_media_id: dto.audio_media_id || '',
      audio_url: dto.audio_url || '',
      duration_seconds: dto.duration_seconds,
      transcript: dto.transcript,
      transcript_vi: dto.transcript_vi,
      total_segments: dto.segments.length,
      total_words: calculatedWords || totalWords,
      difficulty_settings: difficultySettings as any,
      settings: {
        show_transcript_after: true,
        show_answers_immediately: true,
        enable_hints: true,
        max_hints_per_segment: MAX_HINTS_PER_SEGMENT,
        playback_speeds: [0.5, 0.75, 1.0, 1.25, 1.5],
        default_playback_speed: 1.0,
        ...dto.settings,
      },
      context_id: dto.context_id,
      cefr_level: dto.cefr_level || 'B1',
      difficulty_level: dto.difficulty_level || 'MEDIUM',
      status: 'PUBLISHED',
      creator_id: creatorId,
    });

    // Create segments
    for (const seg of dto.segments) {
      const wordCount = seg.text.split(/\s+/).filter(Boolean).length;
      const totalBlanks = seg.blanks.length;

      // Calculate difficulty previews
      const difficultyPreview = this.calculateDifficultyPreview(
        seg.text,
        seg.blanks as any,
        difficultySettings,
      );

      await this.segmentModel.create({
        dictation_id: dictation._id.toString(),
        segment_index: seg.segment_index,
        start_time: seg.start_time,
        end_time: seg.end_time,
        duration_seconds: seg.end_time - seg.start_time,
        text: seg.text,
        text_vi: seg.text_vi,
        word_count: wordCount,
        blanks: seg.blanks.map((b) => ({
          blank_index: b.blank_index,
          global_index: b.global_index,
          blank_type: b.blank_type as any || 'WORD',
          correct_answer: b.correct_answer,
          alternative_answers: b.alternative_answers || [],
          start_char: b.start_char,
          end_char: b.end_char,
          start_word: b.start_word,
          end_word: b.end_word,
          is_key_word: b.is_key_word || false,
          difficulty_weight: b.difficulty_weight || 1,
        })),
        total_blanks: totalBlanks,
        difficulty_preview: difficultyPreview,
        status: 'PUBLISHED',
      });
    }

    return {
      id: dictation._id.toString(),
      total_segments: dto.segments.length,
    };
  }

  /**
   * Parse audio and generate transcription
   * (Calls AI service for transcription + auto-segmentation)
   */
  async parseAudio(dto: ParseAudioDto): Promise<{
    transcript: string;
    segments: Array<{
      start_time: number;
      end_time: number;
      text: string;
    }>;
  }> {
    try {
      // Call AI service for transcription
      const result = await this.discoveryClient.callService<{
        transcript: string;
        segments: Array<{
          start: number;
          end: number;
          text: string;
        }>;
      }>('ai', '/ai/transcribe', {
        method: 'POST',
        body: {
          audio_url: dto.audio_url,
          language: dto.language || 'en',
          split_mode: dto.split_mode || 'sentence',
          expected_segments: dto.expected_segments || 5,
        },
      });

      if (!result) {
        throw new Error('Transcription service returned null');
      }

      return {
        transcript: result.transcript,
        segments: result.segments.map((s) => ({
          start_time: s.start,
          end_time: s.end,
          text: s.text,
        })),
      };
    } catch (error) {
      this.logger.error('Failed to parse audio:', error);
      throw new BadRequestException(
        'Không thể phân tích audio. Vui lòng thử lại.',
      );
    }
  }

  // ==========================================================================
  // READ
  // ==========================================================================

  /**
   * Get all dictations
   */
  async getAllDictations(
    query: QueryDictationsDto,
  ): Promise<{ items: any[]; pagination: any }> {
    const filter: Record<string, any> = { status: 'PUBLISHED' };

    if (query.context_id) {
      const descendantIds =
        await this.contextService.getContextDescendantIds(query.context_id);
      const contextIds = descendantIds.map((id) =>
        Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : id,
      );
      filter.context_id = { $in: contextIds };
    }

    if (query.cefr_level) filter.cefr_level = query.cefr_level;
    if (query.difficulty_level) filter.difficulty_level = query.difficulty_level;

    if (query.min_duration_seconds || query.max_duration_seconds) {
      filter.duration_seconds = {};
      if (query.min_duration_seconds) {
        filter.duration_seconds.$gte = query.min_duration_seconds;
      }
      if (query.max_duration_seconds) {
        filter.duration_seconds.$lte = query.max_duration_seconds;
      }
    }

    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.dictationModel
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.dictationModel.countDocuments(filter).exec(),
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
   * Get dictation by ID
   */
  async getDictationById(id: string): Promise<any> {
    const dictation = await this.dictationModel.findById(id).lean().exec();
    if (!dictation) {
      throw new NotFoundException(`Không tìm thấy bài dictation ${id}`);
    }

    // Get segments
    const segments = await this.segmentModel
      .find({ dictation_id: id, status: 'PUBLISHED' })
      .sort({ segment_index: 1 })
      .lean()
      .exec();

    return {
      ...dictation,
      segments,
    };
  }

  // ==========================================================================
  // SESSION
  // ==========================================================================

  /**
   * Create a practice session
   */
  async createSession(
    userId: string,
    dto: CreateDictationSessionDto,
  ): Promise<DictationSessionResponseDto> {
    const dictation = await this.dictationModel.findById(dto.exercise_id).lean().exec();
    if (!dictation) {
      throw new NotFoundException('Không tìm thấy bài dictation');
    }

    // Get segments
    let segmentsQuery: any = { dictation_id: dto.exercise_id, status: 'PUBLISHED' };

    // Filter specific segments if provided
    if (dto.segment_indices && dto.segment_indices.length > 0) {
      segmentsQuery.segment_index = { $in: dto.segment_indices };
    }

    const segments = await this.segmentModel
      .find(segmentsQuery)
      .sort({ segment_index: 1 })
      .lean()
      .exec();

    if (segments.length === 0) {
      throw new NotFoundException('Không có segment nào');
    }

    // Get difficulty config
    const difficultyConfig = dictation.difficulty_settings?.[dto.difficulty];
    const timePerSegment =
      dto.time_per_segment ||
      difficultyConfig?.time_per_segment ||
      60;
    const allowReplay = difficultyConfig?.allow_replay ?? true;
    const replayLimit = difficultyConfig?.replay_limit ?? 2;

    // Create attempt
    const attempt = await this.attemptModel.create({
      dictation_id: dto.exercise_id,
      user_id: userId,
      difficulty: dto.difficulty,
      total_segments: segments.length,
      completed_segments: 0,
      total_blanks: segments.reduce((sum, s) => sum + s.total_blanks, 0),
      correct_blanks: 0,
      incorrect_blanks: 0,
      skipped_blanks: 0,
      score_percent: 0,
      segment_attempts: [],
      current_segment_index: 0,
      hint_usage: [],
      total_hints_used: 0,
      total_time_seconds: 0,
      started_at: new Date(),
      status: 'IN_PROGRESS',
      context_id: dictation.context_id,
      cefr_level: dictation.cefr_level,
    });

    // Build first segment response
    const firstSegment = segments[0];
    const currentSegmentResponse = this.buildSegmentResponse(
      firstSegment,
      dto.difficulty,
      dictation.difficulty_settings,
      replayLimit,
      dto.enable_hints ?? true,
    );

    // Build segments summary
    const segmentsSummary = segments.map((s) => ({
      segment_index: s.segment_index,
      is_completed: false,
    }));

    return {
      session_id: `dict_${attempt._id}`,
      attempt_id: attempt._id.toString(),
      dictation_id: dto.exercise_id,
      title: dictation.title,
      difficulty: dto.difficulty,
      total_segments: segments.length,
      completed_segments: 0,
      total_blanks: attempt.total_blanks,
      audio_url: dictation.audio_url || '',
      playback_speed: dto.playback_speed || 1.0,
      current_segment: currentSegmentResponse,
      segments_summary: segmentsSummary,
      status: 'IN_PROGRESS',
      started_at: attempt.started_at,
      settings: {
        enable_hints: dto.enable_hints ?? true,
        allow_replay: allowReplay,
      },
    };
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<DictationSessionResponseDto> {
    const attempt = await this.getAttemptBySessionId(sessionId, userId);
    const dictation = await this.dictationModel
      .findById(attempt.dictation_id)
      .lean()
      .exec();

    if (!dictation) {
      throw new NotFoundException('Không tìm thấy bài dictation');
    }

    // Get all segments
    const segments = await this.segmentModel
      .find({ dictation_id: attempt.dictation_id, status: 'PUBLISHED' })
      .sort({ segment_index: 1 })
      .lean()
      .exec();

    // Get current segment
    const currentSegment = segments.find(
      (s) => s.segment_index === attempt.current_segment_index,
    );

    const difficultyConfig = dictation.difficulty_settings?.[attempt.difficulty];
    const replayLimit = difficultyConfig?.replay_limit ?? 2;

    const segmentsSummary = segments.map((s) => {
      const segAttempt = attempt.segment_attempts?.find(
        (sa: any) => sa.segment_index === s.segment_index,
      );
      return {
        segment_index: s.segment_index,
        is_completed: !!segAttempt,
        score: segAttempt?.score_percent,
      };
    });

    const currentSegmentResponse = currentSegment
      ? this.buildSegmentResponse(
          currentSegment,
          attempt.difficulty as DictationDifficulty,
          dictation.difficulty_settings,
          replayLimit,
          true,
          attempt,
        )
      : null;

    return {
      session_id: `dict_${attempt._id}`,
      attempt_id: attempt._id.toString(),
      dictation_id: attempt.dictation_id,
      title: dictation.title,
      difficulty: attempt.difficulty as DictationDifficulty,
      total_segments: attempt.total_segments,
      completed_segments: attempt.completed_segments,
      total_blanks: attempt.total_blanks,
      audio_url: dictation.audio_url || '',
      playback_speed: 1.0,
      current_segment: currentSegmentResponse,
      segments_summary: segmentsSummary,
      status: attempt.status,
      started_at: attempt.started_at,
      settings: {
        enable_hints: true,
        allow_replay: difficultyConfig?.allow_replay ?? true,
      },
    };
  }

  // ==========================================================================
  // PRACTICE ACTIONS
  // ==========================================================================

  /**
   * Submit answer for a segment
   */
  async submitSegmentAnswer(
    userId: string | undefined,
    attemptId: string,
    dto: SubmitSegmentAnswerDto,
  ): Promise<{
    success: boolean;
    segment_index: number;
    segment_score: number;
    correct_count: number;
    total_blanks: number;
    has_next: boolean;
    next_segment_index?: number;
  }> {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (attempt.status !== 'IN_PROGRESS') {
      throw new BadRequestException('Phiên đã kết thúc');
    }

    // Get segment
    const segment = await this.segmentModel
      .findOne({
        dictation_id: attempt.dictation_id,
        segment_index: dto.segment_index,
        status: 'PUBLISHED',
      })
      .lean()
      .exec();

    if (!segment) {
      throw new NotFoundException('Không tìm thấy segment');
    }

    // Grade answers
    const answerResults: BlankAnswerResultDto[] = [];
    let correctCount = 0;

    for (const blank of segment.blanks) {
      const userAnswer = dto.answers.find(
        (a) => a.blank_index === blank.blank_index,
      );

      const answerText = userAnswer?.answer?.trim() || '';
      const isSkipped = !userAnswer || answerText === '';

      const isCorrect = this.checkAnswer(answerText, blank);

      if (!isSkipped && isCorrect) correctCount++;

      answerResults.push({
        blank_index: blank.blank_index,
        user_answer: answerText,
        correct_answer: blank.correct_answer,
        is_correct: isCorrect,
        edit_distance: isSkipped ? undefined : this.calculateEditDistance(answerText, blank.correct_answer),
        partial_score: isSkipped ? 0 : this.calculatePartialScore(answerText, blank.correct_answer),
      });
    }

    const segmentScore =
      segment.total_blanks > 0
        ? Math.round((correctCount / segment.total_blanks) * 100)
        : 0;

    // Update segment attempts
    const existingIdx = attempt.segment_attempts.findIndex(
      (sa) => sa.segment_index === dto.segment_index,
    );

    const segmentAttempt = {
      segment_index: dto.segment_index,
      total_blanks: segment.total_blanks,
      correct_blanks: correctCount,
      incorrect_blanks: segment.total_blanks - correctCount - (segment.total_blanks - dto.answers.filter((a) => a.answer?.trim()).length),
      skipped_blanks: segment.total_blanks - dto.answers.filter((a) => a.answer?.trim()).length,
      score_percent: segmentScore,
      time_spent_seconds: dto.time_spent_seconds || 0,
      replay_count: 0,
      answers: answerResults.map((r) => ({
        blank_index: r.blank_index,
        segment_index: dto.segment_index,
        user_answer: r.user_answer,
        correct_answer: r.correct_answer,
        is_correct: r.is_correct,
        is_skipped: !r.user_answer,
        time_spent_seconds: 0,
      })),
      started_at: new Date(),
      completed_at: new Date(),
    };

    if (existingIdx >= 0) {
      attempt.segment_attempts[existingIdx] = segmentAttempt;
    } else {
      attempt.segment_attempts.push(segmentAttempt as any);
    }

    // Update stats
    attempt.correct_blanks = attempt.segment_attempts.reduce(
      (sum: number, sa: any) => sum + sa.correct_blanks,
      0,
    );
    attempt.incorrect_blanks = attempt.segment_attempts.reduce(
      (sum: number, sa: any) => sum + sa.incorrect_blanks,
      0,
    );
    attempt.skipped_blanks = attempt.segment_attempts.reduce(
      (sum: number, sa: any) => sum + sa.skipped_blanks,
      0,
    );
    attempt.completed_segments = attempt.segment_attempts.length;
    attempt.current_segment_index = dto.segment_index + 1;

    // Check if all segments completed
    const allCompleted = attempt.completed_segments >= attempt.total_segments;

    await attempt.save();

    return {
      success: true,
      segment_index: dto.segment_index,
      segment_score: segmentScore,
      correct_count: correctCount,
      total_blanks: segment.total_blanks,
      has_next: !allCompleted,
      next_segment_index: !allCompleted ? dto.segment_index + 1 : undefined,
    };
  }

  /**
   * Replay segment audio
   */
  async replaySegment(
    userId: string | undefined,
    attemptId: string,
    dto: ReplaySegmentDto,
  ): Promise<{ audio_url: string; remaining: number }> {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get dictation for audio URL
    const dictation = await this.dictationModel
      .findById(attempt.dictation_id)
      .lean()
      .exec();

    if (!dictation) {
      throw new NotFoundException('Không tìm thấy bài dictation');
    }

    // Check replay limit
    const difficultyConfig = dictation.difficulty_settings?.[attempt.difficulty];
    const maxReplays = difficultyConfig?.replay_limit ?? 2;

    // Track replays in metadata or count attempts
    const metadata = (attempt as any).replay_metadata || {};
    const currentReplays = metadata[dto.segment_index.toString()] || 0;

    if (currentReplays >= maxReplays) {
      throw new BadRequestException('Đã hết lượt phát lại');
    }

    // Update replay count
    metadata[dto.segment_index.toString()] = currentReplays + 1;
    (attempt as any).replay_metadata = metadata;
    await attempt.save();

    return {
      audio_url: dictation.audio_url || '',
      remaining: maxReplays - currentReplays - 1,
    };
  }

  /**
   * Use hint
   */
  async useHint(
    userId: string | undefined,
    attemptId: string,
    dto: UseHintDto,
  ): Promise<{ hint: string; hints_remaining: number }> {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    // Get segment
    const segment = await this.segmentModel
      .findOne({
        dictation_id: attempt.dictation_id,
        segment_index: dto.segment_index,
        status: 'PUBLISHED',
      })
      .lean()
      .exec();

    if (!segment) {
      throw new NotFoundException('Không tìm thấy segment');
    }

    // Find blank
    const blank = segment.blanks.find(
      (b) => b.blank_index === dto.blank_index,
    );
    if (!blank) {
      throw new NotFoundException('Không tìm thấy blank');
    }

    // Check hint usage
    const hintsUsedForBlank = attempt.hint_usage.filter(
      (h) =>
        h.segment_index === dto.segment_index &&
        h.blank_index === dto.blank_index,
    ).length;

    if (hintsUsedForBlank >= MAX_HINTS_PER_SEGMENT) {
      throw new BadRequestException('Đã hết gợi ý cho từ này');
    }

    // Record hint usage
    attempt.hint_usage.push({
      segment_index: dto.segment_index,
      blank_index: dto.blank_index,
      hint_level: hintsUsedForBlank + 1,
      used_at: new Date(),
    });
    attempt.total_hints_used++;
    await attempt.save();

    // Generate hint based on level
    const hint = this.generateHint(blank, hintsUsedForBlank + 1, attempt.difficulty);

    return {
      hint,
      hints_remaining: MAX_HINTS_PER_SEGMENT - hintsUsedForBlank - 1,
    };
  }

  /**
   * Submit final dictation
   */
  async submitDictation(
    userId: string | undefined,
    attemptId: string,
    dto: SubmitDictationDto,
  ): Promise<DictationResultDto> {
    let attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const dictation = await this.dictationModel
      .findById(attempt.dictation_id)
      .lean()
      .exec();

    if (!dictation) {
      throw new NotFoundException('Không tìm thấy bài dictation');
    }

    // Get all segments
    const segments = await this.segmentModel
      .find({ dictation_id: attempt.dictation_id, status: 'PUBLISHED' })
      .sort({ segment_index: 1 })
      .lean()
      .exec();

    // Process final answers
    if (dto.final_answers && dto.final_answers.length > 0) {
      for (const answer of dto.final_answers) {
        await this.submitSegmentAnswer(userId, attemptId, {
          segment_index: answer.segment_index,
          answers: [{ blank_index: answer.blank_index, answer: answer.answer }],
        });
      }
    }

    // Reload attempt after updates
    const reloadedAttempt = await this.attemptModel.findById(attemptId).exec();
    if (reloadedAttempt) {
      attempt = reloadedAttempt;
    }

    // Build segment results
    const segmentResults: SegmentResultDto[] = [];
    let totalCorrect = 0;
    let totalIncorrect = 0;

    for (const segment of segments) {
      const segAttempt = attempt.segment_attempts?.find(
        (sa: any) => sa.segment_index === segment.segment_index,
      );

      if (segAttempt) {
        const answers = segAttempt.answers || [];
        const correct = answers.filter((a: any) => a.is_correct).length;
        const incorrect = answers.filter((a: any) => !a.is_correct && !a.is_skipped).length;

        totalCorrect += correct;
        totalIncorrect += incorrect;

        segmentResults.push({
          segment_index: segment.segment_index,
          text: segment.text,
          total_blanks: segment.total_blanks,
          correct_count: correct,
          incorrect_count: incorrect,
          score_percent: segAttempt.score_percent,
          time_spent_seconds: segAttempt.time_spent_seconds,
          answers: answers.map((a: any) => ({
            blank_index: a.blank_index,
            user_answer: a.user_answer,
            correct_answer: a.correct_answer,
            is_correct: a.is_correct,
          })),
          full_transcript: segment.text,
        });
      } else {
        // Segment not attempted - mark all as skipped
        segmentResults.push({
          segment_index: segment.segment_index,
          text: segment.text,
          total_blanks: segment.total_blanks,
          correct_count: 0,
          incorrect_count: 0,
          score_percent: 0,
          time_spent_seconds: 0,
          answers: [],
          full_transcript: segment.text,
        });
      }
    }

    // Calculate final score
    const finalScore =
      attempt.total_blanks > 0
        ? Math.round((attempt.correct_blanks / attempt.total_blanks) * 100)
        : 0;

    // Update attempt
    attempt.score_percent = finalScore;
    attempt.status = 'COMPLETED';
    attempt.completed_at = new Date();
    attempt.total_time_seconds = dto.total_time_seconds || attempt.total_time_seconds;

    // Calculate weighted score (harder = more points)
    const difficultyMultiplier: Record<string, number> = {
      EASY: 1.0,
      MEDIUM: 1.2,
      HARD: 1.5,
    };
    attempt.weighted_score =
      Math.round(finalScore * (difficultyMultiplier[attempt.difficulty] || 1.0));

    await attempt.save();

    // Send outbox event
    if (userId) {
      try {
        await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
          event: 'PRACTICE_COMPLETED',
          event_id: `DICTATION:${userId}:${attempt._id}`,
          user_id: userId,
          exercise_id: attempt.dictation_id,
          domain: 'LISTENING',
          exercise_type: 'DICTATION',
          xp_earned: Math.round(finalScore / 10),
          overall_score: finalScore,
          duration_seconds: attempt.total_time_seconds,
        });
      } catch (err) {
        this.logger.warn('Failed to send outbox event:', err);
      }

      // Update profile
      try {
        await this.profileService.updateListeningStats(userId, {
          questionsAttempted: attempt.total_blanks,
          questionsCorrect: attempt.correct_blanks,
          scorePercent: finalScore,
          timeSpentSeconds: attempt.total_time_seconds,
          cefrLevel: attempt.cefr_level,
          part: 'DICTATION',
        });
      } catch (err) {
        this.logger.warn('Failed to update profile:', err);
      }
    }

    return {
      session_id: `dict_${attempt._id}`,
      dictation_id: attempt.dictation_id,
      title: dictation.title,
      difficulty: attempt.difficulty,
      total_segments: attempt.total_segments,
      total_blanks: attempt.total_blanks,
      correct_count: attempt.correct_blanks,
      incorrect_count: attempt.incorrect_blanks,
      skipped_count: attempt.skipped_blanks,
      score_percent: finalScore,
      weighted_score: attempt.weighted_score,
      total_time_seconds: attempt.total_time_seconds,
      total_hints_used: attempt.total_hints_used,
      status: 'COMPLETED',
      completed_at: attempt.completed_at,
      full_transcript: dictation.transcript,
      segment_results: segmentResults,
      word_accuracy: {
        correct: totalCorrect,
        incorrect: totalIncorrect,
        accuracy_percent:
          totalCorrect + totalIncorrect > 0
            ? Math.round(
                (totalCorrect / (totalCorrect + totalIncorrect)) * 100,
              )
            : 0,
      },
    };
  }

  // ==========================================================================
  // HELPER METHODS
  // ==========================================================================

  /**
   * Get attempt by session ID
   */
  private async getAttemptBySessionId(
    sessionId: string,
    userId?: string,
  ): Promise<DictationAttemptDocument> {
    // sessionId format: dict_<attempt_id>
    const attemptId = sessionId.replace('dict_', '');
    const query: any = { _id: attemptId };
    if (userId) query.user_id = userId;

    const attempt = await this.attemptModel.findOne(query).exec();
    if (!attempt) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }
    return attempt;
  }

  /**
   * Build segment response for client
   */
  private buildSegmentResponse(
    segment: any,
    difficulty: DictationDifficulty,
    difficultySettings: any,
    replayLimit: number,
    enableHints: boolean,
    attempt?: DictationAttemptDocument,
  ): SegmentResponseDto {
    const config = difficultySettings?.[difficulty];
    const hideRatio = config?.hide_ratio || 0.5;
    const showFirstLetter = config?.show_first_letter || false;
    const showLength = config?.show_length || false;

    // Filter blanks based on difficulty
    const blanksToShow = this.getBlanksForDifficulty(segment.blanks, hideRatio);

    // Build preview texts
    const blanks: BlankPreviewDto[] = segment.blanks.map((blank: SegmentBlank) => {
      const isHidden = blanksToShow.includes(blank.blank_index);

      return {
        blank_index: blank.blank_index,
        global_index: blank.global_index,
        blank_type: blank.blank_type,
        preview_text: isHidden ? `[${'_'.repeat(blank.correct_answer.length)}]` : blank.correct_answer,
        first_letter: isHidden && showFirstLetter ? blank.correct_answer[0] : undefined,
        length: isHidden && showLength ? blank.correct_answer.length : undefined,
        is_hidden: isHidden,
        hints_available: enableHints ? MAX_HINTS_PER_SEGMENT : 0,
      };
    });

    // Generate preview text with blanks
    let previewText = segment.text;
    for (const blank of segment.blanks) {
      const isHidden = blanksToShow.includes(blank.blank_index);
      if (isHidden) {
        const placeholder = `[${'_'.repeat(blank.correct_answer.length)}]`;
        previewText = previewText.replace(
          new RegExp(this.escapeRegex(blank.correct_answer), 'gi'),
          placeholder,
        );
      }
    }

    // Check if completed
    const segAttempt = attempt?.segment_attempts?.find(
      (sa: any) => sa.segment_index === segment.segment_index,
    );

    return {
      segment_index: segment.segment_index,
      dictation_id: segment.dictation_id,
      start_time: segment.start_time,
      end_time: segment.end_time,
      duration_seconds: segment.duration_seconds,
      audio_url: segment.audio_segment_url || '',
      preview_text: previewText,
      blanks,
      time_limit_seconds: config?.time_per_segment || 60,
      replay_remaining: replayLimit,
      is_completed: !!segAttempt,
      segment_score: segAttempt?.score_percent,
    };
  }

  /**
   * Get blanks to hide based on difficulty
   */
  private getBlanksForDifficulty(
    blanks: SegmentBlank[],
    hideRatio: number,
  ): number[] {
    // Sort by difficulty weight (harder = more likely to hide)
    const sortedBlanks = [...blanks].sort(
      (a, b) => b.difficulty_weight - a.difficulty_weight,
    );

    const totalToHide = Math.ceil(blanks.length * hideRatio);
    return sortedBlanks.slice(0, totalToHide).map((b) => b.blank_index);
  }

  /**
   * Calculate difficulty previews for all levels
   */
  private calculateDifficultyPreview(
    text: string,
    blanks: SegmentBlank[],
    difficultySettings: any,
  ): any {
    const preview: any = {};

    for (const level of ['easy', 'medium', 'hard'] as const) {
      const config = difficultySettings?.[level];
      const hideRatio = config?.hide_ratio || (level === 'easy' ? 0.2 : level === 'medium' ? 0.5 : 0.9);
      const blanksToHide = this.getBlanksForDifficulty(blanks, hideRatio);

      let previewText = text;
      for (const blank of blanks) {
        const isHidden = blanksToHide.includes(blank.blank_index);
        if (isHidden) {
          const placeholder = `[${'_'.repeat(blank.correct_answer.length)}]`;
          previewText = previewText.replace(
            new RegExp(this.escapeRegex(blank.correct_answer), 'gi'),
            placeholder,
          );
        }
      }

      preview[level] = {
        blanks_to_hide: blanksToHide,
        show_first_letter: config?.show_first_letter || false,
        show_length: config?.show_length || false,
        preview_text: previewText,
      };
    }

    return preview;
  }

  /**
   * Check if answer is correct
   */
  private checkAnswer(userAnswer: string, blank: SegmentBlank): boolean {
    const normalizedUser = userAnswer.toLowerCase().trim();
    const normalizedCorrect = blank.correct_answer.toLowerCase().trim();

    if (normalizedUser === normalizedCorrect) return true;

    // Check alternatives
    for (const alt of blank.alternative_answers || []) {
      if (normalizedUser === alt.toLowerCase().trim()) return true;
    }

    // Allow small typos (edit distance <= 1 for words <= 5 chars, <= 2 for longer)
    const threshold = normalizedCorrect.length <= 5 ? 1 : 2;
    const distance = this.calculateEditDistance(normalizedUser, normalizedCorrect);
    return distance <= threshold;
  }

  /**
   * Calculate Levenshtein distance
   */
  private calculateEditDistance(a: string, b: string): number {
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;

    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  /**
   * Calculate partial score based on edit distance
   */
  private calculatePartialScore(userAnswer: string, correctAnswer: string): number {
    const maxLen = Math.max(userAnswer.length, correctAnswer.length);
    if (maxLen === 0) return 1;

    const distance = this.calculateEditDistance(
      userAnswer.toLowerCase(),
      correctAnswer.toLowerCase(),
    );

    return Math.max(0, 1 - distance / maxLen);
  }

  /**
   * Generate hint based on level
   */
  private generateHint(
    blank: SegmentBlank,
    level: number,
    difficulty: DictationDifficulty,
  ): string {
    // Level 1: First letter + word length
    if (level === 1) {
      return `Bắt đầu bằng "${blank.correct_answer[0]}", có ${blank.correct_answer.length} ký tự`;
    }

    // Level 2: Number of words (for phrases) or category
    if (level === 2) {
      if (blank.blank_type === 'PHRASE') {
        const words = blank.correct_answer.split(/\s+/);
        return `Gồm ${words.length} từ`;
      }
      return `Từ loại: ${blank.blank_type}`;
    }

    // Level 3: Full hint or synonym
    return `Gợi ý: ${blank.correct_answer}`;
  }

  /**
   * Escape special regex characters
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
