import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION, currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { usesSpeakingTaskPolicy } from '@libs/common/src/utils/speaking-score-policy.util';
import { createHash } from 'crypto';
import { ObjectId } from 'mongodb';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';
import { archiveSubmittedInput, hydrateSubmittedInput } from '@libs/common/src/utils/submitted-recording.util';
import { evaluateDiscrepancy, gradingComparison } from '@libs/common/src/utils/grading-comparison.util';
import { courseGradeAdjustmentNotification } from '@libs/common/src/utils/course-grade-adjustment.util';
import { AssessmentProgressService } from './assessment-progress.service';
import { randomUUID } from 'crypto';
import { COURSE_GRADING_POLICY } from '@libs/common/src/utils/course-grading-evidence.util';
import { courseGradingRetry } from '@libs/common/src/utils/course-grading-retry.util';
import { speakingAudio } from '@libs/common/src/utils/speaking-audio.util';
import {
  AI_CALIBRATION_ANCHOR_EVENT,
  AI_CALIBRATION_ANCHOR_QUEUE,
  buildCourseSkillCalibrationAnchor,
} from '@libs/common/src/utils/calibration-anchor.util';
import {
  availableTeacherRubric,
  gradeByTeacher,
  teacherRubric,
} from '@libs/common/src/utils/teacher-grading.util';
// Course submissions retain their input on failure; only validated AI output becomes a grade.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  Optional,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { OutboxService, isStaffRole } from '@libs/common/src';
import { DiscoveryClientService, DiscoveryHttpError } from '@libs/config/src';
import {
  validatedSpeakingResult,
} from '@libs/common/src/utils/speaking-grading.util';
import {
  validatedWritingResult,
  validateWritingTask,
  WritingTask,
  WRITING_PROMPT_VERSION,
} from '@libs/common/src/utils/writing-grading.util';
import {
  UserSkillSubmission,
  UserSkillSubmissionModel,
  SubmissionStatus,
} from '../schemas/user-skill-submission.schema';
import {
  SubmitSpeakingDto,
  SubmitWritingDto,
  TeacherReviewSubmissionDto,
} from '../dto/skill-submission.dto';
import { CourseAssessmentService } from './course-assessment.service';
import { snapshotSkillTasks, stripHtmlToPlainText } from './course-assessment.util';
import { CourseProgressService } from './course-progress.service';

/** Bài nộp cũ (trước khi có nhiều task) không có task_index: coi là task 0. */
function taskIndexFilter(taskIndex: number) {
  return taskIndex === 0 ? { task_index: { $in: [0, null] } } : { task_index: taskIndex };
}

const COURSE_AI_GRADING_LIMIT_MS = 5 * 60 * 1000;

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return '';
}

