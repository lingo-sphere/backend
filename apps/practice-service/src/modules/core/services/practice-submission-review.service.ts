// Service xử lý nghiệp vụ phúc khảo và chấm điểm bài nộp luyện tập.

import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { evaluateDiscrepancy, gradingComparison } from '@libs/common/src/utils/grading-comparison.util';
import { holdSubmittedRecordings, RECORDING_RETENTION_MS } from '@libs/common/src/utils/submitted-recording.util';
import { IndependentGradingService } from '@libs/common/src/independent-grading/independent-grading.service';

import { availableTeacherRubric, gradeByTeacher, teacherRubric } from '@libs/common/src/utils/teacher-grading.util';
import { usesSpeakingTaskPolicy } from '@libs/common/src/utils/speaking-score-policy.util';
import {
  AI_CALIBRATION_ANCHOR_EVENT,
  AI_CALIBRATION_ANCHOR_QUEUE,
  buildSpeakingCalibrationAnchor,
  buildWritingCalibrationAnchor,
} from '@libs/common/src/utils/calibration-anchor.util';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { IUser, OutboxService, isStaffRole } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { SpeakingAttempt } from '../schemas/speaking-attempt.schema';
import { WritingSubmission } from '../schemas/writing-submission.schema';
import { SpeakingExercise } from '../schemas/speaking-exercise.schema';
import { WritingExercise } from '../schemas/writing-exercise.schema';
import { SpeakingGradingRequest } from '../schemas/speaking-grading-request.schema';
import { WritingGradingRequest } from '../schemas/writing-grading-request.schema';
import { UserPracticeProfile } from '../schemas/user-practice-profile.schema';
import { UserSkillDaily } from '../schemas/user-skill-daily.schema';
import { UserSpeakingProfile } from '../schemas/user-speaking-profile.schema';
import {
  DecidePracticeReviewDto,
  PracticeReviewQueryDto,
} from '../dto/practice-review.dto';
import { SpeakingPracticeService } from './speaking-practice.service';
import { WritingPracticeService } from './writing-practice.service';

interface CombinedRowData {
  _id: unknown;
  review_priority?: number;
  practice_review?: { requested_at?: string | Date | null } | null;
  created_at?: string | Date | null;
  createdAt?: string | Date | null;
}

interface FailedRequestRow extends CombinedRowData {
  user_id?: string;
  exercise_id?: string;
  status?: string;
  error?: unknown;
  exercise_snapshot?: { grading_standard?: string };
  context?: {
    task?: { grading_standard?: string };
    exercise?: { grading_standard?: string };
  };
}

interface SubmissionRowMeta {
  user_full_name: string | null;
  user_email: string | null;
  user_avatar: string | null;
  title: string;
  exercise_type?: string;
}

@Injectable()
export class PracticeSubmissionReviewService {
  constructor(
    @InjectModel(SpeakingAttempt.name) private readonly speaking: Model<any>,
    @InjectModel(WritingSubmission.name) private readonly writing: Model<any>,
    @InjectModel(SpeakingExercise.name)
    private readonly speakingExercises: Model<any>,
    @InjectModel(WritingExercise.name)
    private readonly writingExercises: Model<any>,
    @InjectModel(SpeakingGradingRequest.name)
    private readonly speakingRequests: Model<any>,
    @InjectModel(WritingGradingRequest.name)
    private readonly writingRequests: Model<any>,
    @InjectModel(UserPracticeProfile.name)
    private readonly profiles: Model<any>,
    @InjectModel(UserSkillDaily.name) private readonly daily: Model<any>,
    @InjectModel(UserSpeakingProfile.name)
    private readonly speakingProfiles: Model<any>,
    private readonly outbox: OutboxService,
    private readonly speaker: SpeakingPracticeService,
    private readonly writer: WritingPracticeService,
    @Optional() private readonly discovery?: DiscoveryClientService,
    @Optional() private readonly independent?: IndependentGradingService,
  ) {}

  onModuleInit() { this.independent?.registerDelivery('PRACTICE:', job => this.applyIndependentDecision(job)); }

