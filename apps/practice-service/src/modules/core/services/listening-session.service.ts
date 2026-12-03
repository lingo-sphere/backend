import { DiscoveryClientService } from '@libs/config/src';
import { AiWorkflow } from '@libs/common/src/utils/ai-telemetry.util';
/**
 * @file listening-session.service.ts
 * @description Service quản lý Listening Practice Session
 */

import { Injectable, Logger, Optional, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { PracticeSession, PracticeSessionModel } from '../schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptModel } from '../schemas/practice-attempt.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ListeningExercise, ListeningExerciseModel } from '../schemas/listening-exercise.schema';
import { PracticeContext, PracticeContextModel } from '../../taxonomy/schemas/practice-context.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { UserPracticeProfileService } from './user-practice-profile.service';
import {
  CreateListeningSessionDto,
  SubmitListeningAnswerDto,
  SubmitListeningSessionDto,
  ListeningSessionResponseDto,
  ListeningSessionResultDto,
  ListeningSessionExerciseDto,
  ListeningExerciseType,
  TimePreset,
  TIME_PRESET_CONFIG,
} from '../dto/listening-session.dto';

import { OutboxService } from '@libs/common/src';

@Injectable()
export class ListeningSessionService {
  private readonly logger = new Logger(ListeningSessionService.name);

