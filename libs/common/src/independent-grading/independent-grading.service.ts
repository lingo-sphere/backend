import { BadRequestException, ConflictException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { randomUUID } from 'crypto';
import { independentSourceHash } from './independent-grading.util';
import { gradeFixedRubric } from './fixed-rubric.util';
import { aiFirstRaterDiscrepancy, deriveConsensus, triageRank } from './consensus.util';

const LEASE_MS = 20 * 60_000;
@Injectable()
export class IndependentGradingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IndependentGradingService.name);
  private readonly handlers = new Map<string, (job: any) => Promise<void>>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(@InjectModel('IndependentTeacherAssessment') private readonly records: Model<any>,
    @InjectModel('IndependentGradingCase') private readonly cases: Model<any>) {}

  onModuleInit() { this.timer = setInterval(() => void this.retryDeliveries().catch(e => this.logger.warn(e.message)), 15000); this.timer.unref(); }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  registerDelivery(prefix: string, handler: (job: any) => Promise<void>) { this.handlers.set(prefix, handler); }

  private async ensure(key: string, evidence: any, context: any = {}) {
    const hash = independentSourceHash(evidence);
    let row: any;
    try {
      row = await this.cases.findOneAndUpdate({ source_key: key }, { $setOnInsert: { source_key: key, source_hash: hash,
        revision: 0, grading_status: 'OPEN', votes: [], leases: [], excluded_reviewers: [], rubric: evidence.fixed_rubric || evidence.rubric,
        context, ai_baseline: { score: context.ai_score ?? null, outcome: context.ai_outcome ?? null }, delivery_status: 'NONE' } }, { upsert: true, new: true }).lean();
    } catch (e) { if (e?.code !== 11000) throw e; row = await this.cases.findOne({ source_key: key }).lean(); }
    if (!row || (row.source_hash !== hash && row.grading_status !== 'FINALIZED')) throw new ConflictException('Đề/bài làm/rubric đã thay đổi; không trộn phiếu từ hai phiên bản. Cần kiểm tra dữ liệu gốc.');
    return row;
  }
  private own(job: any, reviewer: string) { return job.votes.find((v: any) => v.reviewer_id === reviewer); }
  private active(job: any) { return (job.leases || []).filter((l: any) => new Date(l.until).getTime() > Date.now() && !this.own(job, l.reviewer_id)); }

  private async recordOpen(key: string, reviewer: string, hash: string) {
    try {
      return await this.records.findOneAndUpdate({ source_key: key, reviewer_id: reviewer }, { $setOnInsert: {
        source_key: key, reviewer_id: reviewer, source_hash: hash, opened_at: new Date(), ai_viewed: false,
      } }, { upsert: true, new: true }).lean();
    } catch (e) { if (e?.code !== 11000) throw e; return this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean(); }
  }

  async open(key: string, reviewer: string, evidence: any, context: any = {}) {
    if (evidence.task_available === false || evidence.fixed_rubric?.task_policy?.coverage_available === false) {
      const old: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
      return { ...evidence, own_assessment: old?.assessment || null, submitted_at: old?.submitted_at || null, source_hash: independentSourceHash(evidence),
        grading_status: 'OPEN', review_count: 0, can_submit: false, can_view_comparison: Boolean(old?.ai_viewed || old?.submitted_at), ai_viewed: Boolean(old?.ai_viewed),
        blocked_reason: 'Form chuẩn đã có sẵn nhưng thiếu đề/văn bản/mục tiêu lượt gốc. Cần khôi phục dữ liệu trước khi nhận suất chấm.' };
    }
    if (evidence.skill === 'OBJECTIVE' && !evidence.questions.length && evidence.submissions?.length) {
      const children: any[] = await this.cases.find({ source_key: { $in: evidence.submissions.map(s => `COURSE_SKILL:${s.id}`) } }).lean();
      const allFinal = children.length === evidence.submissions.length && children.every(c => c.grading_status === 'FINALIZED');
      const canView = (await Promise.all(evidence.submissions.map(s => this.canReadLegacy(`COURSE_SKILL:${s.id}`, reviewer)))).every(Boolean);
      return { ...evidence, container_only: true, own_assessment: null, submitted_at: null, ai_viewed: false,
        source_hash: independentSourceHash(evidence), can_submit: false, can_view_comparison: canView, review_count: 0,
        grading_status: allFinal ? 'FINALIZED' : children.some(c => c.grading_status === 'ADJUDICATION_REQUIRED') ? 'ADJUDICATION_REQUIRED' : 'OPEN',
        blocked_reason: 'Phiên này không có trắc nghiệm. Chấm từng phần Speaking/Writing bên dưới; không tạo phiếu tổng trùng lặp.' };
    }
    let job = await this.ensure(key, evidence, context);
    let record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!this.own(job, reviewer) && !record?.submitted_at && !record?.ai_viewed && !job.excluded_reviewers?.includes(reviewer) && job.grading_status !== 'FINALIZED') {
      for (let attempt = 0; attempt < 12; attempt++) {
        const leases = this.active(job), capacity = job.grading_status === 'ADJUDICATION_REQUIRED' ? 3 : 2;
        if (!leases.some((l: any) => l.reviewer_id === reviewer) && job.votes.length + leases.length >= capacity)
          return this.view(job, reviewer, evidence, record, 'Đã đủ giáo viên đang chấm. Có thể thử lại khi suất chấm được trả.');
        const lease = { reviewer_id: reviewer, token: randomUUID(), until: new Date(Date.now() + LEASE_MS) };
        const updated: any = await this.cases.findOneAndUpdate({ _id: job._id, revision: job.revision, grading_status: { $ne: 'FINALIZED' },
          'votes.reviewer_id': { $ne: reviewer }, excluded_reviewers: { $ne: reviewer } }, { $set: { leases: [...leases.filter((l: any) => l.reviewer_id !== reviewer), lease] }, $inc: { revision: 1 } }, { new: true }).lean();
        if (updated) { job = updated; break; }
        job = await this.ensure(key, evidence, context);
        if (this.own(job, reviewer) || job.grading_status === 'FINALIZED') break;
      }
    }
    if (!record && job.grading_status !== 'FINALIZED') record = await this.recordOpen(key, reviewer, job.source_hash);
    return this.view(job, reviewer, evidence, record);
  }
  private view(job: any, reviewer: string, evidence: any, record: any, blocked = '') {
    const own = this.own(job, reviewer), lease = this.active(job).find((l: any) => l.reviewer_id === reviewer);
    const old = record?.submitted_at && !own;
    return { ...evidence, fixed_rubric: evidence.fixed_rubric || evidence.rubric, source_hash: job.source_hash,
      own_assessment: own?.assessment || record?.assessment || null, submitted_at: own?.submitted_at || record?.submitted_at || null,
      ai_viewed: Boolean(record?.ai_viewed || job.excluded_reviewers?.includes(reviewer)), grading_status: job.grading_status, review_count: job.votes.length,
      target_review_count: job.grading_status === 'ADJUDICATION_REQUIRED' || job.votes.length === 3 ? 3 : 2,
      can_submit: !own && !old && !record?.ai_viewed && !job.excluded_reviewers?.includes(reviewer) && job.grading_status !== 'FINALIZED' && Boolean(lease) && evidence.task_available !== false,
      lease_token: lease?.token, lease_until: lease?.until,
      can_view_comparison: Boolean(own || old || record?.ai_viewed || job.excluded_reviewers?.includes(reviewer) || job.grading_status === 'FINALIZED'),
      blocked_reason: blocked || (evidence.task_available === false ? 'Form đã có sẵn nhưng thiếu đề gốc. Cần khôi phục đề để chấm có căn cứ.' : old ? 'Phiếu phiên bản cũ được giữ nguyên và không tự tính vào đồng thuận mới.' : record?.ai_viewed && !own ? 'Bạn đã tiếp xúc kết quả AI nên không thể tham gia chấm mù bài này.' : ''),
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
    if (exposed) await this.records.updateOne({ source_key: key, reviewer_id: reviewer }, { $set: { ai_viewed: true },
      $setOnInsert: { source_hash: 'DECLARED_EXPOSURE', opened_at: new Date() } }, { upsert: true });
    if (exposed) await this.cases.updateOne({ source_key: key }, update);
    return { released: true };
  }
  async noteExposure(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!job || (!this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && !record?.submitted_at && !record?.ai_viewed && job.grading_status !== 'FINALIZED'))
      throw new ConflictException('Nộp phiếu chấm mù trước khi xem đối chiếu AI; hoặc rời suất chấm nếu đã xem AI trước đó.');
    await this.records.updateOne({ source_key: key, reviewer_id: reviewer }, { $set: { ai_viewed: true } });
    return { recorded: true };
  }

  preview(evidence: any, task: any, dto: any) {
    if (evidence.task_available === false) throw new BadRequestException('Cần khôi phục đề gốc trước khi tính điểm.');
    if (evidence.skill === 'OBJECTIVE') throw new BadRequestException('Trắc nghiệm được chấm theo từng câu');
    return gradeFixedRubric(evidence.skill, { ...task, student_submission: evidence.content }, dto.teacher_grading, evidence.fixed_rubric);
  }
  async submit(key: string, reviewer: string, evidence: any, task: any, dto: any, context: any = {}) {
    const job = await this.ensure(key, evidence, context);
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (job.grading_status === 'FINALIZED' || this.own(job, reviewer) || record?.submitted_at) throw new ConflictException('Bài đã khóa hoặc bạn đã nộp phiếu; không được chấm lại.');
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
      grade = { question_grades: answers.map(a => ({ index: a.index, is_correct: a.is_correct })),
        overall_score: Math.round(100 * answers.filter(a => a.is_correct).length / answers.length), max_score: 100 };
    } else {
      const recordedEmpty = evidence.empty_submission && dto.teacher_grading?.task_assessment?.outcome === 'UNGRADABLE' &&
        (evidence.skill === 'WRITING' || dto.teacher_grading?.ungradable_reason === 'EMPTY_OR_MEANINGLESS');
      if (!recordedEmpty && (evidence.skill === 'WRITING' ? !evidence.content.trim() : !evidence.audio_url && !evidence.recordings.some(r => r.audio_url || r.audio_data || r.recording_media_id))) throw new BadRequestException('Thiếu bài làm gốc; không chấm bằng nhận xét AI.');
      grade = this.preview(evidence, task, dto);
    }
    const vote = { reviewer_id: reviewer, score: grade.overall_score, outcome: grade.task_assessment?.outcome || 'ON_TASK', submitted_at: new Date(),
      assessment: { ...grade, feedback: dto.feedback.trim(), prior_ai_exposure: false, provenance: 'AI_HIDDEN_SELF_DECLARED', source_hash: job.source_hash } };
    let current = job;
    for (let attempt = 0; attempt < 12; attempt++) {
      if (current.grading_status === 'FINALIZED' || this.own(current, reviewer) || current.excluded_reviewers?.includes(reviewer)) throw new ConflictException('Bài đã khóa, bạn đã nộp phiếu hoặc đã tiếp xúc AI.');
      const lease = this.active(current).find((l: any) => l.reviewer_id === reviewer && l.token === dto.lease_token);
      if (!lease) throw new ConflictException('Suất chấm đã hết hạn/thay đổi. Mở lại phiếu trước khi nộp.');
      const max = current.grading_status === 'ADJUDICATION_REQUIRED' ? 3 : 2;
      if (current.votes.length >= max) throw new ConflictException('Đã đủ phiếu cho lượt chấm này.');
      const votes = [...current.votes, vote], decision = deriveConsensus(votes, evidence.fixed_rubric?.task_policy || evidence.rubric?.task_policy);
      const saved: any = await this.cases.findOneAndUpdate({ _id: current._id, revision: current.revision, grading_status: current.grading_status,
        'votes.reviewer_id': { $ne: reviewer }, excluded_reviewers: { $ne: reviewer } }, { $set: { votes, grading_status: decision.grading_status, consensus: decision.consensus,
        ai_gv1_discrepancy: aiFirstRaterDiscrepancy(votes[0], current.ai_baseline),
        leases: decision.grading_status === 'FINALIZED' ? [] : this.active(current).filter((l: any) => l.reviewer_id !== reviewer),
        delivery_status: decision.grading_status === 'FINALIZED' ? 'PENDING' : 'NONE' }, $inc: { revision: 1 } }, { new: true }).lean();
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
      { $set: { assessment: v.assessment, submitted_at: v.submitted_at }, $setOnInsert: { source_hash: job.source_hash, opened_at: v.submitted_at, ai_viewed: false } }, { upsert: true });
  }
  async comparison(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    if (!job) return { grading_status: 'OPEN', ratings: [], consensus: null };
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (!this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && !record?.ai_viewed && !record?.submitted_at && job.grading_status !== 'FINALIZED') throw new ConflictException('Chưa nộp phiếu, không được xem điểm đối chiếu.');
    return { grading_status: job.grading_status, ai_score: job.ai_baseline?.score ?? null, ai_outcome: job.ai_baseline?.outcome ?? null,
      ratings: job.votes.filter((v: any) => job.grading_status === 'FINALIZED' || v.reviewer_id === reviewer)
        .map((v: any) => ({ label: `GV${job.votes.indexOf(v) + 1}`, reviewer_id: v.reviewer_id, score: v.score, outcome: v.outcome, feedback: v.assessment.feedback })),
      consensus: job.grading_status === 'FINALIZED' ? job.consensus : null, delivery_status: job.delivery_status };
  }
  async assertNotFinalized(key: string) {
    if (await this.cases.exists({ source_key: key, grading_status: 'FINALIZED' })) throw new ConflictException('Đã chốt đồng thuận; bài khóa vĩnh viễn.');
  }
  async assertLegacyReviewAllowed(key: string) {
    const job: any = await this.cases.findOne({ source_key: key }).select('grading_status').lean();
    if (job) throw new ConflictException(job.grading_status === 'FINALIZED'
      ? 'Đã chốt đồng thuận; bài khóa vĩnh viễn.' : 'Bài thuộc luồng chấm độc lập; không chỉnh điểm qua phiếu phúc khảo cũ.');
  }
  async assertSessionNotFinalized(id: string) {
    const job: any = await this.cases.findOne({ $or: [{ source_key: `COURSE_SESSION:${id}` }, { 'context.session_id': id }] }).select('grading_status').lean();
    if (job) throw new ConflictException(job.grading_status === 'FINALIZED' ? 'Phiên có phần đã chốt đồng thuận; không được sửa điểm qua luồng cũ.' : 'Phiên đang chấm độc lập; không được sửa điểm qua luồng cũ.');
  }
  async legacyAiAccess(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    const record: any = await this.records.findOne({ source_key: key, reviewer_id: reviewer }).lean();
    if (job && job.grading_status !== 'FINALIZED' && !this.own(job, reviewer) && !job.excluded_reviewers?.includes(reviewer) && !record?.submitted_at && !record?.ai_viewed)
      throw new ConflictException('Bài đang chấm mù. Nộp phiếu hoặc trả suất chấm trước khi xem kết quả AI.');
    await this.recordOpen(key, reviewer, job?.source_hash || 'LEGACY_AI_VIEW');
    await this.release(key, reviewer, true);
  }
  async canReadLegacy(key: string, reviewer: string) {
    const job: any = await this.cases.findOne({ source_key: key }).lean();
    if (job?.grading_status === 'FINALIZED' || job?.excluded_reviewers?.includes(reviewer) || (job && this.own(job, reviewer))) return true;
    return Boolean(await this.records.exists({ source_key: key, reviewer_id: reviewer, $or: [{ ai_viewed: true }, { submitted_at: { $exists: true } }] }));
  }

  async protectLegacyRows(rows: any[], reviewer: string, keyOf: (row: any) => string) {
    const keys = rows.map(keyOf);
    if (!keys.length) return rows;
    const [jobs, seen] = await Promise.all([this.cases.find({ source_key: { $in: keys } }).lean(),
      this.records.find({ source_key: { $in: keys }, reviewer_id: reviewer, $or: [{ ai_viewed: true }, { submitted_at: { $exists: true } }] }).lean()]);
    const visible = new Set(seen.map((r: any) => r.source_key));
    for (const j of jobs as any[]) if (j.grading_status === 'FINALIZED' || this.own(j, reviewer)) visible.add(j.source_key);
    return rows.map(row => {
      if (visible.has(keyOf(row))) return row;
      const result = { ...row, blind_required: true };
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
    const [jobs, seen] = await Promise.all([this.cases.find({ source_key: { $in: keys } }).lean(),
      this.records.find({ source_key: { $in: keys }, reviewer_id: reviewer, $or: [{ submitted_at: { $exists: true } }, { ai_viewed: true }] }).select('source_key').lean()]);
    const byKey = new Map(jobs.map((j: any) => [j.source_key, j])), excluded = new Set(seen.map((r: any) => r.source_key));
    return candidates.filter(c => { const j: any = byKey.get(c.source_key); return !excluded.has(c.source_key) && !j?.excluded_reviewers?.includes(reviewer) && j?.grading_status !== 'FINALIZED' && !j?.votes.some((v: any) => v.reviewer_id === reviewer); })
      .map(c => { const j: any = byKey.get(c.source_key), status = j?.grading_status || 'OPEN'; return {
        id: c.id, source_key: c.source_key, skill: c.skill, title: c.title, source_kind: c.source_kind, course_id: c.course_id,
        since: c.since, has_appeal: Boolean(c.has_appeal), grading_status: status, review_count: j?.votes.length || 0,
        priority: triageRank(status, Boolean(j?.ai_gv1_discrepancy)), priority_badge: status === 'IN_PROGRESS' && j?.ai_gv1_discrepancy ? 'Ưu tiên kiểm tra' : null,
      }; }).sort((a, b) => a.priority - b.priority || (a.priority === 3 ? Number(b.has_appeal || b.source_kind !== 'PRACTICE') - Number(a.has_appeal || a.source_kind !== 'PRACTICE') : 0) ||
        (Date.parse(a.since) || 0) - (Date.parse(b.since) || 0) || a.source_key.localeCompare(b.source_key));
  }

  private async deliver(job: any) {
    const handler = [...this.handlers].find(([prefix]) => job.source_key.startsWith(prefix))?.[1];
    if (!handler || job.delivery_status === 'APPLIED') return;
    const token = randomUUID();
    const locked: any = await this.cases.findOneAndUpdate({ _id: job._id, grading_status: 'FINALIZED', delivery_status: 'PENDING',
      $or: [{ delivery_lease_until: { $exists: false } }, { delivery_lease_until: { $lte: new Date() } }] },
      { $set: { delivery_token: token, delivery_lease_until: new Date(Date.now() + 60_000) } }, { new: true }).lean();
    if (!locked) return;
    try {
      await handler(locked);
      await this.cases.updateOne({ _id: locked._id, delivery_token: token }, { $set: { delivery_status: 'APPLIED' }, $unset: { delivery_token: 1, delivery_lease_until: 1, delivery_error: 1 } });
    } catch (e) {
      await this.cases.updateOne({ _id: locked._id, delivery_token: token }, { $set: { delivery_error: String(e.message).slice(0, 500) }, $unset: { delivery_token: 1, delivery_lease_until: 1 } });
      this.logger.warn(`Consensus delivery pending for ${locked.source_key}`);
    }
  }
  async retryDeliveries() {
    const jobs: any[] = await this.cases.find({ grading_status: 'FINALIZED', delivery_status: 'PENDING' }).sort({ updatedAt: 1 }).limit(20).lean();
    for (const job of jobs) { await this.repairAudit(job); await this.deliver(job); }
  }
}
