/**
 * @file mistake.service.ts
 * =============================================================================
 * SERVICE - MISTAKES & SRS
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing user mistakes and Spaced Repetition System (SRS SM-2).
 *   Integrated with PracticeItem (unified question) for question references.
 *
 * VIETNAMESE:
 *   Service quản lý câu hỏi làm sai và hệ thống Spaced Repetition (SRS SM-2).
 *   Tích hợp với PracticeItem (câu hỏi thống nhất).
 *
 * DATA FLOW:
 *   Course → MistakeService.recordBatchMistakes() → UserPracticeProfileService.updateProfileFromMistake()
 *
 * MIGRATION:
 *   - PracticeQuestion ĐÃ ĐƯỢC THAY THẾ bởi PracticeItem
 *
 * =============================================================================
 */

import { BadRequestException, Injectable, NotFoundException, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Types } from 'mongoose';
import { ValidateObjectId, OutboxService } from '@libs/common/src';
import { UserMistake, UserMistakeModel, MistakeStatus } from '../schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleModel, SrsContentType } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeItem, PracticeItemModel } from '../../core/schemas/practice-item.schema';
import { GrammarKnowledge, GrammarKnowledgeModel } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { PracticeContext, PracticeContextModel } from '../../taxonomy/schemas/practice-context.schema';
import { MistakeSourceType } from '../../common/enums/mistake.enums';
import { mistakeDomainFilter, resolveMistakeDomain } from '../mistake-domain';
import { UserPracticeProfileService } from '../../core/services/user-practice-profile.service';

@Injectable()
export class MistakeService {
  private readonly logger = new Logger(MistakeService.name);

  constructor(
    @InjectModel(UserMistake.name) private readonly mistakeModel: UserMistakeModel,
    @InjectModel(SpacedRepetitionSchedule.name) private readonly srsModel: SpacedRepetitionScheduleModel,
    @InjectModel(PracticeItem.name) private readonly questionModel: PracticeItemModel,
    @InjectModel(GrammarKnowledge.name) private readonly grammarModel: GrammarKnowledgeModel,
    @InjectModel(PracticeContext.name) private readonly contextModel: PracticeContextModel,
    @Inject(forwardRef(() => UserPracticeProfileService))
    private readonly profileService: UserPracticeProfileService,
    private readonly outboxService: OutboxService,
  ) { }

  /**
   * Format mistake item for response
   */
  private formatMistakeItem(doc: Record<string, unknown>, question?: any) {
    const rawOpts = doc.options;
    const options = Array.isArray(rawOpts)
      ? rawOpts.map((opt: unknown) => {
        if (typeof opt === 'string') return opt;
        if (opt && typeof opt === 'object' && 'text' in opt) {
          return String((opt as { text: unknown }).text);
        }
        return String(opt);
      })
      : [];

    const snapshot = (doc.classification_snapshot || {}) as Record<string, unknown>;
    const qData = (doc.question_data || question?.question_data || {}) as Record<string, any>;
    const questionType = (doc.question_type as string) || (snapshot.question_type as string) || question?.question_type || (options.length > 0 ? 'MULTIPLE_CHOICE' : 'FILL_BLANK');
    const orderingItems = (doc.ordering_items as string[])?.length
      ? doc.ordering_items
      : qData?.ordering_items || question?.question_data?.ordering_items || [];

    const resolvedContextId =
      (snapshot.context_id as string) ||
      (question?.context_id ? String(question.context_id) : undefined);
    const resolvedGrammarKnowledgeId =
      (snapshot.grammar_knowledge_id as string) ||
      (question?.grammar_knowledge_id ? String(question.grammar_knowledge_id) : undefined);
    const rawPartNumber = Number(
      qData?.course_review?.part_number ??
      qData?.part_number ??
      qData?.listening_review?.part,
    );
    const derivedPartExerciseType =
      Number.isInteger(rawPartNumber) && rawPartNumber >= 1 && rawPartNumber <= 7
        ? `PART_${rawPartNumber}`
        : undefined;
    const resolvedExerciseType =
      (snapshot.exercise_type as string) ||
      (question?.exercise_type as string) ||
      derivedPartExerciseType ||
      undefined;

    return {
      ...doc,
      classification_snapshot: {
        ...snapshot,
        domain: resolveMistakeDomain({ domain: snapshot.domain as string, source_type: doc.source_type as string, question_text: doc.question_text as string }),
        ...(resolvedContextId ? { context_id: resolvedContextId } : {}),
        ...(resolvedGrammarKnowledgeId ? { grammar_knowledge_id: resolvedGrammarKnowledgeId } : {}),
        ...(resolvedExerciseType ? { exercise_type: resolvedExerciseType } : {}),
      },
      options,
      question_type: questionType,
      ordering_items: orderingItems,
      question_data: qData,
      source_context: (doc.source_title as string) || (doc.source_context as string) || 'Bài kiểm tra',
    };
  }