  async independentQueue(actor: IUser) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException('Cần quyền giáo viên');
    const groups = await Promise.all(['SPEAKING', 'WRITING'].map(async skill => {
      const scope = {};
      const rows = await this.model(skill).find({ $and: [scope, { isDeleted: { $ne: true }, status: 'COMPLETED', score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] } }] })
        .select('_id title exercise_type practice_review created_at submitted_at').sort({ created_at: 1 }).lean();
      const requests = await this.requestModel(skill).find({ status: 'FAILED', 'support_review.status': { $in: ['REQUESTED', 'CLAIMED'] } })
        .select('_id support_review createdAt').lean();
      return [...rows.map(r => ({ id: String(r._id), source_key: `PRACTICE:${skill}:${r._id}`, skill, source_kind: 'PRACTICE',
        title: r.title || r.exercise_type || `Luyện tập ${skill}`, since: r.practice_review?.requested_at || r.submitted_at || r.created_at,
        has_appeal: Boolean(r.practice_review?.requested_at) })), ...requests.map(r => ({ id: String(r._id), source_key: `PRACTICE:${skill}:${r._id}`, skill,
          source_kind: 'PRACTICE', title: `Bài ${skill} cần giáo viên`, since: r.support_review?.requested_at || r.createdAt, has_appeal: true }))];
    }));
    return this.independent.triage(groups.flat(), actor.user_id);
  }

  async applyIndependentDecision(job: any) {
    const { skill, id } = job.context, model = this.model(skill), consensus = job.consensus;
    if (!consensus || job.grading_status !== 'FINALIZED') throw new ConflictException('Chưa chốt điểm giáo viên');
    const scoreSource = consensus.method === 'SINGLE_TEACHER' ? 'TEACHER_INDEPENDENT' : 'TEACHER_CONSENSUS';
    await model.db.transaction(async session => {
      let row: any = await model.findById(this.id(id)).session(session).lean();
      if (!row && job.context.kind === 'PRACTICE_REQUEST') {
        const requests = this.requestModel(skill), request: any = await requests.findById(this.id(id)).session(session).lean();
        if (!request) throw new NotFoundException('Không còn bài nộp gốc');
        const resultId = request[skill === 'SPEAKING' ? 'attempt_id' : 'submission_id'];
        if (resultId) row = await model.findById(resultId).session(session).lean();
        if (!row) {
          if (request.status !== 'FAILED') throw new ConflictException('Bài đang được AI xử lý; chưa đồng bộ điểm giáo viên');
          const original = this.frozenRequest(skill, request);
          const [created] = await model.create([{ user_id: request.user_id, exercise_id: request.exercise_id, request_id: request.request_id,
            exercise_type: original.task?.exercise_type, task_snapshot: original.task, content: original.content ?? '',
            is_empty_submission: skill === 'WRITING' && original.content === '',
            teacher_consensus_summary: consensus.outcome === 'UNGRADABLE' ? { ...consensus, source_key: job.source_key } : undefined,
            audio_url: original.audio, dialogue_turns_results: original.turns, recording_refs: request.recordings,
            ai_evaluation: {}, original_ai_score: null, original_ai_raw_score: null, grading_origin: 'TEACHER',
            overall_score: consensus.score, final_score: consensus.score, raw_score: consensus.score, max_score: 100,
            grading_standard: 'PRACTICAL', status: 'COMPLETED', submitted_at: request.createdAt,
          }], { session });
          row = created.toObject();
          const updated = await requests.updateOne({ _id: request._id, status: 'FAILED' }, { $set: { status: 'COMPLETED',
            [skill === 'SPEAKING' ? 'attempt_id' : 'submission_id']: String(row._id), notification_pending: false }, $unset: { error: 1, processing_token: 1 } }, { session });
          if (!updated.modifiedCount) throw new ConflictException('Bài nộp đã đổi trạng thái');
        }
      }
      if (!row || row.isDeleted) throw new NotFoundException('Không còn bài làm gốc để đồng bộ');
      if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source) && row.teacher_consensus_summary?.source_key === job.source_key) return;
      if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source)) throw new ConflictException('Bài đã được khóa bởi một phiên điểm giáo viên khác');
      const summary = { ...consensus, source_key: job.source_key, case_id: String(job._id), score_scale: 'INTERNAL_100' };
      const voteAssessment = job.votes?.[0]?.assessment;
      const baseComparison = gradingComparison(job.ai_baseline?.score ?? null, consensus.score);
      const discrepancy = evaluateDiscrepancy({
        aiScore: job.ai_baseline?.score ?? job.context.ai_score ?? null,
        teacherScore: consensus.score,
        aiRawScore: job.ai_baseline?.raw_score ?? job.context.original_ai_raw_score ?? null,
        teacherRawScore: voteAssessment?.raw_score ?? null,
        maxScore: voteAssessment?.max_score ?? row.max_score ?? 100,
        gradingStandard: voteAssessment?.rubric_snapshot?.standard || row.grading_standard || 'PRACTICAL',
        aiOutcome: job.ai_baseline?.outcome ?? job.context.ai_outcome ?? null,
        teacherOutcome: consensus.outcome,
      });
      const richComparison = {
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
      const saved: any = await model.findOneAndUpdate({ _id: row._id, score_source: { $nin: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'] } }, { $set: {
        original_ai_score: job.context.ai_score ?? row.original_ai_score ?? null,
        original_ai_raw_score: job.context.original_ai_raw_score ?? row.original_ai_raw_score ?? null,
        overall_score: consensus.score, final_score: consensus.score,
        raw_score: row.grading_standard === 'TOEIC' ? Math.round(consensus.score / 100 * (row.max_score || 100)) : consensus.score,
        score_source: scoreSource, teacher_consensus_summary: summary, grading_status: 'FINALIZED', review_priority: 0,
        practice_review: { ...row.practice_review, status: 'RESOLVED', decision: 'ADJUST', grading_method: scoreSource,
          ...(consensus.method === 'SINGLE_TEACHER' ? { reviewer_id: consensus.selected_reviewers[0], teacher_grading: voteAssessment,
            grading_comparison: richComparison } : {}),
          score: consensus.score, feedback: consensus.feedback, reviewed_at: consensus.finalized_at },
      }, $inc: { review_revision: 1 }, $push: { review_history: { grading_method: scoreSource,
        previous_score: row.overall_score, score: consensus.score, reviewed_at: consensus.finalized_at, source_key: job.source_key,
        reviewer_id: consensus.method === 'SINGLE_TEACHER' ? consensus.selected_reviewers[0] : undefined } } }, { new: true, session }).lean();
      if (!saved) throw new ConflictException('Kết quả vừa được cập nhật ở nơi khác');
      await this.refreshScores(skill, saved, session);
      await this.outbox.createEvent('notification_queue', 'PRACTICE_REVIEW_RESOLVED', { event: 'PRACTICE_REVIEW_RESOLVED',
        event_id: `teacher-review:${job.source_key}`, user_id: row.user_id, submission_id: String(row._id), skill,
        score: consensus.score, feedback: consensus.feedback, action_url: `/${skill.toLowerCase()}/result/${row._id}` }, session);
      await this.enqueueCalibrationAnchor(
        skill,
        saved,
        job.votes?.[0]?.assessment,
        `calibration-anchor:PRACTICE:${skill}:${saved._id}:r${saved.review_revision || 1}`,
        session,
      );
    });
  }

  private async enqueueCalibrationAnchor(
    skill: string,
    doc: Record<string, any>,
    teacherAssessment: Record<string, any> | undefined,
    eventId: string,
    session?: ClientSession,
  ) {
    if (!this.outbox) return;
    const anchor =
      skill === 'WRITING'
        ? buildWritingCalibrationAnchor(doc, teacherAssessment)
        : skill === 'SPEAKING'
          ? buildSpeakingCalibrationAnchor(doc, teacherAssessment)
          : null;
    if (!anchor) return;
    await this.outbox.createEvent(
      AI_CALIBRATION_ANCHOR_QUEUE,
      AI_CALIBRATION_ANCHOR_EVENT,
      {
        event: AI_CALIBRATION_ANCHOR_EVENT,
        event_id: eventId,
        source_service: 'PRACTICE',
        anchor,
      },
      session,
    );
  }

  async workQueue(actor: IUser) {
    // Only metadata is loaded; audio and essays are fetched on opening the review.
    const groups = await Promise.all(['SPEAKING', 'WRITING'].map(async skill => {
      const scope = await this.scope(skill, actor);
      const rows = await this.model(skill).find({ $and: [scope, {
        isDeleted: { $ne: true }, status: 'COMPLETED', 'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] },
      }] }).select('_id user_id user_full_name user_email practice_review review_revision')
        .sort({ 'practice_review.requested_at': 1, _id: 1 }).lean();
      return rows.map(row => ({ ...row, skill }));
    }));
    const support = await Promise.all(['SPEAKING', 'WRITING'].map(async skill => {
      await this.scope(skill, actor);
      const rows = await this.requestModel(skill).find({ status: 'FAILED', 'support_review.status': { $in: ['REQUESTED', 'CLAIMED'] } })
        .select('_id user_id support_review review_revision').sort({ 'support_review.requested_at': 1 }).lean();
      return rows.map(row => ({ ...row, skill, practice_review: row.support_review, record_type: 'GRADING_REQUEST' }));
    }));
    return [...groups.flat(), ...support.flat()];
  }

  async claim(skill: string, id: string, actor: IUser, dto: { release?: boolean; expected_revision?: number }) {
    await this.independent?.assertLegacyReviewAllowed(`PRACTICE:${skill}:${id}`, actor.user_id);
    const model = this.model(skill), scope = await this.scope(skill, actor);
    let row: any = await model.findOne({ _id: this.id(id), ...scope, isDeleted: { $ne: true } }).lean();
    const manual = !row;
    const target = manual ? this.requestModel(skill) : model;
    if (manual) {
      row = await target.findById(this.id(id)).lean();
      if (!row || row.status !== 'FAILED' || !['REQUESTED', 'CLAIMED'].includes(row.support_review?.status))
        throw new NotFoundException('Không có yêu cầu hỗ trợ chờ nhận chấm');
    }
    const key = manual ? 'support_review' : 'practice_review';
    const review = row[key], revision = row.review_revision || 0;
    if (!dto.release && review?.status === 'CLAIMED' && review.claimed_by === actor.user_id)
      return this.detail(skill, id, actor);
    if (dto.release && (!Number.isSafeInteger(dto.expected_revision) || dto.expected_revision !== revision))
      throw new ConflictException('Phiếu nhận chấm đã thay đổi. Hãy tải lại trước khi trả bài');
    if (dto.release && review?.claimed_by !== actor.user_id && actor.role !== 'ADMIN')
      throw new ForbiddenException('Chỉ người nhận chấm hoặc quản trị viên được trả bài');
    if (!dto.release && !manual && !review?.status) {
      // The initial scoped lookup already restricts instructors to results they may review.
      if (!isStaffRole(actor.role)) throw new ForbiddenException('Không có quyền nhận chấm bài này');
      if (row.status !== 'COMPLETED' || !Number.isFinite(row.overall_score))
        throw new BadRequestException('Bài chưa có kết quả hợp lệ để nhận chấm');
      if (skill === 'SPEAKING') await holdSubmittedRecordings(this.discovery, row.user_id, row.recording_refs);
      // Replace the nullable review atomically; dotted updates cannot create fields inside null.
      const started = await target.findOneAndUpdate({ _id: row._id, isDeleted: { $ne: true }, status: 'COMPLETED',
        'practice_review.status': { $exists: false },
        $or: [{ review_revision: revision }, ...(revision === 0 ? [{ review_revision: { $exists: false } }] : [])],
      }, { $set: { practice_review: { status: 'CLAIMED', initiated_by: actor.role, requested_at: new Date(),
        claimed_by: actor.user_id, claimed_name: actor.name || actor.email || actor.user_id, claimed_at: new Date() } },
        $inc: { review_revision: 1 } }, { new: true });
      if (!started) throw new ConflictException('Bài đã được nhận hoặc cập nhật ở nơi khác');
      return this.detail(skill, id, actor);
    }
    const updated = await target.findOneAndUpdate({ _id: row._id, isDeleted: { $ne: true },
      [`${key}.status`]: dto.release ? 'CLAIMED' : 'REQUESTED',
      ...(dto.release ? { [`${key}.claimed_by`]: review.claimed_by } : {}),
      $or: [{ review_revision: revision }, ...(revision === 0 ? [{ review_revision: { $exists: false } }] : [])],
    }, { $set: { [`${key}.status`]: dto.release ? 'REQUESTED' : 'CLAIMED',
      [`${key}.claimed_by`]: dto.release ? null : actor.user_id,
      [`${key}.claimed_name`]: dto.release ? null : actor.name || actor.email || actor.user_id,
      [`${key}.claimed_at`]: dto.release ? null : new Date(),
    }, $inc: { review_revision: 1 } }, { new: true });
    if (!updated) throw new ConflictException('Bài đã được nhận hoặc cập nhật ở nơi khác');
    return this.detail(skill, id, actor);
  }
  private assertClaim(review: any, actor: IUser) {
    if (review?.status !== 'CLAIMED' || review.claimed_by !== actor.user_id)
      throw new ConflictException('Bạn cần nhận chấm yêu cầu này trước khi lưu kết quả');
  }
  private async accountProfiles(userIds: string[]) {
    return new Map(await Promise.all([...new Set(userIds)].map(async id => {
      const response: any = await this.discovery?.callService('user-service',
        `/users/profile/${encodeURIComponent(id)}`, { timeout: 3000 }).catch(() => null);
      const profile = response?.profile || response;
      return [id, {
        email: profile?.email || null,
        full_name: profile?.full_name || null,
        avatar_url: profile?.avatar_url || null,
      }] as const;
    })));
  }

  private async accountEmails(userIds: string[]) {
    const profiles = await this.accountProfiles(userIds);
    return new Map([...profiles].map(([id, p]) => [id, p.email]));
  }

  private async metadata(rows: any[], skill: string) {
    const exercises = skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises;
    const ids = [...new Set(rows.map(row => String(row.exercise_id)))].filter(id => /^[a-f\d]{24}$/i.test(id));
    const [profiles, exerciseRows] = await Promise.all([
      this.accountProfiles(rows.map(row => row.user_id)),
      exercises.find({ _id: { $in: ids } }).select('_id title title_vi exercise_type').lean(),
    ]);
    const byId = new Map(exerciseRows.map((exercise: any) => [String(exercise._id), exercise]));
    return rows.map(row => {
      const exercise: any = byId.get(String(row.exercise_id));
      const u = profiles.get(row.user_id);
      return {
        user_full_name: u?.full_name || row.user_full_name || null,
        user_email: u?.email || row.user_email || null,
        user_avatar: u?.avatar_url || row.user_avatar || null,
        title: row.task_snapshot?.title || row.writing_source?.title || row.exercise_snapshot?.title ||
          row.context?.exercise?.title || exercise?.title || exercise?.title_vi || 'Bài luyện tập',
        exercise_type:
          row.exercise_type ||
          row.task_snapshot?.exercise_type ||
          row.exercise_snapshot?.exercise_type ||
          row.context?.task?.exercise_type ||
          row.context?.exercise?.exercise_type ||
          exercise?.exercise_type,
      };
    });
  }

  private model(skill: string) {
    if (!['SPEAKING', 'WRITING'].includes(skill))
      throw new BadRequestException('Kỹ năng luyện tập không hợp lệ');
    return skill === 'SPEAKING' ? this.speaking : this.writing;
  }
  private id(id: string) {
    if (!/^[a-f\d]{24}$/i.test(id || ''))
      throw new BadRequestException('ID bài nộp không hợp lệ');
    return id;
  }
  private async scope(skill: string, actor: IUser) {
    if (actor?.role === 'ADMIN') return {};
    if (!isStaffRole(actor?.role))
      throw new ForbiddenException('Cần quyền giáo viên hoặc quản trị viên');
    const exercises =
      skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises;
    const authored = await exercises
      .find({ creator_id: actor.user_id })
      .distinct('_id');
    const prefix = `PRACTICE:${skill}:`;
    const reviewedKeys = await this.independent?.reviewedSourceKeys(actor.user_id, prefix) || [];
    const reviewedIds = reviewedKeys.map(key => key.slice(prefix.length)).filter(id => /^[a-f\d]{24}$/i.test(id));
    return {
      $or: [
        { 'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] } },
        { 'practice_review.reviewer_id': actor.user_id },
        { _id: { $in: reviewedIds } },
        { exercise_id: { $in: authored } },
      ],
    };
  }
  private summary(row: any, skill: string, actor?: IUser) {
    const ai = row.grading_origin === 'TEACHER' ? null :
      row.original_ai_score ??
      row.ai_evaluation?.overall_score ??
      row.overall_score;
    return {
      id: String(row._id),
      skill,
      submitted_at: row.submitted_at || row.completed_at || row.created_at || row.createdAt || null,
      completed_at: row.completed_at || null,
      created_at: row.created_at || row.createdAt || null,
      status: row.status,
      attempt_number: row.attempt_number,
      version_number: row.version_number,
      word_count: row.word_count,
      recording_duration_seconds: row.recording_duration_seconds,
      writing_time_seconds: row.writing_time_seconds,
      overall_score: row.overall_score,
      ai_score: ai,
      raw_score: row.raw_score ?? null,
      max_score: row.max_score ?? 100,
      original_ai_raw_score: row.grading_origin === 'TEACHER' ? null :
        row.original_ai_raw_score ?? row.ai_evaluation?.raw_score ?? null,
      grading_standard: row.grading_standard || 'PRACTICAL',
      grading_version: row.grading_version || 'legacy',
      grading_origin: row.grading_origin || 'AI',
      score_source: row.score_source || row.grading_origin || 'AI',
      official_score_approval: row.official_score_approval || null,
      grading_status: row.grading_status,
      teacher_consensus_summary: row.teacher_consensus_summary ? actor ? row.teacher_consensus_summary : {
        score: row.teacher_consensus_summary.score, outcome: row.teacher_consensus_summary.outcome, feedback: row.teacher_consensus_summary.feedback,
        ratings: (row.teacher_consensus_summary.ratings || []).map(r => ({ label: r.label, score: r.score, outcome: r.outcome, feedback: r.feedback })),
      } : null,
      teacher_rubric: availableTeacherRubric(skill, row.task_snapshot, row.ai_evaluation),
      requires_teacher_grading: row.task_snapshot?.grading_version === 'writing-v4' ||
        usesSpeakingTaskPolicy(row.task_snapshot),
      review: row.practice_review || null,
      can_claim: !!actor && isStaffRole(actor.role) &&
        !['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source) &&
        row.status === 'COMPLETED' && Number.isFinite(row.overall_score) &&
        (!row.practice_review?.status || row.practice_review.status === 'REQUESTED'),
      grading_comparison: row.practice_review?.grading_comparison || null,
      revision: row.review_revision || 0,
      review_history: row.review_history || [],
      can_request:
        !['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source) &&
        row.status === 'COMPLETED' &&
        Number.isFinite(row.overall_score) &&
        !row.practice_review?.requested_at,
    };
  }
  async ownerResult(skill: string, id: string, userId: string) {
    const row = await this.model(skill)
      .findOne({ _id: this.id(id), user_id: userId, isDeleted: { $ne: true } })
      .lean();
    if (!row)
      throw new NotFoundException('Không tìm thấy bài luyện tập của bạn');
    return this.summary(row, skill);
  }
  async ownerSubmission(skill: string, id: string, userId: string) {
    const row: any = await this.model(skill)
      .findOne({ _id: this.id(id), user_id: userId, isDeleted: { $ne: true } })
      .lean();
    if (!row)
      throw new NotFoundException('Không tìm thấy bài luyện tập của bạn');
    const exercises =
      skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises;
    const exercise =
      row.task_snapshot || (await exercises.findById(row.exercise_id).lean());
    return {
      ...row,
      id: String(row._id),
      exercise: exercise
        ? {
            ...exercise,
            id: String(row.exercise_id),
            _id: String(row.exercise_id),
          }
        : null,
      snapshot_available: !!row.task_snapshot,
    };
  }
  async requestReview(
    skill: string,
    id: string,
    userId: string,
    reason: string,
  ) {
    reason = reason?.trim();
    if (!reason || reason.length > 2000)
      throw new BadRequestException('Lý do phúc khảo không được để trống và tối đa 2000 ký tự');
    const model = this.model(skill);
    const row: any = await model
      .findOne({ _id: this.id(id), user_id: userId, isDeleted: { $ne: true } })
      .lean();
    if (!row)
      throw new NotFoundException('Không tìm thấy bài luyện tập của bạn');
    if (row.status !== 'COMPLETED' || !Number.isFinite(row.overall_score))
      throw new BadRequestException('Bài chưa có điểm hợp lệ để phúc khảo');
    if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source)) throw new ConflictException('Bài đã chốt điểm giáo viên và khóa vĩnh viễn');
    if (row.practice_review?.requested_at) return this.summary(row, skill);
    if (skill === 'SPEAKING') await holdSubmittedRecordings(this.discovery, userId, row.recording_refs);
    const updated = await model
      .findOneAndUpdate(
        {
          _id: row._id,
          'practice_review.requested_at': { $exists: false },
          $or: [
            { review_revision: row.review_revision || 0 },
            ...(row.review_revision
              ? []
              : [{ review_revision: { $exists: false } }]),
          ],
        },
        {
          $set: {
            practice_review: {
              status: 'REQUESTED',
              reason,
              requested_at: new Date(),
            },
            review_priority: 1,
            ...(skill === 'SPEAKING' ? { audio_retention_until: null } : {}),
          },
          $inc: { review_revision: 1 },
        },
        { new: true },
      )
      .lean();
    if (!updated) {
      const latest: any = await model.findById(row._id).lean();
      if (latest?.practice_review?.requested_at)
        return this.summary(latest, skill);
      throw new ConflictException(
        'Bài vừa được cập nhật. Vui lòng tải lại kết quả',
      );
    }
    return this.summary(updated, skill);
  }
  async list(skill: string, actor: IUser, query: PracticeReviewQueryDto) {
    const model = this.model(skill);
    const scope = await this.scope(skill, actor);
    const filter: any = {
      ...scope,
      isDeleted: { $ne: true },
      status: 'COMPLETED',
    };
    const exerciseTypes = parseCsvFilter(query.exercise_type);
    const exerciseTypeFilter = toMongoStringFilter(exerciseTypes);
    if (exerciseTypeFilter) filter.exercise_type = exerciseTypeFilter;
    const standards = parseCsvFilter(query.standard);
    if (standards.length === 1 && standards[0] === 'TOEIC') {
      filter.grading_standard = 'TOEIC';
    } else if (standards.length === 1 && standards[0] === 'PRACTICAL') {
      filter.grading_standard = { $in: ['PRACTICAL', null] };
    }
    if (query.from_date || query.to_date) {
      filter.created_at = {};
      if (query.from_date) {
        filter.created_at.$gte = new Date(query.from_date);
      }
      if (query.to_date) {
        filter.created_at.$lte = new Date(query.to_date);
      }
    }
    if (query.search?.trim()) {
      const escaped = query.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exercises = skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises;
      const matchingExercises = await exercises.find({ $or: [
        { title: { $regex: escaped, $options: 'i' } },
        { title_vi: { $regex: escaped, $options: 'i' } },
      ] }).distinct('_id');
      let matchingUsers: string[] = [];
      if (query.search.includes('@')) {
        const emails = await this.accountEmails(await model.find(filter).distinct('user_id'));
        matchingUsers = [...emails].filter(([, email]) => email?.toLowerCase().includes(query.search.trim().toLowerCase())).map(([id]) => id);
      }
      filter.$and = [
        {
          $or: [
            { user_id: { $regex: escaped, $options: 'i' } },
            { 'task_snapshot.title': { $regex: escaped, $options: 'i' } },
            { 'writing_source.title': { $regex: escaped, $options: 'i' } },
            { exercise_id: { $in: matchingExercises } },
            { user_id: { $in: matchingUsers } },
          ],
        },
      ];
    }
    const totals = { ...filter };
    const statuses = parseCsvFilter(query.status);
    const page = query.page || 1;
    const limit = query.limit || 20;
    const wantsFailed = statuses.includes('FAILED');
    if (wantsFailed && actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Bài chấm lỗi do quản trị viên hỗ trợ xử lý',
      );
    }
    const resultStatuses = statuses.filter((s) => s !== 'FAILED');
    if (wantsFailed && resultStatuses.length === 0) {
      return this.failedList(skill, actor, page, limit, query, model, totals);
    }
    if (resultStatuses.length > 0) {
      const statusClauses: Record<string, unknown>[] = [];
      if (resultStatuses.includes('REQUESTED')) {
        statusClauses.push({ 'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] } });
      }
      if (resultStatuses.includes('RESOLVED')) {
        statusClauses.push({ 'practice_review.status': 'RESOLVED' });
      }
      if (resultStatuses.includes('NONE')) {
        statusClauses.push({ 'practice_review.status': null });
      }
      if (statusClauses.length === 1) {
        Object.assign(filter, statusClauses[0]);
      } else if (statusClauses.length > 1) {
        filter.$and = [...(filter.$and || []), { $or: statusClauses }];
      }
    }
    const resultSelect =
      '_id grading_origin user_id exercise_id exercise_type overall_score original_ai_score original_ai_raw_score raw_score max_score grading_standard grading_version review_revision practice_review review_priority created_at submitted_at completed_at status task_snapshot.title task_snapshot.exercise_type writing_source.title ai_evaluation.overall_score ai_evaluation.raw_score attempt_number version_number word_count recording_duration_seconds writing_time_seconds review_history score_source grading_status official_score_approval teacher_consensus_summary';
    const resultSort = {
      review_priority: -1 as const,
      'practice_review.requested_at': 1 as const,
      created_at: -1 as const,
      _id: -1 as const,
    };
    if (wantsFailed) {
      const requests = this.requestModel(skill);
      const requestFilter = await this.buildFailedFilter(skill, query);
      const needed = page * limit;
      const [resultRows, resultTotal, failedRows, failedTotal, pending, reviewed] = await Promise.all([
        model.find(filter).select(resultSelect).sort(resultSort).limit(needed).lean(),
        model.countDocuments(filter),
        requests.find(requestFilter).select('-input').sort({ createdAt: -1, _id: -1 }).limit(needed).lean(),
        requests.countDocuments(requestFilter),
        model.countDocuments({
          ...totals,
          'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] },
        }),
        model.countDocuments({ ...totals, 'practice_review.status': 'RESOLVED' }),
      ]);
      const combined = [
        ...resultRows.map((row) => ({ kind: 'RESULT' as const, row })),
        ...failedRows.map((row) => ({ kind: 'GRADING_REQUEST' as const, row })),
      ].sort((a, b) => this.compareCombinedRows(a, b));
      const paged = combined.slice((page - 1) * limit, page * limit);
      const metadata = await this.metadata(paged.map((entry) => entry.row), skill);
      const items = paged.map((entry, index) =>
        entry.kind === 'RESULT'
          ? {
              ...this.summary(entry.row, skill, actor),
              ...metadata[index],
              user_id: entry.row.user_id,
              exercise_id: entry.row.exercise_id,
              record_type: 'RESULT',
            }
          : this.formatFailedRow(entry.row, skill, metadata[index]),
      );
      return {
        items: this.independent
          ? await this.independent.protectLegacyRows(
              items,
              actor.user_id,
              (row) => row.teacher_consensus_summary?.source_key || `PRACTICE:${skill}:${row.id}`,
            )
          : items,
        total: resultTotal + failedTotal,
        pending,
        reviewed,
        page,
        limit,
      };
    }
    const [rows, total, pending, reviewed] = await Promise.all([
      model
        .find(filter)
        .select(resultSelect)
        .sort(resultSort)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      model.countDocuments(filter),
      model.countDocuments({
        ...totals,
        'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] },
      }),
      model.countDocuments({ ...totals, 'practice_review.status': 'RESOLVED' }),
    ]);
    const metadata = await this.metadata(rows, skill);
    const items = rows.map((row: any, index: number) => ({ ...this.summary(row, skill, actor), ...metadata[index],
      user_id: row.user_id, exercise_id: row.exercise_id, record_type: 'RESULT' }));
    return {
      items: this.independent ? await this.independent.protectLegacyRows(items, actor.user_id, row => row.teacher_consensus_summary?.source_key || `PRACTICE:${skill}:${row.id}`) : items,
      total,
      pending,
      reviewed,
      page,
      limit,
    };
  }
  private compareCombinedRows(
    a: { kind: 'RESULT' | 'GRADING_REQUEST'; row: CombinedRowData },
    b: { kind: 'RESULT' | 'GRADING_REQUEST'; row: CombinedRowData },
  ): number {
    const priorityA = a.kind === 'RESULT' ? Number(a.row.review_priority || 0) : 0;
    const priorityB = b.kind === 'RESULT' ? Number(b.row.review_priority || 0) : 0;
    if (priorityA !== priorityB) return priorityB - priorityA;
    if (priorityA > 0) {
      const reqA = a.row.practice_review?.requested_at ? new Date(a.row.practice_review.requested_at).getTime() : Number.POSITIVE_INFINITY;
      const reqB = b.row.practice_review?.requested_at ? new Date(b.row.practice_review.requested_at).getTime() : Number.POSITIVE_INFINITY;
      if (reqA !== reqB) return reqA - reqB;
    }
    const rawTimeA = a.kind === 'RESULT' ? a.row.created_at || a.row.createdAt : a.row.createdAt;
    const rawTimeB = b.kind === 'RESULT' ? b.row.created_at || b.row.createdAt : b.row.createdAt;
    const timeA = rawTimeA ? new Date(rawTimeA).getTime() : 0;
    const timeB = rawTimeB ? new Date(rawTimeB).getTime() : 0;
    if (timeA !== timeB) return timeB - timeA;
    return String(b.row._id).localeCompare(String(a.row._id));
  }
  private async buildFailedFilter(skill: string, query: PracticeReviewQueryDto) {
    const requests = this.requestModel(skill);
    const andClauses: Record<string, unknown>[] = [
      { status: { $in: ['FAILED', 'PENDING', 'PROCESSING'] } },
    ];
    const exerciseTypes = parseCsvFilter(query.exercise_type);
    const exerciseTypeFilter = toMongoStringFilter(exerciseTypes);
    if (exerciseTypeFilter) {
      if (skill === 'SPEAKING') {
        andClauses.push({ 'exercise_snapshot.exercise_type': exerciseTypeFilter });
      } else {
        andClauses.push({
          $or: [
            { 'context.task.exercise_type': exerciseTypeFilter },
            { 'context.exercise.exercise_type': exerciseTypeFilter },
          ],
        });
      }
    }
    const standards = parseCsvFilter(query.standard);
    if (standards.length === 1 && standards[0] === 'TOEIC') {
      if (skill === 'SPEAKING') {
        andClauses.push({ 'exercise_snapshot.grading_standard': 'TOEIC' });
      } else {
        andClauses.push({
          $or: [
            { 'context.task.grading_standard': 'TOEIC' },
            { 'context.exercise.grading_standard': 'TOEIC' },
          ],
        });
      }
    } else if (standards.length === 1 && standards[0] === 'PRACTICAL') {
      if (skill === 'SPEAKING') {
        andClauses.push({ 'exercise_snapshot.grading_standard': { $ne: 'TOEIC' } });
      } else {
        andClauses.push({
          'context.task.grading_standard': { $ne: 'TOEIC' },
          'context.exercise.grading_standard': { $ne: 'TOEIC' },
        });
      }
    }
    if (query.from_date || query.to_date) {
      const createdAt: Record<string, Date> = {};
      if (query.from_date) {
        createdAt.$gte = new Date(query.from_date);
      }
      if (query.to_date) {
        createdAt.$lte = new Date(query.to_date);
      }
      andClauses.push({ createdAt });
    }
    if (query.search?.trim()) {
      const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exercises = skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises;
      const exerciseIds = await exercises.find({ $or: [
        { title: { $regex: escaped, $options: 'i' } }, { title_vi: { $regex: escaped, $options: 'i' } },
      ] }).distinct('_id');
      let userIds: string[] = [];
      if (query.search.includes('@')) {
        const baseFilter = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
        const emails = await this.accountEmails(await requests.find(baseFilter).distinct('user_id'));
        userIds = [...emails].filter(([, email]) => email?.toLowerCase().includes(query.search.trim().toLowerCase())).map(([id]) => id);
      }
      andClauses.push({
        $or: [
          { user_id: { $regex: escaped, $options: 'i' } },
          { 'exercise_snapshot.title': { $regex: escaped, $options: 'i' } },
          { 'context.exercise.title': { $regex: escaped, $options: 'i' } },
          { exercise_id: { $in: exerciseIds.map(String) } },
          { user_id: { $in: userIds } },
        ],
      });
    }
    return andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
  }
  private formatFailedRow(row: FailedRequestRow, skill: string, meta: SubmissionRowMeta) {
    const gradingStandard =
      (skill === 'WRITING'
        ? row.context?.task?.grading_standard || row.context?.exercise?.grading_standard
        : row.exercise_snapshot?.grading_standard) || 'PRACTICAL';
    return {
      id: String(row._id),
      skill,
      user_id: row.user_id,
      ...meta,
      exercise_id: row.exercise_id,
      submitted_at: row.createdAt || null,
      created_at: row.createdAt || null,
      completed_at: null,
      overall_score: null,
      ai_score: null,
      grading_standard: gradingStandard,
      revision: 0,
      review: null,
      status: row.status,
      error: row.error,
      record_type: 'GRADING_REQUEST',
    };
  }
  private async failedList(
    skill: string,
    actor: IUser,
    page: number,
    limit: number,
    query: PracticeReviewQueryDto,
    model: ReturnType<PracticeSubmissionReviewService['model']>,
    totals: Record<string, unknown>,
  ) {
    if (actor.role !== 'ADMIN')
      throw new ForbiddenException(
        'Bài chấm lỗi do quản trị viên hỗ trợ xử lý',
      );
    const requests = this.requestModel(skill);
    const filter = await this.buildFailedFilter(skill, query);
    const [rows, total, pending, reviewed] = await Promise.all([
      requests
        .find(filter)
        .select('-input')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      requests.countDocuments(filter),
      model.countDocuments({
        ...totals,
        'practice_review.status': { $in: ['REQUESTED', 'CLAIMED'] },
      }),
      model.countDocuments({ ...totals, 'practice_review.status': 'RESOLVED' }),
    ]);
    const metadata = await this.metadata(rows, skill);
    const items = rows.map((row, index) =>
      this.formatFailedRow(row, skill, metadata[index]),
    );
    return {
      items: this.independent ? await this.independent.protectLegacyRows(items, actor.user_id, row => `PRACTICE:${skill}:${row.id}`) : items,
      total,
      pending,
      reviewed,
      page,
      limit,
    };
  }
  async detail(skill: string, id: string, actor: IUser, blindSource = false) {
    const model = this.model(skill);
    const scope = await this.scope(skill, actor);
    let row: any = await model
      .findOne({ _id: this.id(id), ...scope, isDeleted: { $ne: true } })
      .lean();
    if (!row && isStaffRole(actor?.role) && await this.independent?.canReadLegacy(`PRACTICE:${skill}:${id}`, actor.user_id))
      row = await model.findOne({ _id: this.id(id), isDeleted: { $ne: true } }).lean();
    if (!row && isStaffRole(actor?.role)) row = await model.findOne({ _id: this.id(id), isDeleted: { $ne: true }, $or: [{ score_source: { $in: ['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT', 'ADMIN_APPROVED_AI'] } }, { 'practice_review.status': { $in: ['RESOLVED', 'FINALIZED'] } }] }).lean();
    if (!row) return this.failedDetail(skill, id, actor);
    if (!blindSource) await this.independent?.legacyAiAccess(row.teacher_consensus_summary?.source_key || `PRACTICE:${skill}:${id}`, actor.user_id);
    const [metadata] = await this.metadata([row], skill);
    return {
      ...row,
      ...this.summary(row, skill, actor),
      ...metadata,
      snapshot_available: !!row.task_snapshot,
      evidence_policy:
        'Phúc khảo điểm tổng; giữ nguyên chẩn đoán AI và bằng chứng ôn tập. Không tạo lượt ôn mới.',
    };
  }
  async independentDetail(skill: string, id: string, actor: IUser) {
    if (!isStaffRole(actor?.role)) throw new ForbiddenException('Cần quyền giáo viên');
    const model = this.model(skill);
    const original: any = await model.findOne({ _id: this.id(id), isDeleted: { $ne: true } }).lean();
    const row: any = original ? { ...original, ...this.summary(original, skill, actor), skill } : await this.failedDetail(skill, id, actor);
    if (!row.task_snapshot && row.exercise_id) {
      const exercise = await (skill === 'SPEAKING' ? this.speakingExercises : this.writingExercises).findById(row.exercise_id).lean();
      return { ...row, exercise };
    }
    return row;
  }
  private requestModel(skill: string) { return skill === 'SPEAKING' ? this.speakingRequests : this.writingRequests; }
  private frozenRequest(skill: string, request: any) {
    const task = skill === 'WRITING' ? request.context?.task : request.exercise_snapshot;
    const input = request.input || {};
    const audio = input.audio_url || (input.audio_data ? (input.audio_data.startsWith('data:audio/') ? input.audio_data : `data:${input.mime_type || 'audio/webm'};base64,${input.audio_data}`) : undefined);
    return { task, content: input.user_content ?? task?.student_submission, audio, turns: input.dialogue_turns_results || [] };
  }
  private async failedDetail(skill: string, id: string, actor: IUser) {
    await this.scope(skill, actor);
    const request: any = await this.requestModel(skill).findById(this.id(id)).lean();
    if (!request) throw new NotFoundException('Không tìm thấy bài nộp');
    if (request.status === 'COMPLETED') {
      const resultId = request.attempt_id || request.submission_id;
      if (resultId) return this.detail(skill, resultId, actor);
    }
    if (actor.role !== 'ADMIN' && !['REQUESTED', 'CLAIMED'].includes(request.support_review?.status)) throw new ForbiddenException('Bài chưa có yêu cầu giáo viên hỗ trợ');
    const frozen = this.frozenRequest(skill, request);
    const [metadata] = await this.metadata([request], skill);
    return { ...metadata, id, skill, user_id: request.user_id, status: request.status, error: request.error,
      record_type: 'GRADING_REQUEST', revision: request.review_revision || 0, overall_score: null, ai_score: null, original_ai_raw_score: null,
      review: request.support_review || null, task_snapshot: frozen.task, content: frozen.content, audio_url: frozen.audio,
      dialogue_turns_results: frozen.turns, submitted_at: request.createdAt, grading_origin: 'UNGRADED',
      recording_duration_seconds: request.input?.recording_duration_seconds,
      teacher_rubric: availableTeacherRubric(skill, frozen.task), grading_standard: frozen.task?.grading_standard || 'PRACTICAL',
      max_score: availableTeacherRubric(skill, frozen.task)?.max_score,
    };
  }
  private async manualGrade(skill: string, id: string, actor: IUser, dto: DecidePracticeReviewDto) {
    await this.scope(skill, actor);
    if (dto.decision !== 'ADJUST' || !Number.isSafeInteger(dto.expected_revision) || dto.expected_revision < 0 || !dto.feedback?.trim() || dto.feedback.length > 5000)
      throw new BadRequestException('Cần phiếu chấm mới và nhận xét không để trống, tối đa 5000 ký tự');
    const model = this.model(skill), requests = this.requestModel(skill);
    let result: any;
    await model.db.transaction(async session => {
      const request: any = await requests.findById(this.id(id)).session(session).lean();
      if (!request) throw new NotFoundException('Không tìm thấy bài chờ chấm');
      if (request.status === 'COMPLETED') throw new ConflictException('Bài đã được chấm. Hãy tải lại kết quả');
      if (request.status !== 'FAILED') throw new ConflictException('Chỉ chấm thủ công bài AI đã báo lỗi; không chấm đè bài đang xử lý');
      this.assertClaim(request.support_review, actor);
      if ((request.review_revision || 0) !== dto.expected_revision) throw new ConflictException('Phiếu chấm đã thay đổi. Hãy tải lại.');
      const { task, content, audio, turns } = this.frozenRequest(skill, request);
      if (skill === 'WRITING' && !content?.trim()) throw new BadRequestException('Thiếu bài viết gốc');
      if (skill === 'SPEAKING' && !audio && !turns.some(t => t.audio_data || t.audio_url || t.recording_media_id)) throw new BadRequestException('Thiếu audio gốc; không chấm nói từ transcript');
      const grade = gradeByTeacher(skill, { ...task, student_submission: content }, dto.teacher_grading);
      const review = { ...request.support_review, grading_comparison: gradingComparison(null, grade.overall_score), status: 'RESOLVED', decision: 'ADJUST', reviewer_id: actor.user_id,
        reviewer_name: actor.name || actor.email || actor.user_id, reviewed_at: new Date(), feedback: dto.feedback.trim(),
        score: grade.overall_score, raw_score: grade.raw_score, max_score: grade.max_score,
        grading_standard: grade.rubric_snapshot.standard, grading_method: 'RUBRIC', teacher_grading: grade };
      const [created] = await model.create([{
        user_id: request.user_id, exercise_id: request.exercise_id, request_id: request.request_id,
        content, audio_url: audio, dialogue_turns_results: turns, task_snapshot: task,
        ...(skill === 'SPEAKING' ? { recording_refs: request.recordings } : {}),
        exercise_type: task.exercise_type, grading_standard: grade.rubric_snapshot.standard,
        grading_version: `teacher:${grade.rubric_snapshot.version}`, grading_origin: 'TEACHER',
        original_ai_score: null, original_ai_raw_score: null, ai_evaluation: {},
        overall_score: grade.overall_score, final_score: grade.overall_score, raw_score: grade.raw_score, max_score: grade.max_score,
        task_achievement_score: null, coherence_score: null, lexical_resource_score: null, grammatical_accuracy_score: null,
        naturalness_score: null, register_score: null, pronunciation_score: null, fluency_score: null,
        grammar_score: null, vocabulary_score: null, content_score: null,
        word_count: content?.trim().split(/\s+/).length, submitted_at: request.createdAt,
        estimated_cefr: null, keyword_score: null, transcription_confidence: null, is_best_attempt: false,
        recording_duration_seconds: request.input?.recording_duration_seconds,
        status: 'COMPLETED', practice_review: review, review_revision: dto.expected_revision + 1,
        review_history: [{ ...review, revision: dto.expected_revision + 1, previous_score: null, previous_raw_score: null, evidence_policy: 'TEACHER_GRADE_NO_AI_EVIDENCE' }],
      }], { session });
      result = created.toObject();
      const locked = await requests.updateOne({ _id: request._id, status: 'FAILED', review_revision: dto.expected_revision, 'support_review.status': 'CLAIMED', 'support_review.claimed_by': actor.user_id }, { $inc: { review_revision: 1 }, $set: { status: 'COMPLETED', notification_pending: false, support_review: review, [skill === 'SPEAKING' ? 'attempt_id' : 'submission_id']: String(created._id) }, $unset: { error: 1, processing_token: 1 } }, { session });
      if (!locked.modifiedCount) throw new ConflictException('Bài đang được xử lý ở nơi khác');
      await this.outbox.createEvent('notification_queue', 'PRACTICE_REVIEW_RESOLVED', {
        event: 'PRACTICE_REVIEW_RESOLVED', event_id: `practice-manual:${skill}:${id}`, user_id: request.user_id,
        submission_id: String(created._id), skill, score: grade.overall_score, feedback: review.feedback,
        action_url: `/${skill.toLowerCase()}/result/${created._id}`,
      }, session);
      await this.enqueueCalibrationAnchor(
        skill,
        result,
        grade,
        `calibration-anchor:PRACTICE_MANUAL:${skill}:${created._id}`,
        session,
      );
    });
    noteAiTeacherPair({ ai_score: result.grading_origin === 'TEACHER' ? null : result.original_ai_score ?? result.ai_evaluation?.overall_score ?? null, teacher_score: result.overall_score, independent: false }, skill, result.user_id);
    return this.summary(result, skill);
  }
  async retry(skill: string, id: string, actor: IUser) {
    this.model(skill);
    if (actor.role !== 'ADMIN')
      throw new ForbiddenException(
        'Cần quyền quản trị viên để chấm lại bài lỗi',
      );
    const model =
      skill === 'SPEAKING' ? this.speakingRequests : this.writingRequests;
    const request: any = await model.findById(this.id(id)).lean();
    if (['REQUESTED', 'CLAIMED'].includes(request?.support_review?.status)) throw new ConflictException('Bài đã vào luồng giáo viên. Hãy xử lý yêu cầu hỗ trợ.');
    if (skill === 'SPEAKING' && request) await holdSubmittedRecordings(this.discovery, request.user_id, request.recordings);
    if (!request?.input || request.status === 'COMPLETED')
      throw new BadRequestException('Không có nội dung chờ chấm lại');
    const queued = await model.findOneAndUpdate({ _id: request._id, status: 'FAILED', 'support_review.status': { $nin: ['REQUESTED', 'CLAIMED'] } },
      { $set: { status: 'PENDING', 'input.async_grading': true, ...(skill === 'WRITING' ? { 'input.bypass_retry_cooldown': true } : {}) }, $unset: { error: 1, error_code: 1 } }, { new: true });
    if (!queued) throw new ConflictException('Bài đang được xử lý. Hãy tải lại trạng thái.');
    return { status: 'PENDING', request_id: queued.request_id };
  }
  @AiWorkflow('PRACTICE', 'UNKNOWN', 'TEACHER_REVIEW', a => ({ skill: a[0], source_id: a[1] }))
  async decide(
    skill: string,
    id: string,
    actor: IUser,
    dto: DecidePracticeReviewDto,
  ) {
    await this.independent?.assertLegacyReviewAllowed(`PRACTICE:${skill}:${id}`, actor.user_id);
    const model = this.model(skill);
    const scope = await this.scope(skill, actor);
    if (!await model.exists({ _id: this.id(id), ...scope, isDeleted: { $ne: true } })) return this.manualGrade(skill, id, actor, dto);
    if (!dto.feedback?.trim())
      throw new BadRequestException('Cần nhận xét giải thích quyết định');
    if (
      !Number.isInteger(dto.expected_revision) ||
      dto.expected_revision < 0 ||
      !['KEEP', 'ADJUST'].includes(dto.decision)
    )
      throw new BadRequestException('Quyết định không hợp lệ');
    let result: any;
    await model.db.transaction(async (session) => {
      const row: any = await model
        .findOne({ _id: this.id(id), ...scope, isDeleted: { $ne: true } })
        .session(session)
        .lean();
      if (!row)
        throw new NotFoundException(
          'Không tìm thấy bài hoặc bạn không được phân công',
        );
      if (['TEACHER_CONSENSUS', 'TEACHER_INDEPENDENT'].includes(row.score_source)) throw new ConflictException('Bài đã chốt điểm giáo viên và khóa vĩnh viễn');
      this.assertClaim(row.practice_review, actor);
      if (row.status !== 'COMPLETED' || !Number.isFinite(row.overall_score))
        throw new BadRequestException('Bài chưa có kết quả hợp lệ');
      if (
        skill === 'SPEAKING' &&
        dto.decision === 'ADJUST' &&
        !row.audio_url &&
        !(row.dialogue_turns_results || []).some(
          (turn: any) =>
            turn.audio_url || turn.recording_media_id || turn.audio_data,
        )
      )
        throw new BadRequestException(
          'Thiếu audio gốc để đánh giá lại bài nói',
        );
      const toeic = row.grading_standard === 'TOEIC';
      const previous = toeic ? row.raw_score : row.overall_score;
      if ((row.task_snapshot?.grading_version === 'writing-v4' || usesSpeakingTaskPolicy(row.task_snapshot)) && dto.decision === 'ADJUST' && !dto.teacher_grading)
        throw new BadRequestException('Bài này cần phiếu chấm và đánh giá đáp ứng đề');
      const teacherGrade = dto.decision === 'ADJUST' && dto.teacher_grading ? gradeByTeacher(skill, { ...row.task_snapshot, student_submission: row.content }, dto.teacher_grading, 'TEACHER_AUDIO_REVIEW', teacherRubric(skill, row.task_snapshot, row.ai_evaluation)) : null;
      if (teacherGrade && (teacherGrade.rubric_snapshot.standard !== (row.grading_standard || 'PRACTICAL') || teacherGrade.max_score !== (row.max_score ?? 100)))
        throw new BadRequestException('Rubric gốc không khớp chuẩn hoặc thang điểm của bài');
      const raw = dto.decision === 'KEEP' ? previous : teacherGrade?.raw_score ?? dto.score;
      const max = toeic ? row.max_score : 100;
      if (
        !Number.isFinite(max) || max <= 0 ||
        !Number.isFinite(raw) ||
        raw < 0 ||
        raw > max ||
        (toeic && !Number.isInteger(raw))
      )
        throw new BadRequestException(
          `Điểm phải trong thang 0–${max}${toeic ? ' và là số nguyên' : ''}`,
        );
      const score = toeic ? Math.round((raw / max) * 100) : raw;
      const aiBaseline = row.grading_origin === 'TEACHER' ? null : row.original_ai_score ?? row.ai_evaluation?.overall_score ?? row.overall_score;
      const comparison = gradingComparison(aiBaseline, score);
      const review = {
        ...row.practice_review,
        grading_comparison: comparison,
        status: 'RESOLVED',
        reviewer_id: actor.user_id,
        reviewer_name: actor.name || actor.email || actor.user_id,
        reviewed_at: new Date(),
        decision: dto.decision,
        feedback: dto.feedback.trim(),
        score,
        raw_score: toeic ? raw : null,
        max_score: max, grading_standard: row.grading_standard || 'PRACTICAL',
        grading_method: teacherGrade ? 'RUBRIC' : dto.decision === 'KEEP' ? 'KEEP' : 'TOTAL_LEGACY',
        teacher_grading: dto.decision === 'KEEP' ? row.practice_review?.teacher_grading || null : teacherGrade || null,
      };
      result = await model
        .findOneAndUpdate(
          {
            _id: row._id,
            'practice_review.status': 'CLAIMED',
            'practice_review.claimed_by': actor.user_id,
            isDeleted: { $ne: true },
            $or: [
              { review_revision: dto.expected_revision },
              ...(dto.expected_revision === 0
                ? [{ review_revision: { $exists: false } }]
                : []),
            ],
          },
          {
            $set: {
              original_ai_score:
                row.grading_origin === 'TEACHER' ? null : row.original_ai_score ??
                row.ai_evaluation?.overall_score ??
                row.overall_score,
              original_ai_raw_score:
                row.grading_origin === 'TEACHER' ? null : row.original_ai_raw_score ??
                row.ai_evaluation?.raw_score ??
                row.raw_score ??
                null,
              final_score: score,
              overall_score: score,
              raw_score: raw,
              practice_review: review,
              review_priority: 0,
            },
            $inc: { review_revision: 1 },
            $push: {
              review_history: {
                ...review,
                max_score: max, grading_standard: row.grading_standard || 'PRACTICAL',
                previous_score: row.overall_score,
                previous_raw_score: row.raw_score ?? null,
                revision: dto.expected_revision + 1,
                evidence_policy: 'SCORE_ONLY_EVIDENCE_UNCHANGED',
              },
            },
          },
          { new: true, session },
        )
        .lean();
      if (!result)
        throw new ConflictException(
          'Bài đã được người khác cập nhật. Hãy tải lại trước khi chấm',
        );
      await this.refreshScores(skill, result, session);
      await this.outbox.createEvent(
        'notification_queue',
        'PRACTICE_REVIEW_RESOLVED',
        {
          event: 'PRACTICE_REVIEW_RESOLVED',
          event_id: `practice-review:${skill}:${id}:${result.review_revision}`,
          user_id: row.user_id,
          skill,
          submission_id: id,
          score,
          feedback: review.feedback,
          action_url:
            skill === 'SPEAKING'
              ? `/speaking/result/${id}`
              : `/writing/result/${id}`,
        },
        session,
      );
      await this.enqueueCalibrationAnchor(
        skill,
        result,
        review.teacher_grading,
        `calibration-anchor:PRACTICE_REVIEW:${skill}:${id}:r${result.review_revision}`,
        session,
      );
    });
    noteAiTeacherPair({ ai_score: result.grading_origin === 'TEACHER' ? null : result.original_ai_score ?? result.ai_evaluation?.overall_score ?? null, teacher_score: result.overall_score, independent: false }, skill, result.user_id);
    return this.summary(result, skill);
  }
  private async refreshScores(skill: string, row: any, session: ClientSession) {
    // Unknown legacy rubrics must not replace the v2 learning projections.
    if (!row.grading_version) return;
    const model = this.model(skill),
      domain = skill.toLowerCase();
    const version = row.grading_version || { $exists: false };
    const filter: any = {
      user_id: row.user_id,
      status: 'COMPLETED',
      isDeleted: { $ne: true },
      grading_version: version,
    };
    if (skill === 'WRITING') filter.grading_standard = 'PRACTICAL';
    const all: any[] = await model
      .find(filter)
      .select('overall_score created_at')
      .sort({ created_at: -1 })
      .session(session)
      .lean();
    if (all.length)
      await this.profiles.updateOne(
        { user_id: row.user_id },
        {
          $set: {
            [`skills.${domain}.avg_overall_score`]:
              all.reduce((n, a) => n + a.overall_score, 0) / all.length,
            [`skills.${domain}.recent_overall_scores`]: all
              .slice(0, 10)
              .reverse()
              .map((a) => a.overall_score),
          },
        },
        { session },
      );
    const date = new Date(row.created_at || row.submitted_at)
      .toISOString()
      .slice(0, 10);
    const start = new Date(`${date}T00:00:00Z`),
      end = new Date(start.getTime() + 86400000);
    const day: any[] = await model
      .find({ ...filter, created_at: { $gte: start, $lt: end } })
      .select('overall_score')
      .session(session)
      .lean();
    if (day.length)
      await this.daily.updateOne(
        { user_id: row.user_id, skill: domain, date },
        {
          $set: {
            avg_overall_score:
              day.reduce((n, a) => n + a.overall_score, 0) / day.length,
          },
        },
        { session },
      );
    if (skill === 'SPEAKING') {
      const comparable = {
        user_id: row.user_id,
        exercise_id: row.exercise_id,
        grading_version: version,
        isDeleted: { $ne: true },
        status: 'COMPLETED',
      };
      const best: any = await model
        .findOne(comparable)
        .sort({ overall_score: -1, created_at: 1, _id: 1 })
        .session(session)
        .lean();
      await model.updateMany(
        comparable,
        { $set: { is_best_attempt: false } },
        { session },
      );
      if (best)
        await model.updateOne(
          { _id: best._id },
          { $set: { is_best_attempt: true, audio_retention_until: null } },
          { session },
        );
      if (String(best?._id) !== String(row._id) && row.attempt_number !== 1)
        await model.updateOne(
          { _id: row._id },
          {
            $set: {
              audio_retention_until: new Date(Date.now() + RECORDING_RETENTION_MS),
            },
          },
          { session },
        );
      const sample: any = await model
        .findOne({ ...filter, audio_url: { $exists: true, $ne: '' } })
        .sort({ overall_score: -1, created_at: -1 })
        .session(session)
        .lean();
      if (sample)
        await this.speakingProfiles.updateOne(
          { user_id: row.user_id },
          {
            $set: {
              best_sample_audio_url: sample.audio_url,
              best_sample_score: sample.overall_score,
            },
          },
          { session },
        );
    }
  }
}
