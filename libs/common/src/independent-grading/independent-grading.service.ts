import { BadRequestException, ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { independentSourceHash } from './independent-grading.util';
import { gradeSharedIndependentRubric } from './shared-rubric.util';
import { singleTeacherDecision } from './single-teacher-decision.util';
import {
  buildBlindDiscrepantAreas,
  compareCriteriaScores,
  DiscrepantArea,
  DiscrepancyEvaluation,
  evaluateDiscrepancy,
} from '../utils/grading-comparison.util';

const LEASE_MS = 20 * 60_000;

function buildRecheckMessage(discrepancy: DiscrepancyEvaluation, flaggedAreas: DiscrepantArea[] = []): string {
  const parts: string[] = [];
  if (discrepancy.reasons.includes('SCORE_GAP')) {
    parts.push(
      discrepancy.unit === 'TOEIC_RAW'
        ? `chênh lệch điểm vượt ngưỡng ${discrepancy.threshold_points} bậc thang TOEIC`
        : `chênh lệch điểm vượt ngưỡng ${discrepancy.threshold_points} điểm trên thang 100`,
    );
  }
  if (discrepancy.reasons.includes('OUTCOME_MISMATCH')) {
    parts.push('khác biệt lớn ở kết luận mức độ đáp ứng yêu cầu đề');
  }
  const reasonText = parts.length ? parts.join(' và ') : 'chênh lệch đáng kể';
  const focusLabels = flaggedAreas.slice(0, 4).map((area) => area.label);
  const focusSuffix = focusLabels.length
    ? ` Cần tập trung rà soát các mục: ${focusLabels.join(', ')}${flaggedAreas.length > 4 ? ` (+${flaggedAreas.length - 4} mục khác)` : ''}.`
    : '';
  return `Hệ thống ghi nhận ${reasonText} so với đánh giá tự động.${focusSuffix} Để giữ nguyên tắc chấm độc lập (chưa hiển thị điểm AI), vui lòng kiểm tra lại đúng các mục được đánh dấu; sau đó điều chỉnh lại phiếu nếu có sơ suất hoặc xác nhận giữ nguyên kèm lý do rà soát.`;
}
@Injectable()
export class IndependentGradingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IndependentGradingService.name);
  private readonly handlers = new Map<string, (job: any) => Promise<void>>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(@InjectModel('IndependentTeacherAssessment') private readonly records: Model<any>,
    @InjectModel('IndependentGradingCase') private readonly cases: Model<any>) { }

  onModuleInit() { this.timer = setInterval(() => void this.retryDeliveries().catch(e => this.logger.warn(e.message)), 15000); this.timer.unref(); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  registerDelivery(prefix: string, handler: (job: any) => Promise<void>) { this.handlers.set(prefix, handler); }

  async reviewedSourceKeys(reviewer: string, prefix: string): Promise<string[]> {
    const rows = await this.records.find({ reviewer_id: reviewer, submitted_at: { $type: 'date' } })
      .select('source_key').lean();
    return [...new Set(rows.map(row => String(row.source_key)).filter(key => key.startsWith(prefix)))];
  }

  private async ensure(key: string, evidence: any, context: any = {}) {
    const hash = independentSourceHash(evidence);
    let row: any;
    try {
      row = await this.cases.findOneAndUpdate({ source_key: key }, {
        $setOnInsert: {
          source_key: key, source_hash: hash,
          workflow_version: 'single-teacher-v1', revision: 0, grading_status: 'OPEN', votes: [], leases: [], excluded_reviewers: [], rubric: evidence.fixed_rubric || evidence.rubric,
          context, ai_baseline: {
            score: context.ai_score ?? null,
            raw_score: context.original_ai_raw_score ?? null,
            max_score: context.original_max_score ?? 100,
            grading_standard: context.grading_standard || 'PRACTICAL',
            outcome: context.ai_outcome ?? null,
            criteria_scores: context.ai_criteria_scores ?? null,
            question_grades: context.ai_question_grades ?? null,
          }, pending_recheck: null, delivery_status: 'NONE'
        }
      }, { upsert: true, new: true }).lean();
    } catch (e) { if (e?.code !== 11000) throw e; row = await this.cases.findOne({ source_key: key }).lean(); }
    if (row && row.source_hash !== hash && row.grading_status !== 'FINALIZED' && row.rubric?.version?.startsWith('independent-fixed-') && evidence.rubric?.version?.startsWith('assessment-rubric-v1:')) {
      // Only replace the known old form when the original task/content/audio hash is unchanged.
      const { rubric_error, ...oldEvidence } = evidence;
      oldEvidence.rubric = row.rubric;
      oldEvidence.fixed_rubric = row.rubric;
      if (independentSourceHash(oldEvidence) === row.source_hash) {
        const updated = await this.cases.findOneAndUpdate({ _id: row._id, revision: row.revision, source_hash: row.source_hash, grading_status: { $ne: 'FINALIZED' } }, {
          $set: { source_hash: hash, rubric: evidence.rubric, grading_status: 'OPEN', votes: [], leases: [], consensus: null, delivery_status: 'NONE' },
          $push: { legacy_history: { rubric: row.rubric, source_hash: row.source_hash, votes: row.votes || [], grading_status: row.grading_status, reason: 'SHARED_TASK_RUBRIC', archived_at: new Date() } },
          $inc: { revision: 1 },
        }, { new: true }).lean();
        row = updated || await this.cases.findOne({ source_key: key }).lean();
      }
    }
    if (!row || (row.source_hash !== hash && row.grading_status !== 'FINALIZED')) throw new ConflictException('Đề/bài làm/rubric đã thay đổi; không trộn phiếu từ hai phiên bản. Cần kiểm tra dữ liệu gốc.');
    return this.normalizePending(row);
  }
  // Preserve historical decisions; unfinished multi-rater cases require one new explicit decision.
  private async normalizePending(row: any): Promise<any> {
    if (!row || row.workflow_version === 'single-teacher-v1' || row.grading_status === 'FINALIZED') return row;
    const updated = await this.cases.findOneAndUpdate({ _id: row._id, revision: row.revision, grading_status: { $ne: 'FINALIZED' }, workflow_version: { $ne: 'single-teacher-v1' } }, {
      $set: { workflow_version: 'single-teacher-v1', grading_status: 'OPEN', votes: [], leases: [], consensus: null, delivery_status: 'NONE' },
      $unset: { ai_gv1_discrepancy: 1 },
      $push: { legacy_history: { votes: row.votes || [], grading_status: row.grading_status, archived_at: new Date() } },
      $inc: { revision: 1 },
    }, { new: true }).lean();
    return updated || this.cases.findById(row._id).lean();
  }
  private historicalSubmission(job: any, reviewer: string) {
    return job?.workflow_version === 'single-teacher-v1' && (job.legacy_history || []).some(h => h.votes?.some(v => v.reviewer_id === reviewer));
  }
  private own(job: any, reviewer: string) { return job.votes.find((v: any) => v.reviewer_id === reviewer); }
  private active(job: any) { return (job.leases || []).filter((l: any) => new Date(l.until).getTime() > Date.now() && !this.own(job, l.reviewer_id)); }

  private observer(job: any, reviewer: string, record?: any) {
    return Boolean(record?.read_only || (record?.ai_viewed && (!job || !this.own(job, reviewer))) ||
      (job?.excluded_reviewers?.includes(reviewer) && !this.own(job, reviewer)) || job?.view_only_reviewers?.includes(reviewer) ||
      (job && this.active(job).some(l => l.reviewer_id !== reviewer)));
  }
  private claimInfo(job: any, reviewer: string) {
    return this.active(job).map(l => ({
      reviewer_id: l.reviewer_id, reviewer_name: l.reviewer_name || 'Giáo viên',
      lease_until: l.until, is_mine: l.reviewer_id === reviewer, source_key: job.source_key, skill: job.context?.skill
    }));
  }
  private async markObserver(job: any, reviewer: string) {
    // Persist viewing intent in the same document used by the atomic grading lock.
    // A viewer must never acquire the expired owner's slot through a refresh.
    await this.cases.updateOne({ _id: job._id, view_only_reviewers: { $ne: reviewer } }, {
      $addToSet: { view_only_reviewers: reviewer },
      $pull: { leases: { reviewer_id: reviewer } }, $inc: { revision: 1 }
    });
    await this.recordOpen(job.source_key, reviewer, job.source_hash);
    await this.records.updateOne({ source_key: job.source_key, reviewer_id: reviewer }, { $set: { read_only: true } });
  }
  private async markObserverKey(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    if (job) return this.markObserver(job, reviewer);
    await this.recordOpen(key, reviewer, 'READ_ONLY_VIEW');
    await this.records.updateOne({ source_key: key, reviewer_id: reviewer }, { $set: { read_only: true } });
  }
  async assertCanGrade(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!job || job.grading_status === 'FINALIZED' || this.observer(job, reviewer, record) || record?.ai_viewed ||
      job.excluded_reviewers?.includes(reviewer) || !this.active(job).some(l => l.reviewer_id === reviewer))
      throw new ConflictException('Bạn chỉ được xem bài này; cần suất chấm hợp lệ để đánh giá.');
  }
  private async recordOpen(key: string, reviewer: string, hash: string) {
    try {
      return await this.records.findOneAndUpdate({ source_key: key, reviewer_id: reviewer }, {
        $setOnInsert: {
          source_key: key, reviewer_id: reviewer, source_hash: hash, opened_at: new Date(), ai_viewed: false,
        }
      }, { upsert: true, new: true }).lean();
    } catch (e) { if (e?.code !== 11000) throw e; return this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean(); }
  }

  private findFinalizedRecord(key: string) {
    return this.records.findOne({ source_key: key, submitted_at: { $type: 'date' } }, null, { sort: { submitted_at: -1 } }).lean();
  }

  async open(key: string, reviewer: string, evidence: any, context: any = {}, reviewerName?: string, viewOnly = false) {
    const finalized: any = await this.cases.findOne({ source_key: key, grading_status: 'FINALIZED' }).lean();
    if (finalized) {
      const [record, finalizedRecord]: any[] = await Promise.all([
        this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean(),
        finalized.votes?.length ? Promise.resolve(null) : this.findFinalizedRecord(key),
      ]);
      return this.view(finalized, reviewer, evidence, record, '', finalizedRecord);
    }
    if (evidence.skill === 'OBJECTIVE' && evidence.submissions?.length) {
      const related: any[] = await this.cases.find({ source_key: { $in: [key, ...evidence.submissions.map(s => `COURSE_SKILL:${s.id}`)] } }).lean();
      const parentRecord: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
      const ownsAny = related.some(j => this.active(j).some(l => l.reviewer_id === reviewer));
      viewOnly = viewOnly || Boolean(parentRecord?.read_only) || (!ownsAny && related.some(j => this.observer(j, reviewer)));
      if (viewOnly) await Promise.all(evidence.submissions.map(s => this.markObserverKey(`COURSE_SKILL:${s.id}`, reviewer)));
    }
    if (evidence.task_available === false || evidence.fixed_rubric?.task_policy?.coverage_available === false) {
      const old: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
      const existing: any = await this.cases.findOne({ source_key: key }).lean();
      const readOnly = viewOnly || this.observer(existing, reviewer, old);
      if (readOnly) await this.markObserverKey(key, reviewer);
      return {
        ...evidence, own_assessment: old?.assessment || null, submitted_at: old?.submitted_at || null, source_hash: independentSourceHash(evidence),
        grading_status: existing?.grading_status || 'OPEN', review_count: 0, can_submit: false, read_only: readOnly,
        grading_claims: existing ? this.claimInfo(existing, reviewer) : [],
        can_view_comparison: Boolean(readOnly || old?.ai_viewed || old?.submitted_at || existing?.grading_status === 'FINALIZED'), ai_viewed: Boolean(old?.ai_viewed),
        blocked_reason: evidence.rubric_error || 'Thiếu đề/văn bản/mục tiêu lượt gốc. Cần khôi phục dữ liệu trước khi nhận suất chấm.'
      };
    }
    if (evidence.skill === 'OBJECTIVE' && !evidence.questions.length && evidence.submissions?.length) {
      if (viewOnly) await this.markObserverKey(key, reviewer);
      const children: any[] = await this.cases.find({ source_key: { $in: evidence.submissions.map(s => `COURSE_SKILL:${s.id}`) } }).lean();
      const allFinal = children.length === evidence.submissions.length && children.every(c => c.grading_status === 'FINALIZED');
      const canView = (await Promise.all(evidence.submissions.map(s => this.canReadLegacy(`COURSE_SKILL:${s.id}`, reviewer)))).every(Boolean);
      return {
        ...evidence, container_only: true, own_assessment: null, submitted_at: null, ai_viewed: false,
        source_hash: independentSourceHash(evidence), can_submit: false, can_view_comparison: canView, review_count: 0, read_only: viewOnly,
        grading_claims: children.flatMap(c => this.claimInfo(c, reviewer)),
        grading_status: allFinal ? 'FINALIZED' : children.some(c => c.grading_status === 'IN_PROGRESS') ? 'IN_PROGRESS' : 'OPEN',
        blocked_reason: 'Phiên này không có trắc nghiệm. Chấm từng phần Speaking/Writing bên dưới; không tạo phiếu tổng trùng lặp.'
      };
    }
    let job = await this.ensure(key, evidence, context);
    if (viewOnly) { await this.markObserver(job, reviewer); job = await this.cases.findById(job._id).lean(); }
    let record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!this.own(job, reviewer) && (!record?.submitted_at || this.historicalSubmission(job, reviewer)) && !record?.ai_viewed && !record?.read_only && !job.view_only_reviewers?.includes(reviewer) && !job.excluded_reviewers?.includes(reviewer) && job.grading_status !== 'FINALIZED') {
      for (let attempt = 0; attempt < 12; attempt++) {
        const leases = this.active(job), capacity = 1;
        if (!leases.some((l: any) => l.reviewer_id === reviewer) && leases.length >= capacity) {
          await this.markObserver(job, reviewer);
          if (evidence.submissions?.length) await Promise.all(evidence.submissions.map(s => this.markObserverKey(`COURSE_SKILL:${s.id}`, reviewer)));
          return this.view(job, reviewer, evidence, { ...record, read_only: true }, 'Bài đang được giáo viên khác chấm. Bạn chỉ được xem bài làm và đánh giá AI.');
        }
        const existingLease = leases.find((l: any) => l.reviewer_id === reviewer);
        const lease = { reviewer_id: reviewer, reviewer_name: reviewerName || reviewer, token: existingLease?.token || randomUUID(), until: new Date(Date.now() + LEASE_MS) };
        const updated: any = await this.cases.findOneAndUpdate({
          _id: job._id, revision: job.revision, grading_status: { $ne: 'FINALIZED' },
          'votes.reviewer_id': { $ne: reviewer }, excluded_reviewers: { $ne: reviewer }, view_only_reviewers: { $ne: reviewer }
        }, { $set: { grading_status: 'IN_PROGRESS', leases: [...leases.filter((l: any) => l.reviewer_id !== reviewer), lease] }, $inc: { revision: 1 } }, { new: true }).lean();
        if (updated) { job = updated; break; }
        job = await this.ensure(key, evidence, context);
        if (this.own(job, reviewer) || job.grading_status === 'FINALIZED') break;
      }
    }
    if (!record && job.grading_status !== 'FINALIZED') record = await this.recordOpen(key, reviewer, job.source_hash);
    return this.view(job, reviewer, evidence, record);
  }
  private view(job: any, reviewer: string, evidence: any, record: any, blocked = '', finalizedRecord: any = null) {
    const own = this.own(job, reviewer), lease = this.active(job).find((l: any) => l.reviewer_id === reviewer);
    const old = record?.submitted_at && !own && !this.historicalSubmission(job, reviewer);
    const storedRubric = own?.assessment?.rubric_snapshot || finalizedRecord?.assessment?.rubric_snapshot || (old ? record?.assessment?.rubric_snapshot : null) || job.rubric || evidence.fixed_rubric || evidence.rubric;
    const isFinalized = job.grading_status === 'FINALIZED';
    const finalizedSource = isFinalized ? (own || job.votes?.[0] || finalizedRecord) : null;
    const finalizedReview = evidence?.practice_review || evidence?.review || null;
    const finalizedConsensus = isFinalized ? job.consensus : null;
    const rawFinalized = finalizedSource?.assessment || (isFinalized && (finalizedConsensus || finalizedReview?.teacher_grading) ? {
      ...(finalizedReview?.teacher_grading || {}),
      overall_score: finalizedConsensus?.final_score ?? finalizedConsensus?.overall_score ?? finalizedReview?.score ?? null,
      raw_score: finalizedConsensus?.raw_score ?? finalizedConsensus?.final_score ?? finalizedReview?.raw_score ?? finalizedReview?.score ?? null,
      max_score: finalizedConsensus?.max_score ?? finalizedReview?.max_score ?? storedRubric?.max_score ?? 100,
      outcome: finalizedConsensus?.outcome ?? finalizedReview?.teacher_grading?.outcome ?? null,
      feedback: finalizedConsensus?.feedback ?? finalizedReview?.feedback ?? '',
      criteria_scores: finalizedConsensus?.criteria_scores ?? finalizedReview?.teacher_grading?.criteria_scores ?? null,
      criteria_bands: finalizedConsensus?.criteria_bands ?? finalizedReview?.teacher_grading?.criteria_bands ?? null,
      task_assessment: finalizedConsensus?.task_assessment ?? finalizedReview?.teacher_grading?.task_assessment ?? null,
      rubric_snapshot: finalizedReview?.teacher_grading?.rubric_snapshot ?? storedRubric ?? null,
    } : null);
    const finalizedAssessment = isFinalized && rawFinalized ? {
      ...rawFinalized,
      reviewer_id: finalizedSource?.reviewer_id || finalizedConsensus?.reviewer_id || finalizedReview?.reviewer_id || null,
      reviewer_name: finalizedSource?.reviewer_name || finalizedConsensus?.reviewer_name || finalizedReview?.reviewer_name || null,
      submitted_at: finalizedSource?.submitted_at || finalizedConsensus?.decided_at || finalizedReview?.reviewed_at || job.updatedAt || null,
    } : null;
    const isObserver = this.observer(job, reviewer, record);
    const pendingRecheck =
      !isFinalized && !isObserver && job.pending_recheck?.reviewer_id === reviewer && lease
        ? {
          recheck_token: job.pending_recheck.token,
          reasons: job.pending_recheck.reasons || [],
          standard: job.pending_recheck.standard || 'PRACTICAL',
          unit: job.pending_recheck.unit || 'POINTS_100',
          threshold_points: job.pending_recheck.threshold_points ?? 15,
          teacher_score: job.pending_recheck.draft_score ?? null,
          teacher_raw_score: job.pending_recheck.draft_raw_score ?? null,
          max_score: job.pending_recheck.max_score ?? storedRubric?.max_score ?? 100,
          teacher_outcome: job.pending_recheck.draft_outcome ?? null,
          flagged_areas: job.pending_recheck.flagged_areas || [],
          triggered_at: job.pending_recheck.triggered_at ?? null,
          message: job.pending_recheck.message || '',
        }
        : null;
    return {
      ...evidence, rubric: storedRubric, fixed_rubric: storedRubric, source_hash: job.source_hash,
      // Gắn người chấm vào phiếu để giao diện hiển thị được tên giáo viên
      own_assessment: own?.assessment
        ? { ...own.assessment, reviewer_id: own.reviewer_id, reviewer_name: own.reviewer_name || null, submitted_at: own.submitted_at || null }
        : (old ? record?.assessment ? { ...record.assessment, reviewer_id: reviewer } : null : null) || null,
      finalized_assessment: finalizedAssessment,
      submitted_at: own?.submitted_at || (old ? record?.submitted_at : null) || finalizedAssessment?.submitted_at || null,
      ai_viewed: Boolean(record?.ai_viewed || job.excluded_reviewers?.includes(reviewer)), grading_status: isFinalized ? 'FINALIZED' : this.active(job).length ? 'IN_PROGRESS' : 'OPEN',
      review_count: job.votes.length || (finalizedAssessment ? 1 : 0),
      target_review_count: 1, read_only: isFinalized || isObserver, grading_claims: this.claimInfo(job, reviewer),
      can_submit: !own && !old && !isObserver && !record?.ai_viewed && !job.excluded_reviewers?.includes(reviewer) && !isFinalized && Boolean(lease) && evidence.task_available !== false,
      lease_token: lease?.token, lease_until: lease?.until,
      pending_recheck: pendingRecheck,
      can_view_comparison: Boolean(isObserver || own || old || record?.ai_viewed || job.excluded_reviewers?.includes(reviewer) || isFinalized),
      blocked_reason: blocked || (!isFinalized && isObserver ? 'Chế độ chỉ xem: bạn không giữ suất chấm. Bạn được xem bài làm và đánh giá AI.' : '') || (evidence.task_available === false ? 'Form đã có sẵn nhưng thiếu đề gốc. Cần khôi phục đề để chấm có căn cứ.' : old ? 'Phiếu cũ được giữ trong lịch sử; cần kiểm tra lại bài gốc trước khi chốt điểm.' : !isFinalized && record?.ai_viewed && !own ? 'Bạn đã tiếp xúc kết quả AI nên không thể tham gia chấm mù bài này.' : ''),
      delivery_status: job.delivery_status,
    };
  }

  async release(key: string, reviewer: string, exposed = false, leaseToken?: string) {
    const filter: any = { source_key: key };
    if (!exposed) {
      if (!leaseToken) return { released: false };
      filter.leases = { $elemMatch: { reviewer_id: reviewer, token: leaseToken } };
    }
    const update: any = { $pull: { leases: { reviewer_id: reviewer } }, $inc: { revision: 1 } };
    if (exposed) update.$addToSet = { excluded_reviewers: reviewer };
    await this.cases.updateOne(filter, update);
    await this.cases.updateOne({ source_key: key, 'pending_recheck.reviewer_id': reviewer }, { $set: { pending_recheck: null } });
    if (exposed) await this.records.updateOne({ source_key: key, reviewer_id: reviewer }, {
      $set: { ai_viewed: true },
      $setOnInsert: { source_hash: 'DECLARED_EXPOSURE', opened_at: new Date() }
    }, { upsert: true });
    if (exposed) await this.cases.updateOne({ source_key: key }, update);
    return { released: true };
  }
  async noteExposure(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if ((!job && !record?.read_only && !record?.ai_viewed && !record?.submitted_at) || (job && !this.observer(job, reviewer, record) && !this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && (!record?.submitted_at || this.historicalSubmission(job, reviewer)) && !record?.ai_viewed && job.grading_status !== 'FINALIZED'))
      throw new ConflictException('Nộp phiếu chấm mù trước khi xem đối chiếu AI; hoặc rời suất chấm nếu đã xem AI trước đó.');
    if (record?.ai_viewed) return { recorded: true };
    await this.recordOpen(key, reviewer, job?.source_hash || 'READ_ONLY_VIEW');
    await this.release(key, reviewer, true);
    return { recorded: true };
  }

  preview(evidence: any, task: any, dto: any) {
    if (evidence.task_available === false) throw new BadRequestException('Cần khôi phục đề gốc trước khi tính điểm.');
    if (evidence.skill === 'OBJECTIVE') throw new BadRequestException('Trắc nghiệm được chấm theo từng câu');
    const rubric = evidence.fixed_rubric || evidence.rubric;
    return gradeSharedIndependentRubric(evidence.skill, { ...task, student_submission: evidence.content }, dto.teacher_grading, rubric);
  }
  async submit(key: string, reviewer: string, evidence: any, task: any, dto: any, context: any = {}) {
    const job = await this.ensure(key, evidence, context);
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (job.grading_status === 'FINALIZED' || this.own(job, reviewer) || (record?.submitted_at && !this.historicalSubmission(job, reviewer))) throw new ConflictException('Bài đã khóa hoặc bạn đã nộp phiếu; không được chấm lại.');
    if (this.observer(job, reviewer, record)) throw new ConflictException('Bạn chỉ được xem bài này, không được nộp điểm hoặc đánh giá.');
    if (record?.ai_viewed || job.excluded_reviewers?.includes(reviewer) || dto?.prior_ai_exposure === true) {
      await this.release(key, reviewer, true); throw new ConflictException('Đã xem kết quả AI; phiếu này không được tham gia chấm mù. Suất chấm đã được trả.');
    }
    if (!dto || dto.source_hash !== job.source_hash || dto.prior_ai_exposure !== false || dto.evidence_confirmed !== true)
      throw new BadRequestException('Cần xác nhận phiên bản, đã kiểm tra bài gốc và chưa xem kết quả AI.');
    if (typeof dto.feedback !== 'string' || !dto.feedback.trim() || dto.feedback.length > 5000) throw new BadRequestException('Cần nhận xét riêng, tối đa 5000 ký tự.');
    let grade: any;
    if (evidence.skill === 'OBJECTIVE') {
      const answers = dto.question_grades;
      if (!evidence.questions.length || !Array.isArray(answers) || answers.length !== evidence.questions.length || new Set(answers.map(a => a?.index)).size !== answers.length ||
        answers.some(a => !a || !Number.isInteger(a.index) || !evidence.questions.some(q => q.index === a.index) || typeof a.is_correct !== 'boolean')) throw new BadRequestException('Cần đúng/sai cho đủ từng câu, không trùng câu.');
      grade = {
        question_grades: answers.map(a => ({ index: a.index, is_correct: a.is_correct })),
        overall_score: Math.round(100 * answers.filter(a => a.is_correct).length / answers.length), max_score: 100
      };
    } else {
      const recordedEmpty = evidence.empty_submission && dto.teacher_grading?.task_assessment?.outcome === 'UNGRADABLE' &&
        (evidence.skill === 'WRITING' || dto.teacher_grading?.ungradable_reason === 'EMPTY_OR_MEANINGLESS');
      if (!recordedEmpty && (evidence.skill === 'WRITING' ? !evidence.content.trim() : !evidence.audio_url && !evidence.recordings.some(r => r.audio_url || r.audio_data || r.recording_media_id))) throw new BadRequestException('Thiếu bài làm gốc; không chấm bằng nhận xét AI.');
      grade = this.preview(evidence, task, dto);
    }
    const teacherOutcome = grade.task_assessment?.outcome || 'ON_TASK';
    let current = job;
    for (let attempt = 0; attempt < 12; attempt++) {
      if (current.grading_status === 'FINALIZED' || this.observer(current, reviewer) || this.own(current, reviewer) || current.excluded_reviewers?.includes(reviewer)) throw new ConflictException('Bài đã khóa, bạn đã nộp phiếu hoặc đã tiếp xúc AI.');
      const lease = this.active(current).find((l: any) => l.reviewer_id === reviewer && l.token === dto.lease_token);
      if (!lease) throw new ConflictException('Suất chấm đã hết hạn/thay đổi. Mở lại phiếu trước khi nộp.');

      const aiBaselineScore = current.ai_baseline?.score ?? context.ai_score ?? current.context?.ai_score ?? null;
      const aiBaselineRaw = current.ai_baseline?.raw_score ?? context.original_ai_raw_score ?? current.context?.original_ai_raw_score ?? null;
      const aiBaselineOutcome = current.ai_baseline?.outcome ?? context.ai_outcome ?? current.context?.ai_outcome ?? null;
      const aiBaselineCriteria = current.ai_baseline?.criteria_scores ?? context.ai_criteria_scores ?? current.context?.ai_criteria_scores ?? null;
      const aiBaselineQuestions = current.ai_baseline?.question_grades ?? context.ai_question_grades ?? current.context?.ai_question_grades ?? null;
      const gradingStandard = grade.rubric_snapshot?.standard || current.ai_baseline?.grading_standard || context.grading_standard || current.context?.grading_standard || 'PRACTICAL';
      const maxScore = grade.max_score ?? current.ai_baseline?.max_score ?? context.original_max_score ?? current.context?.original_max_score ?? 100;
      const discrepancy = evaluateDiscrepancy({
        aiScore: aiBaselineScore,
        teacherScore: grade.overall_score,
        aiRawScore: aiBaselineRaw,
        teacherRawScore: grade.raw_score ?? null,
        maxScore,
        gradingStandard,
        aiOutcome: aiBaselineOutcome,
        teacherOutcome,
      });

      const flaggedAreas = discrepancy.is_large
        ? buildBlindDiscrepantAreas({
          skill: evidence.skill,
          discrepancy,
          aiCriteria: aiBaselineCriteria,
          teacherCriteria: grade.criteria_scores ?? null,
          rubricCriteria: grade.rubric_snapshot?.criteria || evidence.rubric?.criteria || null,
          rubricAggregation: grade.rubric_snapshot?.aggregation || evidence.rubric?.aggregation,
          aiQuestionGrades: aiBaselineQuestions,
          teacherQuestionGrades: grade.question_grades ?? null,
        })
        : [];

      const existingRecheck = current.pending_recheck?.reviewer_id === reviewer ? current.pending_recheck : null;

      if (discrepancy.is_large && dto.discrepancy_recheck_confirmed !== true) {
        const recheckToken = randomUUID();
        const now = new Date();
        const extendedUntil = new Date(Date.now() + LEASE_MS);
        const message = buildRecheckMessage(discrepancy, flaggedAreas);
        const updatedLeases = this.active(current).map((l: any) =>
          l.reviewer_id === reviewer && l.token === dto.lease_token ? { ...l, until: extendedUntil } : l,
        );
        const pendingRecheck = {
          token: recheckToken,
          reviewer_id: reviewer,
          reasons: discrepancy.reasons,
          standard: discrepancy.standard,
          unit: discrepancy.unit,
          threshold_points: discrepancy.threshold_points,
          draft_score: existingRecheck?.draft_score ?? grade.overall_score,
          draft_raw_score: existingRecheck?.draft_raw_score ?? (grade.raw_score ?? null),
          latest_draft_score: grade.overall_score,
          latest_draft_raw_score: grade.raw_score ?? null,
          max_score: discrepancy.max_score,
          draft_outcome: teacherOutcome,
          flagged_areas: flaggedAreas,
          triggered_at: existingRecheck?.triggered_at ?? now,
          message,
        };
        const marked: any = await this.cases.findOneAndUpdate(
          {
            _id: current._id,
            revision: current.revision,
            grading_status: current.grading_status,
            'votes.reviewer_id': { $ne: reviewer },
            excluded_reviewers: { $ne: reviewer },
            view_only_reviewers: { $ne: reviewer },
          },
          { $set: { pending_recheck: pendingRecheck, leases: updatedLeases }, $inc: { revision: 1 } },
          { new: true },
        ).lean();
        if (marked) {
          return {
            recheck_required: true,
            recheck_token: recheckToken,
            lease_until: extendedUntil,
            recheck_prompt: {
              reasons: discrepancy.reasons,
              standard: discrepancy.standard,
              unit: discrepancy.unit,
              threshold_points: discrepancy.threshold_points,
              teacher_score: grade.overall_score,
              teacher_raw_score: grade.raw_score ?? null,
              max_score: discrepancy.max_score,
              teacher_outcome: teacherOutcome,
              flagged_areas: flaggedAreas,
              message,
            },
          };
        }
        current = await this.ensure(key, evidence, context);
        continue;
      }

      const now = new Date();
      let discrepancyRecheckAudit: Record<string, any> | undefined;
      if (discrepancy.is_large) {
        if (!existingRecheck || typeof dto.recheck_token !== 'string' || dto.recheck_token !== existingRecheck.token) {
          throw new BadRequestException('Phiên rà soát chênh lệch không khớp hoặc đã hết hạn. Vui lòng kiểm tra lại bài và bấm lưu để thực hiện rà soát.');
        }
        const recheckNote = typeof dto.recheck_note === 'string' ? dto.recheck_note.trim() : '';
        if (recheckNote.length < 10 || recheckNote.length > 1000) {
          throw new BadRequestException('Vui lòng nhập lý do xác nhận sau khi rà soát (từ 10 đến 1000 ký tự).');
        }
        discrepancyRecheckAudit = {
          triggered: true,
          confirmed: true,
          reasons: discrepancy.reasons,
          standard: discrepancy.standard,
          unit: discrepancy.unit,
          threshold_points: discrepancy.threshold_points,
          flagged_areas: flaggedAreas.length ? flaggedAreas : (existingRecheck.flagged_areas || []),
          initial_teacher_score: existingRecheck.draft_score ?? grade.overall_score,
          initial_teacher_raw_score: existingRecheck.draft_raw_score ?? (grade.raw_score ?? null),
          final_teacher_score: grade.overall_score,
          final_teacher_raw_score: grade.raw_score ?? null,
          revised_after_recheck:
            typeof existingRecheck.draft_score === 'number' && existingRecheck.draft_score !== grade.overall_score,
          recheck_note: recheckNote,
          triggered_at: existingRecheck.triggered_at ?? now,
          confirmed_at: now,
        };
      } else if (existingRecheck) {
        const optionalNote = typeof dto.recheck_note === 'string' ? dto.recheck_note.trim().slice(0, 1000) : '';
        discrepancyRecheckAudit = {
          triggered: true,
          confirmed: false,
          reasons: existingRecheck.reasons || [],
          standard: existingRecheck.standard || discrepancy.standard,
          unit: existingRecheck.unit || discrepancy.unit,
          threshold_points: existingRecheck.threshold_points ?? discrepancy.threshold_points,
          flagged_areas: existingRecheck.flagged_areas || [],
          initial_teacher_score: existingRecheck.draft_score ?? null,
          initial_teacher_raw_score: existingRecheck.draft_raw_score ?? null,
          final_teacher_score: grade.overall_score,
          final_teacher_raw_score: grade.raw_score ?? null,
          revised_after_recheck: true,
          ...(optionalNote ? { recheck_note: optionalNote } : {}),
          triggered_at: existingRecheck.triggered_at ?? now,
          confirmed_at: now,
        };
      }

      const vote = {
        reviewer_id: reviewer,
        reviewer_name: lease.reviewer_name || 'Giáo viên',
        score: grade.overall_score,
        outcome: teacherOutcome,
        submitted_at: now,
        assessment: {
          ...grade,
          feedback: dto.feedback.trim(),
          prior_ai_exposure: false,
          provenance: 'AI_HIDDEN_SELF_DECLARED',
          workflow_version: 'single-teacher-v1',
          source_hash: current.source_hash,
          reviewer_id: reviewer,
          reviewer_name: lease.reviewer_name && lease.reviewer_name !== reviewer ? lease.reviewer_name : null,
          ...(discrepancyRecheckAudit ? { discrepancy_recheck: discrepancyRecheckAudit } : {}),
        },
      };
      const votes = [vote], decision = singleTeacherDecision(vote);
      const saved: any = await this.cases.findOneAndUpdate({
        _id: current._id, revision: current.revision, grading_status: current.grading_status,
        'votes.reviewer_id': { $ne: reviewer }, excluded_reviewers: { $ne: reviewer }, view_only_reviewers: { $ne: reviewer }
      }, {
        $set: {
          votes, grading_status: 'FINALIZED', consensus: decision,
          leases: [], pending_recheck: null, delivery_status: 'PENDING'
        }, $inc: { revision: 1 }
      }, { new: true }).lean();
      if (saved) {
        await this.repairAudit(saved).catch(e => this.logger.warn(`Audit projection pending: ${e.message}`));
        if (saved.grading_status === 'FINALIZED') await this.deliver(saved);
        const latest: any = await this.cases.findOne({ _id: saved._id }).lean();
        return this.view(latest || saved, reviewer, evidence, record);
      }
      current = await this.ensure(key, evidence, context);
    }
    throw new ConflictException('Bài đang cập nhật đồng thời. Phiếu chưa được lưu; hãy tải lại trạng thái.');
  }

  private async repairAudit(job: any) {
    for (const v of job.votes) await this.records.updateOne({ source_key: job.source_key, reviewer_id: v.reviewer_id },
      {
        $set: {
          assessment: v.assessment, submitted_at: v.submitted_at, source_hash: job.source_hash,
          ...(v.reviewer_name && v.reviewer_name !== 'Giáo viên' && v.reviewer_name !== v.reviewer_id ? { reviewer_name: v.reviewer_name } : {})
        }, $setOnInsert: { opened_at: v.submitted_at, ai_viewed: false }
      }, { upsert: true });
  }
  async comparison(key: string, reviewer: string, baseline?: any) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    if (!job) {
      if (!await this.canReadLegacy(key, reviewer)) return { grading_status: 'OPEN', ratings: [], consensus: null };
      await this.noteExposure(key, reviewer);
      return {
        grading_status: 'OPEN',
        read_only: true,
        ai_score: baseline?.ai_score ?? null,
        ai_raw_score: baseline?.original_ai_raw_score ?? null,
        max_score: baseline?.original_max_score ?? 100,
        grading_standard: baseline?.grading_standard || 'PRACTICAL',
        ai_outcome: baseline?.ai_outcome ?? null,
        ratings: [],
        consensus: null,
      };
    }
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!this.observer(job, reviewer, record) && !this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && !record?.ai_viewed && (!record?.submitted_at || this.historicalSubmission(job, reviewer)) && job.grading_status !== 'FINALIZED') throw new ConflictException('Chưa nộp phiếu, không được xem điểm đối chiếu.');
    if (this.observer(job, reviewer, record) && !record?.ai_viewed) await this.noteExposure(key, reviewer);
    const finalizedRecord: any = job.grading_status === 'FINALIZED' && !(job.votes || []).length
      ? await this.findFinalizedRecord(key)
      : null;
    const rawVotes = (job.votes || []).length
      ? job.votes
      : finalizedRecord
        ? [{
          reviewer_id: finalizedRecord.reviewer_id,
          reviewer_name: finalizedRecord.reviewer_name,
          score: finalizedRecord.score ?? finalizedRecord.assessment?.overall_score ?? job.consensus?.final_score ?? null,
          outcome: finalizedRecord.outcome ?? finalizedRecord.assessment?.outcome ?? job.consensus?.outcome ?? null,
          submitted_at: finalizedRecord.submitted_at,
          assessment: finalizedRecord.assessment,
        }]
        : job.grading_status === 'FINALIZED' && job.consensus
          ? [{
            reviewer_id: job.consensus.reviewer_id || 'TEACHER',
            reviewer_name: job.consensus.reviewer_name || 'Giáo viên',
            score: job.consensus.final_score ?? null,
            outcome: job.consensus.outcome ?? null,
            submitted_at: job.consensus.decided_at ?? job.updatedAt ?? null,
            assessment: { feedback: job.consensus.feedback ?? '', criteria_scores: job.consensus.criteria_scores ?? null },
          }]
          : [];
    const visibleVotes = rawVotes.filter((v: any) => job.grading_status === 'FINALIZED' || v.reviewer_id === reviewer);
    const primaryVote = visibleVotes[0];
    const aiScore = job.ai_baseline?.score ?? baseline?.ai_score ?? null;
    const aiRawScore = job.ai_baseline?.raw_score ?? baseline?.original_ai_raw_score ?? job.context?.original_ai_raw_score ?? null;
    const aiOutcome = job.ai_baseline?.outcome ?? baseline?.ai_outcome ?? null;
    const aiCriteriaScores = job.ai_baseline?.criteria_scores ?? baseline?.ai_criteria_scores ?? job.context?.ai_criteria_scores ?? null;
    const gradingStandard =
      primaryVote?.assessment?.rubric_snapshot?.standard ||
      job.ai_baseline?.grading_standard ||
      baseline?.grading_standard ||
      job.context?.grading_standard ||
      'PRACTICAL';
    const maxScore =
      primaryVote?.assessment?.max_score ??
      job.ai_baseline?.max_score ??
      baseline?.original_max_score ??
      job.context?.original_max_score ??
      100;
    const discrepancy = evaluateDiscrepancy({
      aiScore,
      teacherScore: primaryVote?.score ?? (job.grading_status === 'FINALIZED' ? (job.consensus?.score ?? job.consensus?.final_score ?? null) : null),
      aiRawScore,
      teacherRawScore: primaryVote?.assessment?.raw_score ?? null,
      maxScore,
      gradingStandard,
      aiOutcome,
      teacherOutcome: primaryVote?.outcome ?? (job.grading_status === 'FINALIZED' ? job.consensus?.outcome : null),
    });
    const criteriaComparison = compareCriteriaScores(
      aiCriteriaScores,
      primaryVote?.assessment?.criteria_scores ?? null,
      primaryVote?.assessment?.rubric_snapshot?.criteria || job.rubric?.criteria || null,
    );
    return {
      grading_status: job.grading_status,
      read_only: job.grading_status === 'FINALIZED' || this.observer(job, reviewer, record),
      grading_claims: this.claimInfo(job, reviewer),
      ai_score: aiScore,
      ai_raw_score: aiRawScore,
      ai_criteria_scores: aiCriteriaScores,
      max_score: maxScore,
      grading_standard: gradingStandard,
      ai_outcome: aiOutcome,
      discrepancy,
      criteria_comparison: criteriaComparison,
      ratings: visibleVotes.map((v: any) => ({
        label: 'Giáo viên',
        reviewer_id: v.reviewer_id,
        reviewer_name: v.reviewer_name || v.assessment?.reviewer_name || null,
        score: v.score,
        raw_score: v.assessment?.raw_score ?? null,
        max_score: v.assessment?.max_score ?? maxScore,
        outcome: v.outcome,
        feedback: v.assessment?.feedback ?? '',
        criteria_scores: v.assessment?.criteria_scores ?? null,
        discrepancy_recheck: v.assessment?.discrepancy_recheck ?? null,
        submitted_at: v.submitted_at ?? null,
      })),
      consensus: job.grading_status === 'FINALIZED' ? job.consensus : null,
      delivery_status: job.delivery_status,
    };
  }
  async assertNotFinalized(key: string) {
    if (await this.cases.exists({ source_key: key, grading_status: 'FINALIZED' })) throw new ConflictException('Giáo viên đã chốt điểm; bài đã khóa.');
  }
  async assertLegacyReviewAllowed(key: string, reviewer?: string) {
    if (reviewer && await this.records.exists({ source_key: key, reviewer_id: reviewer, read_only: true })) throw new ConflictException('Bạn chỉ được xem bài này, không được lưu đánh giá.');
    const job: any = await this.cases.findOne({ source_key: key }).select('grading_status').lean();
    if (job) throw new ConflictException(job.grading_status === 'FINALIZED'
      ? 'Giáo viên đã chốt điểm; bài đã khóa.' : 'Bài thuộc luồng chấm độc lập; không chỉnh điểm qua phiếu phúc khảo cũ.');
  }
  async assertSessionNotFinalized(id: string, reviewer?: string) {
    if (reviewer && await this.records.exists({ source_key: `COURSE_SESSION:${id}`, reviewer_id: reviewer, read_only: true })) throw new ConflictException('Bạn chỉ được xem bài kiểm tra này.');
    const job: any = await this.cases.findOne({ $or: [{ source_key: `COURSE_SESSION:${id}` }, { 'context.session_id': id }] }).select('grading_status').lean();
    if (job) throw new ConflictException(job.grading_status === 'FINALIZED' ? 'Phiên có phần đã chốt điểm; không được sửa điểm qua luồng cũ.' : 'Phiên đang chấm độc lập; không được sửa điểm qua luồng cũ.');
  }
  async legacyAiAccess(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (job && job.grading_status !== 'FINALIZED' && !this.observer(job, reviewer, record) && !this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && (!record?.submitted_at || this.historicalSubmission(job, reviewer)) && !record?.ai_viewed)
      throw new ConflictException('Bài đang chấm mù. Nộp phiếu hoặc trả suất chấm trước khi xem kết quả AI.');
    if (record?.ai_viewed) return;
    await this.recordOpen(key, reviewer, job?.source_hash || 'LEGACY_AI_VIEW');
    await this.release(key, reviewer, true);
  }
  async canReadLegacy(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    if (this.observer(job, reviewer) || job?.grading_status === 'FINALIZED' || job?.excluded_reviewers?.includes(reviewer) || (job && this.own(job, reviewer))) return true;
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    return Boolean(record?.read_only || record?.ai_viewed || (record?.submitted_at && !this.historicalSubmission(job, reviewer)));
  }

  async protectLegacyRows(rows: any[], reviewer: string, keyOf: (row: any) => string) {
    const keys = rows.map(keyOf);
    if (!keys.length) return rows;
    const sessionIds = keys.filter(k => k.startsWith('COURSE_SESSION:')).map(k => k.slice('COURSE_SESSION:'.length));
    const [jobs, seen] = await Promise.all([this.cases.find({ $or: [{ source_key: { $in: keys } }, ...(sessionIds.length ? [{ 'context.session_id': { $in: sessionIds } }] : [])] }).lean(),
    this.records.find({ source_key: { $in: keys }, reviewer_id: reviewer, $or: [{ ai_viewed: true }, { submitted_at: { $exists: true } }] }).lean()]);
    const byKey = new Map(jobs.map((j: any) => [j.source_key, j]));
    const visible = new Set(seen.filter((r: any) => r.ai_viewed || !this.historicalSubmission(byKey.get(r.source_key), reviewer)).map((r: any) => r.source_key));
    for (const j of jobs as any[]) if (j.grading_status === 'FINALIZED' || this.own(j, reviewer)) visible.add(j.source_key);
    return rows.map(row => {
      const key = keyOf(row), ownJob: any = byKey.get(key);
      const related = key.startsWith('COURSE_SESSION:') ? jobs.filter((j: any) => j.context?.session_id === key.slice('COURSE_SESSION:'.length) && j.source_key !== key) : [];
      const claims = [...(ownJob ? this.claimInfo(ownJob, reviewer) : []), ...related.flatMap((j: any) => this.claimInfo(j, reviewer))];
      const isFinalizedNonSession = !key.startsWith('COURSE_SESSION:') && ownJob?.grading_status === 'FINALIZED';
      const metadata = {
        grading_claims: claims,
        ...(ownJob?.grading_status ? { grading_status: ownJob.grading_status } : {}),
        read_only: isFinalizedNonSession || (claims.some(c => !c.is_mine) && !claims.some(c => c.is_mine)) || Boolean(ownJob?.view_only_reviewers?.includes(reviewer)),
      };
      if (visible.has(key) && !claims.some(c => c.is_mine)) return { ...row, ...metadata };
      const result = { ...row, ...metadata, blind_required: true };
      for (const key of ['ai_score', 'overall_score', 'score', 'final_score', 'raw_score', 'original_ai_score', 'original_ai_raw_score',
        'teacher_score', 'pronunciation_score', 'fluency_score', 'grammar_score', 'vocabulary_score', 'content_score', 'coherence_score', 'task_achievement_score',
        'lexical_resource_score', 'grammatical_accuracy_score', 'naturalness_score', 'register_score', 'is_passed']) if (key in result) result[key] = null;
      for (const key of ['ai_evaluation', 'ai_feedback', 'late_ai_evaluation', 'teacher_grading', 'teacher_consensus_summary', 'grading_comparison', 'result', 'teacher_score']) delete result[key];
      for (const key of ['transcription', 'whisper_transcript', 'teacher_feedback']) if (key in result) result[key] = '';
      if ('review_history' in result) result.review_history = [];
      for (const key of ['review', 'practice_review']) if (result[key]) result[key] = { status: result[key].status, claimed_by: result[key].claimed_by, claimed_name: result[key].claimed_name, requested_at: result[key].requested_at };
      return result;
    });
  }

  async triage(candidates: any[], reviewer: string) {
    if (!candidates.length) return [];
    const keys = candidates.map(c => c.source_key);
    const [rawJobs, seen] = await Promise.all([this.cases.find({ source_key: { $in: keys } }).lean(),
    this.records.find({ source_key: { $in: keys }, reviewer_id: reviewer, $or: [{ ai_viewed: true }, { read_only: true }] }).select('source_key').lean()]);
    const jobs = await Promise.all(rawJobs.map(j => this.normalizePending(j)));
    const byKey = new Map(jobs.map((j: any) => [j.source_key, j])), excluded = new Set(seen.map((r: any) => r.source_key));
    return candidates.filter(c => {
      const j: any = byKey.get(c.source_key);
      return !excluded.has(c.source_key) && !j?.view_only_reviewers?.includes(reviewer) && !j?.excluded_reviewers?.includes(reviewer) && j?.grading_status !== 'FINALIZED'
        && !(j && this.active(j).some(l => l.reviewer_id !== reviewer));
    }).map(c => {
      const j: any = byKey.get(c.source_key), claimed = j && this.active(j).some(l => l.reviewer_id === reviewer);
      return {
        id: c.id, source_key: c.source_key, skill: c.skill, title: c.title, source_kind: c.source_kind, course_id: c.course_id,
        since: c.since, has_appeal: Boolean(c.has_appeal), grading_status: claimed ? 'IN_PROGRESS' : 'OPEN', review_count: 0,
        priority: claimed ? 0 : c.has_appeal ? 1 : c.source_kind !== 'PRACTICE' ? 2 : 3,
        priority_badge: claimed ? 'Bạn đang chấm' : null
      };
    }).sort((a, b) => a.priority - b.priority || (Date.parse(a.since) || 0) - (Date.parse(b.since) || 0) || a.source_key.localeCompare(b.source_key));
  }

  private async deliver(job: any) {
    const handler = [...this.handlers].find(([prefix]) => job.source_key.startsWith(prefix))?.[1];
    if (!handler || job.delivery_status === 'APPLIED') return;
    const token = randomUUID();
    const locked: any = await this.cases.findOneAndUpdate({
      _id: job._id, grading_status: 'FINALIZED', delivery_status: 'PENDING',
      $or: [{ delivery_lease_until: { $exists: false } }, { delivery_lease_until: { $lte: new Date() } }]
    },
      { $set: { delivery_token: token, delivery_lease_until: new Date(Date.now() + 60_000) } }, { new: true }).lean();
    if (!locked) return;
    try {
      await handler(locked);
      await this.cases.updateOne({ _id: locked._id, delivery_token: token }, { $set: { delivery_status: 'APPLIED' }, $unset: { delivery_token: 1, delivery_lease_until: 1, delivery_error: 1 } });
    } catch (e) {
      await this.cases.updateOne({ _id: locked._id, delivery_token: token }, { $set: { delivery_error: String(e.message).slice(0, 500) }, $unset: { delivery_token: 1, delivery_lease_until: 1 } });
      this.logger.warn(`Teacher decision delivery pending for ${locked.source_key}`);
    }
  }
  async retryDeliveries() {
    const jobs: any[] = await this.cases.find({ grading_status: 'FINALIZED', delivery_status: 'PENDING' }).sort({ updatedAt: 1 }).limit(20).lean();
    for (const job of jobs) { await this.repairAudit(job); await this.deliver(job); }
  }
}
