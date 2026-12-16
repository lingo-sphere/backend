import { PracticeDailyLimitService } from './practice-daily-limit.service';
import { AiWorkflow } from '@libs/common/src/utils/ai-telemetry.util';
import {
  parseCsvFilter,
  toMongoStringFilter,
} from '@libs/common/src/utils/multi-filter.util';
import { practiceMediaPayload } from '@libs/common/src/utils/practice-media.util';
import { createDictationPractice, readDictationPractice, finishDictationPractice, dictationPracticeAction, checkDictationBlank } from './dictation-session.lifecycle';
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
  ListeningDictationModel,
  DEFAULT_DICTATION_DIFFICULTY,
} from '../schemas/dictation.schema';
import {
  DictationSegment,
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
} from '../dto/dictation.dto';

// =============================================================================
// CONSTANTS
// =============================================================================

const MAX_HINTS_PER_SEGMENT = 3;

@Injectable()
export class ListeningDictationService {
  private readonly logger = new Logger(ListeningDictationService.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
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
    dto = practiceMediaPayload(dto);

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
    const filter: Record<string, any> = { status: 'PUBLISHED', isDeleted: { $ne: true } };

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

    const cefrLevels = parseCsvFilter(query.cefr_level);
    if (cefrLevels.length) filter.cefr_level = toMongoStringFilter(cefrLevels);
    const difficulties = parseCsvFilter(query.difficulty_level);
    if (difficulties.length) filter.difficulty_level = toMongoStringFilter(difficulties);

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
      this.dictationModel.collection
        .find(filter)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.dictationModel.collection.countDocuments(filter),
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
    const dictation = await this.dictationModel.findOne({ _id: id, status: 'PUBLISHED' }).lean().exec();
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
    return createDictationPractice(userId, dto, { dailyLimits: this.dailyLimits, source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel });
  }

  /**
   * Get session by ID
   */
  async getSession(
    sessionId: string,
    userId?: string,
  ): Promise<DictationSessionResponseDto> {
    return readDictationPractice(sessionId, userId, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel });
  }

  // ==========================================================================
  // PRACTICE ACTIONS
  // ==========================================================================

  /**
   * Submit answer for a segment
   */
  async checkBlank(userId: string | undefined, attemptId: string, dto: { segment_index: number; blank_index: number; answer: string }) {
    return checkDictationBlank(attemptId, userId, dto, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel, checkAnswer: (answer, blank) => this.checkAnswer(answer, blank) });
  }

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
    return dictationPracticeAction('segment', attemptId, userId, dto, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel, checkAnswer: (answer, blank) => this.checkAnswer(answer, blank), generateHint: (blank, level, difficulty) => this.generateHint(blank, level, difficulty) });
  }

  /**
   * Replay segment audio
   */
  async replaySegment(
    userId: string | undefined,
    attemptId: string,
    dto: ReplaySegmentDto,
  ): Promise<{ audio_url: string; remaining: number | null; unlimited_replay?: boolean }> {
    return dictationPracticeAction('replay', attemptId, userId, dto, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel, checkAnswer: (answer, blank) => this.checkAnswer(answer, blank), generateHint: (blank, level, difficulty) => this.generateHint(blank, level, difficulty) });
  }

  /**
   * Use hint
   */
  async useHint(
    userId: string | undefined,
    attemptId: string,
    dto: UseHintDto,
  ): Promise<{ hint: string; hints_remaining: number }> {
    return dictationPracticeAction('hint', attemptId, userId, dto, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel, checkAnswer: (answer, blank) => this.checkAnswer(answer, blank), generateHint: (blank, level, difficulty) => this.generateHint(blank, level, difficulty) });
  }

  /**
   * Submit final dictation
   */
  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1] }))
  async submitDictation(
    userId: string | undefined,
    attemptId: string,
    dto: SubmitDictationDto,
  ): Promise<DictationResultDto> {
    return finishDictationPractice(attemptId, userId, dto, { source: this.dictationModel, segments: this.segmentModel, attempts: this.attemptModel, checkAnswer: (answer, blank) => this.checkAnswer(answer, blank), profile: this.profileService, mistakes: this.mistakeService, outbox: this.outboxService, logger: this.logger });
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
    const config = difficultySettings?.[difficulty.toLowerCase()];
    const hard = difficulty === DictationDifficulty.HARD;
    const hideRatio = hard ? 1 : config?.hide_ratio ?? 0.5;
    const showFirstLetter = !hard && (config?.show_first_letter || false);
    const showLength = !hard && (config?.show_length || false);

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
      preview_text: hard ? '[____]' : previewText,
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
      const hideRatio = level === 'hard' ? 1 : config?.hide_ratio ?? (level === 'easy' ? 0.2 : 0.5);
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
        show_first_letter: level !== 'hard' && (config?.show_first_letter || false),
        show_length: level !== 'hard' && (config?.show_length || false),
        preview_text: level === 'hard' ? '[____]' : previewText,
      };
    }

    return preview;
  }

  /**
   * Check if answer is correct
   */
  private checkAnswer(userAnswer: string, blank: SegmentBlank): boolean {
    if (!userAnswer.trim()) return false;
    const normalizedUser = userAnswer.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ');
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
