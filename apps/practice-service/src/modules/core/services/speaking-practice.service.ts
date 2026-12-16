import { speakingGradingFailure, speakingRetryPlan } from '@libs/common/src/utils/speaking-grading-failure.util';
import { speakingCapacity } from '@libs/config/src/speaking-capacity.config';
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION, currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { archiveSubmittedInput, hydrateSubmittedInput, RECORDING_RETENTION_MS } from '@libs/common/src/utils/submitted-recording.util';
import { createHash } from 'crypto';
import { teacherReviewSummary } from '@libs/common/src/utils/teacher-review-summary.util';
import { SpeakingGradingRequest, SpeakingGradingRequestModel } from '../schemas/speaking-grading-request.schema';
import { validatedSpeakingResult, SPEAKING_UNAVAILABLE_MESSAGE, SPEAKING_QUOTA_EXCEEDED_MESSAGE, SPEAKING_ACCESS_DENIED_MESSAGE } from '@libs/common/src/utils/speaking-grading.util';
// Service quản lý bài tập luyện nói và chấm điểm AI.


import { Injectable, Logger, NotFoundException, Inject, forwardRef, ServiceUnavailableException, BadRequestException, ConflictException, OnModuleInit, OnModuleDestroy, ForbiddenException, Optional } from '@nestjs/common';
import { parseCsvFilter } from '@libs/common/src/utils/multi-filter.util';
import { ContextService } from '../../taxonomy/services/context.service';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { OutboxService, RedisService, ValidateObjectId, normalizeToRelativePath } from '@libs/common/src';
import {
  isAiQuotaExceededText,
  nextMonthlyAiResetIso,
} from '@libs/common/src/utils/ai-quota-reset.util';
import { DiscoveryClientService, DiscoveryHttpError } from '@libs/config/src';
import { SpeakingExercise, SpeakingExerciseModel } from '../schemas/speaking-exercise.schema';
import { SpeakingAttempt, SpeakingAttemptModel } from '../schemas/speaking-attempt.schema';
import { SpeakingAnalysis, SpeakingAnalysisModel } from '../schemas/speaking-analysis.schema';
import { CreateSpeakingExerciseDto, SubmitSpeakingAttemptDto } from '../dto/speaking-exercise.dto';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserSpeakingProfileService } from './user-speaking-profile.service';
import { v4 as uuidv4 } from 'uuid';
import { SpeakingAdminService, SpeakingTargetLookupContext } from './speaking-admin.service';
import { speakingPolicy, applySpeakingRubric, assessedDialogueTurns, validateDialogueInput, speakingAudio } from './speaking-policy';
import { DIALOGUE_ASSESSMENT_VERSION, dialogueRubric, validatedDialogueAssessment } from '@libs/common/src/utils/speaking-dialogue-grading.util';
import { SpeakingSessionDto, SpeakingTakeDto } from '../dto/speaking-session.dto';
import { SaveSpeakingAdminDto } from '../dto/speaking-admin.dto';
import { SrsService } from '../../srs/services/srs.service';

export type SpeakingSrsSourceType = 'PRACTICE' | 'EXAM' | 'COURSE';

export interface ExternalSpeakingSrsEntry {
  submission_id: string;
  exercise_id: string;
  exercise_title: string;
  exercise_type?: string;
  cefr_level?: string;
  prompt_text_en?: string;
  context_id?: string | null;
  observed_at?: string;
  overall_score: number;
  pronunciation_score?: number | null;
  learning_issues?: any[];
  mispronounced_words?: any[];
  grammar_errors?: any[];
  vocabulary_errors?: any[];
  source_meta?: Record<string, any>;
}

export interface ExternalSpeakingSrsIngestPayload {
  event_id: string;
  user_id: string;
  source_type: 'EXAM' | 'COURSE';
  entries: ExternalSpeakingSrsEntry[];
}

const SPEAKING_OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const EXTERNAL_SPEAKING_SRS_EVENT_RE = /^(?:exam|course)-speaking-srs:[a-f\d]{24}$/i;

@Injectable()
export class SpeakingPracticeService implements OnModuleInit, OnModuleDestroy {
  private gradingTimer?: ReturnType<typeof setInterval>;
  private archiveTimer?: ReturnType<typeof setInterval>;
  private archiveRunning = false;
  private gradingWorkers = 0;
  private stopping = false;
  private readonly activeJobIds = new Set<string>();
  private get maxGradingWorkers() { return speakingCapacity(key => this.configService?.get?.(key)).workers; }
  onModuleInit() { const c = speakingCapacity(key => this.configService?.get?.(key)); this.logger.log(`SPEAKING_CAPACITY: workers=${c.workers}, turns_per_job=${c.turns}, azure=${c.azure}, gemini=${c.gemini}`); this.archiveTimer = setInterval(() => void this.backfillRecordings(), 60000); this.archiveTimer.unref(); this.gradingTimer = setInterval(() => { void this.processQueuedSpeaking().catch(() => this.logger.warn('Speaking queue temporarily unavailable')); }, 1000); this.gradingTimer.unref(); }
  onModuleDestroy() { this.stopping = true; if (this.archiveTimer) clearInterval(this.archiveTimer); if (this.gradingTimer) clearInterval(this.gradingTimer); }