  /**
   * Resolve topic_name_vi từ taxonomy
   *
   * Priority:
   * 1. GrammarKnowledge.name_vi (nếu có grammar_knowledge_id)
   * 2. Context.name_vi (nếu có context_id)
   * 3. Frontend-provided topic_name_vi (fallback)
   */
  private async resolveTopicName(
    grammarKnowledgeId?: string,
    contextId?: string,
    fallbackTopic?: string,
  ): Promise<string> {
    // Priority 1: Grammar knowledge
    if (grammarKnowledgeId) {
      try {
        const grammar = await this.grammarModel.findById(grammarKnowledgeId).lean();
        if (grammar?.name_vi) {
          return grammar.name_vi;
        }
      } catch (error) {
        // Grammar not found, continue
      }
    }

    // Priority 2: Context
    if (contextId) {
      try {
        const context = await this.contextModel.findById(contextId).lean();
        if (context) {
          const breadcrumb = await this.getContextBreadcrumb(contextId);
          if (breadcrumb.length > 0) {
            const lastCtx = breadcrumb[breadcrumb.length - 1];
            return lastCtx.name_vi || lastCtx.name_en || fallbackTopic || 'Chủ đề học tập';
          }
          return context.name_vi || context.name_en || fallbackTopic || 'Chủ đề học tập';
        }
      } catch (error) {
        // Context not found, continue
      }
    }

    return fallbackTopic || 'Chủ đề học tập';
  }

  /**
   * Get context breadcrumb for hierarchical display
   */
  private async getContextBreadcrumb(contextId: string): Promise<Array<{ _id: string; name_en: string; name_vi?: string }>> {
    const breadcrumb: Array<{ _id: string; name_en: string; name_vi?: string }> = [];
    let currentId: string | null = contextId;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const context = await this.contextModel.findById(currentId).lean();
      if (!context) break;

      breadcrumb.unshift({
        _id: (context as any)._id.toString(),
        name_en: context.name_en,
        name_vi: context.name_vi,
      });

      currentId = context.parent_id || null;
    }