  constructor(
    @InjectModel(PracticeSession.name) private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name) private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(PracticeItem.name) private readonly practiceItemModel: PracticeItemModel,
    @InjectModel(ListeningExercise.name) private readonly listeningModel: ListeningExerciseModel,
    @InjectModel(PracticeContext.name) private readonly contextModel: PracticeContextModel,
    @Inject(forwardRef(() => ContextService)) private readonly contextService: ContextService,
    private readonly profileService: UserPracticeProfileService,
    @Inject(forwardRef(() => MistakeService)) private readonly mistakeService: MistakeService,
    private readonly outboxService: OutboxService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) { }

  // ============================================================================
  // CREATE SESSION
  // ============================================================================

  async createSession(userId: string, dto: CreateListeningSessionDto): Promise<ListeningSessionResponseDto> {
    const { context_id, cefr_level, difficulty, limit = 6, random = true } = dto;
    const exerciseType = dto.exercise_type || ListeningExerciseType.PART1;

    // Calculate time settings
    const timePreset = dto.time_preset || TimePreset.STANDARD;
    const totalTimeSeconds = dto.custom_time_seconds || TIME_PRESET_CONFIG[timePreset].seconds;
    const timePerQuestion = Math.ceil(totalTimeSeconds / (limit || 6));

    // Build filter for PracticeItems (LISTENING domain)
    const filter: Record<string, unknown> = {
      domain: 'LISTENING',
      status: 'PUBLISHED',
    };

    if (dto.exercise_type) {
      filter.exercise_type = dto.exercise_type;
    } else {
      filter.exercise_type = {
        $in: ['PICTURE_DESCRIPTION', 'QUESTION_RESPONSE', 'CONVERSATION', 'SHORT_TALK'],
      };
    }

    // Get context IDs including descendants (Level 0, 1, 2)
    if (context_id) {
      // Use ContextService to get descendant IDs
      const ids = await this.contextService.getContextDescendantIds(context_id);

      // Try both string IDs and ObjectId formats for query
      const contextIdsForQuery = ids.flatMap(id => {
        if (Types.ObjectId.isValid(id)) {
          return [id, new Types.ObjectId(id)];
        }
        return [id];
      });

      filter.context_id = { $in: contextIdsForQuery };
    }

    if (cefr_level) filter.cefr_level = cefr_level;
    if (difficulty) filter.difficulty_level = difficulty;

    // Query PracticeItems
    let practiceItems = await this.practiceItemModel.find(filter).lean().exec();

    // Filter items with valid media
    const validItems: typeof practiceItems = [];
    for (const item of practiceItems) {
      if (item.exercise_type === 'PICTURE_DESCRIPTION') {
        if (item.listening_exercise_id) {
          const exercise = await this.listeningModel.findById(item.listening_exercise_id).lean().exec();
          if (exercise && (exercise.media_id || (exercise as any).audio_url)) {
            validItems.push(item);
          }
        }
      } else {
        // Part 2, Part 3, Part 4 or other practice items
        validItems.push(item);
      }
    }
    practiceItems = validItems;

    const effectiveUserId = userId || dto?.user_id || '';

    // Fair Distribution Selection (Least-Attempted Randomizer)
    if (random && practiceItems.length > limit) {
      const itemIds = practiceItems.map(item => item._id);

      // Query past attempt counts for effectiveUserId across these items
      const userAttemptStats = await this.attemptModel.aggregate([
        {
          $match: {
            user_id: effectiveUserId,
            question_id: { $in: itemIds },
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
      for (const stat of userAttemptStats) {
        attemptMap.set(stat._id.toString(), stat.attemptCount);
      }

      // Group practice items by attempt count
      const itemsWithAttempts = practiceItems.map(item => ({
        item,
        attempts: attemptMap.get(item._id.toString()) || 0,
      }));

      // Sort tiers: items with fewer attempts first, shuffle randomly within the same attempt tier
      itemsWithAttempts.sort((a, b) => {
        if (a.attempts !== b.attempts) {
          return a.attempts - b.attempts;
        }
        return Math.random() - 0.5;
      });

      practiceItems = itemsWithAttempts.map(entry => entry.item);
    } else if (random) {
      practiceItems = this.shuffleArray(practiceItems);
    }

    // Limit the number
    const selectedItems = practiceItems.slice(0, limit);

    if (selectedItems.length < limit) {
      if (context_id) {
        throw new NotFoundException(
          selectedItems.length === 0
            ? `Chủ đề này chưa có bài luyện nghe nào. Vui lòng chọn chủ đề khác.`
            : `Chủ đề này chỉ có ${selectedItems.length} bài luyện nghe, không đủ ${limit} bài để tạo phiên luyện tập. Vui lòng chọn chủ đề khác.`
        );
      } else {
        throw new NotFoundException(
          `Không đủ bài luyện nghe trong hệ thống để tạo phiên luyện tập. Cần tối thiểu ${limit} bài.`
        );
      }
    }

    // Get exercise IDs and practice item IDs
    const exerciseIds = selectedItems
      .map(item => item.listening_exercise_id)
      .filter(Boolean) as string[];

    const practiceItemIds = selectedItems.map(item => item._id.toString());

    // Create session
    const session = await this.sessionModel.create({
      user_id: effectiveUserId,
      domain: 'LISTENING',
      practice_mode: context_id ? 'CONTEXT' : 'RANDOM',
      exercise_type: exerciseType,
      context_id,
      cefr_level,
      exercise_ids: exerciseIds,
      question_ids: practiceItemIds,
      total_questions: selectedItems.length,
      answered_questions: 0,
      correct_answers: 0,
      score_percent: 0,
      status: 'IN_PROGRESS',
      started_at: new Date(),
      time_spent_seconds: totalTimeSeconds,
      metadata: {
        exercise_type: exerciseType,
        time_preset: timePreset,
      },
    });

    // Fetch exercises data for response
    const exercises = await this.fetchExercisesData(exerciseIds, practiceItemIds);

    return {
      session_id: session._id.toString(),
      user_id: session.user_id,
      domain: session.domain,
      exercise_type: session.exercise_type || exerciseType,
      context_id: session.context_id,
      current_index: 0,
      total_questions: session.total_questions,
      exercises,
      answers: {},
      status: session.status,
      started_at: session.started_at,
      time_preset: timePreset,
      time_preset_label: TIME_PRESET_CONFIG[timePreset].label,
      time_preset_description: TIME_PRESET_CONFIG[timePreset].description,
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
    };
  }

  // ============================================================================
  // GET SESSION
  // ============================================================================

  async getSession(sessionId: string, userId?: string): Promise<ListeningSessionResponseDto> {
    const query: any = { _id: sessionId };
    if (userId) query.user_id = userId;
    const session = await this.sessionModel.findOne(query).lean().exec();

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const exerciseIds = session.exercise_ids || [];
    const practiceItemIds = session.question_ids || [];
    const exercises = await this.fetchExercisesData(exerciseIds, practiceItemIds);

    const metadata = (session as any).metadata || {};
    const timePreset = metadata.time_preset || TimePreset.STANDARD;
    const totalTimeSeconds = session.time_spent_seconds || TIME_PRESET_CONFIG[timePreset].seconds;
    const timePerQuestion = Math.ceil(totalTimeSeconds / (session.total_questions || 6));

    return {
      session_id: session._id.toString(),
      user_id: session.user_id,
      domain: session.domain,
      exercise_type: session.exercise_type || 'PART1',
      context_id: session.context_id,
      current_index: session.answered_questions || 0,
      total_questions: session.total_questions,
      exercises,
      answers: (session as any).answers || {},
      status: session.status,
      started_at: session.started_at,
      time_preset: timePreset as TimePreset,
      time_preset_label: TIME_PRESET_CONFIG[timePreset as TimePreset]?.label || 'Chuẩn TOEIC',
      time_preset_description: TIME_PRESET_CONFIG[timePreset as TimePreset]?.description || '20 giây/câu',
      total_time_seconds: totalTimeSeconds,
      time_per_question_seconds: timePerQuestion,
    };
  }

  // ============================================================================
  // SUBMIT ANSWER
  // ============================================================================

  async submitAnswer(userId: string | undefined, dto: SubmitListeningAnswerDto): Promise<{ success: boolean; is_correct: boolean }> {
    const { session_id, question_index, answer } = dto;

    const query: any = { _id: session_id };
    if (userId) query.user_id = userId;
    const session = await this.sessionModel.findOne(query).lean().exec();

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    if (session.status !== 'IN_PROGRESS') {
      throw new Error('Phiên đã hoàn thành, không thể nộp câu trả lời');
    }

    const exerciseId = session.exercise_ids?.[question_index];
    const practiceItemId = session.question_ids?.[question_index];

    if (!exerciseId || !practiceItemId) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const practiceItem = await this.practiceItemModel.findById(practiceItemId).lean().exec();
    if (!practiceItem) {
      throw new NotFoundException('Không tìm thấy câu hỏi');
    }

    const questionData = practiceItem.question_data || {};
    const correctAnswer = this.extractCorrectAnswerKey(questionData, practiceItem);

    const isCorrect = answer.toUpperCase().trim() === correctAnswer.toUpperCase().trim();

    const answers = (session as any).answers || {};
    answers[question_index.toString()] = answer;

    const newAnsweredCount = Object.keys(answers).length;
    const newCorrectCount = await this.countCorrectAnswers(session, answers);

    await this.sessionModel.findByIdAndUpdate(session_id, {
      answers,
      answered_questions: newAnsweredCount,
      correct_answers: newCorrectCount,
    });

    return {
      success: true,
      is_correct: isCorrect,
    };
  }

  // ============================================================================
  // SUBMIT SESSION (FINAL)
  // ============================================================================

  @AiWorkflow('PRACTICE', 'LISTENING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(userId: string | undefined, dto: SubmitListeningSessionDto): Promise<ListeningSessionResultDto> {
    const { session_id, total_time_seconds, skipped_indices } = dto;

    const query: any = { _id: session_id };
    if (userId) query.user_id = userId;
    const session = await this.sessionModel.findOne(query).lean().exec();

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const answers = {
      ...((session as any).answers || {}),
      ...(dto.answers || {}),
    };

    if (skipped_indices) {
      for (const idx of skipped_indices) {
        if (!answers[idx.toString()]) {
          answers[idx.toString()] = '__SKIPPED__';
        }
      }
    }

    let correctCount = 0;
    let incorrectCount = 0;
    let skippedCount = 0;
    const details: ListeningSessionResultDto['details'] = [];

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()] || '__SKIPPED__';
      const practiceItemId = session.question_ids?.[i];

      if (!practiceItemId) continue;

      const practiceItem = await this.practiceItemModel.findById(practiceItemId).lean().exec();
      if (!practiceItem) continue;

      const questionData = practiceItem.question_data || {};
      const correctKey = this.extractCorrectAnswerKey(questionData, practiceItem);
      const correctAnswer = this.extractCorrectAnswer(questionData, practiceItem);

      const isSkipped = !answer || answer === '__SKIPPED__';
      const isCorrect = !isSkipped && answer.toUpperCase().trim() === correctKey.toUpperCase().trim();

      if (isSkipped) {
        skippedCount++;
        details.push({
          question_index: i,
          user_answer: '',
          correct_answer: correctAnswer,
          is_correct: false,
        });
      } else {
        if (isCorrect) correctCount++;
        else incorrectCount++;

        details.push({
          question_index: i,
          user_answer: answer,
          correct_answer: correctAnswer,
          is_correct: isCorrect,
          explanation: questionData.explanation,
        });
      }

      const timePerQuestion = total_time_seconds
        ? Math.floor(total_time_seconds / session.total_questions)
        : 0;
      const effectiveUserId = userId || (session as any).user_id || '';
      const effectiveUserAnswer = isSkipped ? '' : answer;

      const attempt = await this.attemptModel.create({
        user_id: effectiveUserId,
        session_id: session_id,
        question_id: practiceItemId,
        exercise_id: session.exercise_ids?.[i],
        domain: 'LISTENING',
        user_answer: effectiveUserAnswer,
        correct_answer: correctKey,
        is_correct: isCorrect,
        was_skipped: isSkipped,
        question_index: i,
        time_spent_seconds: timePerQuestion,
        classification_snapshot: {
          domain: 'LISTENING',
          exercise_type: practiceItem.exercise_type,
          context_id: practiceItem.context_id,
          cefr_level: practiceItem.cefr_level,
          listening_exercise_id: practiceItem.listening_exercise_id,
        },
      });

      // Update user practice profile
      try {
        if (effectiveUserId) {
          await this.profileService.updateProfileFromAttempt(effectiveUserId, attempt as any, isCorrect);
        }
      } catch (err) {
        this.logger.error(`[ListeningSession] Error updating user practice profile:`, err);
      }

      // Record mistake into user_mistakes for SRS tracking
      this.logger.log(`[ListeningSession] Question ${i}: isCorrect=${isCorrect}, isSkipped=${isSkipped}, effectiveUserId=${effectiveUserId}, practiceItemId=${practiceItemId}`);
      if (!isCorrect && effectiveUserId) {
        try {
          // Resolve topic name from practiceItem's context_id
          let topicNameVi = 'Luyện tập nghe';
          if (practiceItem.context_id) {
            const context = await this.contextService.getContextById(practiceItem.context_id);
            if (context) {
              const breadcrumb = await this.contextService.getContextBreadcrumb(practiceItem.context_id);
              if (breadcrumb.length > 0) {
                const lastCtx = breadcrumb[breadcrumb.length - 1];
                topicNameVi = lastCtx.name_vi || lastCtx.name_en || topicNameVi;
              }
            }
          }

          this.logger.log(`[ListeningSession] Recording mistake for item ${practiceItemId}, user=${effectiveUserId}, source_type=PRACTICE_SESSION`);
          const mistakeResult = await this.mistakeService.createMistake({
            user_id: effectiveUserId,
            question_id: practiceItemId,
            source_type: 'PRACTICE_SESSION',
            source_id: session._id?.toString(),
            source_title: session.context_id ? 'Luyện tập nghe theo chủ đề' : 'Luyện tập nghe ngẫu nhiên',
            question_text: practiceItem.question_text_en || 'Listening Practice Question',
            question_text_vi: practiceItem.question_text_vi,
            options: (questionData.options || []).map((o: any) => ({ key: o.key, text: o.text || '' })),
            user_answer: effectiveUserAnswer,
            correct_answer: correctKey,
            explanation: questionData.explanation,
            explanation_vi: questionData.explanation_vi,
            classification_snapshot: {
              domain: 'LISTENING',
              question_type: practiceItem.question_type,
              exercise_type: practiceItem.exercise_type,
              context_id: practiceItem.context_id,
              grammar_knowledge_id: practiceItem.grammar_knowledge_id,
              cefr_level: practiceItem.cefr_level,
              listening_exercise_id: practiceItem.listening_exercise_id,
              context_path: [],
            },
            topic_name_vi: topicNameVi,
            cefr_level: practiceItem.cefr_level,
          });
          this.logger.log(`[ListeningSession] Mistake recorded successfully: ${JSON.stringify(mistakeResult?._id || mistakeResult)}`);
        } catch (mistakeErr) {
          this.logger.error(`[ListeningSession] Error recording mistake for item ${practiceItemId}:`, (mistakeErr as any)?.message || mistakeErr);
          this.logger.error(`[ListeningSession] Full error:`, JSON.stringify(mistakeErr, Object.getOwnPropertyNames(mistakeErr as any)));
        }
      }
    }

    const scorePercent = session.total_questions > 0
      ? Math.round((correctCount / session.total_questions) * 100)
      : 0;

    await this.sessionModel.findByIdAndUpdate(session_id, {
      status: 'COMPLETED',
      completed_at: new Date(),
      answers,
      answered_questions: session.total_questions - skippedCount,
      correct_answers: correctCount,
      score_percent: scorePercent,
      time_spent_seconds: total_time_seconds || 0,
    });

    // Phát sự kiện outbox sang user_queue để gamification cập nhật streak & XP
    const effectiveUserId = userId || (session as any).user_id || '';
    if (effectiveUserId) {
      try {
        await this.outboxService.createEvent('user_queue', 'LISTENING_COMPLETED', {
          event: 'LISTENING_COMPLETED',
          user_id: effectiveUserId,
          session_id,
          domain: 'LISTENING',
          exercise_type: session.exercise_type || 'PART1',
          context_id: session.context_id,
          xp_earned: correctCount * 5,
          duration_seconds: total_time_seconds || 0,
          score_percent: scorePercent,
          correct_count: correctCount,
          total_questions: session.total_questions,
          timestamp: new Date().toISOString(),
        });
      } catch (evtErr) {
        this.logger.warn(`[ListeningSession] Không thể gửi event LISTENING_COMPLETED sang user_queue: ${evtErr}`);
      }
    }

    return {
      session_id,
      total_questions: session.total_questions,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      skipped_count: skippedCount,
      score_percent: scorePercent,
      total_time_seconds: total_time_seconds || 0,
      status: 'COMPLETED',
      completed_at: new Date(),
      details,
    };
  }

  // ============================================================================
  // GET RESULT
  // ============================================================================

  async getResult(sessionId: string, userId?: string): Promise<ListeningSessionResultDto> {
    const query: any = { _id: sessionId };
    if (userId) query.user_id = userId;
    const session = await this.sessionModel.findOne(query).lean().exec();

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên luyện tập');
    }

    const answers = (session as any).answers || {} as Record<string, string>;
    const details: ListeningSessionResultDto['details'] = [];

    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()] || '';
      const practiceItemId = session.question_ids?.[i];

      if (!practiceItemId) continue;

      const practiceItem = await this.practiceItemModel.findById(practiceItemId).lean().exec();
      if (!practiceItem) continue;

      const questionData = practiceItem.question_data || {};
      const correctKey = this.extractCorrectAnswerKey(questionData, practiceItem);
      const correctAnswer = this.extractCorrectAnswer(questionData, practiceItem);
      const isCorrect = answer.toUpperCase().trim() === correctKey.toUpperCase().trim() && answer !== '';

      details.push({
        question_index: i,
        user_answer: answer,
        correct_answer: correctAnswer,
        is_correct: isCorrect,
        explanation: questionData.explanation,
      });
    }

    return {
      session_id: sessionId,
      total_questions: session.total_questions,
      correct_count: session.correct_answers || 0,
      incorrect_count: Math.max(0, (session.answered_questions || 0) - (session.correct_answers || 0)),
      skipped_count: session.total_questions - (session.answered_questions || 0),
      score_percent: session.score_percent || 0,
      total_time_seconds: session.time_spent_seconds || 0,
      status: session.status,
      completed_at: session.completed_at || new Date(),
      details,
    };
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  private async fetchExercisesData(exerciseIds: string[], practiceItemIds: string[]): Promise<ListeningSessionExerciseDto[]> {
    const exercises: ListeningSessionExerciseDto[] = [];

    for (let i = 0; i < exerciseIds.length; i++) {
      const exerciseId = exerciseIds[i];
      const practiceItemId = practiceItemIds[i];

      const exercise = await this.listeningModel.findById(exerciseId).lean().exec();
      const practiceItem = practiceItemId
        ? await this.practiceItemModel.findById(practiceItemId).lean().exec()
        : null;

      if (!exercise) continue;

      const questionData = practiceItem?.question_data || {};
      const options = (questionData.options || []).map((opt: any) => ({
        key: opt.key,
        text: opt.text,
      }));

      exercises.push({
        exercise_id: exercise._id.toString(),
        practice_item_id: practiceItemId || '',
        question_text: practiceItem?.question_text_en || exercise.title || '',
        question_text_vi: practiceItem?.question_text_vi,
        image_url: practiceItem?.media_id ? this.resolveMediaUrl(practiceItem.media_id) : undefined,
        audio_url: exercise.media_id ? this.resolveMediaUrl(exercise.media_id) : undefined,
        options,
        explanation: questionData.explanation,
        explanation_vi: questionData.explanation_vi,
      });
    }

    return exercises;
  }

  private resolveMediaUrl(mediaId: string): string {
    return mediaId;
  }

  private extractCorrectAnswerKey(questionData: any, item?: any): string {
    const qData = questionData || {};

    // Check option with is_correct = true
    const options = qData.options || item?.options || [];
    const correctOpt = options.find((opt: any) =>
      opt.is_correct === true ||
      opt.is_correct === 'true' ||
      String(opt.is_correct).toLowerCase() === 'true'
    );
    if (correctOpt?.key) {
      return String(correctOpt.key).toUpperCase().trim();
    }

    // Check direct correct_answer property
    const rawCorrect = qData.correct_answer || item?.correct_answer || item?.correct_answer_key;
    if (rawCorrect) {
      const val = String(rawCorrect).trim();
      if (val.match(/^[A-Da-d]$/)) {
        return val.toUpperCase();
      }
      const matchOpt = options.find((opt: any) =>
        opt.key?.toUpperCase() === val.toUpperCase() ||
        (opt.text && opt.text.trim().toLowerCase() === val.toLowerCase()) ||
        (opt.text && val.toLowerCase().includes(opt.text.trim().toLowerCase()))
      );
      if (matchOpt?.key) return String(matchOpt.key).toUpperCase().trim();
      return val.toUpperCase();
    }

    return 'A';
  }

  private extractCorrectAnswer(questionData: any, item?: any): string {
    const key = this.extractCorrectAnswerKey(questionData, item);
    const options = questionData?.options || item?.options || [];
    const correctOpt = options.find((opt: any) => opt.key?.toUpperCase() === key);
    const text = correctOpt?.text ? String(correctOpt.text).trim() : '';

    if (text) {
      if (text.startsWith(`${key}.`) || text.startsWith(`${key} `) || text.startsWith(`(${key})`)) {
        return text;
      }
      return `${key}. ${text}`;
    }
    return key;
  }

  private async countCorrectAnswers(session: any, answers: Record<string, string>): Promise<number> {
    let count = 0;
    for (let i = 0; i < session.total_questions; i++) {
      const answer = answers[i.toString()];
      if (!answer || answer === '__SKIPPED__') continue;

      const practiceItemId = session.question_ids?.[i];
      if (!practiceItemId) continue;

      const practiceItem = await this.practiceItemModel.findById(practiceItemId).lean().exec();
      if (!practiceItem) continue;

      const questionData = practiceItem.question_data || {};
      const correctKey = this.extractCorrectAnswerKey(questionData, practiceItem);

      if (answer.toUpperCase().trim() === correctKey.toUpperCase().trim()) {
        count++;
      }
    }
    return count;
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  /**
   * Lấy lịch sử các phiên luyện nghe của user
   */
  async getListeningSessions(
    userId: string,
    limit: number = 10,
    page: number = 1,
  ): Promise<{
    total: number;
    page: number;
    limit: number;
    items: Array<{
      session_id: string;
      practice_mode: string;
      context_id?: string;
      context_name?: string;
      cefr_level?: string;
      exercise_type?: string;
      total_questions: number;
      answered_questions: number;
      correct_answers: number;
      score_percent: number;
      time_spent_seconds: number;
      status: string;
      started_at?: Date;
      completed_at?: Date;
    }>;
  }> {
    if (!userId) {
      return { total: 0, page, limit, items: [] };
    }

    const skip = (Math.max(1, page) - 1) * limit;
    const filter = {
      user_id: userId,
      domain: 'LISTENING',
      isDeleted: { $ne: true },
    };

    const [total, sessions] = await Promise.all([
      this.sessionModel.countDocuments(filter),
      this.sessionModel
        .find(filter)
        .sort({ completed_at: -1, created_at: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
    ]);

    const contextIds = [
      ...new Set(
        sessions.map((s: any) => s.context_id).filter((c: any) => Boolean(c) && c !== 'general'),
      ),
    ];

    let contexts: any[] = [];
    if (contextIds.length > 0) {
      const objIds = contextIds.filter((id) => /^[0-9a-fA-F]{24}$/.test(String(id))).map((id) => new Types.ObjectId(String(id)));
      const codeIds = contextIds.map(String);
      contexts = await this.contextModel
        .find({
          $or: [
            { _id: { $in: objIds } },
            { code: { $in: codeIds } },
          ],
        })
        .lean()
        .exec();
    }

    const contextMap = new Map<string, string>();
    for (const ctx of contexts as any[]) {
      const id = ctx._id?.toString() || ctx.code;
      contextMap.set(id, ctx.name_vi || ctx.name_en || id);
      if (ctx.code) contextMap.set(ctx.code, ctx.name_vi || ctx.name_en || ctx.code);
    }

    const items = sessions.map((s: any) => {
      const contextName = s.context_id
        ? contextMap.get(s.context_id.toString()) || s.context_id
        : 'Nghe hiểu tổng hợp';

      return {
        session_id: s._id.toString(),
        practice_mode: s.practice_mode || 'PRACTICE',
        context_id: s.context_id,
        context_name: contextName,
        cefr_level: s.cefr_level || 'A2',
        exercise_type: s.exercise_type || 'PICTURE_DESCRIPTION',
        total_questions: s.total_questions || 0,
        answered_questions: s.answered_questions || 0,
        correct_answers: s.correct_answers || 0,
        score_percent: typeof s.score_percent === 'number'
          ? s.score_percent
          : (s.total_questions ? Math.round(((s.correct_answers || 0) / s.total_questions) * 100) : 0),
        time_spent_seconds: s.time_spent_seconds || 0,
        status: s.status,
        started_at: s.started_at || s.created_at,
        completed_at: s.completed_at,
      };
    });

    return { total, page, limit, items };
  }
}