@Injectable()
export class SkillSubmissionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SkillSubmissionService.name);
  private readonly running = new Set<string>();
  private readonly taskImageCache = new Map<string, { expires: number; image: { data: string; mime_type: string } }>();
  private readonly taskImagePending = new Map<string, Promise<{ data: string; mime_type: string } | undefined>>();
  private recoveryTimer?: ReturnType<typeof setInterval>;
  private archiveTimer?: ReturnType<typeof setInterval>;
  private archiveRunning = false;
  private stopping = false;

  onModuleInit() {
    void this.migrateTaskIndex();
    this.independent?.registerDelivery('COURSE_SKILL:', job => this.applyIndependentDecision(job));
    this.independent?.registerDelivery('COURSE_SESSION:', async job => {
      await this.assessmentService.applyObjectiveDecision(job);
      await this.assessmentProgress?.finalizeReadySession(job.context.id);
    });
    this.archiveTimer = setInterval(() => void this.backfillCourseRecordings(), 60000); this.archiveTimer.unref();
    this.recoveryTimer = setInterval(() => void this.recoverPending(), 10000);
    this.recoveryTimer.unref();
    void this.recoverPending();
  }

  /** Một lần: chuyển khóa duy nhất (user, session, skill) sang (user, session, skill, task_index). */
  private async migrateTaskIndex() {
    try {
      const collection = this.skillSubmissionModel.collection;
      await collection.updateMany({ task_index: { $exists: false } }, { $set: { task_index: 0 } });
      const indexes = await collection.indexes();
      if (indexes.some((index) => index.name === 'user_id_1_session_id_1_skill_1')) {
        await collection.dropIndex('user_id_1_session_id_1_skill_1');
      }
      await this.skillSubmissionModel.createIndexes();
    } catch (error) {
      this.logger.warn(`Skill submission task index migration skipped: ${errorMessage(error) || 'unknown'}`);
    }
  }

  onModuleDestroy() {
    if (this.archiveTimer) clearInterval(this.archiveTimer);
    this.stopping = true;
    if (this.recoveryTimer) clearInterval(this.recoveryTimer);
  }

  private enqueue(id: string) {
    if (this.stopping || this.running.has(id) || this.running.size >= 3) return;
    this.running.add(id);
    void Promise.resolve()
      .then(() => this.gradeSubmission(id))
      .catch((error) =>
        this.logger.warn(
          `Course grading interrupted: ${errorMessage(error) || 'unknown'}`,
        ),
      )
      .finally(() => this.running.delete(id));
  }

  private async recoverPending() {
    if (this.stopping) return;
    try {
      await this.recoverGradeChangeNotifications();
      await this.recoverWritingSrsSync();
      await this.recoverSpeakingSrsSync();
      // Older automatic handoffs return to AI; an actively claimed teacher review is preserved.
      await this.skillSubmissionModel.updateMany({
        status: { $in: ['REVIEW_REQUIRED', 'WAITING_TEACHER'] },
        grading_error_code: { $ne: 'COURSE_INPUT_CONFLICT' },
        teacher_claimed_by: null, teacher_score: null, session_id: { $type: 'string' }, isDeleted: { $ne: true }
      },
        { $set: this.aiRetryState('AI_GRADING_RESUMED') });
      await this.skillSubmissionModel.updateMany({
        session_id: { $type: 'string' }, isDeleted: { $ne: true },
        status: 'PROCESSING', ai_deadline_at: { $lte: new Date() },
      }, { $set: this.aiRetryState('AI_TIMEOUT') });
      if (this.running.size >= 3) return;
      const rows = await this.skillSubmissionModel
        .find({
          $or: [
            { status: { $in: ['PENDING', 'GRADING_FAILED'] } },
            {
              status: 'PROCESSING',
              grading_started_at: { $lt: new Date(Date.now() - 120000) },
            },
          ],
          session_id: { $type: 'string' },
          $and: [{ $or: [{ next_grading_at: null }, { next_grading_at: { $lte: new Date() } }] }],
          isDeleted: { $ne: true },
        })
        .select('_id')
        .limit(3 - this.running.size)
        .lean();
      for (const row of rows) this.enqueue(String(row._id));
    } catch (error) {
      this.logger.warn(
        'Course grading recovery will retry on the next interval',
      );
    }
  }

  async getSkillSubmission(
    userId: string,
    courseId: string,
    sessionId: string,
    skill: string,
    taskIndex = 0,
  ) {
    if (!['SPEAKING', 'WRITING'].includes(skill))
      throw new BadRequestException('Kỹ năng không hợp lệ');
    const targetId = await this.courseProgressService.resolveCourseIdForUser(
      userId,
      courseId,
    );
    await this.assessmentService.getSession(userId, targetId, sessionId);
    let result = await this.skillSubmissionModel.findOne({
      user_id: userId,
      course_id: targetId,
      session_id: sessionId,
      skill,
      ...taskIndexFilter(taskIndex),
    });
    if (!result) throw new NotFoundException('Chưa nộp bài cho kỹ năng này');
    if (['REVIEW_REQUIRED', 'WAITING_TEACHER'].includes(result.status) && result.grading_error_code !== 'COURSE_INPUT_CONFLICT' && !result.teacher_claimed_by && result.teacher_score == null) {
      result = await this.requeueForAi(String(result._id), 'AI_GRADING_RESUMED');
    } else if (result.status === 'PROCESSING' && result.ai_deadline_at?.getTime() <= Date.now()) {
      result = await this.requeueForAi(String(result._id), 'AI_TIMEOUT', result.grading_token);
    }
    if (
      (['PENDING', 'GRADING_FAILED'].includes(result.status) && (!result.next_grading_at || result.next_grading_at.getTime() <= Date.now())) ||
      (result.status === 'PROCESSING' &&
        result.grading_started_at?.getTime() < Date.now() - 120000)
    )
      this.enqueue(String(result._id));
    return this.learnerSubmission(result);
  }

  private learnerSubmission(value: any) {
    if (!value) return value;
    const row = value.toObject ? value.toObject() : { ...value };
    delete row.task_snapshot;
    delete row.grading_token;
    delete row.grading_started_at;
    delete row.late_ai_evaluation;
    delete row.teacher_claimed_by;
    delete row.grade_change_notifications;
    if (['PENDING', 'PROCESSING', 'WAITING_TEACHER', 'TEACHER_GRADING'].includes(row.status)) {
      // Status polling must not retransmit a multi-megabyte recording every few seconds.
      delete row.audio_url;
      delete row.essay_text;
    }
    return row;
  }

  constructor(
    @InjectModel(UserSkillSubmission.name)
    private readonly skillSubmissionModel: UserSkillSubmissionModel,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly assessmentService: CourseAssessmentService,
    private readonly courseProgressService: CourseProgressService,
    @Optional() private readonly assessmentProgress?: AssessmentProgressService,
    @Optional() private readonly independent?: IndependentGradingService,
  ) { }

  async submitSpeakingSubmission(
    userId: string,
    courseId: string,
    dto: SubmitSpeakingDto,
  ) {
    return this.learnerSubmission(
      await this.submitSkill(userId, courseId, 'SPEAKING', dto),
    );
  }

  async submitWritingSubmission(
    userId: string,
    courseId: string,
    dto: SubmitWritingDto,
  ) {
    return this.learnerSubmission(
      await this.submitSkill(userId, courseId, 'WRITING', dto),
    );
  }

  private async submitSkill(
    userId: string,
    courseId: string,
    skill: 'SPEAKING' | 'WRITING',
    dto: SubmitSpeakingDto | SubmitWritingDto,
  ) {
    const targetId = await this.courseProgressService.resolveCourseIdForUser(
      userId,
      courseId,
    );
    const session = await this.assessmentService.getSession(
      userId,
      targetId,
      dto.session_id,
    );
    const taskIndex = Number.isInteger(dto.task_index) ? Number(dto.task_index) : 0;
    const task = snapshotSkillTasks(session.assessment_snapshot, skill)[taskIndex];
    if (!task?.task_prompt?.trim())
      throw new BadRequestException(
        'Bài kiểm tra chưa có đề bài cho kỹ năng này',
      );
    const identity = {
      user_id: userId,
      course_id: targetId,
      session_id: String(session._id),
      skill,
    };
    const filter = { ...identity, ...taskIndexFilter(taskIndex) };
    let submission = await this.skillSubmissionModel.findOne(filter);
    if (
      submission &&
      ['AI_GRADED', 'TEACHER_REVIEWED', 'TEACHER_GRADING'].includes(submission.status)
    )
      return submission;
    if (submission && ['REVIEW_REQUIRED', 'WAITING_TEACHER'].includes(submission.status)) {
      if (submission.teacher_claimed_by || submission.teacher_score != null || submission.grading_error_code === 'COURSE_INPUT_CONFLICT') return submission;
      submission = await this.requeueForAi(String(submission._id), 'AI_GRADING_RESUMED');
    }
    if (!submission) {
      if (
        session.status !== 'IN_PROGRESS' ||
        session.expires_at.getTime() <= Date.now()
      )
        throw new ForbiddenException(
          'Đã hết thời gian nộp nội dung mới. Chỉ được chấm lại bài đã nộp.',
        );
      if (
        skill === 'SPEAKING' &&
        (dto as SubmitSpeakingDto).audio_url.length > 11 * 1024 * 1024
      )
        throw new BadRequestException(
          'Bản ghi âm quá lớn. Vui lòng dùng audio tối đa 8MB.',
        );
      if (skill === 'WRITING')
        validateWritingTask({
          ...task,
          student_submission: (dto as SubmitWritingDto).essay_text,
        } as WritingTask);
      const audio =
        skill === 'SPEAKING'
          ? await this.readAudio(
            (dto as SubmitSpeakingDto).audio_url,
            (dto as SubmitSpeakingDto).audio_mime_type,
          )
          : null;
      // Use a stable identity before uploading so a failed source-DB write can retry
      // the same media reservation. Keep task 0 compatible with single-task IDs;
      // other tasks need their own ID, even when they share the same prompt.
      const recordingIdentity = taskIndex === 0 ? identity : { ...identity, task_index: taskIndex };
      const submissionId = new ObjectId(createHash('sha256').update(JSON.stringify(recordingIdentity)).digest('hex').slice(0, 24));
      const group = skill === 'SPEAKING' ? 'course_' + createHash('sha256').update(JSON.stringify({
        course: targetId, module: session.module_id, type: session.test_type, prompt: task.task_prompt,
      })).digest('hex') : undefined;
      const archived = skill === 'SPEAKING' ? await archiveSubmittedInput(this.discoveryClientService, 'COURSE', userId,
        group, String(submissionId), { audio_data: audio.data, mime_type: audio.mime }) : null;
      try {
        submission = await this.skillSubmissionModel.create({
          ...identity,
          _id: submissionId,
          ...(archived ? { recording_refs: archived.refs, recording_group: group, audio_archived_at: new Date() } : {}),
          task_index: taskIndex,
          task_key: task.task_key,
          module_id: session.module_id,
          test_type: session.test_type,
          task_snapshot: {
            ...task,
            course_grading_policy: COURSE_GRADING_POLICY,
            ...(skill === 'WRITING' ? { grading_version: 'writing-v4' } : {}),
            ...(skill === 'SPEAKING'
              ? currentSpeakingTask({})
              : {}),
            audio_mime_type: audio?.mime || (dto as SubmitSpeakingDto).audio_mime_type,
          },
          audio_url:
            skill === 'SPEAKING'
              ? archived.refs[0].storage_key
              : undefined,
          essay_text:
            skill === 'WRITING'
              ? (dto as SubmitWritingDto).essay_text
              : undefined,
          user_name: dto.user_name,
          user_email: dto.user_email,
          submitted_at: new Date(),
          ai_deadline_at: new Date(Date.now() + COURSE_AI_GRADING_LIMIT_MS),
          grading_owner: 'AI',
          status: SubmissionStatus.PENDING,
          ai_score: null,
          final_score: null,
        });
      } catch (error) {
        if (
          typeof error !== 'object' ||
          error === null ||
          !('code' in error) ||
          error.code !== 11000
        )
          throw error;
        submission = await this.skillSubmissionModel.findOne(filter);
      }
    }
    if (skill === 'SPEAKING') submission = await this.archiveCourseSubmission(submission);
    if (dto.async_grading) {
      if (submission.status === 'GRADING_FAILED') {
        await this.skillSubmissionModel.updateOne(
          { _id: submission._id, status: 'GRADING_FAILED' },
          { $set: { status: 'PENDING', grading_error: null, next_grading_at: null } },
        );
        submission = await this.skillSubmissionModel.findById(submission._id);
      }
      this.enqueue(String(submission._id));
      return submission;
    }
    return this.gradeSubmission(String(submission._id));
  }

  private async archiveCourseSubmission(value: any) {
    const row = value.toObject ? value.toObject() : value;
    if (row.recording_refs?.length) return value;
    const group = 'course_' + createHash('sha256').update(JSON.stringify({
      course: row.course_id, module: row.module_id,
      type: row.test_type, prompt: row.task_snapshot?.task_prompt
    })).digest('hex');
    const archived = await archiveSubmittedInput(this.discoveryClientService, 'COURSE', row.user_id, group, String(row._id),
      { audio_url: row.audio_url, mime_type: row.task_snapshot?.audio_mime_type });
    const audioUrl = archived.refs[0].storage_key;
    await this.skillSubmissionModel.collection.updateOne({ _id: row._id }, {
      $set: {
        recording_refs: archived.refs,
        recording_group: group, audio_archived_at: new Date(), audio_url: audioUrl
      }
    });
    if (value.toObject) { value.recording_refs = archived.refs; value.recording_group = group; value.audio_url = audioUrl; }
    void this.compactCourseRecording(row).catch(() => { });
    return value.toObject ? value : { ...row, recording_refs: archived.refs, recording_group: group, audio_url: audioUrl };
  }

  private async compactCourseRecording(row: any) {
    const result = await this.discoveryClientService.callService<any>('ai-service', '/ai/internal/submitted-recordings/compact', {
      method: 'POST', timeout: 10000,
      body: { user_id: row.user_id, source_service: 'COURSE', source_id: String(row._id) }
    });
    if (result?.compacted) await this.skillSubmissionModel.collection.updateOne({ _id: row._id }, { $set: { audio_ai_compacted_at: new Date() } });
  }

  private async backfillCourseRecordings() {
    if (this.stopping || this.archiveRunning) return;
    this.archiveRunning = true;
    try {
      const rows = await this.skillSubmissionModel.collection.find({
        skill: 'SPEAKING', audio_url: { $type: 'string', $ne: '' },
        status: { $nin: ['PENDING', 'PROCESSING'] }, $and: [
          { $or: [{ recording_refs: { $exists: false } }, { audio_ai_compacted_at: { $exists: false } }] },
          { $or: [{ audio_archive_retry_at: { $exists: false } }, { audio_archive_retry_at: { $lte: new Date() } }] }]
      })
        .sort({ submitted_at: 1 }).limit(5).toArray();
      for (const row of rows) {
        try { await this.archiveCourseSubmission(row); await this.compactCourseRecording(row); }
        catch { await this.skillSubmissionModel.collection.updateOne({ _id: row._id }, { $set: { audio_archive_retry_at: new Date(Date.now() + 86400000) } }); }
      }
    } catch { this.logger.warn('Course audio migration will retry; original recording retained'); }
    finally { this.archiveRunning = false; }
  }

  @AiWorkflow('COURSE', 'UNKNOWN', 'GRADING', a => ({ source_id: a[0] }))
  private async gradeSubmission(submissionId: string) {
    const token = randomUUID();
    // The lease permits recovery after a restart; only its current owner may write a grade.
    // Retries use the frozen submission, never the new request's content or prompt.
    const locked = await this.skillSubmissionModel.findOneAndUpdate(
      {
        _id: submissionId,
        $and: [{ $or: [{ next_grading_at: null }, { next_grading_at: { $lte: new Date() } }] }],
        $or: [
          { status: { $in: ['PENDING', 'GRADING_FAILED'] } },
          {
            status: 'PROCESSING',
            grading_started_at: { $lt: new Date(Date.now() - 120000) },
          },
        ],
      },
      {
        $set: {
          status: 'PROCESSING',
          grading_started_at: new Date(),
          grading_token: token,
          grading_owner: 'AI',
          ai_deadline_at: new Date(Date.now() + COURSE_AI_GRADING_LIMIT_MS),
        },
      },
      { new: true },
    );
    if (!locked) return this.skillSubmissionModel.findById(submissionId);
    const trace = currentAiTrace(); if (trace) { trace.skill = locked.skill; trace.user_id = locked.user_id; trace.exercise_id = String(locked.session_id); }
    const deadline = locked.ai_deadline_at;
    const deadlineTimer = setTimeout(() => {
      void this.requeueForAi(submissionId, 'AI_TIMEOUT', token).catch(error => this.logger.warn(errorMessage(error)));
    }, deadline.getTime() - Date.now());
    deadlineTimer.unref();
    const userId = locked.user_id;
    const skill = locked.skill;
    const telemetry = currentAiTrace(); if (telemetry) { telemetry.skill = skill; telemetry.user_id = userId; telemetry.exercise_id = String(locked.session_id); }
    const owner = {
      _id: locked._id,
      status: 'PROCESSING',
      grading_token: token,
    };
    const heartbeat = setInterval(() => {
      void this.skillSubmissionModel
        .updateOne(owner, { $set: { grading_started_at: new Date() } })
        .catch(() => { });
    }, 30000);
    heartbeat.unref();
    try {
      let evaluation: any;
      let output: any;
      try {
        const frozenTask: Record<string, any> = skill === 'SPEAKING'
          ? { ...currentSpeakingTask(locked.task_snapshot), course_grading_policy: COURSE_GRADING_POLICY }
          : { ...locked.task_snapshot, course_grading_policy: COURSE_GRADING_POLICY };
        const plainTaskPrompt = stripHtmlToPlainText(frozenTask.task_prompt);
        let input: any = {
          ...frozenTask,
          ...(typeof frozenTask.task_prompt === 'string' ? { task_prompt: plainTaskPrompt } : {}),
          ...(skill === 'WRITING'
            ? { grading_version: frozenTask.grading_version || 'writing-v4' }
            : {}),
          student_submission: locked.essay_text,
        };
        if (skill === 'SPEAKING') {
          const inlineAudioUrl = typeof locked.audio_url === 'string' && locked.audio_url.startsWith('data:audio/') ? locked.audio_url : '';
          const needsSpeakingPicture = frozenTask.exercise_type === 'DESCRIBE_PICTURE' && !input.task_image?.data;
          const archivedPromise = this.archiveCourseSubmission(locked);
          const audioPromise = inlineAudioUrl
            ? this.readAudio(inlineAudioUrl, frozenTask.audio_mime_type)
            : archivedPromise.then(async (archivedRow) => {
              const hydrated = await hydrateSubmittedInput(this.discoveryClientService, userId, {}, archivedRow.recording_refs);
              return { data: hydrated.audio_data, mime: hydrated.mime_type };
            });
          const [, archived, audio, loadedSpeakingPicture] = await Promise.all([
            this.skillSubmissionModel.updateOne(owner, { $set: { 'task_snapshot.grading_version': SPEAKING_CALIBRATED_GRADING_VERSION, 'task_snapshot.speaking_prompt_version': SPEAKING_PROMPT_VERSION, 'task_snapshot.task_policy_version': frozenTask.task_policy_version } }),
            archivedPromise,
            audioPromise,
            needsSpeakingPicture ? this.loadTaskImage(frozenTask) : Promise.resolve(undefined),
          ]);
          input = {
            ...frozenTask,
            ...(loadedSpeakingPicture ? { task_image: loadedSpeakingPicture } : {}),
            ...(typeof frozenTask.task_prompt === 'string' ? { task_prompt: plainTaskPrompt } : {}),
            student_submission: '',
            audio_data: audio.data,
            audio_recordings: archived.recording_refs,
            audio_mime_type: frozenTask.audio_mime_type || audio.mime,
            reference_text:
              stripHtmlToPlainText(frozenTask.reference_text) ||
              stripHtmlToPlainText(frozenTask.source_text) ||
              (['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(
                frozenTask.exercise_type,
              )
                ? plainTaskPrompt
                : ''),
          };
        }
        if (skill === 'WRITING') input.prompt_version = WRITING_PROMPT_VERSION;
        if (skill === 'WRITING' && frozenTask.exercise_type === 'DESCRIBE_PICTURE') {
          const mediaId = frozenTask.prompt_image_id || frozenTask.prompt_media_id;
          if (mediaId && /^[a-f\d]{24}$/i.test(String(mediaId))) {
            input.task_image_id = String(mediaId);
          } else if (
            !input.task_image?.data &&
            (frozenTask.prompt_file_url || /^https?:\/\//i.test(String(mediaId || '')))
          ) {
            const loaded = await this.loadTaskImage(frozenTask);
            if (loaded?.data && /^image\/(jpeg|png|webp)$/.test(loaded.mime_type || '')) {
              input.task_image = loaded;
            }
          }
        }
        if (
          skill === 'SPEAKING' &&
          frozenTask.exercise_type === 'DESCRIBE_PICTURE'
        ) {
          if (!input.task_image?.data) {
            input.task_image = await this.loadTaskImage(frozenTask);
          }
          if (
            !input.task_image?.data ||
            !/^image\/(jpeg|png|webp)$/.test(input.task_image.mime_type || '')
          )
            throw new Error('Missing assessment image');
        }
        evaluation = await this.discoveryClientService.callService<any>(
          'ai-service',
          `/ai/evaluations/evaluate/${userId}`,
          {
            method: 'POST',
            timeout: Math.max(1, deadline.getTime() - Date.now()),
            deadlineAt: deadline.getTime(),
            throwOnHttpError: true,
            body: {
              exercise_id: String(locked.session_id),
              exercise_title: `Bài kiểm tra khóa học - ${skill}`,
              source_service: 'COURSE',
              source_type:
                skill === 'SPEAKING'
                  ? 'SPEAKING_ATTEMPT'
                  : 'WRITING_SUBMISSION',
              source_id: String(locked._id),
              evaluation_type: skill,
              input_data: input,
            },
          },
        );
        if (evaluation?.status !== 'COMPLETED')
          throw new Error(evaluation?.error_message || evaluation?.provider_metrics?.failure_code || (typeof evaluation?.message === 'string' ? evaluation.message : 'PROVIDER_UNAVAILABLE'));
        if (skill === 'SPEAKING' && (evaluation.output_data?.speaking_prompt_version !== SPEAKING_PROMPT_VERSION || evaluation.output_data?.grading_version !== SPEAKING_CALIBRATED_GRADING_VERSION)) throw new Error('COURSE_SPEAKING_PROMPT_VERSION_MISMATCH');
        if (skill === 'WRITING' && evaluation.prompt_id !== WRITING_PROMPT_VERSION) throw new Error('COURSE_WRITING_PROMPT_VERSION_MISMATCH');
        if (evaluation.output_data?.course_task_verification?.verified !== true) throw new Error('COURSE_ASSESSMENT_UNRESOLVED');
        output =
          skill === 'SPEAKING'
            ? validatedSpeakingResult(
              evaluation.output_data,
              frozenTask.exercise_type,
              frozenTask.grading_standard,
              frozenTask,
            )
            : validatedWritingResult(evaluation.output_data, input);
      } catch (error) {
        if (error instanceof DiscoveryHttpError && error.status === 403) {
          const body = error.responseBody as Record<string, any> | null;
          const bodyMsg = typeof body?.message === 'string' ? body.message : '';
          const quotaDenied = /hết.*(lượt|quota)|sử dụng hết|quota.exceeded/i.test(bodyMsg);
          return this.requeueForAi(
            submissionId,
            quotaDenied ? 'AI_QUOTA_EXCEEDED' : 'AI_ACCESS_DENIED',
            token,
          );
        }
        const httpBody =
          error instanceof DiscoveryHttpError
            ? (error.responseBody as Record<string, any> | null)
            : null;
        const message =
          (typeof httpBody?.message === 'string' && httpBody.message) ||
          errorMessage(error);
        const code = /^(COURSE_|TASK_ASSESSMENT|SPEAKING_|AZURE_|AUDIO_)[A-Z0-9_]*$/.test(message) ? message
          : evaluation?.status === 'COMPLETED' ? 'COURSE_ASSESSMENT_UNRESOLVED'
            : /Mã chấm Writing đã dùng/.test(message) ? 'COURSE_INPUT_CONFLICT' : /giới hạn thử chấm|không trừ thêm quota/i.test(message) ? 'COURSE_ASSESSMENT_UNRESOLVED' : 'PROVIDER_UNAVAILABLE';
        if (deadline.getTime() <= Date.now()) return this.requeueForAi(submissionId, 'AI_TIMEOUT', token);
        const retry = courseGradingRetry(code, (locked.grading_retry_count || 0) + 1);
        await this.skillSubmissionModel.updateOne(owner, {
          $set: {
            ...retry,
            ai_deadline_at: null,
            ai_score: null,
            final_score: null,
          },
        });
        return this.skillSubmissionModel.findById(locked._id);
      }
      output = { ...output, course_task_verification: evaluation.output_data.course_task_verification };
      if (deadline.getTime() <= Date.now()) {
        await this.requeueForAi(submissionId, 'AI_TIMEOUT', token);
        await this.saveLateAdvice(submissionId, output);
        return this.skillSubmissionModel.findById(locked._id);
      }
      const criteria = output.criteria_scores;
      const writingSrsSyncPayload =
        skill === 'WRITING'
          ? this.buildCourseWritingSrsPayload(locked, locked.task_snapshot || {}, output)
          : undefined;
      const speakingSrsSyncPayload =
        skill === 'SPEAKING'
          ? this.buildCourseSpeakingSrsPayload(locked, locked.task_snapshot || {}, output)
          : undefined;
      const result = await this.skillSubmissionModel.findOneAndUpdate(
        { ...owner, $expr: { $gt: ['$ai_deadline_at', '$$NOW'] } },
        {
          $set: {
            status: 'AI_GRADED',
            ai_score: output.overall_score,
            final_score: output.overall_score,
            ai_evaluation: output,
            grading_version: output.grading_version,
            evaluation_id: String(evaluation._id),
            grading_model: evaluation.model_id,
            grading_error: null,
            grading_error_code: null,
            next_grading_at: null,
            whisper_transcript:
              skill === 'SPEAKING' ? output.transcript : undefined,
            ai_feedback: {
              pronunciation_score: criteria.pronunciation,
              fluency_score: criteria.fluency,
              grammar_score: criteria.grammatical_accuracy,
              vocabulary_score: criteria.lexical_resource,
              detailed_comment: output.detailed_feedback,
              improvement_tips:
                output.actionable_tips || output.weaknesses || [],
            },
            ...(writingSrsSyncPayload
              ? { writing_srs_sync: writingSrsSyncPayload }
              : {}),
            ...(speakingSrsSyncPayload
              ? { speaking_srs_sync: speakingSrsSyncPayload }
              : {}),
          },
        },
        { new: true },
      );
      if (!result) {
        // The database clock can expire the budget before this process clock does.
        // A revoked lease must never take ownership away from a newer AI worker.
        await this.requeueForAi(submissionId, 'AI_TIMEOUT', token);
        await this.saveLateAdvice(submissionId, output);
        return this.skillSubmissionModel.findById(locked._id);
      }
      if (writingSrsSyncPayload) {
        void this.deliverWritingSrsSync(
          String(locked._id),
          writingSrsSyncPayload,
        ).catch(() => { });
      }
      if (speakingSrsSyncPayload) {
        void this.deliverSpeakingSrsSync(
          String(locked._id),
          speakingSrsSyncPayload,
        ).catch(() => { });
      }
      await this.finishSession(String(locked.session_id));
      await this.outboxService.createEvent('user_queue', `${skill}_SUBMITTED`, {
        event: `${skill}_SUBMITTED`,
        user_id: userId,
        course_id: locked.course_id,
        submission_id: String(locked._id),
        session_id: String(locked.session_id),
        ai_score: output.overall_score,
        timestamp: new Date().toISOString(),
      });
      return result;
    } finally {
      clearInterval(heartbeat);
      clearTimeout(deadlineTimer);
    }
  }

  private aiRetryState(reason: string) {
    const { grading_retry_count: _count, ...retry } = courseGradingRetry(reason, 1);
    return {
      ...retry, grading_owner: 'AI',
      teacher_queue_entered_at: null, teacher_handoff_reason: null,
      grading_token: randomUUID(), ai_deadline_at: null, grading_started_at: null,
      ai_score: null, final_score: null,
    };
  }

  private async requeueForAi(id: string, reason: string, token?: string) {
    await this.skillSubmissionModel.updateOne({
      _id: id, ...(token ? { grading_token: token } : {}),
      status: { $in: ['PENDING', 'PROCESSING', 'GRADING_FAILED', 'REVIEW_REQUIRED', 'WAITING_TEACHER'] },
      $nor: [{ status: { $in: ['REVIEW_REQUIRED', 'WAITING_TEACHER'] }, grading_error_code: 'COURSE_INPUT_CONFLICT' }],
      teacher_claimed_by: null, teacher_score: null,
    }, { $set: this.aiRetryState(reason), $inc: { grading_retry_count: 1 } });
    return this.skillSubmissionModel.findById(id);
  }

  private async saveLateAdvice(id: string, output: any) {
    await this.skillSubmissionModel.updateOne({ _id: id, grading_owner: 'TEACHER' },
      { $set: { late_ai_evaluation: output, late_ai_received_at: new Date() } });
  }

  private async finishSession(id: string) {
    try { await this.assessmentProgress?.finalizeReadySession(id); }
    catch (error) { this.logger.warn(`Course result will be retried: ${errorMessage(error)}`); }
  }

  async assertCourseTeacher(courseId: string, actor: { user_id: string; role: string }) {
    if (actor?.role === 'ADMIN') return;
    if (!isStaffRole(actor?.role)) throw new ForbiddenException('Cần quyền giáo viên');
    const response: any = await this.courseProgressService.getCourseCurriculumFromService(courseId, false);
    const course = response?.course || response;
    if (!course || String(course.author_id?._id || course.author_id) !== actor.user_id)
      throw new ForbiddenException('Bạn không phụ trách khóa học này');
  }

  async authorizeIndependentCourse(courseId: string, actor: { user_id: string; role: string }) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException('Cần quyền giáo viên để chấm độc lập');
  }
  async markSessionLegacyExposure(id: string, reviewer: string) {
    const children = await this.skillSubmissionModel.find({ session_id: id, isDeleted: { $ne: true } }).select('_id').lean();
    for (const row of children) await this.independent?.legacyAiAccess(`COURSE_SKILL:${row._id}`, reviewer);
  }

  async independentSubmission(id: string, actor: { user_id: string; role: string }) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('Mã bài nộp không hợp lệ');
    const row = await this.skillSubmissionModel.findById(id).lean();
    if (!row || row.isDeleted) throw new NotFoundException('Không tìm thấy bài nộp');
    await this.authorizeIndependentCourse(row.course_id, actor);
    if (['PENDING', 'PROCESSING'].includes(row.status)) throw new ConflictException('Bài vẫn đang được xử lý; chưa mở chấm độc lập');
    if (!row.task_snapshot && row.session_id) {
      try {
        const session = await this.assessmentService.getSession(row.user_id, row.course_id, row.session_id);
        row.task_snapshot = snapshotSkillTasks(session.assessment_snapshot, row.skill as 'SPEAKING' | 'WRITING')[row.task_index ?? 0];
      } catch (error) { if (!(error instanceof NotFoundException)) throw error; }
    }
    return row;
  }

  async independentQueue(courseId: string | undefined, actor: { user_id: string; role: string }) {
    await this.authorizeIndependentCourse(courseId, actor);
    const rows = await this.skillSubmissionModel.find({
      ...(courseId ? { course_id: courseId } : {}), isDeleted: { $ne: true },
      status: { $nin: ['PENDING', 'PROCESSING'] }, score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] },
    }).select('_id skill course_id teacher_queue_entered_at submitted_at created_at test_type').lean();
    const sessions = await this.assessmentService.independentSessionCandidates(courseId);
    return this.independent.triage([...rows.map(row => ({
      id: String(row._id), source_key: `COURSE_SKILL:${row._id}`,
      skill: row.skill, source_kind: 'COURSE_SKILL', course_id: row.course_id, title: `Kiểm tra khóa học · ${row.skill}`,
      since: row.teacher_queue_entered_at || row.submitted_at || (row as any).created_at, has_appeal: false
    })), ...sessions], actor.user_id);
  }

  async applyIndependentDecision(job: any) {
    const c = job.consensus;
    if (job.grading_status !== 'FINALIZED' || !c) throw new ConflictException('Chưa chốt điểm giáo viên');
    const scoreSource = c.method === 'SINGLE_TEACHER' ? 'TEACHER_INDEPENDENT' : 'TEACHER_CONSENSUS';
    let row = await this.skillSubmissionModel.findById(job.context.id);
    if (!row || row.isDeleted) throw new NotFoundException('Bài nộp không còn tồn tại');
    if (row.teacher_consensus_summary?.source_key !== job.source_key) {
      if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source)) throw new ConflictException('Bài đã khóa bởi phiên khác');
      const voteAssessment = job.votes?.[0]?.assessment;
      const baseComparison = gradingComparison(row.original_ai_score ?? row.ai_score, c.score);
      const discrepancy = evaluateDiscrepancy({
        aiScore: row.original_ai_score ?? row.ai_score ?? job.ai_baseline?.score ?? null,
        teacherScore: c.score,
        aiRawScore: row.ai_evaluation?.raw_score ?? job.ai_baseline?.raw_score ?? null,
        teacherRawScore: voteAssessment?.raw_score ?? null,
        maxScore: voteAssessment?.max_score ?? 100,
        gradingStandard: voteAssessment?.rubric_snapshot?.standard || row.task_snapshot?.grading_standard || 'PRACTICAL',
        aiOutcome: row.ai_evaluation?.task_assessment?.outcome ?? job.ai_baseline?.outcome ?? null,
        teacherOutcome: c.outcome,
      });
      const comparison = {
        ...baseComparison,
        is_large_discrepancy: discrepancy.is_large,
        discrepancy_reasons: discrepancy.reasons,
        discrepancy_threshold: discrepancy.threshold_points,
        discrepancy_unit: discrepancy.unit,
        ai_raw_score: discrepancy.ai_raw_score,
        teacher_raw_score: discrepancy.teacher_raw_score,
        raw_delta: discrepancy.raw_delta,
        max_score: discrepancy.max_score,
        grading_standard: discrepancy.standard,
        rechecked_by_teacher: Boolean(voteAssessment?.discrepancy_recheck?.triggered),
        recheck_confirmed: Boolean(voteAssessment?.discrepancy_recheck?.confirmed),
        recheck_note: voteAssessment?.discrepancy_recheck?.recheck_note ?? null,
      };
      const notification = courseGradeAdjustmentNotification(row, c.score, (row.review_revision || 0) + 1, c.feedback);
      const saved = await this.skillSubmissionModel.findOneAndUpdate({ _id: row._id, score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] } }, {
        $set: {
          grading_comparison: comparison,
          final_score: c.score, teacher_score: c.score, original_ai_score: row.original_ai_score ?? job.context.ai_score ?? row.ai_score ?? null,
          score_source: scoreSource, grading_status: 'FINALIZED',
          teacher_consensus_summary: { ...c, source_key: job.source_key, case_id: String(job._id), score_scale: 'INTERNAL_100' },
          ...(c.method === 'SINGLE_TEACHER' ? { teacher_id: c.selected_reviewers[0] } : {}),
          ...(c.method === 'SINGLE_TEACHER' && job.votes?.[0]?.assessment ? { teacher_grading: job.votes[0].assessment } : {}),
          teacher_feedback: c.feedback, is_teacher_reviewed: true, grading_owner: 'TEACHER', status: SubmissionStatus.TEACHER_REVIEWED,
          teacher_claimed_by: null, teacher_claimed_name: null,
        }, $inc: { review_revision: 1 }, $push: {
          ...(notification ? { grade_change_notifications: notification } : {}), review_history: {
            grading_comparison: comparison, grading_method: scoreSource, previous_score: row.final_score,
            score: c.score, feedback: c.feedback, reviewed_at: c.finalized_at, source_key: job.source_key,
            reviewer_id: c.method === 'SINGLE_TEACHER' ? c.selected_reviewers[0] : undefined
          }
        }
      }, { new: true });
      if (!saved) throw new ConflictException('Bài vừa được chốt ở nơi khác');
      row = saved;
    }
    if (row.session_id) await this.assessmentProgress?.finalizeReadySession(String(row.session_id));
    await this.assessmentService.refreshReviewedResult(row);
    await this.deliverGradeChangeNotifications(row);
    await this.enqueueCalibrationAnchor(
      row,
      job.votes?.[0]?.assessment,
      `calibration-anchor:COURSE:${row.skill}:${row._id}:r${row.review_revision || 1}`,
    );
  }

  private async recoverGradeChangeNotifications() {
    const rows = await this.skillSubmissionModel.find({ 'grade_change_notifications.event_id': { $exists: true }, isDeleted: { $ne: true } })
      .select('_id user_id course_id session_id grade_change_notifications').limit(20).lean();
    for (const row of rows) {
      try {
        await this.assessmentService.refreshReviewedResult(row as any);
        await this.deliverGradeChangeNotifications(row);
      } catch (error) {
        this.logger.warn(`Reviewed result and notification will retry for submission ${row._id}`);
      }
    }
  }

  private async deliverGradeChangeNotifications(row: any) {
    for (const notification of row.grade_change_notifications || []) {
      try {
        await this.outboxService.createEvent('notification_queue', 'COURSE_GRADE_ADJUSTED', notification.payload);
        await this.skillSubmissionModel.updateOne({ _id: row._id },
          { $pull: { grade_change_notifications: { event_id: notification.event_id } } });
      } catch (error) {
        this.logger.warn(`Grade-change notification will retry for submission ${row._id}`);
      }
    }
  }

  private buildCourseWritingSrsPayload(
    locked: any,
    frozenTask: Record<string, any>,
    output: Record<string, any>,
  ) {
    const hasEvidence =
      (Array.isArray(output?.grammar_errors) && output.grammar_errors.length > 0) ||
      (output?.criteria_scores && typeof output.criteria_scores === 'object') ||
      (output?.task_assessment && typeof output.task_assessment === 'object');
    if (!hasEvidence || !locked?._id || !locked?.user_id) return undefined;
    const rawTestType = String(locked.test_type || '').toLowerCase();
    const testTypeLabel =
      rawTestType === 'final-test' || rawTestType === 'final_test'
        ? 'Kiểm tra cuối khóa'
        : rawTestType === 'challenge'
          ? 'Thử thách chương'
          : 'Kiểm tra sau chương';
    const rawPrompt = String(
      frozenTask?.title || frozenTask?.task_prompt || 'Writing',
    ).trim();
    const shortTitle =
      rawPrompt.length > 60 ? `${rawPrompt.slice(0, 57)}...` : rawPrompt;
    return {
      status: 'PENDING',
      event_id: `course-writing-srs:${String(locked._id)}`,
      user_id: String(locked.user_id),
      source_type: 'COURSE' as const,
      entries: [
        {
          submission_id: `course-writing:${String(locked._id)}`,
          exercise_id: `course:${String(locked.course_id)}:${String(locked.session_id || locked._id)}${locked.task_index ? `:t${locked.task_index}` : ''}`,
          exercise_title: `${testTypeLabel} · ${shortTitle}`,
          exercise_type: String(frozenTask?.exercise_type || 'EXPRESS_OPINION'),
          grading_standard: String(frozenTask?.grading_standard || 'PRACTICAL'),
          cefr_level: String(
            output?.estimated_cefr ||
            frozenTask?.writing_level ||
            frozenTask?.cefr_level ||
            'B1',
          ),
          context_id: frozenTask?.context_id || null,
          observed_at: new Date().toISOString(),
          ai_evaluation: {
            grammar_errors: Array.isArray(output?.grammar_errors)
              ? output.grammar_errors
              : [],
            criteria_scores: output?.criteria_scores || {},
            criteria_feedback: output?.criteria_feedback || {},
            task_assessment: output?.task_assessment,
            score_reason: String(
              output?.score_reason || output?.detailed_feedback || '',
            ),
          },
          source_meta: {
            course_id: String(locked.course_id),
            session_id: locked.session_id ? String(locked.session_id) : undefined,
            test_type: locked.test_type,
          },
        },
      ],
    };
  }

  private async deliverWritingSrsSync(
    submissionId: string,
    payload: Record<string, any>,
  ) {
    if (!payload?.event_id) return;
    try {
      const result = await this.discoveryClientService.callService<{
        accepted?: boolean;
        event_id?: string;
      }>('practice', '/practice/writing/srs/internal/ingest', {
        method: 'POST',
        body: payload,
        timeout: 15000,
      });
      if (result?.accepted && result.event_id === payload.event_id) {
        await this.skillSubmissionModel.updateOne(
          {
            _id: submissionId,
            'writing_srs_sync.event_id': payload.event_id,
            'writing_srs_sync.status': 'PENDING',
          },
          {
            $set: {
              'writing_srs_sync.status': 'COMPLETE',
              'writing_srs_sync.completed_at': new Date(),
            },
          },
        );
      }
    } catch {
      this.logger.warn(
        `Course writing SRS sync will retry for submission ${submissionId}`,
      );
    }
  }

  private async recoverWritingSrsSync() {
    if (typeof this.skillSubmissionModel.find !== 'function') return;
    const rows = await this.skillSubmissionModel
      .find({
        skill: 'WRITING',
        'writing_srs_sync.status': 'PENDING',
        isDeleted: { $ne: true },
      })
      .select('+writing_srs_sync _id')
      .limit(20)
      .lean();
    for (const row of rows) {
      const payload = (row as any).writing_srs_sync;
      if (!payload?.event_id) continue;
      await this.deliverWritingSrsSync(String(row._id), payload);
    }
  }

  private buildCourseSpeakingSrsPayload(
    locked: any,
    frozenTask: Record<string, any>,
    output: Record<string, any>,
  ) {
    if (
      !locked?._id ||
      !locked?.user_id ||
      typeof output?.overall_score !== 'number'
    ) {
      return undefined;
    }
    const rawTestType = String(locked.test_type || '').toLowerCase();
    const testTypeLabel =
      rawTestType === 'final-test' || rawTestType === 'final_test'
        ? 'Kiểm tra cuối khóa'
        : rawTestType === 'challenge'
          ? 'Thử thách chương'
          : 'Kiểm tra sau chương';
    const rawPrompt = String(
      frozenTask?.title || frozenTask?.task_prompt || 'Speaking',
    ).trim();
    const shortTitle =
      rawPrompt.length > 60 ? `${rawPrompt.slice(0, 57)}...` : rawPrompt;
    return {
      status: 'PENDING',
      event_id: `course-speaking-srs:${String(locked._id)}`,
      user_id: String(locked.user_id),
      source_type: 'COURSE' as const,
      entries: [
        {
          submission_id: `course-speaking:${String(locked._id)}`,
          exercise_id: `course-speaking:${String(locked.course_id)}:${String(locked.session_id || locked._id)}${locked.task_index ? `:t${locked.task_index}` : ''}`,
          exercise_title: `${testTypeLabel} · ${shortTitle}`,
          exercise_type: String(frozenTask?.exercise_type || 'ANSWER_QUESTION'),
          cefr_level: String(
            output?.estimated_cefr ||
            frozenTask?.cefr_level ||
            'B1',
          ),
          prompt_text_en: String(
            frozenTask?.task_prompt || frozenTask?.prompt_text_en || '',
          ).slice(0, 400),
          context_id: frozenTask?.context_id || null,
          observed_at: new Date().toISOString(),
          overall_score: output.overall_score,
          pronunciation_score:
            typeof output?.criteria_scores?.pronunciation === 'number'
              ? output.criteria_scores.pronunciation
              : null,
          learning_issues: Array.isArray(output?.learning_issues)
            ? output.learning_issues
            : [],
          mispronounced_words: Array.isArray(output?.mispronounced_words)
            ? output.mispronounced_words
            : [],
          grammar_errors: Array.isArray(output?.grammar_errors)
            ? output.grammar_errors
            : [],
          vocabulary_errors: Array.isArray(output?.vocabulary_errors)
            ? output.vocabulary_errors
            : [],
          source_meta: {
            course_id: String(locked.course_id),
            session_id: locked.session_id ? String(locked.session_id) : undefined,
            test_type: locked.test_type,
          },
        },
      ],
    };
  }

  private async deliverSpeakingSrsSync(
    submissionId: string,
    payload: Record<string, any>,
  ) {
    if (!payload?.event_id) return;
    try {
      const result = await this.discoveryClientService.callService<{
        accepted?: boolean;
        event_id?: string;
      }>('practice', '/practice/speaking/internal/srs/ingest', {
        method: 'POST',
        body: payload,
        timeout: 15000,
      });
      if (result?.accepted && result.event_id === payload.event_id) {
        await this.skillSubmissionModel.updateOne(
          {
            _id: submissionId,
            'speaking_srs_sync.event_id': payload.event_id,
            'speaking_srs_sync.status': 'PENDING',
          },
          {
            $set: {
              'speaking_srs_sync.status': 'COMPLETE',
              'speaking_srs_sync.completed_at': new Date(),
            },
          },
        );
      }
    } catch {
      this.logger.warn(
        `Course speaking SRS sync will retry for submission ${submissionId}`,
      );
    }
  }

  private async recoverSpeakingSrsSync() {
    if (typeof this.skillSubmissionModel.find !== 'function') return;
    const rows = await this.skillSubmissionModel
      .find({
        skill: 'SPEAKING',
        'speaking_srs_sync.status': 'PENDING',
        isDeleted: { $ne: true },
      })
      .select('+speaking_srs_sync _id')
      .limit(20)
      .lean();
    for (const row of rows) {
      const payload = (row as any).speaking_srs_sync;
      if (!payload?.event_id) continue;
      await this.deliverSpeakingSrsSync(String(row._id), payload);
    }
  }

  private async enqueueCalibrationAnchor(
    doc: Record<string, any>,
    teacherAssessment: Record<string, any> | undefined,
    eventId: string,
  ) {
    if (!this.outboxService) return;
    try {
      const plain = typeof doc?.toObject === 'function' ? doc.toObject() : doc;
      const anchor = buildCourseSkillCalibrationAnchor(plain, teacherAssessment);
      if (!anchor) return;
      await this.outboxService.createEvent(
        AI_CALIBRATION_ANCHOR_QUEUE,
        AI_CALIBRATION_ANCHOR_EVENT,
        {
          event: AI_CALIBRATION_ANCHOR_EVENT,
          event_id: eventId,
          source_service: 'COURSE',
          anchor,
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Calibration anchor outbox enqueue skipped for submission ${doc?._id}: ${msg}`);
    }
  }

  async gradingQueue(courseId: string, actor: { user_id: string; role: string }) {
    await this.assertCourseTeacher(courseId, actor);
    return this.skillSubmissionModel.find({
      course_id: courseId, isDeleted: { $ne: true },
      status: { $in: ['WAITING_TEACHER', 'TEACHER_GRADING'] },
    }).select('_id course_id session_id skill user_id user_name user_email status review_revision teacher_queue_entered_at teacher_claimed_by teacher_claimed_name teacher_handoff_reason submitted_at')
      .sort({ teacher_queue_entered_at: 1, _id: 1 }).lean();
  }

  async claimSubmission(id: string, actor: { user_id: string; role: string; name?: string }, release = false, expectedRevision?: number) {
    await this.independent?.assertLegacyReviewAllowed(`COURSE_SKILL:${id}`, actor.user_id);
    const row = await this.skillSubmissionModel.findById(id);
    if (!row || row.isDeleted) throw new NotFoundException('Không tìm thấy bài nộp');
    await this.assertCourseTeacher(row.course_id, actor);
    if (release) {
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision !== (row.review_revision || 0))
        throw new ConflictException('Phiếu nhận chấm đã thay đổi. Hãy tải lại trước khi trả bài');
      if (row.status !== 'TEACHER_GRADING' || (row.teacher_claimed_by !== actor.user_id && actor.role !== 'ADMIN'))
        throw new ConflictException('Chỉ người đang nhận chấm hoặc quản trị viên được trả bài');
    } else if (row.status === 'TEACHER_GRADING' && row.teacher_claimed_by === actor.user_id) {
      return { ...row.toObject(), teacher_rubric: availableTeacherRubric(row.skill, row.task_snapshot, row.ai_evaluation) };
    }
    const updated = await this.skillSubmissionModel.findOneAndUpdate({
      _id: id, isDeleted: { $ne: true },
      status: release ? 'TEACHER_GRADING' : 'WAITING_TEACHER',
      ...(release ? { teacher_claimed_by: row.teacher_claimed_by, review_revision: row.review_revision || 0 } : {}),
    }, {
      $set: release ? {
        status: 'WAITING_TEACHER', teacher_claimed_by: null, teacher_claimed_name: null, teacher_claimed_at: null,
      } : {
        status: 'TEACHER_GRADING', teacher_claimed_by: actor.user_id,
        teacher_claimed_name: actor.name || actor.user_id, teacher_claimed_at: new Date(),
      }, $inc: { review_revision: 1 }
    }, { new: true });
    if (!updated) throw new ConflictException('Bài đã được giáo viên khác nhận hoặc trạng thái đã thay đổi');
    return { ...updated.toObject(), teacher_rubric: availableTeacherRubric(updated.skill, updated.task_snapshot, updated.ai_evaluation) };
  }

  private async loadTaskImage(
    frozenTask: Record<string, any>,
  ): Promise<{ data: string; mime_type: string } | undefined> {
    const mediaId = frozenTask?.prompt_media_id || frozenTask?.prompt_image_id;
    const rawImageRef = String(
      frozenTask?.prompt_file_url ||
      (/^https?:\/\//i.test(String(mediaId || '')) ? String(mediaId) : ''),
    ).trim();
    const cacheKey =
      mediaId && /^[a-f\d]{24}$/i.test(String(mediaId))
        ? `media:${String(mediaId)}`
        : rawImageRef
          ? `ref:${rawImageRef}`
          : '';
    if (!cacheKey) return undefined;
    const cached = this.taskImageCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.image;
    const inflight = this.taskImagePending.get(cacheKey);
    if (inflight) return inflight;

    const request = (async (): Promise<{ data: string; mime_type: string } | undefined> => {
      if (mediaId && /^[a-f\d]{24}$/i.test(String(mediaId))) {
        return this.discoveryClientService.callService<{
          data: string;
          mime_type: string;
        }>('media', `/media/files/${encodeURIComponent(String(mediaId))}/assessment-image`, {
          timeout: 15000,
        });
      }
      if (!rawImageRef) return undefined;
      const publicBase = (
        this.configService.get<string>('MEDIA_PUBLIC_URL') ||
        this.configService.get<string>('R2_PUBLIC_URL') ||
        ''
      ).replace(/\/+$/, '');
      const isManagedMedia =
        !/^https?:\/\//i.test(rawImageRef) ||
        /\/media\/stream\//i.test(rawImageRef) ||
        (publicBase.length > 0 && rawImageRef.startsWith(publicBase));
      if (isManagedMedia) {
        try {
          const res = await this.discoveryClientService.callService<{
            data?: string;
            mime_type?: string;
          }>('media', '/media/internal/assessment-image', {
            method: 'POST',
            body: { key: rawImageRef },
            timeout: 15000,
          });
          if (res?.data && res?.mime_type && /^image\/(jpeg|png|webp)$/.test(res.mime_type)) {
            return { data: res.data, mime_type: res.mime_type };
          }
        } catch (err) {
          if (!/^https?:\/\//i.test(rawImageRef)) {
            throw err;
          }
        }
      }
      const imageUrl =
        /^https?:\/\//i.test(rawImageRef) || rawImageRef.startsWith('/')
          ? rawImageRef
          : publicBase
            ? `${publicBase}/${rawImageRef.replace(/^\/+/, '')}`
            : rawImageRef;
      const picture = await this.readHostedMedia(imageUrl);
      const rawMime = String(picture.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const mime_type = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      return {
        data: Buffer.from(picture.data).toString('base64'),
        mime_type,
      };
    })();

    this.taskImagePending.set(cacheKey, request);
    try {
      const image = await request;
      if (image?.data && image?.mime_type && /^image\/(jpeg|png|webp)$/.test(image.mime_type)) {
        this.taskImageCache.delete(cacheKey);
        while (this.taskImageCache.size >= 64) {
          this.taskImageCache.delete(this.taskImageCache.keys().next().value!);
        }
        this.taskImageCache.set(cacheKey, { expires: Date.now() + 30 * 60_000, image });
      }
      return image;
    } finally {
      this.taskImagePending.delete(cacheKey);
    }
  }

  private async readAudio(
    url: string,
    mimeType?: string,
  ): Promise<{ data: string; mime: string }> {
    if (url?.startsWith('data:')) {
      const audio = speakingAudio({ audio_data: url, mime_type: mimeType });
      if (audio.buffer.length > 8 * 1024 * 1024)
        throw new BadRequestException('Bản ghi âm tối đa 8MB');
      return { data: audio.base64, mime: audio.mime };
    }
    const response = await this.readHostedMedia(url);
    const audio = speakingAudio({
      audio_data: Buffer.from(response.data).toString('base64'),
      mime_type:
        mimeType || String(response.headers['content-type'] || 'audio/webm'),
    });
    return { data: audio.base64, mime: audio.mime };
  }

  private async readHostedMedia(url: string) {
    // Audio and task images must come from the application's own media hosts.
    const gateway = this.configService
      .getOrThrow<string>('gatewayUrl')
      .replace(/\/+$/, '');
    const target = new URL(url, gateway);
    const allowed = new URL(gateway);
    const mediaOrigin =
      this.configService.get<string>('MEDIA_PUBLIC_URL') ||
      this.configService.get<string>('R2_PUBLIC_URL');
    if (
      target.origin !== allowed.origin &&
      (!mediaOrigin || target.origin !== new URL(mediaOrigin).origin)
    )
      throw new BadRequestException(
        'URL ghi âm không thuộc kho media của ứng dụng',
      );
    return firstValueFrom(
      this.httpService.get(target.href, {
        responseType: 'arraybuffer',
        timeout: 15000,
        maxContentLength: 8 * 1024 * 1024,
        maxRedirects: 0,
      }),
    );
  }

  async getCourseSubmissions(
    courseId: string,
    moduleId?: string,
    userId?: string,
    actor?: { user_id: string; role: string },
  ) {
    if (actor) await this.assertCourseTeacher(courseId, actor);
    const filter: Record<string, unknown> = { course_id: courseId };
    if (moduleId) filter.module_id = moduleId;
    if (userId) filter.user_id = userId;
    const rows = await this.skillSubmissionModel
      .find(filter)
      .sort({ created_at: -1 })
      .lean();
    const items = rows.map((row) => ({
      ...row,
      teacher_rubric: availableTeacherRubric(row.skill, row.task_snapshot, row.ai_evaluation),
    }));
    return actor && this.independent ? this.independent.protectLegacyRows(items, actor.user_id, row => `COURSE_SKILL:${row._id}`) : items;
  }

  @AiWorkflow('COURSE', 'UNKNOWN', 'TEACHER_REVIEW', a => ({ source_id: a[0] }))
  async teacherReviewSubmission(
    submissionId: string,
    teacherId: string,
    teacherName: string,
    dto: TeacherReviewSubmissionDto,
    actorRole?: string,
  ) {
    await this.independent?.assertLegacyReviewAllowed(`COURSE_SKILL:${submissionId}`, teacherId);
    let submission = await this.skillSubmissionModel.findById(submissionId);
    if (!submission || submission.isDeleted) {
      throw new NotFoundException('Không tìm thấy bài nộp của học viên.');
    }

    if (actorRole) await this.assertCourseTeacher(submission.course_id, { user_id: teacherId, role: actorRole });
    if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(submission.score_source)) throw new ConflictException('Bài đã chốt điểm giáo viên và khóa vĩnh viễn');
    const originalStatus = submission.status,
      revision = submission.review_revision || 0;
    // Every saved form must refer to its original revision, including legacy submissions.
    // Never infer the client's revision from a fresh server read.
    if (!Number.isSafeInteger(dto.expected_revision) || dto.expected_revision < 0)
      throw new ConflictException('Thiếu phiên bản phiếu chấm. Hãy tải lại bài trước khi lưu');
    const claimOwner = submission.teacher_claimed_by ||
      (submission.status === 'TEACHER_REVIEWED' ? submission.teacher_id : undefined);
    if (claimOwner && claimOwner !== teacherId)
      throw new ConflictException('Bài đã thuộc quyền chấm của giáo viên khác');
    if (
      dto.expected_revision !== undefined &&
      dto.expected_revision !== revision
    )
      throw new ConflictException(
        'Bài đã được cập nhật. Hãy tải lại trước khi lưu',
      );
    if (submission.session_id && ['GRADING_FAILED', 'REVIEW_REQUIRED'].includes(submission.status))
      throw new ConflictException('Hãy nhận chấm bài trong hàng đợi Cần xử lý trước khi lưu điểm');
    const manual = ['GRADING_FAILED', 'REVIEW_REQUIRED', 'TEACHER_GRADING'].includes(submission.status);
    if (submission.status === 'TEACHER_GRADING' && submission.teacher_claimed_by !== teacherId)
      throw new ConflictException('Bạn cần nhận chấm bài trước khi lưu điểm');
    if (
      !['AI_GRADED', 'TEACHER_REVIEWED', 'GRADING_FAILED', 'REVIEW_REQUIRED', 'TEACHER_GRADING'].includes(
        submission.status,
      )
    )
      throw new BadRequestException(
        'Bài đang xử lý hoặc chưa có bài nộp để chấm',
      );
    if (dto.decision === 'KEEP_AI') {
      if (manual || !Number.isFinite(submission.ai_score))
        throw new BadRequestException('Chưa có điểm AI để giữ nguyên');
      if (
        submission.task_snapshot?.grading_version === 'writing-v4' ||
        usesSpeakingTaskPolicy(submission.task_snapshot)
      ) {
        dto.teacher_grading = {
          ...dto.teacher_grading,
          criteria_scores: submission.ai_evaluation.criteria_scores,
          raw_score: submission.ai_evaluation.raw_score,
          task_assessment: submission.ai_evaluation.task_assessment,
        };
        dto.teacher_feedback =
          dto.teacher_feedback?.trim() ||
          'Giáo viên giữ nguyên kết quả AI và xác nhận đánh giá đáp ứng đề.';
      }
      dto.teacher_score = submission.ai_score;
    }
    if (manual && !dto.teacher_grading)
      throw new BadRequestException('Bài AI lỗi cần phiếu chấm theo rubric');
    if (submission.skill === 'SPEAKING' && submission.recording_refs?.length) {
      for (const ref of submission.recording_refs) {
        const held = await this.discoveryClientService.callService<any>('media', '/media/internal/submitted-recordings/hold', {
          method: 'POST', timeout: 10000,
          throwOnHttpError: true, body: { media_id: ref.media_id, user_id: submission.user_id }
        });
        if (!held) throw new BadRequestException('Bản thu không còn khả dụng để chấm lại');
      }
    }
    if (submission.skill === 'SPEAKING' && !submission.audio_url)
      throw new BadRequestException('Thiếu audio gốc để chấm bài nói');
    if (submission.skill === 'WRITING' && !submission.essay_text?.trim())
      throw new BadRequestException('Thiếu bài viết gốc');
    if (
      dto.teacher_grading &&
      (!dto.teacher_feedback?.trim() || dto.teacher_feedback.trim().length < 10)
    )
      throw new BadRequestException(
        'Cần nhận xét giải thích điểm ít nhất 10 ký tự',
      );
    if (
      (submission.task_snapshot?.grading_version === 'writing-v4' ||
        usesSpeakingTaskPolicy(submission.task_snapshot)) &&
      !dto.teacher_grading
    )
      throw new BadRequestException(
        'Bài này cần phiếu chấm và đánh giá đáp ứng đề',
      );
    const teacherGrade = dto.teacher_grading
      ? gradeByTeacher(
        submission.skill,
        {
          ...submission.task_snapshot,
          student_submission: submission.essay_text,
          transcript:
            submission.whisper_transcript ||
            submission.ai_evaluation?.transcript,
        },
        dto.teacher_grading,
        dto.decision === 'KEEP_AI' ? 'AI_TRANSCRIPT' : 'TEACHER_AUDIO_REVIEW',
        teacherRubric(submission.skill, submission.task_snapshot, submission.ai_evaluation),
      )
      : null;
    const effectiveScore = teacherGrade?.overall_score ?? dto.teacher_score;
    if (
      !Number.isFinite(effectiveScore) ||
      effectiveScore < 0 ||
      effectiveScore > 100
    )
      throw new BadRequestException('Điểm giáo viên không hợp lệ');
    const comparison = gradingComparison(submission.original_ai_score ?? submission.ai_score, effectiveScore);
    const notification = courseGradeAdjustmentNotification(submission, effectiveScore, revision + 1, dto.teacher_feedback);
    submission.review_history = [
      ...(submission.review_history || []),
      {
        grading_comparison: comparison,
        history_version: 1,
        previous_score: submission.final_score,
        previous_raw_score:
          submission.teacher_grading?.raw_score ??
          submission.ai_evaluation?.raw_score ??
          null,
        score: effectiveScore,
        raw_score: teacherGrade?.raw_score ?? null,
        max_score: teacherGrade?.max_score ?? 100,
        grading_standard: teacherGrade?.rubric_snapshot.standard || 'PRACTICAL',
        teacher_grading: teacherGrade || null,
        feedback: dto.teacher_feedback,
        teacher_id: teacherId,
        reviewer_name: teacherName,
        reviewed_at: new Date(),
      },
    ];
    submission.teacher_score = effectiveScore;
    submission.teacher_grading = teacherGrade || null;
    if (manual)
      submission.grading_version = `teacher:${teacherGrade.rubric_snapshot.version}`;
    submission.teacher_feedback =
      dto.teacher_feedback || 'Giáo viên đã duyệt bài và chuẩn hóa điểm số.';
    submission.teacher_id = teacherId;
    submission.teacher_name = teacherName;
    submission.is_teacher_reviewed = true;
    submission.final_score = effectiveScore;
    submission.status = SubmissionStatus.TEACHER_REVIEWED;
    const saved = await this.skillSubmissionModel.findOneAndUpdate(
      {
        _id: submission._id,
        isDeleted: { $ne: true },
        status: originalStatus,
        ...(originalStatus === 'TEACHER_GRADING' ? { teacher_claimed_by: teacherId } : {}),
        $or: [
          { review_revision: revision },
          ...(revision === 0 ? [{ review_revision: { $exists: false } }] : []),
        ],
      },
      {
        $set: {
          grading_comparison: comparison,
          teacher_score: effectiveScore,
          teacher_feedback: submission.teacher_feedback,
          teacher_grading: teacherGrade || null,
          teacher_id: teacherId,
          teacher_name: teacherName,
          grading_owner: 'TEACHER',
          teacher_claimed_by: teacherId,
          teacher_claimed_name: teacherName,
          teacher_claimed_at: submission.teacher_claimed_at || new Date(),
          is_teacher_reviewed: true,
          final_score: effectiveScore,
          status: SubmissionStatus.TEACHER_REVIEWED,
          grading_version: submission.grading_version,
          review_history: submission.review_history,
        },
        $inc: { review_revision: 1 },
        ...(notification ? { $push: { grade_change_notifications: notification } } : {}),
      },
      { new: true },
    );
    if (!saved)
      throw new ConflictException(
        'Bài đang được chấm hoặc đã được cập nhật. Hãy tải lại trước khi lưu',
      );
    submission = saved;
    noteAiTeacherPair({ ai_score: submission.ai_score ?? null, teacher_score: effectiveScore, independent: false }, submission.skill, submission.user_id);
    await this.assessmentService.refreshReviewedResult(submission);
    await this.finishSession(String(submission.session_id));
    await this.deliverGradeChangeNotifications(submission);
    await this.enqueueCalibrationAnchor(
      submission,
      teacherGrade || undefined,
      `calibration-anchor:COURSE_REVIEW:${submission.skill}:${submission._id}:r${submission.review_revision || 1}`,
    );

    await this.outboxService.createEvent(
      'user_queue',
      'TEACHER_REVIEWED_SUBMISSION',
      {
        event: 'TEACHER_REVIEWED_SUBMISSION',
        user_id: submission.user_id,
        course_id: submission.course_id,
        submission_id: submission._id,
        teacher_score: effectiveScore,
        teacher_feedback: submission.teacher_feedback,
        timestamp: new Date().toISOString(),
      },
    );

    return submission;
  }
}