    return breadcrumb;
  }

  /**
   * Create a new mistake record
   */
  async createMistake(data: {
    user_id: string;
    question_id: string;
    source_type: string;
    source_id?: string;
    source_title?: string;
    question_text: string;
    question_text_vi?: string;
    options?: Array<{ key: string; text: string }>;
    question_type?: string;
    ordering_items?: string[];
    question_data?: Record<string, any>;
    user_answer: string;
    correct_answer: string;
    explanation?: string;
    explanation_vi?: string;
    exercise_type?: string;
    classification_snapshot: {
      domain: string;
      question_type?: string;
      exercise_type?: string;
      context_id?: string;
      grammar_knowledge_id?: string;
      cefr_level?: string;
      passage_id?: string;
      listening_exercise_id?: string;
      context_path?: string[];
    };
    topic_tags?: string[];
    topic_name_vi?: string;
    difficulty_level?: string;
    cefr_level?: string;
  }, session?: ClientSession) {
    const {
      user_id: userId,
      question_id,
      source_type,
      source_id,
      source_title,
      question_text,
      question_text_vi,
      options,
      question_type,
      ordering_items = [],
      question_data,
      user_answer,
      correct_answer,
      explanation,
      explanation_vi,
      classification_snapshot,
      topic_tags = [],
      topic_name_vi,
      difficulty_level,
      cefr_level,
    } = data;

    // The unique user/question key also includes trashed records. Reuse that
    // record when the learner encounters the same mistake again.
    const legacyExerciseId = question_data?.listening_review?.part === 1 && classification_snapshot.listening_exercise_id;
    const existing = await this.mistakeModel.collection.findOne({ user_id: userId, $or: [
      { question_id },
      ...(legacyExerciseId ? [{ 'classification_snapshot.listening_exercise_id': legacyExerciseId }] : []),
    ] }, { session });

    if (existing) {
      const updated = await this.mistakeModel.collection.findOneAndUpdate(
        { _id: existing._id },
        {
          $set: {
            isDeleted: false,
            deletedAt: null,
            updated_at: new Date(),
            user_answer,
            correct_answer,
            explanation,
            explanation_vi,
            question_type: question_type || classification_snapshot.question_type,
            ordering_items,
            question_data,
            question_text,
            options,
            classification_snapshot,
            topic_tags,
            topic_name_vi,
            status: MistakeStatus.NEED_PRACTICE,
            first_mistake_at: existing.first_mistake_at || new Date(),
            last_reviewed_at: new Date(),
            next_due_at: new Date(),
          },
          $inc: { total_practice_attempts: 1 },
        },
        { returnDocument: 'after', session },
      );
      if (classification_snapshot.domain === 'LISTENING' || classification_snapshot.domain === 'READING' || classification_snapshot.domain === 'GRAMMAR') {
        await this.ensureMistakeSchedule(userId, existing.question_id, String(existing._id), session);
      }
      return updated;
    }

    const [created] = await this.mistakeModel.create([{
      user_id: userId,
      question_id,
      source_type,
      source_id,
      source_title,
      question_text,
      question_text_vi,
      options,
      question_type: question_type || classification_snapshot.question_type,
      ordering_items,
      question_data,
      user_answer,
      correct_answer,
      explanation,
      explanation_vi,
      classification_snapshot,
      topic_tags,
      topic_name_vi,
      difficulty_level,
      cefr_level,
      status: MistakeStatus.NEED_PRACTICE,
      first_mistake_at: new Date(),
      last_reviewed_at: new Date(),
      next_due_at: new Date(),
    }], { session });
    if (classification_snapshot.domain === 'LISTENING' || classification_snapshot.domain === 'READING' || classification_snapshot.domain === 'GRAMMAR') {
      await this.ensureMistakeSchedule(userId, question_id, String(created._id), session);
    }
    return created;
  }

  private async ensureMistakeSchedule(userId: string, questionId: string, mistakeId: string, session?: ClientSession) {
    const due = new Date();
    const schedule = await this.srsModel.findOneAndUpdate(
      { user_id: userId, content_type: SrsContentType.MISTAKE, content_id: questionId, isDeleted: false },
      { $set: { due_at: due, due_type: 'NEW', status: 'PENDING', interval_days: 0, repetitions: 0, mistake_id: mistakeId },
        $setOnInsert: { user_id: userId, content_type: SrsContentType.MISTAKE, content_id: questionId, ease_factor: 2.5, isDeleted: false } },
      { upsert: true, new: true, session, setDefaultsOnInsert: true },
    );
    await this.mistakeModel.collection.updateOne({ _id: new Types.ObjectId(mistakeId) }, { $set: { srs_schedule_id: String(schedule._id) } }, { session });
  }

  /** Server-to-server delivery; receipt and SRS changes commit together. */
  async syncCourseMistakes(payload: { event_id: string; user_id: string; course_id: string; test_type: string; mistakes: any[] }) {
    if (!payload || !/^course-test:[a-f\d]{24}$/i.test(payload.event_id || '') || !payload.user_id || !payload.course_id || !['challenge', 'post-mini', 'final-test'].includes(payload.test_type) || !Array.isArray(payload.mistakes)) {
      throw new BadRequestException('Dữ liệu đồng bộ câu sai không hợp lệ');
    }
    const receipts = this.mistakeModel.db.collection<any>('course_mistake_receipts');
    const session = await this.mistakeModel.db.startSession();
    try {
      await session.withTransaction(async () => {
        if (await receipts.findOne({ _id: payload.event_id }, { session })) return;
        await receipts.insertOne({ _id: payload.event_id, user_id: payload.user_id, created_at: new Date() }, { session });
        for (const item of payload.mistakes) {
          if (!item.question_id?.startsWith(`course:${payload.course_id}:`) || !item.question_text || !item.correct_answer) throw new BadRequestException('Câu sai không hợp lệ');
          const domain = ['LISTENING', 'READING', 'GRAMMAR'].includes(item.domain) ? item.domain : 'GENERAL';
          const partNumber = Number(item.question_data?.course_review?.part_number ?? item.part_number);
          const resolvedExerciseType =
            item.exercise_type ||
            (Number.isInteger(partNumber) && partNumber >= 1 && partNumber <= 7
              ? `PART_${partNumber}`
              : undefined);
          await this.createMistake({
            user_id: payload.user_id, question_id: item.question_id,
            source_type: payload.test_type === 'final-test' ? 'COURSE_FINAL_TEST' : 'COURSE_CHAPTER_TEST',
            source_id: payload.course_id, source_title: 'Bài kiểm tra khóa học',
            question_text: item.question_text, options: item.options,
            user_answer: item.user_answer || 'Chưa làm', correct_answer: item.correct_answer,
            explanation: item.explanation || '', question_data: item.question_data,
            classification_snapshot: { domain, context_id: item.context_id, grammar_knowledge_id: item.grammar_knowledge_id, exercise_type: resolvedExerciseType },
          }, session);
        }
      });
    } catch (error) {
      if (error?.code !== 11000 || !(await receipts.findOne({ _id: payload.event_id }))) throw error;
    } finally { await session.endSession(); }
    return { accepted: true, event_id: payload.event_id };
  }

  /** Server-to-server delivery for TOEIC Exam (excluding placement); receipt and SRS changes commit together without touching Practice analytics. */
  async syncExamMistakes(payload: { event_id: string; user_id: string; exam_id: string; exam_title?: string; mistakes: any[] }) {
    if (!payload || !/^exam-attempt:[a-f\d]{24}$/i.test(payload.event_id || '') || !payload.user_id || !payload.exam_id || !Array.isArray(payload.mistakes)) {
      throw new BadRequestException('Dữ liệu đồng bộ câu sai bài thi không hợp lệ');
    }
    const receipts = this.mistakeModel.db.collection<any>('exam_mistake_receipts');
    const session = await this.mistakeModel.db.startSession();
    try {
      await session.withTransaction(async () => {
        if (await receipts.findOne({ _id: payload.event_id }, { session })) return;
        await receipts.insertOne({ _id: payload.event_id, user_id: payload.user_id, created_at: new Date() }, { session });
        for (const item of payload.mistakes) {
          if (!item.question_id || !item.question_text || !item.correct_answer) continue;
          const domain = ['LISTENING', 'READING', 'GRAMMAR'].includes(item.domain) ? item.domain : 'READING';
          await this.createMistake({
            user_id: payload.user_id,
            question_id: String(item.question_id),
            source_type: MistakeSourceType.EXAM,
            source_id: payload.exam_id,
            source_title: payload.exam_title || 'Bài thi TOEIC',
            question_text: item.question_text,
            options: item.options,
            user_answer: item.user_answer || 'Chưa làm',
            correct_answer: item.correct_answer,
            explanation: item.explanation || '',
            question_data: item.question_data,
            classification_snapshot: {
              domain,
              context_id: item.context_id,
              grammar_knowledge_id: item.grammar_knowledge_id,
              exercise_type: item.exercise_type || 'TOEIC_EXAM',
            },
          }, session);
        }
      });
    } catch (error) {
      if (error?.code !== 11000 || !(await receipts.findOne({ _id: payload.event_id }))) throw error;
    } finally {
      await session.endSession();
    }
    return { accepted: true, event_id: payload.event_id };
  }

  /**
   * Record multiple mistakes in batch
   */
  async recordBatchMistakes(
    userId: string,
    mistakes: Array<{
      question_id: string;
      source_type?: string;
      source_id?: string;
      source_title?: string;
      source_context?: string;
      question_text: string;
      options?: Array<{ key: string; text: string } | string>;
      user_answer: string;
      correct_answer: string;
      explanation?: string;
      topic_tags?: string[];
      topic_name_vi?: string;
      difficulty_level?: string;
      // Classification fields
      domain?: string;
      exercise_type?: string;
      // Taxonomy references - để resolve topic_name_vi
      grammar_knowledge_id?: string;
      context_id?: string;
      cefr_level?: string;
    }>,
  ) {
    if (!mistakes || mistakes.length === 0) {
      return { recorded_count: 0 };
    }

    let recordedCount = 0;
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);

    for (const item of mistakes) {
      // A real practice question is authoritative; do not reclassify it from a
      // client fallback or an AI explanation/topic suggestion.
      const question = Types.ObjectId.isValid(item.question_id)
        ? await this.questionModel.findById(item.question_id).lean()
        : null;
      // Resolve topic_name_vi từ taxonomy (grammar_knowledge_id -> context_id -> fallback)
      const resolvedTopicName = await this.resolveTopicName(
        item.grammar_knowledge_id,
        item.context_id,
        item.topic_name_vi,
      );

      const existing = await this.mistakeModel.findOne({
        user_id: userId,
        $or: [
          { question_id: item.question_id },
          ...(item.question_text
            ? [{ question_text: item.question_text, ...(item.source_id ? { source_id: item.source_id } : {}) }]
            : []),
        ],
        isDeleted: false,
      });

      const sourceType = item.source_type || MistakeSourceType.COURSE_CHAPTER_TEST;
      const sourceTitle = item.source_title || item.source_context || 'Bài kiểm tra';
      const domain = question?.domain || resolveMistakeDomain({
        ...item,
        source_type: sourceType,
        domain: item.domain || existing?.classification_snapshot?.domain,
      });

      if (existing) {
        const scheduleId = existing.srs_schedule_id;
        if (scheduleId) {
          await this.srsModel.findByIdAndUpdate(scheduleId, {
            $set: {
              interval_days: 1,
              repetitions: 0,
              due_at: tomorrow,
              due_type: 'NEW',
              status: 'PENDING',
            },
          });
        }

        await this.mistakeModel.findByIdAndUpdate(existing._id, {
          $set: {
            question_id: item.question_id || existing.question_id,
            'classification_snapshot.domain': domain,
            source_type: sourceType,
            source_title: sourceTitle,
            options: item.options?.length ? item.options : existing.options,
            user_answer: item.user_answer,
            correct_answer: item.correct_answer,
            explanation: item.explanation || existing.explanation,
            topic_name_vi: resolvedTopicName,  // Use resolved from taxonomy
            difficulty_level: item.difficulty_level || existing.difficulty_level,
            consecutive_correct: 0,
            status: MistakeStatus.NEED_PRACTICE,
            last_reviewed_at: new Date(),
            next_due_at: tomorrow,
          },
        });

        // Update user practice profile (skills + weaknesses)
        try {
          await this.profileService.updateProfileFromMistake(userId, {
            classification_snapshot: {
              domain,
              cefr_level: item.cefr_level,
              exercise_type: item.exercise_type,
              grammar_knowledge_id: item.grammar_knowledge_id,
              context_id: item.context_id,
            },
          });
        } catch (error) {
          this.logger.error('Failed to update profile from mistake:', error);
        }

        recordedCount++;
      } else {
        const srsRecord = await this.srsModel.create({
          user_id: userId,
          content_type: SrsContentType.MISTAKE,
          content_id: item.question_id,
          due_at: tomorrow,
          due_type: 'NEW',
          interval_days: 1,
          repetitions: 0,
          ease_factor: 2.5,
          lapses: 0,
          status: 'PENDING',
        });

        await this.mistakeModel.create({
          user_id: userId,
          question_id: item.question_id,
          source_type: sourceType,
          source_id: item.source_id,
          source_title: sourceTitle,
          question_text: item.question_text,
          options: item.options,
          user_answer: item.user_answer,
          correct_answer: item.correct_answer,
          explanation: item.explanation || '',
          topic_name_vi: resolvedTopicName,  // Use resolved from taxonomy
          difficulty_level: item.difficulty_level || 'INTERMEDIATE',
          cefr_level: item.cefr_level,
          srs_schedule_id: srsRecord._id.toString(),
          consecutive_correct: 0,
          status: MistakeStatus.NEED_PRACTICE,
          next_due_at: tomorrow,
          classification_snapshot: {
            domain,
            exercise_type: item.exercise_type,
            grammar_knowledge_id: item.grammar_knowledge_id,
            context_id: item.context_id,
            cefr_level: item.cefr_level,
            context_path: [],
          },
        });

        // Update user practice profile (skills + weaknesses)
        try {
          await this.profileService.updateProfileFromMistake(userId, {
            classification_snapshot: {
              domain,
              cefr_level: item.cefr_level,
              exercise_type: item.exercise_type,
              grammar_knowledge_id: item.grammar_knowledge_id,
              context_id: item.context_id,
            },
          });
        } catch (error) {
          this.logger.error('Failed to update profile from mistake:', error);
        }

        recordedCount++;
      }
    }

    return { recorded_count: recordedCount };
  }

  /**
   * Get user's mistakes with pagination
   */
  async getUserMistakes(
    userId: string,
    options?: {
      status?: string;
      domain?: string;
      grammar_knowledge_id?: string;
      context_id?: string;
      limit?: number;
      page?: number;
    },
  ) {
    const { status, domain, grammar_knowledge_id, context_id, limit = 20, page = 1 } = options || {};
    const filter: Record<string, unknown> = { user_id: userId, isDeleted: false };
    if (status) filter.status = status;
    Object.assign(filter, mistakeDomainFilter(domain));
    if (grammar_knowledge_id) filter['classification_snapshot.grammar_knowledge_id'] = grammar_knowledge_id;
    if (context_id) filter['classification_snapshot.context_id'] = context_id;

    const skip = (page - 1) * limit;
    const [mistakes, total] = await Promise.all([
      this.mistakeModel
        .find(filter)
        .skip(skip)
        .limit(limit)
        .sort({ next_due_at: 1 })
        .lean()
        .exec(),
      this.mistakeModel.countDocuments(filter).exec(),
    ]);

    const questionIds = mistakes.map((m) => (m as any).question_id).filter(Boolean);
    const validQuestionIds = questionIds.filter((id) => Types.ObjectId.isValid(id));
    const questions = validQuestionIds.length > 0 ? await this.questionModel.find({ _id: { $in: validQuestionIds } }).lean().exec() : [];
    const questionMap = new Map(questions.map((q: any) => [q._id.toString(), q]));

    const formatted = mistakes.map((item) => this.formatMistakeItem(item as Record<string, unknown>, questionMap.get((item as any).question_id?.toString())));
    return { mistakes: formatted, pagination: { total, page, limit, total_pages: Math.ceil(total / limit) } };
  }

  /**
   * Get user's mistakes with full stats
   */
  async getMyMistakes(
    userId: string,
    query: {
      page?: number;
      limit?: number;
      status?: string;
      tag?: string;
      topic?: string;
      topics?: string;
      domain?: string;
      is_due?: boolean;
      due_only?: boolean;
    },
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const domainFilter = mistakeDomainFilter(query.domain);
    const topicFilter = query.tag || query.topic;
    let parsedTopics: string[] = [];
    if (query.topics) {
      try {
        const raw = JSON.parse(query.topics);
        if (Array.isArray(raw)) {
          parsedTopics = raw
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter((item) => Boolean(item) && item !== 'ALL');
        }
      } catch {
        parsedTopics = [];
      }
    }
    const summaryBaseFilter: Record<string, unknown> = {
      user_id: userId,
      isDeleted: false,
      ...domainFilter,
    };
    if (parsedTopics.length > 0) {
      summaryBaseFilter.topic_name_vi =
        parsedTopics.length === 1 ? parsedTopics[0] : { $in: parsedTopics };
    } else if (topicFilter && topicFilter !== 'ALL') {
      summaryBaseFilter.topic_name_vi = topicFilter;
    }

    const filter: Record<string, unknown> = { ...summaryBaseFilter };

    if (query.status && query.status !== 'ALL' && query.status !== 'DUE') {
      if (query.status === 'IN_PRACTICE') {
        filter.status = { $in: [MistakeStatus.NEED_PRACTICE, MistakeStatus.PRACTICING] };
      } else if (query.status.includes(',')) {
        const statuses = query.status
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
        if (statuses.length > 0) {
          filter.status = { $in: statuses };
        }
      } else {
        filter.status = query.status;
      }
    }

    const now = new Date();
    if (query.is_due || query.due_only || query.status === 'DUE') {
      filter.next_due_at = { $lte: now };
      filter.status = { $ne: MistakeStatus.MASTERED };
    }

    const [items, total, totalAllCount, dueCount, needPracticeCount, practicingCount, masteredCount, topicAggregation] = await Promise.all([
      this.mistakeModel.find(filter).sort({ next_due_at: 1, created_at: -1 }).skip(skip).limit(limit).lean().exec(),
      this.mistakeModel.countDocuments(filter),
      this.mistakeModel.countDocuments(summaryBaseFilter),
      this.mistakeModel.countDocuments({ ...summaryBaseFilter, next_due_at: { $lte: now }, status: { $ne: MistakeStatus.MASTERED } }),
      this.mistakeModel.countDocuments({ ...summaryBaseFilter, status: MistakeStatus.NEED_PRACTICE }),
      this.mistakeModel.countDocuments({ ...summaryBaseFilter, status: MistakeStatus.PRACTICING }),
      this.mistakeModel.countDocuments({ ...summaryBaseFilter, status: MistakeStatus.MASTERED }),
      this.mistakeModel.aggregate([
        { $match: { user_id: userId, isDeleted: false, ...domainFilter } },
        { $group: { _id: '$topic_name_vi', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const questionIds = items.map((m) => (m as any).question_id).filter(Boolean);
    const validQuestionIds = questionIds.filter((id) => Types.ObjectId.isValid(id));
    const questions = validQuestionIds.length > 0 ? await this.questionModel.find({ _id: { $in: validQuestionIds } }).lean().exec() : [];
    const questionMap = new Map(questions.map((q: any) => [q._id.toString(), q]));

    const formattedItems = items.map((item) => this.formatMistakeItem(item as Record<string, unknown>, questionMap.get((item as any).question_id?.toString())));
    const topicGroups = topicAggregation.map((t) => ({
      topic: t._id || 'Chủ đề khác',
      topic_name: t._id || 'Chủ đề khác',
      count: t.count,
    }));

    const summaryData = {
      total_all: totalAllCount,
      total_due_today: dueCount,
      total_need_practice: needPracticeCount,
      total_practicing: practicingCount,
      total_mastered: masteredCount,
    };

    return {
      items: formattedItems,
      pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
      summary: summaryData,
      stats: summaryData,
      topic_groups: topicGroups,
    };
  }

  /**
   * Get mistakes due for review
   */
  async getDueMistakes(userId: string, limit = 50) {
    const now = new Date();
    const rawItems = await this.mistakeModel
      .find({
        user_id: userId,
        status: { $in: [MistakeStatus.NEED_PRACTICE, MistakeStatus.PRACTICING] },
        next_due_at: { $lte: now },
        isDeleted: false,
      })
      .limit(limit)
      .sort({ next_due_at: 1 })
      .lean()
      .exec();

    const questionIds = rawItems.map((m) => (m as any).question_id).filter(Boolean);
    const validQuestionIds = questionIds.filter((id) => Types.ObjectId.isValid(id));
    const questions = validQuestionIds.length > 0 ? await this.questionModel.find({ _id: { $in: validQuestionIds } }).lean().exec() : [];
    const questionMap = new Map(questions.map((q: any) => [q._id.toString(), q]));

    const items = rawItems.map((item) => this.formatMistakeItem(item as Record<string, unknown>, questionMap.get((item as any).question_id?.toString())));
    return { total_due: items.length, items };
  }

  /**
   * Get mistakes by domain
   */
  async getMistakesByDomain(userId: string, domain: string) {
    const items = await this.mistakeModel
      .find({ user_id: userId, ...mistakeDomainFilter(domain), isDeleted: false })
      .sort({ created_at: -1 })
      .lean()
      .exec();
    return items.map(item => this.formatMistakeItem(item as Record<string, unknown>));
  }

  /**
   * Get mistakes by grammar topic
   */
  async getMistakesByGrammar(userId: string, grammarKnowledgeId: string) {
    return this.mistakeModel
      .find({ user_id: userId, 'classification_snapshot.grammar_knowledge_id': grammarKnowledgeId, isDeleted: false })
      .sort({ created_at: -1 })
      .lean()
      .exec();
  }

  /**
   * Get mistake statistics
   */
  async getMistakeStats(userId: string) {
    const stats = await this.mistakeModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const domainStats = await this.mistakeModel.aggregate([
      { $match: { user_id: userId, isDeleted: false } },
      { $group: { _id: '$classification_snapshot.domain', count: { $sum: 1 }, avg_accuracy: { $avg: '$accuracy_rate' } } },
    ]);
    return {
      by_status: stats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
      by_domain: domainStats.reduce((acc, s) => ({ ...acc, [s._id]: { count: s.count, avg_accuracy: s.avg_accuracy } }), {}),
    };
  }

  /**
   * Mark mistake as practiced
   */
  async markAsPracticed(userId: string, mistakeId: string, isCorrect: boolean) {
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false }).exec();
    if (!mistake) throw new NotFoundException('Không tìm thấy mistake');

    const updateData: Record<string, unknown> = { last_reviewed_at: new Date(), $inc: { total_practice_attempts: 1 } };

    if (isCorrect) {
      updateData.consecutive_correct = mistake.consecutive_correct + 1;
      updateData.total_practice_correct = mistake.total_practice_correct + 1;
      updateData.accuracy_rate = ((mistake.total_practice_correct || 0) + 1) / ((mistake.total_practice_attempts || 0) + 1) * 100;
      if ((mistake.consecutive_correct || 0) + 1 > (mistake.best_streak || 0)) {
        updateData.best_streak = mistake.consecutive_correct + 1;
      }
      if ((mistake.consecutive_correct || 0) + 1 >= 3) {
        updateData.status = MistakeStatus.MASTERED;
        updateData.next_due_at = null;
      } else {
        updateData.next_due_at = this.calculateNextDueDate(mistake.consecutive_correct + 1);
      }
    } else {
      updateData.consecutive_correct = 0;
      updateData.status = MistakeStatus.NEED_PRACTICE;
      updateData.next_due_at = new Date();
    }

    return this.mistakeModel.findByIdAndUpdate(mistakeId, updateData, { new: true });
  }

  /**
   * Submit mistake review with SERVER-SIDE GRADING
   *
   * SECURITY: Server tự chấm điểm từ PracticeItem.question_data.correct_answer
   * KHÔNG tin is_correct từ client
   */
  async submitMistakeReview(
    userId: string,
    mistakeId: string,
    userAnswer: string
  ): Promise<{
    is_correct: boolean;
    consecutive_correct: number;
    status: string;
    next_due_at: Date;
    message: string;
    mistake: Record<string, unknown> | null;
  }> {
    // 1. Lấy mistake
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false });
    if (!mistake) {
      throw new NotFoundException(`Không tìm thấy câu hỏi sai cho ID: ${mistakeId}`);
    }

    // 2. Lấy PracticeItem để get correct_answer (SERVER-SIDE GRADING)
    let isCorrect = false;
    let expectedAnswer = mistake.correct_answer || '';
    let alternativeAnswers: string[] = [];

    if (mistake.question_id && Types.ObjectId.isValid(mistake.question_id)) {
      const question = await this.questionModel.findById(mistake.question_id).lean();
      if (question) {
        const qData = (question as any).question_data || {};
        if (qData.correct_answer) {
          expectedAnswer = qData.correct_answer;
        } else if (qData.options) {
          const correctOpt = qData.options.find((o: any) => o.is_correct);
          if (correctOpt) {
            expectedAnswer = correctOpt.key || correctOpt.text;
          }
        }
        if (Array.isArray(qData.alternative_answers)) {
          alternativeAnswers = qData.alternative_answers;
        }
      }
    }

    const norm = (s: string) => (s || '').trim().toLowerCase();
    const normPunct = (s: string) => norm(s).replace(/[.,!?;:'"()]/g, '').replace(/\s+/g, ' ');

    const submittedNorm = norm(userAnswer);
    const expectedNorm = norm(expectedAnswer);

    if (submittedNorm === expectedNorm || normPunct(userAnswer) === normPunct(expectedAnswer)) {
      isCorrect = true;
    } else if (alternativeAnswers.some((alt) => norm(alt) === submittedNorm || normPunct(alt) === normPunct(userAnswer))) {
      isCorrect = true;
    }

    // 3. Update mistake progress
    return this.updateMistakeProgress(mistakeId, isCorrect, userAnswer, true);
  }

  /**
   * Update mistake progress based on answer result
   * Dùng chung cho cả submitMistakeReview và reviewMistake
   */
  private async updateMistakeProgress(mistakeId: string, isCorrect: boolean, userAnswer?: string, serverVerified = false): Promise<any> {
    const session = await this.mistakeModel.db.startSession();
    const eventId = new Types.ObjectId();
    let updated: any;
    try {
      await session.withTransaction(async () => {
        const mistake = await this.mistakeModel.findById(mistakeId).session(session);
        if (!mistake) throw new NotFoundException('Không tìm thấy mistake');
        const streak = isCorrect ? (mistake.consecutive_correct || 0)+1 : 0;
        const status = !isCorrect ? MistakeStatus.NEED_PRACTICE : streak >= 3 ? MistakeStatus.MASTERED : MistakeStatus.PRACTICING;
        const interval = !isCorrect ? 1 : streak >= 3 ? 30 : streak === 1 ? 3 : 7;
        const now = new Date(), due = new Date(now.getTime()+interval*86400000);
        if (mistake.srs_schedule_id) await this.srsModel.findByIdAndUpdate(mistake.srs_schedule_id,{$set:status===MistakeStatus.MASTERED
          ? {status:'COMPLETED',completed_at:now} : {interval_days:interval,repetitions:streak,due_at:due,due_type:isCorrect?'REVIEW':'RELEARNING'}},{session});
        updated = await this.mistakeModel.findByIdAndUpdate(mistakeId,{$set:{consecutive_correct:streak,status,last_reviewed_at:now,next_due_at:due,
          ...(userAnswer !== undefined ? {user_answer:userAnswer} : {})},$inc:{total_practice_attempts:1,...(isCorrect?{total_practice_correct:1}:{})}},{new:true,session}).lean();
        await this.mistakeModel.db.collection('practice_review_events').insertOne({_id:eventId,user_id:mistake.user_id,
          source_type:mistake.source_type,
          mistake_id:String(mistake._id),domain:mistake.classification_snapshot?.domain || 'GRAMMAR',is_correct:isCorrect,server_verified:serverVerified,
          classification_snapshot:mistake.classification_snapshot,occurred_at:now,status:'COMPLETED',time_spent_seconds:0},{session});
      });
    } finally {await session.endSession();}
    try {
      const isNonPracticeSource = ['COURSE_LESSON_QUIZ', 'COURSE_CHAPTER_TEST', 'COURSE_FINAL_TEST', 'EXAM'].includes(String(updated.source_type || ''));
      if (this.profileService && !isNonPracticeSource) await this.profileService.updateProfileFromMistake(updated.user_id,{classification_snapshot:updated.classification_snapshot,is_correct:isCorrect});
    } catch {this.logger.error('Legacy practice aggregate update failed; canonical review evidence was retained');}
    return {is_correct:isCorrect,consecutive_correct:updated.consecutive_correct,status:updated.status,next_due_at:updated.next_due_at,
      message:isCorrect?'Đã ghi nhận kết quả ôn tập.':'Câu sai sẽ được lên lịch ôn lại.',mistake:this.formatMistakeItem(updated)};
  }

  /**
   * Review a mistake (hỗ trợ cả client evaluation và lưu user_answer)
   */
  @ValidateObjectId()
  async reviewMistake(userId: string, mistakeId: string, dto: { is_correct: boolean; user_answer?: string }) {
    // Verify user owns the mistake
    const mistake = await this.mistakeModel.findOne({ _id: mistakeId, user_id: userId, isDeleted: false });
    if (!mistake) {
      throw new NotFoundException(`Không tìm thấy câu hỏi sai cho ID: ${mistakeId}`);
    }

    // Course snapshots store the server-resolved answer text. Do not trust a
    // client-supplied correctness flag for those records.
    let isCorrect = dto.is_correct;
    if (mistake.question_id?.startsWith('course:')) {
      if (typeof dto.user_answer !== 'string' || !dto.user_answer.trim()) throw new BadRequestException('Vui lòng chọn đáp án');
      const normalize = (value: string) => value.trim().toLowerCase().replace(/[.,!?;:'"()]/g, '').replace(/\s+/g, ' ');
      isCorrect = normalize(dto.user_answer) === normalize(mistake.correct_answer || '');
    }

    try {
      await this.outboxService.createEvent('user_queue', 'PRACTICE_COMPLETED', {
        event: 'PRACTICE_COMPLETED',
        user_id: userId,
        session_id: mistakeId,
        exercise_id: mistake.question_id,
        domain: (mistake as any).classification_snapshot?.domain || 'MISTAKE_REVIEW',
        duration_seconds: 30,
        correct_count: isCorrect ? 1 : 0,
        total_questions: 1,
        timestamp: new Date().toISOString(),
      });
    } catch (outboxErr) {
      this.logger.warn(`[MistakeService] Không thể gửi event sang user_queue: ${outboxErr}`);
    }

    return this.updateMistakeProgress(mistakeId, isCorrect, dto.user_answer, Boolean(mistake.question_id?.startsWith('course:')));
  }

  /**
   * Update mistake status
   */
  async updateMistakeStatus(userId: string, mistakeId: string, status: string) {
    return this.mistakeModel.findOneAndUpdate(
      { _id: mistakeId, user_id: userId, isDeleted: false },
      { $set: { status } },
      { new: true },
    );
  }

  /**
   * Get practice questions for mistakes review
   */
  async getPracticeQuestionsForMistakes(userId: string, limit = 10) {
    const dueResult = await this.getDueMistakes(userId, limit);
    const dueMistakes = dueResult.items;
    const questions = [];

    for (const mistake of dueMistakes) {
      const classification = (mistake as Record<string, unknown>).classification_snapshot as Record<string, string> | undefined;
      if (!classification?.domain) continue;

      const mistakeQId = (mistake as Record<string, unknown>).question_id as string | undefined;
      const similarFilter: Record<string, any> = {
        status: 'PUBLISHED',
        domain: classification.domain,
        ...(classification.grammar_knowledge_id && { grammar_knowledge_id: classification.grammar_knowledge_id }),
        ...(classification.context_id && { context_id: classification.context_id }),
      };
      if (mistakeQId && Types.ObjectId.isValid(mistakeQId)) {
        similarFilter._id = { $ne: mistakeQId };
      }

      const similarQuestions = await this.questionModel
        .find(similarFilter)
        .limit(5)
        .select('-question_data.options.is_correct')
        .lean()
        .exec();

      questions.push({ mistake, similar_questions: similarQuestions });
    }

    return questions;
  }

  /**
   * Get questions for topic drill
   */
  async getTopicDrillQuestions(userId: string, tag: string, limit = 10) {
    const cleanTag = (tag || '').trim();
    const queryLimit = Math.min(30, Math.max(5, Number(limit) || 10));

    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };

    if (cleanTag) {
      filter.$or = [
        { domain: { $regex: new RegExp(cleanTag, 'i') } },
        { exercise_type: { $regex: new RegExp(cleanTag, 'i') } },
      ];
    }

    const questions = await this.questionModel
      .find(filter)
      .limit(queryLimit)
      .lean()
      .exec();

    return {
      topic: cleanTag,
      total_found: questions.length,
      questions: questions.map((q: any) => {
        const questionData = q.question_data || {};
        const rawOptions = questionData.options || [];

        return {
          _id: String(q._id),
          question_text: q.question_text_en || q.question_text || '',
          question_text_vi: q.question_text_vi,
          options: rawOptions.map((opt: any) => opt.text || opt),
          correct_answer: questionData.correct_answer || '',
          explanation: questionData.explanation || '',
          difficulty_level: q.difficulty_level || 'INTERMEDIATE',
          domain: q.domain || 'GENERAL',
        };
      }),
    };
  }

  /**
   * Delete a mistake
   */
  async deleteMistake(userId: string, mistakeId: string) {
    const mistake = await this.mistakeModel.findOneAndUpdate(
      { _id: mistakeId, user_id: userId },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true },
    );
    if (mistake?.srs_schedule_id) {
      await this.srsModel.findByIdAndUpdate(mistake.srs_schedule_id, {
        $set: { status: 'CANCELLED' },
      });
    }
    return { success: true, message: 'Đã xóa câu hỏi khỏi sổ tay thành công' };
  }

  /**
   * Calculate next due date based on consecutive correct answers
   */
  private calculateNextDueDate(consecutiveCorrect: number): Date {
    const now = new Date();
    const intervals = [0, 0, 1, 3, 7, 14, 30];
    const days = intervals[Math.min(consecutiveCorrect, intervals.length - 1)];
    now.setDate(now.getDate() + days);
    return now;
  }
}