  async processQueuedSpeaking() {
    while (!this.stopping && this.gradingWorkers < this.maxGradingWorkers) {
      let job: any = null;
      try {
        job = await this.gradingRequests.findOne({
          _id: { $nin: Array.from(this.activeJobIds) },
          'input.async_grading': true,
          'support_review.status': { $nin: ['REQUESTED', 'CLAIMED', 'RESOLVED'] },
          next_grading_at: { $not: { $gt: new Date() } },
          $or: [{ status: 'PENDING' }, { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 180000) } }],
        }).sort({ createdAt: 1 }).lean();
      } catch {
        return;
      }
      if (this.stopping || !job) return;
      const jobId = String(job._id);
      this.activeJobIds.add(jobId);
      this.gradingWorkers++;
      void this.submitSpeakingAttempt(job.user_id, { ...job.input, async_grading: false } as SubmitSpeakingAttemptDto, undefined, true)
        .catch(() => { this.logger.warn('Speaking job did not complete; recording retained for retry'); })
        .finally(() => {
          this.activeJobIds.delete(jobId);
          this.gradingWorkers--;
          void this.processQueuedSpeaking();
        });
    }
  }

  async speakingGradingStatus(userId: string, requestId: string) {
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new BadRequestException('Mã nộp bài không hợp lệ');
    const request = await this.gradingRequests.findOne({ user_id: userId, request_id: requestId }).lean();
    if (!request) throw new NotFoundException('Không tìm thấy bài chờ chấm');
    if (request.status === 'COMPLETED') {
      const attempt = await this.speakingAttemptModel.findOne({ user_id: userId, request_id: requestId }).lean();
      if (attempt) return { status: 'COMPLETED', request_id: requestId, attempt, analysis: await this.speakingAnalysisModel.findById(attempt.analysis_id).lean() };
    }
    const isQuotaExceeded =
      request.status === 'FAILED' &&
      (request.error_code === 'AI_QUOTA_EXCEEDED' || isAiQuotaExceededText(request.error));
    return { status: request.status, request_id: requestId, completed_turns: request.completed_turns || [], pending_turns: request.pending_turns || [],
      next_grading_at: request.next_grading_at, grading_attempts: request.grading_attempts,
      error_code: isQuotaExceeded ? 'AI_QUOTA_EXCEEDED' : request.status === 'FAILED' ? request.error_code : undefined,
      quota_resets_at: isQuotaExceeded ? nextMonthlyAiResetIso() : undefined,
      error: request.status === 'FAILED' ? isQuotaExceeded ? SPEAKING_QUOTA_EXCEEDED_MESSAGE : request.error_code === 'AI_ACCESS_DENIED' ? SPEAKING_ACCESS_DENIED_MESSAGE : request.error || SPEAKING_UNAVAILABLE_MESSAGE : undefined };
  }
  private sessionIndex?: Promise<string>;
  private readonly describePictureCache = new Map<string, { expires: number; image: { data: string; mime_type: string } }>();
  private readonly describePicturePending = new Map<string, Promise<{ data: string; mime_type: string } | undefined>>();
  private readonly logger = new Logger(SpeakingPracticeService.name);

  constructor(
    @InjectModel(SpeakingExercise.name) private readonly speakingModel: SpeakingExerciseModel,
    @InjectModel(SpeakingAttempt.name) private readonly speakingAttemptModel: SpeakingAttemptModel,
    @InjectModel(SpeakingAnalysis.name) private readonly speakingAnalysisModel: SpeakingAnalysisModel,
    private readonly outboxService: OutboxService,
    private readonly profileService: UserPracticeProfileService,
    private readonly speakingProfileService: UserSpeakingProfileService,
    private readonly configService: ConfigService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly speakingAdminService: SpeakingAdminService,
    @Inject(forwardRef(() => SrsService))
    private readonly srsService: SrsService,
    @InjectModel(SpeakingGradingRequest.name) private readonly gradingRequests: SpeakingGradingRequestModel,
    private readonly redisService: RedisService,
    @Optional() private readonly contextService?: ContextService,
  ) { }

  private recordingSessions() { return this.gradingRequests.db.collection<any>('speaking_recording_sessions'); }

  async startRecordingSession(userId: string, dto: SpeakingSessionDto) {
    const exercise = await this.speakingModel.findOne({ _id: dto.exercise_id, status: 'PUBLISHED' }).lean();
    if (!exercise) throw new NotFoundException('Không tìm thấy bài nói đã xuất bản');
    const collection = this.recordingSessions();
    this.sessionIndex ??= collection.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
    await this.sessionIndex;
    const policy = speakingPolicy(exercise, dto.difficulty_chosen);
    const turns = exercise.exercise_type === 'SHORT_DIALOGUE' ? exercise.dialogue_scenario?.turns.filter(t => t.speaker === 'USER').map(t => t.turn_number) || [] : [0];
    const row = { _id: dto.recording_session_id, user_id: userId, exercise_id: dto.exercise_id, difficulty: dto.difficulty_chosen, policy, exercise_snapshot: exercise, counts: Object.fromEntries(turns.map(t => [`turn_${t}`, 0])), takes: [], created_at: new Date(), expires_at: new Date(Date.now() + 86400000) };
    try { await collection.insertOne(row); } catch (error) { if (error.code !== 11000) throw error; }
    const saved = await collection.findOne({ _id: dto.recording_session_id, user_id: userId, exercise_id: dto.exercise_id, difficulty: dto.difficulty_chosen, expires_at: { $gt: new Date() } });
    if (!saved) throw new ConflictException('Phiên luyện không hợp lệ');
    return { recording_session_id: saved._id, policy: saved.policy, counts: saved.counts };
  }

  async reserveRecordingTake(userId: string, id: string, dto: SpeakingTakeDto) {
    const collection = this.recordingSessions();
    const filter = { _id: id, user_id: userId, expires_at: { $gt: new Date() }, submitted_request_id: { $exists: false } };
    const session = await collection.findOne(filter);
    const key = `turn_${dto.turn_number}`;
    if (!session || !(key in session.counts)) throw new BadRequestException('Phiên hoặc lượt thoại không hợp lệ');
    const existing = session.takes.find(t => t.id === dto.recording_take_id);
    if (existing) { if (existing.turn_number !== dto.turn_number) throw new ConflictException('Mã thu âm đã dùng'); return { recording_take_id: existing.id, count: session.counts[key] }; }
    const result = await collection.updateOne({ ...filter, [`counts.${key}`]: { $lt: session.policy.max_record_attempts }, 'takes.id': { $ne: dto.recording_take_id } }, { $inc: { [`counts.${key}`]: 1 }, $push: { takes: { id: dto.recording_take_id, turn_number: dto.turn_number, at: new Date() } } } as any);
    if (!result.modifiedCount) {
      const retry = await collection.findOne(filter);
      if (!retry?.takes.some(t => t.id === dto.recording_take_id && t.turn_number === dto.turn_number)) throw new BadRequestException('Đã hết số lần thu âm cho lượt này');
    }
    const saved = await collection.findOne(filter);
    return { recording_take_id: dto.recording_take_id, count: saved?.counts[key] };
  }

  private async validateRecordingSession(userId: string, dto: SubmitSpeakingAttemptDto, requestId: string) {
    if (!dto.recording_session_id) return null;
    const collection = this.recordingSessions();
    const session = await collection.findOne({ _id: dto.recording_session_id, user_id: userId, exercise_id: dto.exercise_id, difficulty: dto.difficulty_chosen, expires_at: { $gt: new Date() } });
    if (!session) throw new BadRequestException('Phiên luyện đã hết hạn hoặc không thuộc bài này');
    const turns = session.exercise_snapshot.exercise_type === 'SHORT_DIALOGUE' ? session.exercise_snapshot.dialogue_scenario.turns.filter(t => t.speaker === 'USER').map(t => t.turn_number) : [0];
    if (session.exercise_snapshot.exercise_type === 'SHORT_DIALOGUE') validateDialogueInput(session.exercise_snapshot, dto, session.policy.response_time_seconds);
    for (const turn of turns) {
      const input = turn === 0 ? dto : dto.dialogue_turns_results?.find(t => t.turn_number === turn);
      if (!input || !session.takes.some(t => t.id === input.recording_take_id && t.turn_number === turn)) throw new BadRequestException('Lượt thu âm chưa được cấp phép');
      const seconds = input.speaking_duration_seconds ?? (turn === 0 || turns.length === 1 ? dto.recording_duration_seconds ?? 0 : undefined);
      if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) throw new BadRequestException('Thời lượng bản thu không hợp lệ');
      if (seconds > session.policy.response_time_seconds + 2) throw new BadRequestException('Bản thu vượt thời gian cho phép');
    }
    const locked = await collection.updateOne({ _id: session._id, $or: [{ submitted_request_id: { $exists: false } }, { submitted_request_id: requestId }] }, { $set: { submitted_request_id: requestId } });
    if (!locked.matchedCount) throw new ConflictException('Phiên này đã nộp bài');
    return session.exercise_snapshot;
  }

  async createSpeakingExercise(dto: CreateSpeakingExerciseDto, creatorId?: string) {
    const { context_path: _path, creator_id: _creator, ...content } = dto;
    return this.speakingAdminService.save(null, { ...content, status: 'PUBLISHED' } as SaveSpeakingAdminDto, creatorId);
  }

  async getAllSpeakingExercises(exerciseType?: string, contextId?: string, cefrLevel?: string, difficultyLevel?: string, grammarKnowledgeId?: string) {
    const cacheKey = `practice:cache:speaking:list:${exerciseType || ''}:${contextId || ''}:${cefrLevel || ''}:${difficultyLevel || ''}:${grammarKnowledgeId || ''}`;
    const cached = await this.redisService.get<any[]>(cacheKey);
    if (cached) return cached;

    const filter: Record<string, unknown> = { status: 'PUBLISHED' };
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
    if (cefrLevel) filter.cefr_level = cefrLevel;
    if (difficultyLevel) filter.difficulty_level = difficultyLevel;
    if (grammarKnowledgeId) {
      const requestedGrammarIds = grammarKnowledgeId
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      if (requestedGrammarIds.length) {
        const grammarIds = requestedGrammarIds.flatMap((id) =>
          Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
        );
        filter.$or = [
          { grammar_knowledge_id: { $in: grammarIds } },
          { target_grammar_knowledge_ids: { $in: grammarIds } },
        ];
      }
    }
    const rows = await this.speakingModel.find(filter).sort({ created_at: -1 }).lean();

    const uniqueIds = [...new Set<string>(rows.flatMap(row => row.target_phonetics_knowledge_ids || []).filter(Boolean).map(String))];
    const labelMap = new Map<string, string>();
    if (uniqueIds.length > 0) {
      const validObjectIds = uniqueIds.filter(id => /^[a-f\d]{24}$/i.test(id)).map(id => new Types.ObjectId(id));
      const orClauses: Record<string, unknown>[] = [{ ipa_symbol: { $in: uniqueIds } }, { code: { $in: uniqueIds } }];
      if (validObjectIds.length > 0) orClauses.unshift({ _id: { $in: validObjectIds } });
      const phoneticsDocs = await this.speakingModel.db
        .collection('phonetics_knowledge')
        .find({ isDeleted: { $ne: true }, status: 'ACTIVE', $or: orClauses }, { projection: { name_en: 1, name_vi: 1, code: 1, ipa_symbol: 1 } })
        .toArray();
      for (const doc of phoneticsDocs) {
        const label = doc.name_en || doc.name_vi || doc.ipa_symbol || doc.code;
        if (!label) continue;
        if (doc._id) labelMap.set(String(doc._id), label);
        if (doc.code) labelMap.set(String(doc.code), label);
        if (doc.ipa_symbol) labelMap.set(String(doc.ipa_symbol), label);
      }
    }

    const output = rows.map(row => {
      const ids = row.target_phonetics_knowledge_ids || [];
      return {
        ...row,
        target_phonetics_labels: ids.map(id => labelMap.get(id)).filter((v): v is string => Boolean(v)),
      };
    });
    await this.redisService.set(cacheKey, output, 120);
    return output;
  }

  @ValidateObjectId()
  async getSpeakingExerciseById(id: string) {
    const exercise = await this.speakingModel.findOne({ _id: id, status: 'PUBLISHED' }).exec();
    if (!exercise) throw new NotFoundException(`Không tìm thấy bài nói ${id}`);
    return exercise;
  }

  /**
   * Bóc băng âm thanh qua Whisper.cpp HTTP Server
   */
  async transcribeAudioWithWhisper(audioBuffer: Buffer): Promise<{ transcript: string; wordCount: number }> {
    let whisperTranscript = '';
    const whisperRawUrl = this.configService.get<string>('WHISPER_URL')?.trim();
    if (!whisperRawUrl) {
      return { transcript: '', wordCount: 0 };
    }
    const whisperEndpoint = whisperRawUrl.endsWith('/inference')
      ? whisperRawUrl
      : `${whisperRawUrl.replace(/\/+$/, '')}/inference`;

    try {
      const formData = new FormData();
      const audioBlob = new Blob([new Uint8Array(audioBuffer)], { type: 'audio/wav' });
      formData.append('file', audioBlob, 'speaking_input.wav');
      formData.append('temperature', '0.0');
      formData.append('response_format', 'json');

      const res = await fetch(whisperEndpoint, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const json: any = await res.json();
        if (json?.text) {
          whisperTranscript = String(json.text).trim();
        }
      }
    } catch (err) {
      this.logger.warn(`Whisper transcription service unavailable, falling back: ${err}`);
    }

    const cleanWords = whisperTranscript
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0);

    return {
      transcript: whisperTranscript,
      wordCount: cleanWords.length,
    };
  }

  /** Archive submitted audio only; recorder previews never enter this path. */
  @AiStage('AUDIO_ARCHIVE', 'MEDIA')
  private async archiveRequest(request: any) {
    if (request.recordings?.length) return request;
    let input = request.input;
    if (!input) {
      const attempt: any = await this.speakingAttemptModel.findOne({ user_id: request.user_id, request_id: request.request_id }).lean();
      if (!attempt) throw new Error('NO_SUBMITTED_AUDIO');
      input = { exercise_id: request.exercise_id, audio_url: attempt.audio_url, recording_storage_key: attempt.recording_storage_key,
        dialogue_turns_results: attempt.dialogue_turns_results?.length ? attempt.dialogue_turns_results : undefined };
    }
    if (request.exercise_snapshot?.exercise_type === 'SHORT_DIALOGUE') {
      const learnerTurns = new Set((request.exercise_snapshot.dialogue_scenario?.turns || []).filter((row: any) => row.speaker === 'USER').map((row: any) => row.turn_number));
      input = { ...input, dialogue_turns_results: (input.dialogue_turns_results || []).filter((row: any) => learnerTurns.has(row.turn_number)) };
    }
    const archived = await archiveSubmittedInput(this.discoveryClientService, 'PRACTICE', request.user_id, String(request.exercise_id), request.request_id, input);
    const update: any = { recordings: archived.refs, audio_archived_at: new Date() };
    if (request.status !== 'COMPLETED') update.input = archived.input;
    await this.gradingRequests.collection.updateOne({ _id: request._id }, { $set: update, ...(request.status === 'COMPLETED' ? { $unset: { input: '' } } : {}) });
    await this.attachArchivedAttempt({ ...request, ...update });
    void this.compactArchivedRequest(request).catch(() => {});
    return { ...request, ...update, input: archived.input };
  }

  private async attachArchivedAttempt(request: any) {
    const attempt: any = await this.speakingAttemptModel.findOne({ user_id: request.user_id, request_id: request.request_id }).select('_id').lean();
    if (attempt) {
      await this.speakingAttemptModel.collection.updateOne({ _id: attempt._id }, { $set: { recording_refs: request.recordings } });
      for (const ref of request.recordings) {
        const key = ref.turn_number === 0 ? '' : 'dialogue_turns_results.$[turn].';
        await this.speakingAttemptModel.collection.updateOne({ _id: attempt._id }, { $set: {
          [`${key}audio_url`]: ref.storage_key, [`${key}recording_storage_key`]: ref.storage_key, [`${key}recording_media_id`]: ref.media_id,
        } }, ref.turn_number === 0 ? {} : { arrayFilters: [{ 'turn.turn_number': ref.turn_number }] });
      }
    }
    await this.gradingRequests.collection.updateOne({ _id: request._id }, { $set: { audio_refs_attached_at: new Date() } });
  }

  private async compactArchivedRequest(request: any) {
    const result = await this.discoveryClientService.callService<any>('ai-service', '/ai/internal/submitted-recordings/compact', { method: 'POST', timeout: 10000,
      body: { user_id: request.user_id, source_service: 'PRACTICE', source_id: request.request_id } });
    if (result?.compacted) await this.gradingRequests.collection.updateOne({ _id: request._id }, { $set: { audio_ai_compacted_at: new Date() } });
  }

  private async backfillRecordings() {
    if (this.stopping || this.archiveRunning) return;
    this.archiveRunning = true;
    try {
      const rows = await this.gradingRequests.collection.find({ status: { $in: ['COMPLETED', 'FAILED'] }, $and: [
        { $or: [{ recordings: { $exists: false } }, { audio_refs_attached_at: { $exists: false } }, { audio_ai_compacted_at: { $exists: false } }] },
        { $or: [{ audio_archive_retry_at: { $exists: false } }, { audio_archive_retry_at: { $lte: new Date() } }] }] }).sort({ createdAt: 1 }).limit(5).toArray();
      for (const row of rows) {
        try { const archived = await this.archiveRequest(row); await this.attachArchivedAttempt(archived); await this.compactArchivedRequest(archived); }
        catch { await this.gradingRequests.collection.updateOne({ _id: row._id }, { $set: { audio_archive_retry_at: new Date(Date.now() + 86400000) } }); }
      }
    } catch { this.logger.warn('Submitted audio migration will retry; original data retained'); }
    finally { this.archiveRunning = false; }
  }

  @AiWorkflow('PRACTICE', 'SPEAKING', 'GRADING', a => ({ user_id: a[0], source_id: a[1]?.request_id, exercise_id: a[1]?.exercise_id, skip: a[1]?.async_grading === true }))
  async submitSpeakingAttempt(userId: string, dto: SubmitSpeakingAttemptDto, fileBuffer?: Buffer, internalJob = false) {
    if (dto.dialogue_turns_results && (!Array.isArray(dto.dialogue_turns_results) || dto.dialogue_turns_results.some(turn => !turn || typeof turn !== 'object'))) throw new BadRequestException('Dữ liệu lượt thoại không hợp lệ');
    const requestId = dto.request_id || (dto.recording_session_id
      ? createHash('sha256').update(`${userId}\n${dto.recording_session_id}\n${dto.exercise_id}`).digest('hex') : uuidv4());
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new BadRequestException('Mã nộp bài không hợp lệ');
    const filter = { user_id: userId, request_id: requestId };
    const contentHash = createHash('sha256').update(JSON.stringify({ exercise_id: dto.exercise_id, audio: fileBuffer ? fileBuffer.toString('base64') : dto.audio_data, turns: dto.dialogue_turns_results || [] })).digest('hex');
    let request = await this.gradingRequests.findOne(filter);
    if (request && request.exercise_id !== dto.exercise_id) throw new ConflictException('Mã nộp bài đã dùng cho bài tập khác');
    if (!internalJob && request?.content_hash && request.content_hash !== contentHash) throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
    if (!request) {
      const current = await this.speakingModel.findOne({ _id: dto.exercise_id, status: 'PUBLISHED' }).lean();
      if (!dto.recording_session_id) throw new BadRequestException('Hãy bắt đầu phiên luyện trước khi thu âm');
      const exercise = await this.validateRecordingSession(userId, dto, requestId) || current;
      if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói đã xuất bản');
      const input = { ...dto, request_id: requestId, audio_data: fileBuffer ? fileBuffer.toString('base64') : dto.audio_data };
      if (JSON.stringify(input).length > 11 * 1024 * 1024) throw new BadRequestException('Bản ghi âm quá lớn. Vui lòng dùng audio tối đa 8MB.');
      const taskExercise = currentSpeakingTask(exercise);
      const snapshot = exercise.exercise_type === 'SHORT_DIALOGUE'
        ? { ...taskExercise, authored_rubric: exercise.rubric || {}, rubric: dialogueRubric(exercise.rubric), dialogue_assessment_version: DIALOGUE_ASSESSMENT_VERSION }
        : taskExercise;
      const learnerTurns = exercise.exercise_type === 'SHORT_DIALOGUE'
        ? new Set((exercise.dialogue_scenario?.turns || []).filter((turn: any) => turn.speaker === 'USER').map((turn: any) => turn.turn_number)) : null;
      const submittedInput = learnerTurns ? { ...input, dialogue_turns_results: (input.dialogue_turns_results || []).filter(turn => learnerTurns.has(turn.turn_number)) } : input;
      const archived = await archiveSubmittedInput(this.discoveryClientService, 'PRACTICE', userId, String(dto.exercise_id), requestId, submittedInput);
      try { request = await this.gradingRequests.create({ ...filter, exercise_id: dto.exercise_id, input: archived.input,
        recordings: archived.refs, audio_archived_at: new Date(), exercise_snapshot: snapshot, content_hash: contentHash }); }
      catch (error) {
        if (
          typeof error !== 'object' ||
          error === null ||
          !('code' in error) ||
          error.code !== 11000
        ) throw error;
        request = await this.gradingRequests.findOne(filter);
      }
    }
    const savedAttempt = await this.speakingAttemptModel.findOne(filter);
    if (savedAttempt) {
      await this.gradingRequests.updateOne({ ...filter, status: { $ne: 'COMPLETED' } }, { $set: { status: 'COMPLETED', notification_pending: true, attempt_id: String(savedAttempt._id) }, $unset: { input: 1, error: 1 } });
      return { attempt: savedAttempt, analysis: await this.speakingAnalysisModel.findById(savedAttempt.analysis_id) };
    }
    if (!internalJob && request?.content_hash && request.content_hash !== contentHash) throw new ConflictException('Mã nộp bài đã dùng cho nội dung khác');
    if (dto.async_grading) {
      void this.processQueuedSpeaking();
      return this.speakingGradingStatus(userId, requestId);
    }
    const token = uuidv4();
    const locked = await this.gradingRequests.findOneAndUpdate({ ...filter, $or: [{ status: { $in: ['PENDING', 'FAILED'] }, 'support_review.status': { $nin: ['REQUESTED', 'CLAIMED'] } }, { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 180000) } }] }, { $set: { status: 'PROCESSING', started_at: new Date(), processing_token: token }, $inc: { grading_attempts: 1 }, $unset: { next_grading_at: 1 } }, { new: true });
    if (!locked) throw new ConflictException('Bài đang được chấm. Vui lòng thử lại sau.');
    const heartbeat = setInterval(() => { void this.gradingRequests.updateOne({ ...filter, processing_token: token, status: 'PROCESSING' }, { $set: { started_at: new Date() } }).catch(() => {}); }, 30000);
    try {
      const lockedPlain = locked.toObject ? locked.toObject() : locked;
      const inMemoryInput = lockedPlain.input;
      const currentTask = currentSpeakingTask(locked.exercise_snapshot);
      const inMemoryTurns = new Map<number, any>(
        (Array.isArray(inMemoryInput?.dialogue_turns_results) ? inMemoryInput.dialogue_turns_results : [])
          .filter((t: any) => typeof t?.audio_data === 'string' && t.audio_data.length > 50)
          .map((t: any) => [Number(t.turn_number), t]),
      );
      const updateSnapshotPromise = this.gradingRequests.updateOne(
        { ...filter, processing_token: token },
        { $set: { 'exercise_snapshot.grading_version': SPEAKING_CALIBRATED_GRADING_VERSION, 'exercise_snapshot.speaking_prompt_version': SPEAKING_PROMPT_VERSION, 'exercise_snapshot.task_policy_version': currentTask.task_policy_version } },
      );
      let hydrated: any;
      // Archive completes before AI; persisted requests contain only references.
      const archiveResultPromise = undefined;
        const [archived] = await Promise.all([
          this.archiveRequest(lockedPlain),
          updateSnapshotPromise,
        ]);
        const archivedRefs: any[] = Array.isArray(archived.recordings) ? archived.recordings : [];
        const hasAllInMemoryAudio = Boolean(
          archivedRefs.length > 0 &&
            archivedRefs.every((ref: any) =>
              Number(ref.turn_number) === 0
                ? typeof inMemoryInput?.audio_data === 'string' && inMemoryInput.audio_data.length > 50
                : inMemoryTurns.has(Number(ref.turn_number)),
            ),
        );
        hydrated = hasAllInMemoryAudio
          ? Array.isArray(archived.input?.dialogue_turns_results)
            ? {
                ...archived.input,
                dialogue_turns_results: archived.input.dialogue_turns_results.map((row: any) => {
                  const orig = inMemoryTurns.get(Number(row.turn_number));
                  return orig ? { ...row, audio_data: orig.audio_data, mime_type: orig.mime_type || row.mime_type } : row;
                }),
              }
            : { ...archived.input, audio_data: inMemoryInput.audio_data, mime_type: inMemoryInput.mime_type || archived.input?.mime_type }
          : await hydrateSubmittedInput(this.discoveryClientService, userId, archived.input, archived.recordings);
        hydrated = { ...hydrated, recording_refs: archived.recordings };
      const result = await this.gradeSpeakingAttempt(userId, hydrated as SubmitSpeakingAttemptDto, undefined, currentTask, async () => {
        if (!await this.gradingRequests.exists({ ...filter, processing_token: token, status: 'PROCESSING' })) throw new ConflictException('Lượt chấm đã được thay thế');
      }, archiveResultPromise);
      await this.gradingRequests.updateOne({ ...filter, processing_token: token }, { $set: { status: 'COMPLETED', notification_pending: true, attempt_id: String(result.attempt._id) }, $unset: { input: 1, error: 1, error_code: 1 } });
      return result;
    } catch (error) {
      const response = typeof error?.getResponse === 'function' ? error.getResponse() as Record<string, any> : null;
      const code = response?.error_code || 'SPEAKING_GRADING_UNAVAILABLE';
      const failure = speakingRetryPlan(code, locked.grading_attempts || 1, internalJob);
      const retry = failure.retry;
      const publicMessage = code === 'AI_QUOTA_EXCEEDED' ? SPEAKING_QUOTA_EXCEEDED_MESSAGE : code === 'AI_ACCESS_DENIED' ? SPEAKING_ACCESS_DENIED_MESSAGE : failure.message;
      // Không tự động đẩy bài lỗi chưa có kết quả sang giáo viên; giữ trạng thái FAILED để học viên bấm "AI chấm lại".
      // Yêu cầu giáo viên phúc khảo chỉ thực hiện sau khi bài đã có kết quả chấm.
      await this.gradingRequests.updateOne({ ...filter, processing_token: token, status: 'PROCESSING' }, { $set: {
        status: retry ? 'PENDING' : 'FAILED', notification_pending: !retry, error: publicMessage, error_code: code,
        failure_category: failure.category, retryable: true,
        ...(response?.speaking_progress ? { completed_turns: response.speaking_progress.completed_turns, pending_turns: response.speaking_progress.pending_turns } : {}),
        ...(retry ? { next_grading_at: failure.next_grading_at } : {}),
      } });
      throw error;
    } finally { clearInterval(heartbeat); }
  }

  private async loadDescribePicture(exercise: Record<string, any>): Promise<{ data: string; mime_type: string } | undefined> {
    const imageRef = String(exercise?.prompt_media_id || exercise?.prompt_file_url || '').trim();
    if (!imageRef) return undefined;
    const cached = this.describePictureCache.get(imageRef);
    if (cached && cached.expires > Date.now()) return cached.image;
    const inflight = this.describePicturePending.get(imageRef);
    if (inflight) return inflight;
    const request = (async (): Promise<{ data: string; mime_type: string } | undefined> => {
      if (/^[a-f\d]{24}$/i.test(imageRef)) {
        return this.discoveryClientService.callService<any>('media', `/media/files/${encodeURIComponent(imageRef)}/assessment-image`, { timeout: 15000 });
      }
      if (!/^https?:\/\//i.test(imageRef)) return undefined;
      try {
        const response = await fetch(imageRef, { signal: AbortSignal.timeout(15000) });
        if (!response.ok) return undefined;
        const rawMime = (response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
        const mime_type = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
        if (!/^image\/(jpeg|png|webp)$/.test(mime_type)) return undefined;
        const buffer = Buffer.from(await response.arrayBuffer());
        if (!buffer.length) return undefined;
        return { data: buffer.toString('base64'), mime_type };
      } catch (error) {
        this.logger.warn(`Failed to fetch external DESCRIBE_PICTURE image: ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
      }
    })();
    this.describePicturePending.set(imageRef, request);
    try {
      const image = await request;
      if (image?.data && image?.mime_type) {
        this.describePictureCache.delete(imageRef);
        while (this.describePictureCache.size >= 64) {
          this.describePictureCache.delete(this.describePictureCache.keys().next().value!);
        }
        this.describePictureCache.set(imageRef, { expires: Date.now() + 30 * 60_000, image });
      }
      return image;
    } finally {
      this.describePicturePending.delete(imageRef);
    }
  }

  private async gradeSpeakingAttempt(
    userId: string,
    dto: SubmitSpeakingAttemptDto,
    fileBuffer?: Buffer,
    exerciseSnapshot?: any,
    assertLease?: () => Promise<void>,
    archiveResultPromise?: Promise<{ ok: boolean; value?: any; error?: unknown }>,
  ) {
    const {
      exercise_id, session_id, recording_media_id, audio_data,
      recording_duration_seconds = 0, preparation_time_seconds = 0,
      difficulty_chosen, dialogue_turns_results,
    } = dto;

    const exercise = exerciseSnapshot || await this.speakingModel.findById(exercise_id);
    if (!exercise) throw new NotFoundException('Không tìm thấy bài luyện nói');
    const dialogueDuration = exercise.exercise_type === 'SHORT_DIALOGUE' ? validateDialogueInput(exercise, dto, speakingPolicy(exercise, difficulty_chosen).response_time_seconds) : null;

    // 1. Giải mã Audio Buffer nếu có
    let audioBuffer: Buffer | null = fileBuffer || null;
    if (!audioBuffer && audio_data) {
      if (audio_data.startsWith('data:audio')) {
        const commaIdx = audio_data.indexOf(',');
        if (commaIdx !== -1) {
          try {
            audioBuffer = Buffer.from(audio_data.substring(commaIdx + 1), 'base64');
          } catch {
            audioBuffer = null;
          }
        }
      } else {
        try {
          audioBuffer = Buffer.from(audio_data, 'base64');
        } catch {
          audioBuffer = null;
        }
      }
    }

    // 2. STT Bóc băng bằng Whisper nếu có audioBuffer và WHISPER_URL đã được cấu hình
    let finalTranscript = dto.transcription ? dto.transcription.trim() : '';
    let wordCount = 0;
    const whisperUrl = this.configService.get<string>('WHISPER_URL')?.trim();
    if (whisperUrl && this.configService.get<string>('AZURE_SPEECH_ENABLED') !== 'true' && exercise.exercise_type !== 'SHORT_DIALOGUE' && audioBuffer && audioBuffer.length > 300) {
      const whisperResult = await this.transcribeAudioWithWhisper(audioBuffer);
      if (whisperResult.transcript) {
        finalTranscript = whisperResult.transcript;
        wordCount = whisperResult.wordCount;
      }
    }

    const duration = dialogueDuration ?? recording_duration_seconds ?? 0;
    let calculatedWpm = duration > 0 ? Math.round((wordCount / duration) * 60) : 0;

    // 3. Tải song song lịch sử lần làm, target options và ảnh đề bài (nếu có) trước khi gọi AI
    const targetKinds = [
      ['lexical', 'target_lexical_item_ids'],
      ['phonetics', 'target_phonetics_knowledge_ids'],
      ['grammar', 'target_grammar_knowledge_ids'],
    ] as const;
    const [previousAttempts, targetEntries, picture] = await Promise.all([
      this.speakingAttemptModel
        .find({ user_id: userId, exercise_id: exercise._id.toString() })
        .select('overall_score is_best_attempt grading_version')
        .lean(),
      Promise.all(
        targetKinds.map(async ([kind, field]) => {
          const ids = exercise[field] || [];
          if (!ids.length) return [kind, [] as string[]] as const;
          const options = await this.speakingAdminService.targetOptions(kind, { ids: ids.join(',') });
          return [
            kind,
            options.items.filter(row => ids.includes(row.value) && !row.unavailable).map(row => row.label_en || row.label_vi).filter(Boolean),
          ] as const;
        }),
      ),
      exercise.exercise_type === 'DESCRIBE_PICTURE'
        ? this.loadDescribePicture(exercise)
        : Promise.resolve(undefined),
    ]);

    const attemptNumber = previousAttempts.length + 1;

    let recordingRefs = (dto as any).recording_refs || [];

    const targets: Record<string, string[]> = {};
    for (const [kind, labels] of targetEntries) {
      if (labels.length) targets[kind] = labels;
    }
    if (exercise.exercise_type === 'DESCRIBE_PICTURE' && (!picture?.data || !picture?.mime_type)) {
      throw new ServiceUnavailableException('Chưa tải được ảnh để chấm bài. Vui lòng thử lại.');
    }
    let aiOutput: any = null;
    try {
      this.logger.log(`[SpeakingPractice] Initiating AI evaluation for exercise ${exercise_id}, user ${userId}`);
      const aiResponse = await this.discoveryClientService.callService<any>(
        'ai-service',
        `/ai/evaluations/evaluate/${userId}`,
        {
          method: 'POST',
          body: {
            exercise_id: String(exercise_id), exercise_title: exercise.title,
            source_service: 'PRACTICE',
            source_type: 'SPEAKING_ATTEMPT',
            source_id: dto.request_id || exercise_id,
            evaluation_type: 'SPEAKING',
            input_data: {
              task_policy_version: exercise.task_policy_version,
              speaking_prompt_version: exercise.speaking_prompt_version,
              grading_version: SPEAKING_CALIBRATED_GRADING_VERSION,
              grading_standard: exercise.grading_standard || 'PRACTICAL',
              instruction: exercise.prompt_text_vi,
              source_text: exercise.source_text,
              task_requirements: exercise.task_requirements || [],
              task_image: picture,
              dialogue_scenario: exercise.dialogue_scenario,
              target_phonetics: targets.phonetics || [],
              target_grammar_names: targets.grammar || [],
              rubric: exercise.rubric,
              task_prompt: [exercise.prompt_text_en || exercise.title, exercise.source_text ? `Reference text: ${exercise.source_text}` : ''].filter(Boolean).join('\n'),
              reference_text: exercise.source_text || exercise.reference_transcript || '',
              student_submission: finalTranscript || '[Bản ghi âm không có lời]',
              audio_transcription: finalTranscript,
              audio_recordings: recordingRefs,
              audio_data: audioBuffer ? audioBuffer.toString('base64') : (audio_data || undefined),
              audio_mime_type: (dto as any).mime_type || audio_data?.match(/^data:([^;]+);/)?.[1] || 'audio/webm',
              dialogue_turns_audio: exercise.exercise_type === 'SHORT_DIALOGUE'
                ? (exercise.dialogue_scenario?.turns || []).map((turn: any) => ({ turn_number: turn.turn_number, speaker: turn.speaker, text: turn.text_en, audio_data: (dialogue_turns_results || []).find((item: any) => item.turn_number === turn.turn_number)?.audio_data || '', mime_type: (dialogue_turns_results || []).find((item: any) => item.turn_number === turn.turn_number)?.mime_type || (dialogue_turns_results || []).find((item: any) => item.turn_number === turn.turn_number)?.audio_data?.match(/^data:([^;]+);/)?.[1] || 'audio/webm' }))
                : [],
              exercise_type: exercise.exercise_type,
              cefr_level: exercise.cefr_level || 'B1',
              difficulty_level: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
              target_keywords: [...new Set([...(exercise.expected_keywords || []), ...(targets.lexical || [])])],
              target_grammar: exercise.expected_structure || [],
              expected_structure: exercise.expected_structure || [],
              context_id: exercise.context_id,
              duration_seconds: duration,
              words_per_minute: exercise.exercise_type === 'SHORT_DIALOGUE' ? undefined : calculatedWpm,
            },
          },
          timeout: 155000, deadlineAt: Date.now() + 150000,
          throwOnHttpError: true,
        },
      );
      const evalDoc = aiResponse?.data || aiResponse;
      if (evalDoc?.status !== 'COMPLETED') {
        const failure: any = new Error(/^[A-Z0-9_]{1,80}$/.test(evalDoc?.error_message || '') ? evalDoc.error_message : 'SPEAKING_GRADING_UNAVAILABLE');
        failure.speaking_progress = evalDoc?.provider_metrics?.speaking_progress;
        throw failure;
      }
      if (evalDoc.output_data?.speaking_prompt_version !== SPEAKING_PROMPT_VERSION || evalDoc.output_data?.grading_version !== SPEAKING_CALIBRATED_GRADING_VERSION) throw new Error('SPEAKING_PROMPT_VERSION_MISMATCH');
      const evidenced = exercise.exercise_type === 'SHORT_DIALOGUE'
        ? validatedDialogueAssessment(evalDoc.output_data, (exercise.dialogue_scenario?.turns || []).filter(turn => turn.speaker === 'USER').map(turn => turn.turn_number), undefined, exercise.dialogue_scenario.turns)
        : evalDoc.output_data;
      aiOutput = applySpeakingRubric(validatedSpeakingResult(evidenced, exercise.exercise_type, exercise.grading_standard || 'PRACTICAL', exercise), exercise);
    } catch (aiErr) {
      if (aiErr instanceof DiscoveryHttpError && aiErr.status === 403) {
        const body = aiErr.responseBody as Record<string, any> | null;
        const message = typeof body?.message === 'string' ? body.message : '';
        const quotaDenied = /hết.*(lượt|quota)|sử dụng hết|quota.exceeded/i.test(message);
        throw new ForbiddenException({ statusCode: 403, error_code: quotaDenied ? 'AI_QUOTA_EXCEEDED' : 'AI_ACCESS_DENIED', message: quotaDenied ? SPEAKING_QUOTA_EXCEEDED_MESSAGE : SPEAKING_ACCESS_DENIED_MESSAGE });
      }
      this.logger.warn(`Speaking grading unavailable; no score recorded: ${aiErr instanceof Error ? aiErr.message : String(aiErr)}`);
      const response = typeof aiErr?.getResponse === 'function' ? aiErr.getResponse() as Record<string, any> : null;
      const code = response?.error_code || (/^[A-Z0-9_]{1,80}$/.test(aiErr?.message || '') ? aiErr.message : aiErr instanceof DiscoveryHttpError && aiErr.status >= 500 ? 'SPEAKING_PROVIDER_UNAVAILABLE' : 'SPEAKING_GRADING_UNAVAILABLE');
      throw new ServiceUnavailableException({ message: speakingGradingFailure(code).message, error_code: code, speaking_progress: aiErr?.speaking_progress });
    }

    if (archiveResultPromise) {
      const archiveResult = await archiveResultPromise;
      if (!archiveResult.ok) throw archiveResult.error;
      recordingRefs = Array.isArray(archiveResult.value?.recordings) ? archiveResult.value.recordings : [];
    }
    const mainRecording = recordingRefs.find((ref: any) => ref.turn_number === 0);
    const uploadedMediaId = mainRecording?.media_id || recording_media_id || '';
    const uploadedAudioUrl = mainRecording?.storage_key;
    const uploadedStorageKey = mainRecording?.storage_key;

    await assertLease?.();
    finalTranscript = aiOutput.transcript;
    if (!finalTranscript && whisperUrl && audioBuffer && audioBuffer.length > 300) {
      const whisperFallback = await this.transcribeAudioWithWhisper(audioBuffer);
      if (whisperFallback.transcript) {
        finalTranscript = whisperFallback.transcript;
      }
    }
    wordCount = finalTranscript.trim() ? finalTranscript.trim().split(/\s+/).length : 0;
    calculatedWpm = duration > 0 ? Math.round(wordCount / duration * 60) : 0;
    const crit = aiOutput.criteria_scores;
    const pronunciationScore = crit.pronunciation;
    const fluencyScore = crit.fluency;
    const grammarScore = crit.grammatical_accuracy;
    const vocabularyScore = crit.lexical_resource;
    const contentScore = crit.task_achievement;
    const naturalnessScore = crit.naturalness;
    const overallScore = aiOutput.overall_score;
    const gradedTurns = assessedDialogueTurns(exercise.dialogue_scenario?.turns || [], dialogue_turns_results || [], aiOutput.turn_evaluations || []);
    for (const turn of gradedTurns) {
      const input = (dialogue_turns_results || []).find(row => row.turn_number === turn.turn_number);
      if (!input?.audio_data) throw new BadRequestException('Thiếu bản thu âm của lượt hội thoại');
      speakingAudio(input);
      const ref = recordingRefs.find((item: any) => item.turn_number === turn.turn_number);
      if (!ref) throw new ServiceUnavailableException('Chưa lưu được audio gốc của lượt hội thoại');
      Object.assign(turn, { recording_media_id: ref.media_id, recording_storage_key: ref.storage_key, audio_url: ref.storage_key });
    }

    // 5. Lưu kết quả chi tiết vào SpeakingAnalysis và SpeakingAttempt song song (pre-allocate attemptObjectId)
    const attemptObjectId = new Types.ObjectId();
    const comparableAttempts = previousAttempts.filter(item => item.grading_version === aiOutput.grading_version);
    const highestPreviousScore = comparableAttempts.reduce((max, a) => Math.max(max, a.overall_score || 0), 0);
    const isBestAttempt = comparableAttempts.length === 0 || overallScore >= highestPreviousScore;

    if (isBestAttempt && previousAttempts.length > 0) {
      await Promise.all([
        this.speakingAttemptModel.updateMany(
          {
            user_id: userId,
            exercise_id: exercise._id.toString(),
            is_best_attempt: true,
            grading_version: aiOutput.grading_version,
            attempt_number: { $ne: 1 },
          },
          {
            $set: {
              is_best_attempt: false,
              audio_retention_until: new Date(Date.now() + RECORDING_RETENTION_MS),
            },
          },
        ),
        this.speakingAttemptModel.updateOne(
          {
            user_id: userId,
            exercise_id: exercise._id.toString(),
            attempt_number: 1,
            grading_version: aiOutput.grading_version,
          },
          { $set: { is_best_attempt: false } },
        ),
      ]);
    }

    const isPermanentResearchSample = isBestAttempt || attemptNumber === 1;
    const audioRetentionUntil = isPermanentResearchSample
      ? null
      : new Date(Date.now() + RECORDING_RETENTION_MS);

    const analysisObjectId = new Types.ObjectId();
    const [analysisDoc, attempt] = await Promise.all([
      this.speakingAnalysisModel.create({
        _id: analysisObjectId,
        attempt_id: attemptObjectId.toString(),
        user_id: userId,
        exercise_id: exercise._id.toString(),
        exercise_type: exercise.exercise_type,
        context_id: exercise.context_id,
        difficulty_chosen: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
        transcript_clean: finalTranscript,
        transcript_raw: finalTranscript,
        pronunciation_analysis: {
          score: pronunciationScore,
          word_accuracy_rate: null,
          phoneme_accuracy_rate: null,
          phoneme_errors: Array.isArray(aiOutput?.phoneme_errors) ? aiOutput.phoneme_errors : [],
          stress_errors: Array.isArray(aiOutput?.stress_errors) ? aiOutput.stress_errors : [],
          mispronounced_words: Array.isArray(aiOutput?.mispronounced_words) ? aiOutput.mispronounced_words : [],
        },
        context_evaluation: aiOutput?.context_evaluation || undefined,
        grammar_target_evaluation: aiOutput?.grammar_target_evaluation || undefined,
        turn_evaluations: Array.isArray(aiOutput?.turn_evaluations) ? aiOutput.turn_evaluations : [],
        fluency_analysis: {
          score: fluencyScore,
          words_per_minute: duration > 0 ? Math.round(finalTranscript.trim().split(/\s+/).filter(Boolean).length / duration * 60) : null,
          total_pauses_count: null,
          long_pauses_count: null,
          average_pause_duration_ms: null,
          hesitation_filler_words: Array.isArray(aiOutput?.hesitation_filler_words) ? aiOutput.hesitation_filler_words : [],
          hesitation_count: Array.isArray(aiOutput?.hesitation_filler_words) ? aiOutput.hesitation_filler_words.length : 0,
          repetition_count: null,
        },
        grammar_analysis: {
          score: grammarScore,
          total_grammatical_errors: Array.isArray(aiOutput?.grammar_errors) ? aiOutput.grammar_errors.length : 0,
          error_breakdown: (Array.isArray(aiOutput?.grammar_errors) ? aiOutput.grammar_errors : []).map((ge: any) => ({
            error_category: ge.category || 'OTHER',
            original_phrase: ge.original || '',
            corrected_phrase: ge.corrected || '',
            rule_violated_vi: ge.explanation || '',
          })),
        },
        vocabulary_analysis: {
          error_breakdown: aiOutput.vocabulary_errors || [],
          score: vocabularyScore,
          type_token_ratio: null,
          cefr_distribution: aiOutput?.cefr_distribution || null,
          target_keywords_used: (exercise.expected_keywords || []).filter((keyword: string) => finalTranscript.toLowerCase().includes(keyword.toLowerCase())),
          advanced_words_used: [],
        },
        task_achievement_analysis: {
          score: contentScore,
          completion_ratio: contentScore / 100,
          required_ideas_total: (aiOutput?.covered_ideas?.length || 0) + (aiOutput?.missing_ideas?.length || 0) || 0,
          covered_ideas: Array.isArray(aiOutput?.covered_ideas) ? aiOutput.covered_ideas : [],
          missing_ideas: Array.isArray(aiOutput?.missing_ideas) ? aiOutput.missing_ideas : [],
        },
        naturalness_analysis: {
          score: naturalnessScore,
          vietnamese_english_translatisms: Array.isArray(aiOutput?.vietnamese_english_translatisms)
            ? aiOutput.vietnamese_english_translatisms
            : [],
          coherence_connectors_used: [],
        },
        pedagogical_feedback: {
          strengths: Array.isArray(aiOutput?.strengths) ? aiOutput.strengths : [],
          priority_improvements: Array.isArray(aiOutput?.weaknesses) ? aiOutput.weaknesses : [],
          actionable_tips: Array.isArray(aiOutput?.actionable_tips) ? aiOutput.actionable_tips : [],
        },
        ai_metadata: {
          stt_engine: aiOutput.azure_assessments ? 'AZURE_SPEECH' : 'ai-acoustic',
          model_version: aiOutput.language_model,
          evaluation_engine: 'ai-service',
          processing_time_ms: null,
        },
        raw_model_response: aiOutput || {},
        learning_issues: aiOutput.learning_issues || [],
        azure_assessments: aiOutput.azure_assessments || [],
      }),
      this.speakingAttemptModel.create({
        _id: attemptObjectId,
        user_id: userId,
        request_id: dto.request_id,
        task_snapshot: exercise.exercise_type === 'SHORT_DIALOGUE'
          ? { ...(exercise.toObject ? exercise.toObject() : exercise), authored_rubric: exercise.authored_rubric || exercise.rubric || {}, rubric: aiOutput.applied_rubric, dialogue_assessment_version: aiOutput.dialogue_assessment_version }
          : exercise.toObject ? exercise.toObject() : exercise,
        original_ai_score: overallScore,
        grading_version: aiOutput.grading_version,
        exercise_id: exercise._id.toString(),
        session_id,
        recording_refs: recordingRefs,
        recording_media_id: uploadedMediaId,
        audio_url: normalizeToRelativePath(uploadedAudioUrl),
        recording_storage_key: normalizeToRelativePath(uploadedStorageKey || uploadedAudioUrl),
        recording_duration_seconds: duration,
        preparation_time_seconds,
        transcription: finalTranscript,
        analysis_id: analysisObjectId.toString(),
        ai_evaluation: aiOutput || {},
        pronunciation_score: pronunciationScore,
        fluency_score: fluencyScore,
        grammar_score: grammarScore,
        vocabulary_score: vocabularyScore,
        coherence_score: naturalnessScore,
        content_score: contentScore,
        overall_score: overallScore,
        attempt_number: attemptNumber,
        is_best_attempt: isBestAttempt,
        audio_retention_until: audioRetentionUntil,
        domain: 'SPEAKING',
        exercise_type: exercise.exercise_type,
        context_id: exercise.context_id,
        difficulty_chosen: difficulty_chosen || exercise.difficulty_level || 'MEDIUM',
        dialogue_turns_results: gradedTurns,
        status: 'COMPLETED',
        completed_at: new Date(),
      }),
    ]);

    // 7. Chạy song song toàn bộ tác vụ hậu xử lý (profile, stats, outbox, SRS, bind-attempt, counter)
    await Promise.allSettled([
      aiOutput.azure_assessments?.length && dto.request_id
        ? this.discoveryClientService
            .callService('ai-service', `/ai/internal/azure-speech/bind-attempt/${userId}`, {
              method: 'POST',
              timeout: 5000,
              body: { request_id: dto.request_id, exercise_id: String(exercise._id), attempt_id: String(attempt._id) },
            })
            .catch(() => {
              this.logger.warn('Azure logs remain linked by submission request; attempt link will need reconciliation');
            })
        : Promise.resolve(),
      isBestAttempt
        ? this.speakingProfileService.updateProfileFromAnalysis(userId, exercise, attempt, analysisDoc).catch((spProfErr) => {
            this.logger.warn(`Failed to update user speaking profile: ${spProfErr}`);
          })
        : Promise.resolve(),
      this.profileService
        .updateSpeakingStats(userId, {
          pronunciation_score: pronunciationScore,
          fluency_score: fluencyScore,
          grammar_score: grammarScore,
          vocabulary_score: vocabularyScore,
          coherence_score: naturalnessScore,
          content_score: contentScore,
          overall_score: overallScore,
          duration_seconds: duration,
        })
        .catch((profileErr) => {
          this.logger.warn(`Failed to update general speaking profile stats: ${profileErr}`);
        }),
      this.outboxService.createEvent('user_queue', 'SPEAKING_COMPLETED', {
        event_id: `speaking:${String(attempt._id)}`,
        event: 'SPEAKING_COMPLETED',
        user_id: userId,
        exercise_id,
        attempt_id: String(attempt._id),
        domain: 'SPEAKING',
        grading_version: aiOutput.grading_version,
        overall_score: overallScore,
        duration_seconds: duration,
      }),
      this.srsService
        .recordSpeakingReview(
          userId,
          exercise._id.toString(),
          aiOutput.learning_issues?.length ? Math.min(overallScore, 59) : overallScore,
          exercise.context_id,
          {
            domain: 'SPEAKING',
            content_type: 'SPEAKING',
            context_id: exercise.context_id,
            exercise_type: exercise.exercise_type,
            cefr_level: exercise.cefr_level,
            review_reason: aiOutput.learning_issues?.length ? 'EVIDENCED_SPEAKING_ERRORS' : 'OVERALL_PERFORMANCE',
            actual_overall_score: overallScore,
            focus_categories: [...new Set((aiOutput.learning_issues || []).map((issue: any) => issue.kind))],
          },
        )
        .catch((srsErr) => {
          this.logger.warn(`Failed to record speaking review in SRS: ${srsErr}`);
        }),
      this.speakingModel.findByIdAndUpdate(exercise._id, { $inc: { total_attempts: 1 } }),
    ]);

    return {
      attempt,
      analysis: analysisDoc,
    };
  }

  /**
   * Nộp bài qua file Audio tải lên trực tiếp (Multipart)
   */
  async submitSpeakingAudioFile(userId: string, file: any, dto: SubmitSpeakingAttemptDto) {
    if (!file || !file.buffer) {
      throw new NotFoundException('Không tìm thấy file âm thanh ghi âm');
    }
    return this.submitSpeakingAttempt(userId, { ...dto, mime_type: dto.mime_type || file.mimetype }, file.buffer);
  }

  /**
   * Lấy kết quả phân tích AI chuyên sâu theo attempt_id
   */
  @ValidateObjectId()
  async getSpeakingAnalysisByAttemptId(attemptId: string) {
    const analysis = await this.speakingAnalysisModel.findOne({ attempt_id: attemptId }).exec();
    if (!analysis) {
      throw new NotFoundException(`Không tìm thấy kết quả phân tích cho bài làm ${attemptId}`);
    }
    return analysis;
  }

  /**
   * Lấy danh sách lịch sử bài làm nói của user (hỗ trợ phân trang & sắp xếp khi truyền page/sortBy)
   */
  async getUserSpeakingAttempts(
    userId: string,
    limit = 20,
    page?: number,
    sortBy?: string,
  ) {
    const safeLimit = Math.min(100, Math.max(1, Number.isFinite(limit) ? Number(limit) : 20));
    const filter = { user_id: userId, isDeleted: { $ne: true } };
    const sortSpec: Record<string, 1 | -1> =
      sortBy === 'highest'
        ? { overall_score: -1, created_at: -1 }
        : sortBy === 'lowest'
          ? { overall_score: 1, created_at: -1 }
          : { created_at: -1 };

    const shouldPaginate = page !== undefined || sortBy !== undefined;
    const safePage = Math.max(1, Number.isFinite(page) ? Number(page) : 1);
    const skip = shouldPaginate ? (safePage - 1) * safeLimit : 0;

    const [list, total] = await Promise.all([
      this.speakingAttemptModel
        .find(filter)
        .select('-ai_evaluation.azure_assessments -ai_evaluation.acoustic_transcripts -ai_evaluation.rubric_snapshot')
        .sort(sortSpec)
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      shouldPaginate ? this.speakingAttemptModel.countDocuments(filter).exec() : Promise.resolve(0),
    ]);

    const missingExerciseIds = [
      ...new Set(
        list
          .filter((a: any) => !a.task_snapshot && a.exercise_id && /^[a-f\d]{24}$/i.test(String(a.exercise_id)))
          .map((a: any) => String(a.exercise_id)),
      ),
    ];
    const exerciseMap = new Map<string, any>();
    if (missingExerciseIds.length > 0) {
      const exercises = await this.speakingModel
        .find({ _id: { $in: missingExerciseIds } })
        .select('title title_vi cefr_level exercise_type difficulty_level')
        .lean();
      for (const ex of exercises) {
        exerciseMap.set(String((ex as any)._id), ex);
      }
    }

    const mapped = list.map((a: any) => {
      const ex = a.task_snapshot || exerciseMap.get(String(a.exercise_id));
      return {
        ...a,
        teacher_review: teacherReviewSummary(a, ['SPEAKING']),
        id: a._id?.toString() || a.id,
        grading_version: a.grading_version || 'legacy',
        ...(ex
          ? {
              exercise: {
                id: String(a.exercise_id),
                _id: String(a.exercise_id),
                title: ex.title,
                title_vi: ex.title_vi,
                cefr_level: ex.cefr_level,
                exercise_type: ex.exercise_type,
                difficulty_level: ex.difficulty_level,
              },
            }
          : {}),
      };
    });

    if (!shouldPaginate) {
      return mapped;
    }

    return {
      items: mapped,
      total,
      page: safePage,
      limit: safeLimit,
      total_pages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  /**
   * Lấy hồ sơ năng lực nói của người học:
   * Tích hợp Core Learning Analytics (Practice Gain, Controlled vs Spontaneous Lens, Fluency Trend, Remedial Recommendations)
   */
  async getUserSpeakingProfile(userId: string) {
    const profile = await this.speakingProfileService.getOrCreateProfile(userId);
    const profileData = (profile as any).toObject ? (profile as any).toObject() : profile;

    // 1. Tính toán Practice Efficiency & Score Gain (Runtime Aggregation từ attempts)
    const calibratedOrTeacherGradedFilter: Record<string, any> = {
      $or: [
        { grading_version: SPEAKING_CALIBRATED_GRADING_VERSION },
        { final_score: { $ne: null } },
      ],
    };
    const attempts = await this.speakingAttemptModel
      .find({ user_id: userId, status: 'COMPLETED', ...calibratedOrTeacherGradedFilter })
      .select('exercise_id attempt_number is_best_attempt overall_score final_score grading_origin pronunciation_score fluency_score grammar_score vocabulary_score content_score coherence_score recording_duration_seconds created_at exercise_type context_id')
      .sort({ created_at: -1 })
      .lean();

    const effectiveScore = (item: any) =>
      typeof item?.final_score === 'number' && Number.isFinite(item.final_score)
        ? item.final_score
        : item?.overall_score;

    const exerciseAttemptsMap = new Map<string, { firstScore?: number; bestScore?: number; totalTakes: number }>();
    let totalRetries = 0;

    for (const att of attempts) {
      const exId = String(att.exercise_id);
      if (!exerciseAttemptsMap.has(exId)) {
        exerciseAttemptsMap.set(exId, { totalTakes: 0 });
      }
      const item = exerciseAttemptsMap.get(exId)!;
      const score = effectiveScore(att);
      item.totalTakes += 1;
      // Iteration is newest first, so the last value is the first take of this rubric version.
      if (typeof score === 'number' && Number.isFinite(score)) {
        item.firstScore = score;
        item.bestScore = Math.max(item.bestScore ?? 0, score);
      }
      if (item.totalTakes > 1) totalRetries += 1;
    }

    let sumFirst = 0;
    let countFirst = 0;
    let sumBest = 0;
    let countBest = 0;

    for (const [_, item] of exerciseAttemptsMap) {
      if (typeof item.firstScore === 'number') {
        sumFirst += item.firstScore;
        countFirst += 1;
      }
      if (typeof item.bestScore === 'number') {
        sumBest += item.bestScore;
        countBest += 1;
      }
    }

    const firstTakeAvg = countFirst > 0 ? Math.round(sumFirst / countFirst) : 0;
    const bestTakeAvg = countBest > 0 ? Math.round(sumBest / countBest) : 0;
    const scoreGainAvg = Math.max(0, bestTakeAvg - firstTakeAvg);

    // 2. Lăng kính Controlled vs Spontaneous Speaking (Performance Lens)
    const exStats: Record<string, { attempts: number; avg_score: number }> = {};
    for (const attempt of attempts) {
      if (!attempt.exercise_type) continue;
      const score = effectiveScore(attempt);
      if (typeof score !== 'number' || !Number.isFinite(score)) continue;
      const current = exStats[attempt.exercise_type] || { attempts: 0, avg_score: 0 };
      exStats[attempt.exercise_type] = { attempts: current.attempts + 1, avg_score: (current.avg_score * current.attempts + score) / (current.attempts + 1) };
    }
    const controlledTypes = ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'];
    const spontaneousTypes = ['DESCRIBE_PICTURE', 'ANSWER_QUESTION', 'OPINION_RESPONSE', 'SHORT_DIALOGUE'];

    let controlledSum = 0;
    let controlledAttempts = 0;

    for (const cType of controlledTypes) {
      if (exStats[cType] && exStats[cType].attempts > 0) {
        controlledSum += (exStats[cType].avg_score || 0) * exStats[cType].attempts;
        controlledAttempts += exStats[cType].attempts;
      }
    }

    let spontaneousSum = 0;
    let spontaneousAttempts = 0;

    for (const sType of spontaneousTypes) {
      if (exStats[sType] && exStats[sType].attempts > 0) {
        spontaneousSum += (exStats[sType].avg_score || 0) * exStats[sType].attempts;
        spontaneousAttempts += exStats[sType].attempts;
      }
    }

    const controlledAvg = controlledAttempts > 0 ? Math.round(controlledSum / controlledAttempts) : 0;
    const spontaneousAvg = spontaneousAttempts > 0 ? Math.round(spontaneousSum / spontaneousAttempts) : 0;

    let lensInterpretation = 'Chưa đủ dữ liệu bài tập để so sánh hai chế độ nói.';
    if (controlledAttempts > 0 && spontaneousAttempts > 0) {
      if (controlledAvg >= spontaneousAvg + 15) {
        lensInterpretation = `Bạn duy trì ngữ điệu và phát âm rất tốt khi có văn bản hỗ trợ (${controlledAvg}/100), nhưng khi tự do diễn đạt ý thì gặp độ trễ tìm từ (${spontaneousAvg}/100). Hãy tăng cường luyện các bài phản xạ câu hỏi ngắn.`;
      } else if (spontaneousAvg >= controlledAvg + 10) {
        lensInterpretation = `Bạn có khả năng tự ứng biến ngôn ngữ rất tự nhiên (${spontaneousAvg}/100). Hãy chú ý phát âm chuẩn xác từng âm tiết khi đọc theo mẫu (${controlledAvg}/100).`;
      } else {
        lensInterpretation = `Năng lực nói có ngữ liệu hỗ trợ (${controlledAvg}/100) và nói tự do (${spontaneousAvg}/100) của bạn phát triển tương đối cân bằng.`;
      }
    }

    // 3. Fluency & Hesitation Time-Series Trend (10 bài gần nhất)
    const recentAnalyses = await this.speakingAnalysisModel
      .find({ user_id: userId, 'raw_model_response.grading_version': { $in: [SPEAKING_CALIBRATED_GRADING_VERSION] } })
      .select('fluency_analysis exercise_type created_at')
      .sort({ created_at: -1 })
      .limit(10)
      .lean();

    const fluencyTrends = recentAnalyses
      .map((a: any) => ({
        date: a.created_at,
        exercise_type: a.exercise_type,
        wpm: a.fluency_analysis?.words_per_minute ?? null,
        pause_count: a.fluency_analysis?.total_pauses_count ?? null,
        long_pauses: a.fluency_analysis?.long_pauses_count ?? null,
      }))
      .reverse();

    // 4. Personalized Remedial Recommendations (Max 2 đề xuất, thỏa mãn ngưỡng khoa học)
    const recommendations: Array<{
      title: string;
      reason_vi: string;
      target_domain: 'SPEAKING' | 'PRONUNCIATION' | 'GRAMMAR';
      exercise_type?: string;
      action_type: string;
    }> = [];

    // Kiểm tra lỗi ngữ pháp cố hữu
    const topGrammar = (profileData.chronic_weaknesses?.top_grammar_errors || [])[0];
    if (topGrammar && topGrammar.frequency >= 3) {
      recommendations.push({
        title: `Củng cố ngữ pháp: ${topGrammar.error_category}`,
        reason_vi: `Lỗi này xuất hiện lặp lại ${topGrammar.frequency} lần trong các bài nói gần đây.`,
        target_domain: 'GRAMMAR',
        action_type: 'PRACTICE_GRAMMAR_POINT',
      });
    }

    // Kiểm tra độ do dự / ngập ngừng
    const avgRecentLongPauses = fluencyTrends.length > 0
      ? fluencyTrends.reduce((s: number, f: any) => s + (f.long_pauses || 0), 0) / fluencyTrends.length
      : 0;

    if (avgRecentLongPauses >= 1.5 || profileData.chronic_weaknesses?.is_frequent_pauser) {
      recommendations.push({
        title: 'Luyện phản xạ nói không ngắt quãng',
        reason_vi: 'Bạn thường xuất hiện khoảng dừng kéo dài trên 2 giây khi trình bày.',
        target_domain: 'SPEAKING',
        exercise_type: 'SHORT_DIALOGUE',
        action_type: 'PRACTICE_TIMED_SPEAKING',
      });
    }

    // Nếu chưa đủ 2 gợi ý và có phát âm âm vị cần lưu ý (từ Pronunciation/IPA module)
    if (recommendations.length < 2 && profileData.chronic_weaknesses?.top_phoneme_errors?.length > 0) {
      const topPhoneme = profileData.chronic_weaknesses.top_phoneme_errors[0];
      recommendations.push({
        title: `Luyện tập cặp âm đối chiếu: ${topPhoneme.expected_phoneme} vs ${topPhoneme.actual_phoneme}`,
        reason_vi: `Hệ thống ghi nhận xu hướng nhầm lẫn âm ${topPhoneme.expected_phoneme} sang ${topPhoneme.actual_phoneme}.`,
        target_domain: 'PRONUNCIATION',
        action_type: 'PRACTICE_MINIMAL_PAIR',
      });
    }

    // 5. Fallback Best Sample Showcase nếu profile chưa có best_sample_audio_url
    profileData.best_sample_audio_url = '';
    profileData.best_sample_score = null;
    {
      const bestAudioAttempt = await this.speakingAttemptModel
        .findOne({
          user_id: userId,
          audio_url: { $exists: true, $ne: '' },
          status: 'COMPLETED',
          ...calibratedOrTeacherGradedFilter,
        })
        .sort({ overall_score: -1, created_at: -1 })
        .lean();

      if (bestAudioAttempt && bestAudioAttempt.audio_url) {
        const ex = await this.speakingModel.findById(bestAudioAttempt.exercise_id).select('title title_vi').lean();
        profileData.best_sample_audio_url = bestAudioAttempt.audio_url;
        profileData.best_sample_score = effectiveScore(bestAudioAttempt) || 0;
        profileData.best_sample_exercise_title = (ex as any)?.title || (ex as any)?.title_vi || 'Bài luyện nói';

        this.speakingProfileService.updateBestSample(
          userId,
          profileData.best_sample_audio_url,
          profileData.best_sample_score,
          profileData.best_sample_exercise_title,
        ).catch(() => { });
      }
    }

    const mean = (field: string) => {
      const values = attempts
        .filter((item: any) => item.grading_origin !== 'TEACHER')
        .map((item: any) => item[field])
        .filter((value) => typeof value === 'number' && Number.isFinite(value));
      return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10 : 0;
    };
    const overallScores = attempts
      .map((item: any) => effectiveScore(item))
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const overallMean = overallScores.length
      ? Math.round((overallScores.reduce((sum, value) => sum + value, 0) / overallScores.length) * 10) / 10
      : 0;
    const radar = { pronunciation: mean('pronunciation_score'), fluency: mean('fluency_score'), grammar: mean('grammar_score'), vocabulary: mean('vocabulary_score'), task_achievement: mean('content_score'), naturalness: mean('coherence_score') };
    return {
      ...profileData,
      grading_version: SPEAKING_CALIBRATED_GRADING_VERSION,
      total_practice_sessions: attempts.length,
      total_attempts: attempts.length,
      total_speaking_duration_seconds: attempts.reduce((sum, item) => sum + (item.recording_duration_seconds || 0), 0),
      overall_speaking_score: overallMean,
      overall_proficiency_score: overallMean,
      radar_skills: radar,
      radar_scores: radar,
      exercise_type_stats: exStats,
      practice_efficiency: {
        first_take_avg_score: firstTakeAvg,
        best_take_avg_score: bestTakeAvg,
        score_gain_avg: scoreGainAvg,
        total_exercises_attempted: exerciseAttemptsMap.size,
        total_retries_count: totalRetries,
      },
      speaking_modes_lens: {
        controlled_avg_score: controlledAvg,
        controlled_attempts: controlledAttempts,
        spontaneous_avg_score: spontaneousAvg,
        spontaneous_attempts: spontaneousAttempts,
        pedagogical_interpretation_vi: lensInterpretation,
      },
      fluency_trends: fluencyTrends,
      remedial_recommendations: recommendations.slice(0, 2),
    };
  }

  private externalSpeakingReceipts() {
    return this.speakingAttemptModel.db.collection<any>('speaking_srs_external_receipts');
  }

  private externalSpeakingMistakes() {
    return this.speakingAttemptModel.db.collection<any>('external_speaking_mistakes');
  }

  private async resolveRecommendedPracticeSpeakingExercise(
    exerciseType?: string,
    cache?: Map<string, string | null>,
  ): Promise<string | null> {
    const key = String(exerciseType || '__ANY__').toUpperCase();
    if (cache && cache.has(key)) return cache.get(key) ?? null;
    try {
      let match: any = null;
      if (exerciseType) {
        match = await this.speakingModel
          .findOne({ status: 'PUBLISHED', isDeleted: { $ne: true }, exercise_type: exerciseType })
          .select('_id')
          .lean();
      }
      if (!match) {
        match = await this.speakingModel
          .findOne({ status: 'PUBLISHED', isDeleted: { $ne: true } })
          .select('_id')
          .lean();
      }
      const id = match?._id ? String(match._id) : null;
      cache?.set(key, id);
      return id;
    } catch {
      cache?.set(key, null);
      return null;
    }
  }

  async ingestExternalSpeakingSrs(payload: ExternalSpeakingSrsIngestPayload) {
    if (
      !payload ||
      typeof payload !== 'object' ||
      !EXTERNAL_SPEAKING_SRS_EVENT_RE.test(String(payload.event_id || '')) ||
      !payload.user_id ||
      !['EXAM', 'COURSE'].includes(payload.source_type) ||
      !Array.isArray(payload.entries)
    ) {
      throw new BadRequestException('Dữ liệu đồng bộ Speaking SRS không hợp lệ');
    }

    const receipts = this.externalSpeakingReceipts();
    const externalMistakes = this.externalSpeakingMistakes();

    const existingReceipt = await receipts.findOne({ _id: payload.event_id });
    if (existingReceipt) {
      return { accepted: true, event_id: payload.event_id, recorded: 0 };
    }

    const recommendedCache = new Map<string, string | null>();
    let recorded = 0;

    for (const entry of payload.entries) {
      if (!entry || typeof entry !== 'object' || !entry.submission_id || !entry.exercise_id) {
        continue;
      }

      const alreadyRecorded = await externalMistakes.findOne({
        user_id: payload.user_id,
        submission_id: entry.submission_id,
      });
      if (alreadyRecorded) continue;

      const observedAt = entry.observed_at ? new Date(entry.observed_at) : new Date();
      const validObservedAt = Number.isNaN(observedAt.getTime()) ? new Date() : observedAt;
      const overallScore = Number.isFinite(Number(entry.overall_score))
        ? Math.max(0, Math.min(100, Math.round(Number(entry.overall_score))))
        : 60;
      const pronunciationScore = Number.isFinite(Number(entry.pronunciation_score))
        ? Math.max(0, Math.min(100, Math.round(Number(entry.pronunciation_score))))
        : null;

      const learningIssues = Array.isArray(entry.learning_issues) ? entry.learning_issues : [];
      const mispronouncedWords = Array.isArray(entry.mispronounced_words) ? entry.mispronounced_words : [];
      const grammarErrors = Array.isArray(entry.grammar_errors) ? entry.grammar_errors : [];
      const vocabularyErrors = Array.isArray(entry.vocabulary_errors) ? entry.vocabulary_errors : [];
      const hasIssues =
        learningIssues.length > 0 ||
        mispronouncedWords.length > 0 ||
        grammarErrors.length > 0 ||
        vocabularyErrors.length > 0;

      const recommendedExerciseId = await this.resolveRecommendedPracticeSpeakingExercise(
        entry.exercise_type,
        recommendedCache,
      );
      const validContextId =
        entry.context_id && SPEAKING_OBJECT_ID_RE.test(String(entry.context_id))
          ? String(entry.context_id)
          : undefined;

      const focusCategories = Array.from(
        new Set([
          ...learningIssues.map((issue: any) => String(issue?.kind || '').toUpperCase()).filter(Boolean),
          ...(mispronouncedWords.length > 0 ? ['PRONUNCIATION'] : []),
          ...(grammarErrors.length > 0 ? ['GRAMMAR'] : []),
          ...(vocabularyErrors.length > 0 ? ['VOCABULARY'] : []),
        ]),
      );

      await this.srsService.recordSpeakingReview(
        payload.user_id,
        String(entry.exercise_id),
        hasIssues ? Math.min(overallScore, 59) : overallScore,
        validContextId,
        {
          domain: 'SPEAKING',
          content_type: 'SPEAKING',
          source_type: payload.source_type,
          source_meta: entry.source_meta || null,
          title: String(entry.exercise_title || 'Speaking').slice(0, 200),
          exercise_type: entry.exercise_type || 'FREE_SPEAKING',
          cefr_level: entry.cefr_level || 'B1',
          difficulty_level: 'MEDIUM',
          prompt_text_en: String(entry.prompt_text_en || '').slice(0, 400),
          context_id: validContextId,
          review_reason: hasIssues ? 'EVIDENCED_SPEAKING_ERRORS' : 'OVERALL_PERFORMANCE',
          actual_overall_score: overallScore,
          last_score: overallScore,
          last_pronunciation_score: pronunciationScore,
          last_practiced_at: validObservedAt.toISOString(),
          recommended_exercise_id: recommendedExerciseId,
          focus_categories: focusCategories,
        },
      );

      await externalMistakes.insertOne({
        user_id: payload.user_id,
        submission_id: String(entry.submission_id),
        exercise_id: String(entry.exercise_id),
        exercise_title: String(entry.exercise_title || 'Speaking').slice(0, 200),
        exercise_type: entry.exercise_type || 'FREE_SPEAKING',
        cefr_level: entry.cefr_level || 'B1',
        prompt_text_en: String(entry.prompt_text_en || '').slice(0, 400),
        source_type: payload.source_type,
        source_meta: entry.source_meta || null,
        recommended_exercise_id: recommendedExerciseId,
        overall_score: overallScore,
        pronunciation_score: pronunciationScore,
        observed_at: validObservedAt,
        learning_issues: learningIssues,
        mispronounced_words: mispronouncedWords,
        grammar_errors: grammarErrors,
        vocabulary_errors: vocabularyErrors,
      });

      recorded++;
    }

    try {
      await receipts.insertOne({
        _id: payload.event_id,
        user_id: payload.user_id,
        source_type: payload.source_type,
        recorded,
        created_at: new Date(),
      });
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }

    return {
      accepted: true,
      event_id: payload.event_id,
      recorded,
    };
  }

  async getSpeakingMistakesAndRemedials(userId: string) {
    const now = new Date();

    // 1. Lấy tất cả SRS items của kỹ năng Speaking
    const srsItems = await this.srsService.getSpeakingSrsItems(userId);
    const validPracticeExerciseIds = srsItems
      .map((s) => String(s.content_id || ''))
      .filter((id) => SPEAKING_OBJECT_ID_RE.test(id));

    // Lấy thông tin bài tập nói liên quan (chỉ query ObjectId hợp lệ để tránh CastError cho bài từ Exam/Course)
    const exercises = validPracticeExerciseIds.length > 0
      ? await this.speakingModel.find({ _id: { $in: validPracticeExerciseIds } }).lean()
      : [];
    const exerciseMap = new Map<string, SpeakingExercise>(exercises.map((e): [string, SpeakingExercise] => [e._id.toString(), e]));

    // Lấy attempt mới nhất cho từng bài tập nói
    const recentAttempts = await this.speakingAttemptModel
      .find({ user_id: userId })
      .sort({ completed_at: -1 })
      .limit(50)
      .lean();

    const latestAttemptByExercise = new Map<string, any>();
    for (const att of recentAttempts) {
      if (!latestAttemptByExercise.has(att.exercise_id)) {
        latestAttemptByExercise.set(att.exercise_id, att);
      }
    }

    // Phân loại SRS: Đến hạn (due) và Đang theo dõi (all)
    const dueExercises: any[] = [];
    const allScheduledExercises: any[] = [];

    for (const item of srsItems) {
      const ex = exerciseMap.get(String(item.content_id));
      const snap = (item as any).classification_snapshot || {};
      const snapSourceType = snap.source_type === 'EXAM' || snap.source_type === 'COURSE' ? snap.source_type : 'PRACTICE';
      const isDue = item.due_at && new Date(item.due_at) <= now && item.status === 'PENDING';

      if (ex) {
        const latestAttempt = latestAttemptByExercise.get(item.content_id);
        const enrichedItem = {
          srs_id: item._id,
          exercise_id: item.content_id,
          title: ex.title,
          exercise_type: ex.exercise_type,
          difficulty_level: ex.difficulty_level || 'MEDIUM',
          cefr_level: ex.cefr_level || 'B1',
          prompt_text_en: ex.prompt_text_en || ex.source_text || '',
          image_url: (ex as any)?.image_url,
          due_at: item.due_at,
          due_type: item.due_type,
          interval_days: item.interval_days,
          repetitions: item.repetitions,
          last_score: latestAttempt?.overall_score ?? null,
          last_pronunciation_score: latestAttempt?.pronunciation_score ?? null,
          last_practiced_at: latestAttempt?.completed_at ?? item.completed_at ?? null,
          is_due: isDue,
          source_type: 'PRACTICE' as SpeakingSrsSourceType,
          source_meta: null,
          recommended_exercise_id: item.content_id,
          context_id: (ex as any)?.context_id ? String((ex as any).context_id) : undefined,
          grammar_knowledge_id: Array.isArray((ex as any)?.target_grammar_knowledge_ids) && (ex as any).target_grammar_knowledge_ids[0]
            ? String((ex as any).target_grammar_knowledge_ids[0])
            : undefined,
        };

        allScheduledExercises.push(enrichedItem);
        if (isDue) {
          dueExercises.push(enrichedItem);
        }
      } else if (snapSourceType === 'EXAM' || snapSourceType === 'COURSE') {
        const enrichedExternal = {
          srs_id: item._id,
          exercise_id: item.content_id,
          title: snap.title || (snapSourceType === 'EXAM' ? 'Bài thi TOEIC Speaking' : 'Bài kiểm tra nói khóa học'),
          exercise_type: snap.exercise_type || 'FREE_SPEAKING',
          difficulty_level: snap.difficulty_level || 'MEDIUM',
          cefr_level: snap.cefr_level || 'B1',
          prompt_text_en: snap.prompt_text_en || '',
          image_url: undefined,
          due_at: item.due_at,
          due_type: item.due_type,
          interval_days: item.interval_days,
          repetitions: item.repetitions,
          last_score: snap.last_score ?? snap.actual_overall_score ?? null,
          last_pronunciation_score: snap.last_pronunciation_score ?? null,
          last_practiced_at: snap.last_practiced_at ?? item.completed_at ?? null,
          is_due: isDue,
          source_type: snapSourceType as SpeakingSrsSourceType,
          source_meta: snap.source_meta || null,
          recommended_exercise_id: snap.recommended_exercise_id || null,
          context_id: snap.context_id ? String(snap.context_id) : undefined,
          grammar_knowledge_id: snap.grammar_knowledge_id ? String(snap.grammar_knowledge_id) : undefined,
        };

        allScheduledExercises.push(enrichedExternal);
        if (isDue) {
          dueExercises.push(enrichedExternal);
        }
      }
    }

    // 2. Lấy danh sách phân tích AI gần nhất (Practice + Exam/Course) để trích xuất từ sai âm, lỗi ngữ pháp
    const recentAnalyses = await this.speakingAnalysisModel
      .find({ user_id: userId })
      .sort({ created_at: -1 })
      .limit(30)
      .lean();

    let externalMistakeDocs: any[] = [];
    try {
      if (this.speakingAttemptModel?.db?.collection) {
        externalMistakeDocs = await this.externalSpeakingMistakes()
          .find({ user_id: userId })
          .sort({ observed_at: -1 })
          .limit(30)
          .toArray();
      }
    } catch (extErr) {
      this.logger.warn(`Failed to read external speaking mistakes: ${extErr}`);
    }

    // 2a. Trích xuất Mispronounced Words (Tổng hợp tần suất và chi tiết)
    const wordMap = new Map<string, {
      word: string;
      phonetic_expected?: string;
      phonetic_actual?: string;
      error_type?: string;
      count: number;
      last_exercise_id?: string;
      last_exercise_title?: string;
      last_attempt_id?: string;
      last_turn_number?: number;
      last_occurred_at: Date;
      source_type?: SpeakingSrsSourceType;
      source_meta?: Record<string, any> | null;
      recommended_exercise_id?: string | null;
    }>();

    for (const analysis of recentAnalyses) {
      const words = analysis.pronunciation_analysis?.mispronounced_words || [];
      const ex = exerciseMap.get(analysis.exercise_id);
      for (const w of words) {
        const rawWord = (typeof w === 'string' ? w : (w as any)?.word || '').trim().toLowerCase();
        if (!rawWord || rawWord.length < 2) continue;
        const existing = wordMap.get(rawWord);
        const phoneticExpected = typeof w === 'object' ? (w as any).phonetic_expected || (w as any).ipa_standard || '' : '';
        const phoneticActual = typeof w === 'object' ? (w as any).phonetic_actual || (w as any).ipa_user || '' : '';
        const errorType = typeof w === 'object' ? (w as any).error_type || 'PRONUNCIATION' : 'PRONUNCIATION';

        if (existing) {
          existing.count += 1;
          if (phoneticExpected && !existing.phonetic_expected) existing.phonetic_expected = phoneticExpected;
          if (phoneticActual && !existing.phonetic_actual) existing.phonetic_actual = phoneticActual;
        } else {
          wordMap.set(rawWord, {
            word: rawWord,
            phonetic_expected: phoneticExpected,
            phonetic_actual: phoneticActual,
            error_type: errorType,
            count: 1,
            last_exercise_id: analysis.exercise_id,
            last_exercise_title: ex?.title,
            last_attempt_id: String(analysis.attempt_id),
            last_turn_number: (analysis.learning_issues || []).find(issue => issue.kind === 'PRONUNCIATION' && issue.original?.toLowerCase() === rawWord)?.turn_number ?? 0,
            last_occurred_at: (analysis as any).created_at || now,
            source_type: 'PRACTICE',
            source_meta: null,
            recommended_exercise_id: analysis.exercise_id,
          });
        }
      }
    }

    for (const extDoc of externalMistakeDocs) {
      const words = extDoc.mispronounced_words || [];
      const occurredAt = extDoc.observed_at ? new Date(extDoc.observed_at) : now;
      const extSourceType: SpeakingSrsSourceType = extDoc.source_type === 'COURSE' ? 'COURSE' : 'EXAM';
      for (const w of words) {
        const rawWord = (typeof w === 'string' ? w : (w as any)?.word || '').trim().toLowerCase();
        if (!rawWord || rawWord.length < 2) continue;
        const existing = wordMap.get(rawWord);
        const phoneticExpected = typeof w === 'object' ? (w as any).phonetic_expected || (w as any).ipa_standard || '' : '';
        const phoneticActual = typeof w === 'object' ? (w as any).phonetic_actual || (w as any).ipa_user || '' : '';
        const errorType = typeof w === 'object' ? (w as any).error_type || 'PRONUNCIATION' : 'PRONUNCIATION';

        if (existing) {
          existing.count += 1;
          if (phoneticExpected && !existing.phonetic_expected) existing.phonetic_expected = phoneticExpected;
          if (phoneticActual && !existing.phonetic_actual) existing.phonetic_actual = phoneticActual;
        } else {
          wordMap.set(rawWord, {
            word: rawWord,
            phonetic_expected: phoneticExpected,
            phonetic_actual: phoneticActual,
            error_type: errorType,
            count: 1,
            last_exercise_id: extDoc.exercise_id,
            last_exercise_title: extDoc.exercise_title,
            last_attempt_id: undefined,
            last_turn_number: 0,
            last_occurred_at: occurredAt,
            source_type: extSourceType,
            source_meta: extDoc.source_meta || null,
            recommended_exercise_id: extDoc.recommended_exercise_id || null,
          });
        }
      }
    }

    const mispronouncedWords = Array.from(wordMap.values()).sort((a, b) => b.count - a.count);

    // Derive a personal review queue from stored, grounded findings rather than inferred weaknesses.
    const personalIssues = new Map<string, any>();
    const latestVerified = new Map<string, any>();
    for (const analysis of recentAnalyses) if (analysis.raw_model_response?.acoustic_provider_version === 'azure-speaking-v1' && !latestVerified.has(String(analysis.exercise_id))) latestVerified.set(String(analysis.exercise_id), analysis);
    for (const analysis of recentAnalyses) {
      for (const issue of analysis.learning_issues || []) {
        const latest = latestVerified.get(String(analysis.exercise_id));
        const criterion = issue.kind === 'GRAMMAR' ? 'grammar_analysis' : issue.kind === 'VOCABULARY' ? 'vocabulary_analysis' : 'pronunciation_analysis';
        if (latest && String(latest._id) !== String(analysis._id) && latest.task_achievement_analysis?.score >= 80 && latest[criterion]?.score >= 80 && !latest.raw_model_response?.transcription_warnings?.length && !(latest.learning_issues || []).some((current: any) => current.kind === issue.kind && current.original.toLowerCase() === issue.original.toLowerCase())) continue;
        const key = `${issue.kind}:${issue.category}:${issue.original.toLowerCase()}:${issue.corrected.toLowerCase()}`;
        const existing = personalIssues.get(key);
        if (existing) { existing.occurrences++; continue; }
        const scheduled = allScheduledExercises.find(item => String(item.exercise_id) === String(analysis.exercise_id));
        const issueEx = exerciseMap.get(String(analysis.exercise_id)) as any;
        personalIssues.set(key, {
          ...issue,
          exercise_id: String(analysis.exercise_id),
          exercise_title: issueEx?.title,
          context_id: issueEx?.context_id ? String(issueEx.context_id) : undefined,
          grammar_knowledge_id: Array.isArray(issueEx?.target_grammar_knowledge_ids) && issueEx.target_grammar_knowledge_ids[0]
            ? String(issueEx.target_grammar_knowledge_ids[0])
            : undefined,
          attempt_id: String(analysis.attempt_id),
          occurred_at: (analysis as any).created_at,
          review_due_at: scheduled?.due_at,
          occurrences: 1,
          source_type: 'PRACTICE' as SpeakingSrsSourceType,
          source_meta: null,
          recommended_exercise_id: String(analysis.exercise_id),
        });
      }
    }

    for (const extDoc of externalMistakeDocs) {
      const extSourceType: SpeakingSrsSourceType = extDoc.source_type === 'COURSE' ? 'COURSE' : 'EXAM';
      const scheduled = allScheduledExercises.find(item => String(item.exercise_id) === String(extDoc.exercise_id));
      for (const issue of extDoc.learning_issues || []) {
        if (!issue || (!issue.original && !issue.corrected)) continue;
        const kind = String(issue.kind || 'GRAMMAR').toUpperCase();
        const category = String(issue.category || kind);
        const original = String(issue.original || '');
        const corrected = String(issue.corrected || '');
        const key = `${kind}:${category}:${original.toLowerCase()}:${corrected.toLowerCase()}`;
        const existing = personalIssues.get(key);
        if (existing) { existing.occurrences++; continue; }
        personalIssues.set(key, {
          ...issue,
          kind,
          category,
          original,
          corrected,
          exercise_id: String(extDoc.exercise_id),
          exercise_title: extDoc.exercise_title,
          context_id: extDoc.context_id ? String(extDoc.context_id) : undefined,
          grammar_knowledge_id: extDoc.grammar_knowledge_id ? String(extDoc.grammar_knowledge_id) : undefined,
          attempt_id: undefined,
          occurred_at: extDoc.observed_at || now,
          review_due_at: scheduled?.due_at,
          occurrences: 1,
          source_type: extSourceType,
          source_meta: extDoc.source_meta || null,
          recommended_exercise_id: extDoc.recommended_exercise_id || null,
        });
      }
    }

    // 2b. Trích xuất Spoken Grammar Errors
    const grammarErrors: any[] = [];
    for (const analysis of recentAnalyses) {
      const errors = analysis.grammar_analysis?.error_breakdown || [];
      const ex = exerciseMap.get(analysis.exercise_id);
      for (const ge of errors) {
        if (!ge.original_phrase && !ge.corrected_phrase) continue;
        grammarErrors.push({
          error_category: ge.error_category || 'GRAMMAR',
          attempt_id: String(analysis.attempt_id),
          turn_number: (analysis.learning_issues || []).find(issue => issue.kind === 'GRAMMAR' && issue.original === ge.original_phrase && issue.corrected === ge.corrected_phrase)?.turn_number ?? 0,
          original_phrase: ge.original_phrase,
          corrected_phrase: ge.corrected_phrase,
          rule_violated_vi: ge.rule_violated_vi || 'Cần điều chỉnh ngữ pháp phù hợp hơn trong văn cảnh',
          exercise_id: analysis.exercise_id,
          exercise_title: ex?.title,
          context_id: (ex as any)?.context_id ? String((ex as any).context_id) : undefined,
          grammar_knowledge_id: Array.isArray((ex as any)?.target_grammar_knowledge_ids) && (ex as any).target_grammar_knowledge_ids[0]
            ? String((ex as any).target_grammar_knowledge_ids[0])
            : undefined,
          occurred_at: (analysis as any).created_at || now,
          source_type: 'PRACTICE' as SpeakingSrsSourceType,
          source_meta: null,
          recommended_exercise_id: analysis.exercise_id,
        });
      }
    }

    for (const extDoc of externalMistakeDocs) {
      const extSourceType: SpeakingSrsSourceType = extDoc.source_type === 'COURSE' ? 'COURSE' : 'EXAM';
      const errors = extDoc.grammar_errors || [];
      const occurredAt = extDoc.observed_at ? new Date(extDoc.observed_at) : now;
      for (const ge of errors) {
        const originalPhrase = ge.original_phrase || ge.original || '';
        const correctedPhrase = ge.corrected_phrase || ge.corrected || '';
        if (!originalPhrase && !correctedPhrase) continue;
        grammarErrors.push({
          error_category: ge.error_category || ge.category || 'GRAMMAR',
          attempt_id: undefined,
          turn_number: Number(ge.turn_number ?? 0),
          original_phrase: originalPhrase,
          corrected_phrase: correctedPhrase,
          rule_violated_vi: ge.rule_violated_vi || ge.explanation || 'Cần điều chỉnh ngữ pháp phù hợp hơn trong văn cảnh',
          exercise_id: extDoc.exercise_id,
          exercise_title: extDoc.exercise_title,
          context_id: extDoc.context_id ? String(extDoc.context_id) : undefined,
          grammar_knowledge_id: extDoc.grammar_knowledge_id ? String(extDoc.grammar_knowledge_id) : undefined,
          occurred_at: occurredAt,
          source_type: extSourceType,
          source_meta: extDoc.source_meta || null,
          recommended_exercise_id: extDoc.recommended_exercise_id || null,
        });
      }
    }

    grammarErrors.sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

    // 3. Lấy hồ sơ UserSpeakingProfile để trích xuất điểm yếu âm vị và ngữ cảnh
    let phonemeErrors: any[] = [];
    let contextImprovements: any[] = [];
    let overallSpeakingScore = 0;
    let radarSkills: any = null;

    try {
      const profile = await this.speakingProfileService.getProfileByUserId(userId);
      if (profile) {
        overallSpeakingScore = profile.overall_speaking_score || 0;
        radarSkills = profile.radar_skills;

        // Trích xuất âm vị yếu từ phoneme_skills hoặc chronic_phonemes
        const phonemeSkills = profile.phoneme_skills || {};
        for (const [phoneme, skill] of Object.entries<any>(phonemeSkills)) {
          if (skill.status === 'CRITICAL' || skill.status === 'WEAK' || (skill.mastery_score !== undefined && skill.mastery_score < 60) || skill.speaking_error_count > 0) {
            phonemeErrors.push({
              phoneme,
              mastery_score: skill.mastery_score ?? 50,
              status: skill.status || 'WEAK',
              top_substitution: skill.top_substitution || '',
              speaking_error_count: skill.speaking_error_count || 0,
              last_practiced_at: skill.last_practiced_at,
            });
          }
        }

        // Bổ sung từ chronic_phonemes nếu có
        const chronicPhonemes = (profile as any).chronic_phonemes || [];
        for (const cp of chronicPhonemes) {
          if (!phonemeErrors.some((pe) => pe.phoneme === cp.expected_phoneme)) {
            phonemeErrors.push({
              phoneme: cp.expected_phoneme,
              mastery_score: 40,
              status: 'CRITICAL',
              top_substitution: cp.actual_phoneme,
              speaking_error_count: cp.frequency || 1,
              last_practiced_at: cp.last_occurred_at,
            });
          }
        }

        // Ngữ cảnh cần cải thiện (score < 75)
        const contextStats = profile.context_stats || {};
        for (const [ctxId, cStat] of Object.entries<any>(contextStats)) {
          if (cStat.avg_score < 75) {
            contextImprovements.push({
              context_id: ctxId,
              context_name: cStat.context_name || ctxId,
              attempts: cStat.attempts,
              avg_score: Math.round(cStat.avg_score),
              last_practiced_at: cStat.last_practiced_at,
            });
          }
        }
      }
    } catch (profErr) {
      this.logger.warn(`Failed to read user speaking profile for mistakes: ${profErr}`);
    }

    // Sắp xếp phoneme errors theo điểm yếu nhất
    phonemeErrors.sort((a, b) => a.mastery_score - b.mastery_score);

    return {
      summary: {
        total_due_today: dueExercises.length,
        total_scheduled: allScheduledExercises.length,
        total_mispronounced_words: mispronouncedWords.length,
        total_phoneme_errors: phonemeErrors.length,
        total_grammar_errors: grammarErrors.length,
        overall_speaking_score: Math.round(overallSpeakingScore),
      },
      due_exercises: dueExercises,
      all_scheduled_exercises: allScheduledExercises,
      mispronounced_words: mispronouncedWords,
      phoneme_errors: phonemeErrors,
      grammar_errors: grammarErrors.slice(0, 30),
      context_improvements: contextImprovements,
      radar_skills: radarSkills,
      learning_issues: [...personalIssues.values()],
      vocabulary_errors: [...personalIssues.values()].filter(issue => issue.kind === 'VOCABULARY'),
    };
  }

}
