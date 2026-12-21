// Service quản lý bài tập và bài nộp luyện viết.
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { randomUUID } from 'crypto';
import { teacherReviewSummary } from '@libs/common/src/utils/teacher-review-summary.util';
import { ConfigService } from '@nestjs/config';
import { aiGradingProviderCapacity } from '@libs/config/src/ai-admission.config';
import { WRITING_TASK_REVIEW_MESSAGE } from '@libs/common/src/utils/writing-score-policy.util';
import { PRACTICE_WRITING_REQUEST_TIMEOUT_MS, WRITING_AI_UNAVAILABLE_MESSAGE, WRITING_RETRY_LIMIT_MESSAGE } from '@libs/common/src/utils/writing-latency-policy.util';
import { WritingGradingRequest, WritingGradingRequestModel } from '../schemas/writing-grading-request.schema';
import { WritingSrsService } from './writing-srs.service';
import { WritingTask, validatedWritingResult, validateWritingTask, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';

import { WritingAdminService } from './writing-admin.service';
import { SaveWritingAdminDto } from '../dto/writing-admin.dto';
import { Injectable, Logger, NotFoundException, ServiceUnavailableException, BadRequestException, ConflictException, ForbiddenException, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService, RedisService, ValidateObjectId } from '@libs/common/src';
import {
  isAiQuotaExceededText,
  nextDailyAiResetIso,
} from '@libs/common/src/utils/ai-quota-reset.util';
import { DiscoveryClientService, DiscoveryHttpError } from '@libs/config/src';
import { WritingExercise, WritingExerciseModel } from '../schemas/writing-exercise.schema';
import { WritingSubmission, WritingSubmissionModel } from '../schemas/writing-submission.schema';
import { CreateWritingExerciseDto, SubmitWritingSubmissionDto } from '../dto/writing-exercise.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { ContextService } from '../../taxonomy/services/context.service';

@Injectable()
export class WritingPracticeService implements OnModuleInit, OnModuleDestroy {
  private gradingTimer?: ReturnType<typeof setInterval>;
  private gradingWorkers = 0;
  private stopping = false;
  private readonly activeJobIds = new Set<string>();
  private get maxGradingWorkers() { return aiGradingProviderCapacity('gemini', key => this.configService?.get?.(key)); }
  onModuleInit() { this.logger.log(`WRITING_CAPACITY: workers=${this.maxGradingWorkers}, workload=GRADING`); this.gradingTimer = setInterval(() => void this.processQueuedWriting(), 2000); this.gradingTimer.unref(); }
  onModuleDestroy() { this.stopping = true; if (this.gradingTimer) clearInterval(this.gradingTimer); }
  async processQueuedWriting() {
    while (!this.stopping && this.gradingWorkers < this.maxGradingWorkers) {
      let job: any = null;
      try {
        const now = new Date();
        job = await this.gradingRequests.findOne({
          _id: { $nin: Array.from(this.activeJobIds) },
          'input.async_grading': true,
          $and: [
            { $or: [{ next_retry_at: { $exists: false } }, { next_retry_at: null }, { next_retry_at: { $lte: now } }] },
            { $or: [{ status: 'PENDING' }, { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 180000) } }] },
          ],
        }).sort({ createdAt: 1 }).lean();
      } catch {
        return;
      }
      if (this.stopping || !job) return;
      const jobId = String(job._id);
      this.activeJobIds.add(jobId);
      this.gradingWorkers++;
      void this.submitWritingSubmission(job.user_id, { ...job.input, async_grading: false } as SubmitWritingSubmissionDto)
        .catch(() => { this.logger.warn('Writing job did not complete; saved text retained for retry'); })
        .finally(() => {
          this.activeJobIds.delete(jobId);
          this.gradingWorkers--;
          void this.processQueuedWriting();
        });
    }
  }

  private readonly logger = new Logger(WritingPracticeService.name);

  constructor(
    @InjectModel(WritingExercise.name) private readonly exerciseModel: WritingExerciseModel,
    @InjectModel(WritingSubmission.name) private readonly submissionModel: WritingSubmissionModel,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly profileService: UserPracticeProfileService,
    private readonly adminService: WritingAdminService,
    private readonly writingSrs: WritingSrsService,
    @InjectModel(WritingGradingRequest.name) private readonly gradingRequests: WritingGradingRequestModel,
    private readonly redisService: RedisService,
    @Optional() private readonly configService?: ConfigService,
    @Optional() private readonly contextService?: ContextService,
  ) { }

  async createWritingExercise(dto: CreateWritingExerciseDto, creatorId?: string) {
    const { context_path, creator_id, ...payload } = dto;
    return this.adminService.save(null, { ...payload, exercise_type: dto.exercise_type || 'DESCRIBE_PICTURE', status: 'DRAFT' } as SaveWritingAdminDto, creatorId);
  }

  async getAllWritingExercises(writingLevel?: string, exerciseType?: string, contextId?: string, grammarKnowledgeId?: string) {
    const cacheKey = `practice:cache:writing:list:${writingLevel || ''}:${exerciseType || ''}:${contextId || ''}:${grammarKnowledgeId || ''}`;
    const cached = await this.redisService.get<any[]>(cacheKey);
    if (cached) return cached;

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
    if (writingLevel) filter.cefr_level = writingLevel;
    if (exerciseType) filter.exercise_type = exerciseType;
    if (contextId) {
      const requestedContexts = parseCsvFilter(contextId);
      if (requestedContexts.length) {
        const descendantGroups = await Promise.all(
          requestedContexts.map(async (rawId) => {
            if (!this.contextService) return [rawId];
            try {
              const context = /^[a-f\d]{24}$/i.test(rawId)
                ? await this.contextService.getContextById(rawId)
                : await this.contextService.getContextByCode(rawId);
              if (!context) return [rawId];
              return await this.contextService.getContextDescendantIds(String(context._id));
            } catch {
              return [rawId];
            }
          }),
        );
        const uniqueIds = Array.from(new Set(descendantGroups.flat()));
        filter.context_id = { $in: uniqueIds };
      }
    }
    if (grammarKnowledgeId) {
      const requestedGrammarIds = parseCsvFilter(grammarKnowledgeId);
      if (requestedGrammarIds.length) {
        filter.$or = [
          { grammar_knowledge_id: { $in: requestedGrammarIds } },
          { target_grammar_knowledge_ids: { $in: requestedGrammarIds } },
        ];
      }
    }
    const rows = await this.exerciseModel.find(filter).sort({ created_at: -1 }).lean().exec();
    await this.redisService.set(cacheKey, rows, 120);
    return rows;
  }

  @ValidateObjectId()
  async getWritingExerciseById(id: string) {
    const exercise = await this.exerciseModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài viết ${id}`);
    return exercise;
  }

  private async prepareWriting(userId: string, dto: SubmitWritingSubmissionDto) {
    const { exercise_id, user_content } = dto;
    for (const id of [exercise_id, dto.parent_submission_id, dto.review_session_id, dto.session_id].filter(Boolean))
      if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID bài viết không hợp lệ');
    const exercise = await this.exerciseModel.findOne({ _id: exercise_id, status: 'PUBLISHED' }).lean();
    if (!exercise) throw new NotFoundException('Không tìm thấy bài viết');
    const parent = dto.parent_submission_id ? await this.submissionModel.findOne({ _id: dto.parent_submission_id, user_id: userId, exercise_id, isDeleted: { $ne: true } }).lean() : null;
    if (dto.parent_submission_id && !parent) throw new BadRequestException('Bản viết gốc không thuộc tài khoản hoặc bài tập này');
    const learning_targets = await this.writingSrs.learningTargets(userId, exercise, dto.review_session_id);
    const task: WritingTask = {
      grading_version: 'writing-v4',
      prompt_version: WRITING_PROMPT_VERSION,
      learning_targets,
      grading_standard: exercise.grading_standard || 'PRACTICAL', exercise_type: exercise.exercise_type,
      student_submission: user_content, task_prompt: exercise.prompt_text || exercise.title,
      writing_level: exercise.cefr_level || 'B1', rubric: exercise.rubric || {}, instruction: exercise.instruction_en || exercise.instruction_vi || '',
      source_text: exercise.source_text || '', reference_answer: exercise.reference_answer || '', alternative_answers: exercise.alternative_answers || [],
      keywords: exercise.keywords || [], target_grammar_structures: exercise.target_grammar_structures || [],
      task_requirements: exercise.task_requirements || [], image_description: exercise.image_description || '',
      ...(exercise.exercise_type === 'DESCRIBE_PICTURE' && exercise.prompt_image_id ? { task_image_id: String(exercise.prompt_image_id) } : {}),
      min_words: exercise.min_words || 0, max_words: exercise.max_words || 0, exercise_revision: exercise.revision || 0,
    };
    validateWritingTask(task);
    return { exercise, parent, task };
  }

  async writingGradingStatus(userId: string, requestId: string) {
    const request: any = await this.gradingRequests.findOne({ user_id: userId, request_id: requestId }).select('status request_id error error_code retryable').lean();
    if (!request) throw new NotFoundException('Không tìm thấy bài nộp của bạn');
    // The validated grade is durable before stats/SRS/notifications finish.
    // Show it immediately instead of keeping the learner waiting for those side effects.
    const result = await this.submissionModel.findOne({ user_id: userId, request_id: requestId }).lean();
    if (result) return result;
    const isQuotaExceeded =
      request.status === 'FAILED' &&
      (request.error_code === 'AI_QUOTA_EXCEEDED' || isAiQuotaExceededText(request.error));
    return {
      status: request.status === 'COMPLETED' ? 'PROCESSING' : request.status,
      request_id: requestId,
      error_code: isQuotaExceeded ? 'AI_QUOTA_EXCEEDED' : request.status === 'FAILED' ? request.error_code : undefined,
      quota_resets_at: isQuotaExceeded ? nextDailyAiResetIso() : undefined,
      error: request.status === 'FAILED' ? request.error : undefined,
      retryable: request.status === 'FAILED' ? request.retryable : undefined,
    };
  }

  async submitWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto) {
    const requestId = dto.request_id || randomUUID();
    const filter = { user_id: userId, request_id: requestId };
    let request = await this.gradingRequests.findOne(filter);
    if (request && (request.exercise_id !== dto.exercise_id || request.input.user_content !== dto.user_content || request.input.parent_submission_id !== dto.parent_submission_id || request.input.review_session_id !== dto.review_session_id))
      throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
    // Existing successful results are returned without calling AI or replaying completion events.
    const previous = await this.submissionModel.findOne(filter);
    if (previous) {
      if (String(previous.exercise_id) !== dto.exercise_id || previous.content !== dto.user_content) throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
      if (previous.get('grading_origin') !== 'TEACHER') await this.writingSrs.recordSafely(String(previous._id), userId);
      await this.gradingRequests.updateOne({ ...filter, status: { $ne: 'COMPLETED' } }, { $set: { status: 'COMPLETED', notification_pending: true, submission_id: String(previous._id) }, $unset: { error: 1 } });
      return previous;
    }
    if (!request) {
      const context = await this.prepareWriting(userId, dto);
      try { request = await this.gradingRequests.create({ ...filter, exercise_id: dto.exercise_id, input: { ...dto, request_id: requestId }, context }); }
      catch (error) {
        if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 11000) throw error;
        request = await this.gradingRequests.findOne(filter);
      }
    }
    if (request.input.user_content !== dto.user_content || request.input.parent_submission_id !== dto.parent_submission_id || request.input.review_session_id !== dto.review_session_id)
      throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
    if (dto.async_grading) {
      void this.processQueuedWriting();
      return this.writingGradingStatus(userId, requestId);
    }
    const token = randomUUID();
    const locked = await this.gradingRequests.findOneAndUpdate({ ...filter, $or: [
      { status: 'PENDING', 'support_review.status': { $nin: ['REQUESTED', 'CLAIMED'] } }, { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 180000) } },
    ] }, { $set: { status: 'PROCESSING', started_at: new Date(), processing_token: token } }, { new: true });
    if (!locked) {
      for (let wait = 0; wait < 40; wait++) {
        const completed = await this.submissionModel.findOne(filter);
        if (completed) return completed;
        const pending = await this.gradingRequests.findOne(filter).select('status').lean();
        if (pending?.status === 'FAILED') return this.writingGradingStatus(userId, requestId);
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      throw new ConflictException('Bài đang được chấm. Vui lòng thử lại sau');
    }
    const assertLease = async () => {
      if (!await this.gradingRequests.exists({ ...filter, processing_token: token, status: 'PROCESSING' })) throw new ConflictException('Lượt chấm đã được thay thế');
    };
    const heartbeat = setInterval(() => { void this.gradingRequests.updateOne({ ...filter, processing_token: token, status: 'PROCESSING' }, { $set: { started_at: new Date() } }).catch(() => {}); }, 30000);
    heartbeat.unref();
    try {
      const result = await this.gradeWritingSubmission(userId, locked.input as SubmitWritingSubmissionDto, locked.context, assertLease);
      await this.gradingRequests.updateOne({ ...filter, processing_token: token }, { $set: { status: 'COMPLETED', notification_pending: true, submission_id: String(result._id) }, $unset: { error: 1, error_code: 1, next_retry_at: 1, 'input.bypass_retry_cooldown': 1 } });
      return result;
    } catch (error) {
      const response = typeof (error as any)?.getResponse === 'function' ? ((error as any).getResponse() as Record<string, any>) : null;
      const errorCode = response?.error_code;
      // A failed interactive grade is terminal until the learner explicitly retries.
      // The original input/request ID remains available in History.
      const errorMessage =
        error instanceof ServiceUnavailableException || error instanceof ForbiddenException
          ? error.message
          : 'Chưa chấm được bài viết. Nội dung đã lưu để thử lại; chưa ghi nhận điểm.';
      await this.gradingRequests.updateOne(
        { ...filter, processing_token: token, status: 'PROCESSING' },
        { $set: { status: 'FAILED', notification_pending: true, error: errorMessage, retryable: true, ...(errorCode ? { error_code: errorCode } : {}) }, $unset: { next_retry_at: 1, 'input.bypass_retry_cooldown': 1 } },
      );
      throw error;
    } finally { clearInterval(heartbeat); }
  }

  @AiWorkflow('PRACTICE', 'WRITING', 'GRADING', a => ({ user_id: a[0], source_id: a[1]?.request_id, exercise_id: a[1]?.exercise_id }))
  private async gradeWritingSubmission(userId: string, dto: SubmitWritingSubmissionDto, frozen: any, assertLease: () => Promise<void>) {
    const { exercise_id, session_id, user_content, time_spent_seconds } = dto;
    if (dto.request_id) {
      const previous = await this.submissionModel.findOne({ user_id: userId, request_id: dto.request_id });
      if (previous) { if (String(previous.exercise_id) !== exercise_id || previous.content !== user_content || previous.review_session_id !== dto.review_session_id) throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác'); if (previous.get('grading_origin') !== 'TEACHER') await this.writingSrs.recordSafely(String(previous._id), userId); return this.submissionModel.findById(previous._id); }
    }
    const { exercise, parent } = frozen;
    const task: WritingTask = { ...frozen.task, grading_version: 'writing-v4', prompt_version: WRITING_PROMPT_VERSION };
    validateWritingTask(task);
    let evaluationResult: { _id: string; status: string; model_id: string; prompt_id?: string; output_data: unknown; provider_metrics?: { failure_code?: string } } | null = null;
    try {
      evaluationResult = await this.discoveryClientService.callService<{ _id: string; status: string; model_id: string; prompt_id?: string; output_data: unknown; provider_metrics?: { failure_code?: string } }>(
        'ai-service', `/ai/evaluations/evaluate/${userId}`, { method: 'POST', timeout: PRACTICE_WRITING_REQUEST_TIMEOUT_MS, throwOnHttpError: true,
          body: { exercise_id: String(exercise_id), exercise_title: exercise.title, source_service: 'PRACTICE', source_type: 'WRITING_SUBMISSION', source_id: dto.request_id || exercise_id, evaluation_type: 'WRITING', input_data: task, ...((dto as any).bypass_retry_cooldown ? { bypass_retry_cooldown: true } : {}) } });
    } catch (error) {
      if (error instanceof DiscoveryHttpError && (error.responseBody as any)?.error_code === 'WRITING_RETRY_LIMIT') {
        const aiMessage = typeof (error.responseBody as any)?.message === 'string' ? (error.responseBody as any).message : WRITING_RETRY_LIMIT_MESSAGE;
        throw new ServiceUnavailableException({ message: aiMessage, error_code: 'WRITING_RETRY_LIMIT', retryable: true });
      }
      if (error instanceof DiscoveryHttpError && error.status === 403) {
        const body = error.responseBody as Record<string, any> | null;
        const message = typeof body?.message === 'string' ? body.message : '';
        const quotaDenied = /hết.*(lượt|quota)|sử dụng hết|quota.exceeded/i.test(message);
        throw new ForbiddenException({
          statusCode: 403,
          error_code: quotaDenied ? 'AI_QUOTA_EXCEEDED' : 'AI_ACCESS_DENIED',
          message: quotaDenied
            ? 'Bạn đã hết lượt chấm Luyện viết gói Miễn phí hôm nay. Bài viết vẫn được lưu — lượt được làm mới lúc 0 giờ Việt Nam ngày mai hoặc bạn có thể nâng cấp VIP để chấm AI không giới hạn.'
            : message || 'Tài khoản chưa được phép chấm bài bằng AI. Bài viết vẫn được lưu; hãy kiểm tra quyền sử dụng AI.',
        });
      }
      evaluationResult = null;
    }
    if (!evaluationResult || evaluationResult.status !== 'COMPLETED') {
      if (evaluationResult?.provider_metrics?.failure_code === 'TASK_ASSESSMENT_UNRESOLVED') throw new ServiceUnavailableException(WRITING_TASK_REVIEW_MESSAGE);
      throw new ServiceUnavailableException({ message: WRITING_AI_UNAVAILABLE_MESSAGE, error_code: 'WRITING_AI_UNAVAILABLE' });
    }
    if (evaluationResult.prompt_id !== WRITING_PROMPT_VERSION)
      throw new ServiceUnavailableException('Dịch vụ chấm Writing đang chạy phiên bản cũ. Nội dung đã lưu; vui lòng thử lại sau khi hệ thống cập nhật.');
    let evalOutput: ReturnType<typeof validatedWritingResult>;
    try { evalOutput = validatedWritingResult(evaluationResult.output_data, task); }
    catch { throw new ServiceUnavailableException('Kết quả chấm chưa hợp lệ. Vui lòng thử lại; bài chưa được tính điểm.'); }
    await assertLease();
    const overallScore = evalOutput.overall_score;
    const criteriaScores = evalOutput.criteria_scores;

    const versionNumber = parent ? parent.version_number + 1 : 1;

    let submission;
    try { submission = await this.submissionModel.create({
      request_id: dto.request_id,
      task_snapshot: { ...task, title: exercise.title, prompt_image_id: exercise.prompt_image_id },
      original_ai_score: overallScore, original_ai_raw_score: evalOutput.raw_score,
      review_session_id: dto.review_session_id,
      writing_source: { title: exercise.title, cefr_level: exercise.cefr_level, grammar_knowledge_id: exercise.grammar_knowledge_id },
      classification_snapshot: { exercise_type: exercise.exercise_type, writing_level: exercise.cefr_level, context_id: exercise.context_id, context_path: [], target_grammar_ids: exercise.grammar_knowledge_id ? [exercise.grammar_knowledge_id] : [], cefr_level: exercise.cefr_level },
      user_id: userId,
      exercise_id,
      grading_standard: evalOutput.grading_standard, raw_score: evalOutput.raw_score, max_score: evalOutput.max_score,
      grading_version: evalOutput.grading_version, evaluation_id: String(evaluationResult._id), grading_model: evaluationResult.model_id,
      exercise_type: exercise.exercise_type, context_id: exercise.context_id,
      session_id,
      parent_submission_id: dto.parent_submission_id,
      version_number: versionNumber,
      scaffold_blocks: dto.scaffold_blocks || [],
      content: user_content,
      ai_evaluation: { ...evalOutput, evaluated_at: new Date() },
      overall_score: overallScore,
      task_achievement_score: criteriaScores.task_achievement ?? null,
      grammatical_accuracy_score: criteriaScores.grammatical_accuracy ?? null,
      lexical_resource_score: criteriaScores.lexical_resource ?? null,
      coherence_score: criteriaScores.coherence ?? null,
      naturalness_score: criteriaScores.naturalness ?? null,
      register_score: criteriaScores.register ?? null,
      writing_time_seconds: time_spent_seconds || 0,
      word_count: user_content.trim().split(/\s+/).filter(Boolean).length,
      estimated_cefr: (evalOutput as any).estimated_cefr || exercise.cefr_level || 'B1',
      status: 'COMPLETED',
    }); } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000 && dto.review_session_id) { const existingReview = await this.submissionModel.findOne({ user_id: userId, review_session_id: dto.review_session_id }); if (existingReview) { if (existingReview.content !== user_content) throw new ConflictException('Lượt ôn đã nộp nội dung khác'); await this.writingSrs.recordSafely(String(existingReview._id), userId); return this.submissionModel.findById(existingReview._id); } }
      if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 11000 || !dto.request_id) throw error;
      const existing = await this.submissionModel.findOne({ user_id: userId, request_id: dto.request_id });
      if (!existing || existing.content !== user_content || String(existing.exercise_id) !== exercise_id) throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
      await this.writingSrs.recordSafely(String(existing._id), userId);
      return this.submissionModel.findById(existing._id);
    }

    if (evalOutput.grading_standard === 'PRACTICAL' && Object.values(criteriaScores).every(value => value !== null)) {
      try {
        await this.profileService.updateWritingStats(userId, {
          grammar_score: criteriaScores.grammatical_accuracy!, vocabulary_score: criteriaScores.lexical_resource!, coherence_score: criteriaScores.coherence!,
          naturalness_score: criteriaScores.naturalness!, register_score: criteriaScores.register!, task_achievement_score: criteriaScores.task_achievement!,
          lexical_resource_score: criteriaScores.lexical_resource!, grammatical_accuracy_score: criteriaScores.grammatical_accuracy!, overall_score: overallScore,
        });
      } catch (error) { this.logger.warn('Không cập nhật được thống kê Writing sau khi chấm'); }
    }

    await this.outboxService.createEvent('user_queue', 'WRITING_COMPLETED', {
      event_id: `writing:${String(submission._id)}`,
      event: 'WRITING_COMPLETED',
      user_id: userId,
      exercise_id,
      submission_id: String(submission._id),
      domain: 'WRITING',
      grading_standard: evalOutput.grading_standard, raw_score: evalOutput.raw_score, max_score: evalOutput.max_score,
      overall_score: overallScore,
      duration_seconds: time_spent_seconds || 0,
    });

    await this.writingSrs.recordSafely(String(submission._id), userId);
    return this.submissionModel.findById(submission._id);
  }

  async getMySubmissions(
    userId: string,
    limit = 20,
    page = 1,
    filters?: {
      exerciseId?: string;
      gradingStandard?: string;
      writingLevel?: string;
      sortBy?: string;
    },
  ) {
    const safeLimit = Math.min(100, Math.max(1, Number.isFinite(limit) ? Number(limit) : 20));
    const safePage = Math.max(1, Number.isFinite(page) ? Number(page) : 1);
    const skip = (safePage - 1) * safeLimit;

    const query: Record<string, unknown> = { user_id: userId, isDeleted: { $ne: true } };
    if (filters?.exerciseId) {
      query.exercise_id = filters.exerciseId;
    }
    const standards = parseCsvFilter(filters?.gradingStandard);
    if (standards.length > 0) {
      if (standards.includes('PRACTICAL')) {
        query.grading_standard = { $in: [...standards, null] };
      } else {
        const standardFilter = toMongoStringFilter(standards);
        if (standardFilter) query.grading_standard = standardFilter;
      }
    }
    const writingLevels = parseCsvFilter(filters?.writingLevel);
    if (writingLevels.length > 0) {
      const toWritingLevel = (difficulty?: string, cefr?: string) => {
        if (difficulty === 'EASY' || cefr === 'A2') return 'BASIC';
        if (difficulty === 'HARD' || cefr === 'B2' || cefr === 'C1' || cefr === 'C2') return 'ADVANCED';
        return 'INTERMEDIATE';
      };
      const allExercises = await this.exerciseModel
        .find(filters?.exerciseId ? { _id: filters.exerciseId } : {})
        .select('_id difficulty_level cefr_level')
        .lean()
        .exec();
      const matchingIds = allExercises
        .filter((ex) => writingLevels.includes(toWritingLevel(ex.difficulty_level, ex.cefr_level)))
        .map((ex) => String(ex._id));
      query.exercise_id = { $in: matchingIds };
    }

    const sortSpec: Record<string, 1 | -1> =
      filters?.sortBy === 'highest_score'
        ? { overall_score: -1, created_at: -1 }
        : filters?.sortBy === 'lowest_score'
          ? { overall_score: 1, created_at: -1 }
          : { created_at: -1 };

    const [items, total] = await Promise.all([
      this.submissionModel
        .find(query)
        .sort(sortSpec)
        .skip(skip)
        .limit(safeLimit)
        .populate('exercise_id')
        .exec(),
      this.submissionModel.countDocuments(query).exec(),
    ]);

    const score_groups = await this.submissionModel.collection.aggregate([
      { $match: { user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true } } },
      { $group: { _id: { standard: { $ifNull: ['$grading_standard', 'PRACTICAL'] }, type: { $ifNull: ['$exercise_type', 'LEGACY'] }, version: { $ifNull: ['$grading_version', 'legacy'] }, max_score: { $ifNull: ['$max_score', 100] } }, count: { $sum: 1 }, average: { $avg: { $ifNull: ['$raw_score', '$overall_score'] } } } },
      { $sort: { '_id.standard': 1, '_id.type': 1, '_id.version': 1 } },
    ]).toArray();
    return {
      score_groups,
      items: items.map(item => {
        const row = item.toObject();
        return { ...row, teacher_review: teacherReviewSummary(row, ['WRITING']) };
      }),
      total,
      page: safePage,
      limit: safeLimit,
      total_pages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  async getSubmissionById(id: string, userId?: string) {
    const query: Record<string, unknown> = { _id: id, isDeleted: { $ne: true } };
    if (userId) query.user_id = userId;
    const submission = await this.submissionModel
      .findOne(query)
      .populate('exercise_id')
      .exec();

    if (!submission) {
      throw new NotFoundException(`Không tìm thấy bài nộp ${id}`);
    }

    return submission;
  }

  async getSubmissionComparison(id: string, userId?: string) {
    const v2 = await this.getSubmissionById(id, userId);
    if (!v2 || !v2.parent_submission_id) {
      return {
        has_comparison: false,
        message: 'Bài viết này không có phiên bản gốc (V1) để so sánh',
      };
    }

    const v1 = await this.submissionModel.findOne({ _id: v2.parent_submission_id, user_id: v2.user_id, exercise_id: v2.exercise_id, isDeleted: { $ne: true } }).exec();
    if (!v1) {
      return {
        has_comparison: false,
        message: 'Không tìm thấy phiên bản gốc (V1)',
      };
    }

    if ((v1.grading_standard || 'PRACTICAL') !== (v2.grading_standard || 'PRACTICAL') || v1.grading_version !== v2.grading_version) return { has_comparison: false, message: 'Hai bản dùng bộ chấm khác nhau; không so sánh chênh lệch điểm.' };
    const difference = (key: string) => typeof v1[key] === 'number' && typeof v2[key] === 'number' ? Math.round((v2[key] - v1[key]) * 10) / 10 : null;
    return {
      has_comparison: true,
      v1,
      v2,
      delta: {
        overall_score: difference('overall_score'),
        task_achievement_score: difference('task_achievement_score'),
        grammatical_accuracy_score: difference('grammatical_accuracy_score'),
        lexical_resource_score: difference('lexical_resource_score'),
        coherence_score: difference('coherence_score'),
        naturalness_score: difference('naturalness_score'),
        register_score: difference('register_score'),
        word_count: (v2.word_count || 0) - (v1.word_count || 0),
      },
    };
  }

  // ============================================================================
  // WRITING RECOMMENDATIONS (Option B - Weighted Scoring)
  // ============================================================================

  /**
   * Get personalized writing exercise recommendations for a user
   * Uses weighted scoring algorithm based on:
   * - User's weakest sub-skills
   * - User's weakest contexts
   * - Exercise type diversification
   * - Context diversification
   */
  async getRecommendations(userId: string, limit: number = 5): Promise<{
    recommendations: any[];
    analysis: any;
    total_available: number;
  }> {
    // Step 1: Analyze user's submissions
    const analysis = await this.analyzeUserSubmissions(userId);

    // Step 2: Get all available exercises (excluding already mastered ones)
    const excludeIds = analysis.submissions.map((s: any) => s.exercise_id?.toString() || s.exercise_id).filter(Boolean);
    const exerciseFilter: any = {
      status: 'PUBLISHED',
      _id: { $nin: excludeIds },
    };

    // Optional filters
    // exerciseFilter.context_id = contextId; // If user wants specific context
    // exerciseFilter.exercise_type = exerciseType; // If user wants specific type

    const availableExercises = await this.exerciseModel
      .find(exerciseFilter)
      .lean();

    const totalAvailable = availableExercises.length;

    // Step 3: Score and rank exercises using weighted algorithm
    const scoredExercises = this.scoreExercises(availableExercises, analysis);

    // Step 4: Take top N recommendations
    const recommendations = scoredExercises.slice(0, limit);

    return {
      recommendations,
      analysis,
      total_available: totalAvailable,
    };
  }

  /**
   * Analyze user's writing submissions to understand their performance
   * Returns comprehensive analysis of sub-skills, contexts, and patterns
   */
  private async analyzeUserSubmissions(userId: string): Promise<{
    submissions: any[];
    subScores: {
      task_achievement: number;
      coherence: number;
      lexical_resource: number;
      grammatical_accuracy: number;
      naturalness: number;
      register: number;
      overall: number;
      weakest_skill: string;
    };
    contextPerformance: Array<{
      context_id: string;
      context_name?: string;
      submission_count: number;
      avg_score: number;
      skills: any;
    }>;
    practicedContexts: string[];
    practicedTypes: string[];
    estimatedCefr: string;
    totalSubmissions: number;
  }> {
    // Get recent submissions (last 30)
    const submissions = await this.submissionModel
      .find({
        user_id: userId,
        status: 'COMPLETED',
        grading_standard: { $ne: 'TOEIC' },
        coherence_score: { $type: 'number' }, register_score: { $type: 'number' },
        isDeleted: { $ne: true },
      })
      .sort({ created_at: -1 })
      .limit(30)
      .lean();

    const totalSubmissions = submissions.length;

    // If no submissions, return default analysis
    if (totalSubmissions === 0) {
      return {
        submissions: [],
        subScores: {
          task_achievement: 0,
          coherence: 0,
          lexical_resource: 0,
          grammatical_accuracy: 0,
          naturalness: 0,
          register: 0,
          overall: 0,
          weakest_skill: 'coherence',
        },
        contextPerformance: [],
        practicedContexts: [],
        practicedTypes: [],
        estimatedCefr: 'B1',
        totalSubmissions: 0,
      };
    }

    // Calculate sub-score averages
    const calculateAvg = (field: string): number => {
      const values = submissions
        .map((s: any) => s[field] ?? 0)
        .filter((v: number) => Number.isFinite(v) && v >= 0);

      if (values.length === 0) return 0;
      return values.reduce((a: number, b: number) => a + b, 0) / values.length;
    };

    const subScores = {
      task_achievement: calculateAvg('task_achievement_score'),
      coherence: calculateAvg('coherence_score'),
      lexical_resource: calculateAvg('lexical_resource_score'),
      grammatical_accuracy: calculateAvg('grammatical_accuracy_score'),
      naturalness: calculateAvg('naturalness_score'),
      register: calculateAvg('register_score'),
      overall: calculateAvg('overall_score'),
      weakest_skill: '', // Will be set below
    };

    // Find weakest skill (exclude 'overall' and 'weakest_skill')
    type SubScoreKey = 'task_achievement' | 'coherence' | 'lexical_resource' | 'grammatical_accuracy' | 'naturalness' | 'register';
    const skillEntries: [SubScoreKey, number][] = [
      ['task_achievement', subScores.task_achievement],
      ['coherence', subScores.coherence],
      ['lexical_resource', subScores.lexical_resource],
      ['grammatical_accuracy', subScores.grammatical_accuracy],
      ['naturalness', subScores.naturalness],
      ['register', subScores.register],
    ];
    const weakestEntry = skillEntries.sort((a, b) => a[1] - b[1])[0];
    subScores.weakest_skill = weakestEntry[0];

    // Calculate estimated CEFR based on overall score
    const estimatedCefr = this.estimateCefrFromScore(subScores.overall);

    // Group by context
    const contextMap = new Map<string, {
      context_id: string;
      context_name?: string;
      submission_count: number;
      total_score: number;
      task_achievement_sum: number;
      coherence_sum: number;
      lexical_resource_sum: number;
      grammatical_accuracy_sum: number;
      naturalness_sum: number;
      register_sum: number;
    }>();

    for (const sub of submissions) {
      const contextId = sub.context_id ? String(sub.context_id).trim() : '';
      if (
        !contextId ||
        ['general', 'unknown', 'unclassified'].includes(contextId.toLowerCase())
      ) {
        continue;
      }
      if (!contextMap.has(contextId)) {
        contextMap.set(contextId, {
          context_id: contextId,
          submission_count: 0,
          total_score: 0,
          task_achievement_sum: 0,
          coherence_sum: 0,
          lexical_resource_sum: 0,
          grammatical_accuracy_sum: 0,
          naturalness_sum: 0,
          register_sum: 0,
        });
      }
      const ctx = contextMap.get(contextId)!;
      ctx.submission_count++;
      ctx.total_score += sub.overall_score || 0;
      ctx.task_achievement_sum += sub.task_achievement_score || 0;
      ctx.coherence_sum += sub.coherence_score || 0;
      ctx.lexical_resource_sum += sub.lexical_resource_score || 0;
      ctx.grammatical_accuracy_sum += sub.grammatical_accuracy_score || 0;
      ctx.naturalness_sum += (sub.naturalness_score || 0);
      ctx.register_sum += (sub.register_score || 0);
    }

    const contextPerformance = Array.from(contextMap.values()).map((ctx) => ({
      context_id: ctx.context_id,
      submission_count: ctx.submission_count,
      avg_score: Math.round((ctx.total_score / ctx.submission_count) * 10) / 10,
      skills: {
        task_achievement: Math.round((ctx.task_achievement_sum / ctx.submission_count) * 10) / 10,
        coherence: Math.round((ctx.coherence_sum / ctx.submission_count) * 10) / 10,
        lexical_resource: Math.round((ctx.lexical_resource_sum / ctx.submission_count) * 10) / 10,
        grammatical_accuracy: Math.round((ctx.grammatical_accuracy_sum / ctx.submission_count) * 10) / 10,
        naturalness: Math.round((ctx.naturalness_sum / ctx.submission_count) * 10) / 10,
        register: Math.round((ctx.register_sum / ctx.submission_count) * 10) / 10,
      },
    }));

    // Sort contexts by weakest (lowest avg_score)
    contextPerformance.sort((a, b) => a.avg_score - b.avg_score);

    // Get unique contexts and types practiced
    const practicedContexts = [...new Set<string>(submissions.map((s: any) => s.context_id).filter(Boolean) as string[])];
    const practicedTypes = [...new Set<string>(submissions.map((s: any) => s.exercise_type).filter(Boolean) as string[])];

    return {
      submissions,
      subScores,
      contextPerformance,
      practicedContexts,
      practicedTypes,
      estimatedCefr,
      totalSubmissions,
    };
  }

  /**
   * Score exercises using weighted recommendation algorithm
   * Higher score = more recommended for this user
   */
  private scoreExercises(
    exercises: any[],
    analysis: {
      subScores: { weakest_skill: string; overall: number };
      contextPerformance: Array<{ context_id: string; avg_score: number }>;
      practicedTypes: string[];
      practicedContexts: string[];
      estimatedCefr: string;
      submissions: any[];
    }
  ): any[] {
    // Get user's weakest context (if any)
    const weakContexts = analysis.contextPerformance
      .filter((c) => c.avg_score < 70)
      .map((c) => c.context_id);

    // Get all attempted exercise IDs with their scores
    const exerciseScoreMap = new Map<string, { attempts: number; bestScore: number }>();
    for (const sub of analysis.submissions) {
      const exId = sub.exercise_id?.toString() || sub.exercise_id;
      if (!exId) continue;

      const existing = exerciseScoreMap.get(exId);
      const score = sub.overall_score || 0;
      if (existing) {
        existing.attempts++;
        if (score > existing.bestScore) existing.bestScore = score;
      } else {
        exerciseScoreMap.set(exId, { attempts: 1, bestScore: score });
      }
    }

    const scoredExercises = exercises.map((exercise) => {
      let score = 50; // Base score

      // ===== BOOST FOR WEAKEST CONTEXT =====
      // If user is weak in this context, recommend more of it
      if (weakContexts.includes(exercise.context_id)) {
        const contextPerf = analysis.contextPerformance.find((c) => c.context_id === exercise.context_id);
        const weakness = contextPerf ? 70 - contextPerf.avg_score : 30;
        score += weakness * 0.8; // Up to +24 points for weakest context
      }

      // ===== BOOST FOR MATCHING WEAKEST SKILL =====
      // Map exercise type to primary skill it tests
      const skillByType = this.getExercisePrimarySkill(exercise.exercise_type);
      if (skillByType === analysis.subScores.weakest_skill) {
        score += 20; // Same skill as weakest
      }

      // ===== BOOST FOR SKILL-SPECIFIC EXERCISES =====
      // Extra boost if the exercise name/prompt mentions the weak skill
      const promptText = `${exercise.title || ''} ${exercise.prompt_text || ''} ${exercise.title_vi || ''}`.toLowerCase();
      const weakSkill = analysis.subScores.weakest_skill;
      if (this.skillMentionedInText(promptText, weakSkill)) {
        score += 15;
      }

      // ===== BOOST FOR CONTEXT DIVERSIFICATION =====
      // If user hasn't practiced this context, give moderate boost
      if (exercise.context_id && !analysis.practicedContexts.includes(exercise.context_id)) {
        score += 10;
      }

      // ===== BOOST FOR TYPE DIVERSIFICATION =====
      // If user hasn't practiced this exercise type, give moderate boost
      if (exercise.exercise_type && !analysis.practicedTypes.includes(exercise.exercise_type)) {
        score += 8;
      }

      // ===== BOOST FOR APPROPRIATE CEFR LEVEL =====
      // Match user's estimated level
      if (exercise.cefr_level === analysis.estimatedCefr) {
        score += 5;
      }

      // ===== DEDUCTION FOR DIFFICULT EXERCISES =====
      // If user is struggling (avg < 60), don't recommend hard exercises
      if (analysis.subScores.overall < 60 && exercise.difficulty_level === 'HARD') {
        score -= 15;
      }

      // ===== DEDUCTION FOR ALREADY MASTERED CONTEXTS =====
      // If user is very good at this context (avg > 85), not priority
      const goodContext = analysis.contextPerformance.find((c) => c.context_id === exercise.context_id);
      if (goodContext && goodContext.avg_score > 85) {
        score -= 20;
      }

      // ===== ADD RANDOMNESS =====
      // Small random factor to avoid same order every time
      score += Math.random() * 5;

      // ===== BUILD RECOMMENDATION OBJECT =====
      const userExData = exerciseScoreMap.get(exercise._id?.toString());
      const reason = this.determineRecommendationReason(exercise, analysis, weakContexts);
      const targetSkill = this.getTargetSkillForExercise(exercise, analysis);

      return {
        // Exercise data
        exercise_id: exercise._id?.toString(),
        title: exercise.title,
        title_vi: exercise.title_vi,
        exercise_type: exercise.exercise_type,
        context_id: exercise.context_id,
        context_name: exercise.context_name || exercise.context_id,
        cefr_level: exercise.cefr_level || 'B1',
        difficulty_level: exercise.difficulty_level,
        prompt_text: exercise.prompt_text,
        min_words: exercise.min_words,
        max_words: exercise.max_words,

        // Recommendation metadata
        reason,
        target_skill: targetSkill,
        confidence_score: Math.round(Math.max(0, Math.min(100, score))),
        expected_score: this.estimateExpectedScore(exercise, analysis),
        user_attempts: userExData?.attempts || 0,
        user_best_score: userExData?.bestScore,
      };
    });

    // Sort by confidence score (descending)
    scoredExercises.sort((a, b) => b.confidence_score - a.confidence_score);

    return scoredExercises;
  }

  /**
   * Map exercise type to its primary tested skill
   */
  private getExercisePrimarySkill(exerciseType?: string): string {
    if (!exerciseType) return 'overall';

    const skillMap: Record<string, string> = {
      // Grammar-focused
      WORD_REORDERING: 'grammatical_accuracy',
      SENTENCE_REWRITING: 'grammatical_accuracy',
      SENTENCE_TRANSFORMATION: 'grammatical_accuracy',
      PARAGRAPH_COMPLETION: 'grammatical_accuracy',

      // Vocabulary-focused
      DESCRIBE_PICTURE: 'lexical_resource',
      WRITE_REVIEW: 'lexical_resource',
      WRITE_STORY: 'lexical_resource',

      // Coherence-focused
      WRITE_EMAIL: 'coherence',
      WRITE_MESSAGE: 'coherence',
      PARAGRAPH_WRITING: 'coherence',

      // Task achievement-focused
      EXPRESS_OPINION: 'task_achievement',
      GUIDED_WRITING: 'task_achievement',
      SUMMARIZE_TEXT: 'task_achievement',
    };

    return skillMap[exerciseType] || 'overall';
  }

  /**
   * Check if a skill is mentioned in the exercise text
   */
  private skillMentionedInText(text: string, skill: string): boolean {
    const skillKeywords: Record<string, string[]> = {
      coherence: ['coherence', 'cohesion', 'link', 'connect', 'flow', 'mạch lạc', 'liên kết', 'kết nối'],
      grammatical_accuracy: ['grammar', 'grammatical', 'sentence', 'structure', 'ngữ pháp', 'câu'],
      lexical_resource: ['vocabulary', 'word', 'lexical', 'từ vựng', 'từ'],
      task_achievement: ['topic', 'content', 'idea', 'main', 'chủ đề', 'nội dung', 'ý'],
      naturalness: ['natural', 'idiom', 'phrasal', 'tự nhiên'],
      register: ['formal', 'informal', 'tone', 'style', 'formal', 'hình thức', 'phong cách'],
    };

    const keywords = skillKeywords[skill] || [];
    return keywords.some((kw) => text.includes(kw));
  }

  /**
   * Determine the primary reason for recommending this exercise
   */
  private determineRecommendationReason(
    exercise: any,
    analysis: any,
    weakContexts: string[]
  ): string {
    // New user with no submissions
    if (analysis.totalSubmissions === 0) {
      return 'new_user';
    }

    // User is weak in this context
    if (weakContexts.includes(exercise.context_id)) {
      const contextPerf = analysis.contextPerformance.find((c: any) => c.context_id === exercise.context_id);
      if (contextPerf && this.getExercisePrimarySkill(exercise.exercise_type) === analysis.subScores.weakest_skill) {
        return 'same_skill_context';
      }
      return 'weakest_context';
    }

    // Matches user's weakest skill
    if (this.getExercisePrimarySkill(exercise.exercise_type) === analysis.subScores.weakest_skill) {
      return 'weakest_skill';
    }

    // New context for diversification
    if (exercise.context_id && !analysis.practicedContexts.includes(exercise.context_id)) {
      return 'diversify_context';
    }

    // New exercise type for diversification
    if (exercise.exercise_type && !analysis.practicedTypes.includes(exercise.exercise_type)) {
      return 'diversify_skill';
    }

    return 'skill_improvement';
  }

  /**
   * Get the target skill user should focus on for this exercise
   */
  private getTargetSkillForExercise(exercise: any, analysis: any): string | undefined {
    if (analysis.totalSubmissions === 0) return undefined;

    const primarySkill = this.getExercisePrimarySkill(exercise.exercise_type);
    if (primarySkill !== 'overall') return primarySkill;

    // For exercises that test multiple skills, target the weakest
    return analysis.subScores.weakest_skill;
  }

  /**
   * Estimate expected score for an exercise based on user's history
   */
  private estimateExpectedScore(exercise: any, analysis: any): number {
    if (analysis.totalSubmissions === 0) return 70; // Default for new users

    const contextPerf = analysis.contextPerformance.find((c: any) => c.context_id === exercise.context_id);
    if (contextPerf) {
      return contextPerf.avg_score;
    }

    // If new context, use overall average adjusted by difficulty
    let baseScore = analysis.subScores.overall;
    if (exercise.difficulty_level === 'EASY') baseScore += 5;
    if (exercise.difficulty_level === 'HARD') baseScore -= 5;

    return Math.round(Math.max(40, Math.min(95, baseScore)));
  }

  /**
   * Estimate CEFR level from average score
   */
  private estimateCefrFromScore(avgScore: number): string {
    if (avgScore >= 90) return 'C2';
    if (avgScore >= 80) return 'C1';
    if (avgScore >= 70) return 'B2';
    if (avgScore >= 60) return 'B1';
    if (avgScore >= 50) return 'A2';
    return 'A1';
  }
}
