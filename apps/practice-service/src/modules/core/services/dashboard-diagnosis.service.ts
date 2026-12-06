import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomUUID } from 'crypto';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import {
  DASHBOARD_DIAGNOSIS_VERSION,
  DiagnosisTopic,
  validateDiagnosis,
  DIAGNOSIS_SKILLS,
} from '@libs/common/src/utils/dashboard-diagnosis.util';
import {
  PracticeAttempt,
  PracticeAttemptModel,
} from '../schemas/practice-attempt.schema';

@Injectable()
export class DashboardDiagnosisService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(DashboardDiagnosisService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private stopping = false;
  constructor(
    @InjectModel(PracticeAttempt.name)
    private readonly attempts: PracticeAttemptModel,
    private readonly discovery: DiscoveryClientService,
  ) {}
  private get jobs() {
    return this.attempts.db.collection<any>('dashboard_diagnosis_jobs');
  }

  async onModuleInit() {
    await this.jobs.createIndex({
      status: 1,
      next_attempt_at: 1,
      lease_until: 1,
    });
    await this.jobs.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 });
    this.timer = setInterval(() => void this.drain(), 2000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopping = true;
    if (this.timer) clearInterval(this.timer);
  }

  /** Exact topic IDs only: never OR a topic filter with the entire domain. */
  async evidence(
    userId: string,
    w: any,
    range?: any,
  ): Promise<DiagnosisTopic | null> {
    // Old counters were not updated by every correct-review path.
    if (w.stats_version !== 2) return null;
    if (w.domain === 'mixed') return null;
    if (!w.target_id || !['grammar', 'context'].includes(w.weakness_type))
      return null;
    const domain = w.weakness_type === 'grammar' ? 'grammar' : w.domain;
    const ids = [
      ...new Set<string>([
        String(w.target_id),
        ...(w.target_aliases || []).map(String),
      ]),
    ];
    const references = [
      ...ids,
      ...ids
        .filter((id) => /^[a-f\d]{24}$/i.test(id))
        .map((id) => new Types.ObjectId(id)),
    ];
    const filter: any = {
      user_id: userId,
      source_type: 'PRACTICE_SESSION',
      isDeleted: { $ne: true },
      status: { $ne: 'MASTERED' },
      [`classification_snapshot.${
        w.weakness_type === 'grammar' ? 'grammar_knowledge_id' : 'context_id'
      }`]: { $in: references },
    };
    if (range?.start && range?.end)
      filter.$expr = {
        $and: [
          {
            $gte: [
              { $ifNull: ['$last_reviewed_at', '$updated_at', '$created_at'] },
              new Date(range.start),
            ],
          },
          {
            $lte: [
              { $ifNull: ['$last_reviewed_at', '$updated_at', '$created_at'] },
              new Date(range.end),
            ],
          },
        ],
      };
    if (DIAGNOSIS_SKILLS.includes(domain))
      filter['classification_snapshot.domain'] = {
        $in: [domain.toUpperCase(), domain.toLowerCase()],
      };
    const rows = await this.attempts.db
      .collection('user_mistakes')
      .find(filter)
      .sort({ updated_at: -1, _id: -1 })
      .limit(3)
      .toArray();
    const domains = [
      ...new Set(
        rows.map((m) =>
          String(m.classification_snapshot?.domain || '').toLowerCase(),
        ),
      ),
    ];
    const skill = DIAGNOSIS_SKILLS.includes(domain)
      ? domain
      : domains.length === 1
      ? domains[0]
      : '';
    if (!DIAGNOSIS_SKILLS.includes(skill)) return null;
    const normalize = (value: unknown) =>
      String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
    const samples = rows
      .filter(
        (m) =>
          String(m.classification_snapshot?.domain).toLowerCase() === skill &&
          normalize(m.user_answer) !== normalize(m.correct_answer),
      )
      .map((m) => {
        const data = m.question_data || {};
        const context = [
          data.passage,
          data.content,
          data.transcript,
          data.context,
          data.passage_text,
        ]
          .filter((x) => typeof x === 'string')
          .join('\n')
          .slice(0, 12000);
        return {
          id: String(m._id),
          question: String(m.question_text || '').slice(0, 3000),
          user_answer: String(m.user_answer ?? '').slice(0, 2000),
          correct_answer: String(m.correct_answer ?? '').slice(0, 2000),
          options: Array.isArray(m.options)
            ? m.options.slice(0, 12).map((o) => ({
                key: String(o.key || '').slice(0, 30),
                text: String(o.text || '').slice(0, 1000),
              }))
            : [],
          context,
          explanation: String(m.explanation || '').slice(0, 2000),
        };
      })
      .filter(
        (m) =>
          m.question &&
          m.correct_answer &&
          (!['reading', 'listening'].includes(skill) || m.context),
      );
    if (!samples.length || w.total_attempts < 3) return null;
    return {
      topic_id: `${w.weakness_type}:${skill}:${w.target_id}`,
      topic_name: w.topic_name,
      skill,
      total_attempts: w.total_attempts,
      total_mistakes: w.total_mistakes,
      accuracy_rate: w.accuracy_rate,
      sample_mistakes: samples,
    };
  }

  private async quota(userId: string) {
    return this.discovery.callService<any>(
      'ai',
      `/ai/practice-analysis/quota/${encodeURIComponent(userId)}`,
      { timeout: 1500 },
    );
  }
  private scopeId(userId: string, period: string) {
    const model = [
      process.env.AI_PROVIDER || 'gemini',
      process.env.GEMINI_MODEL || '',
      process.env.GROQ_MODEL || '',
    ];
    return createHash('sha256')
      .update(
        JSON.stringify([DASHBOARD_DIAGNOSIS_VERSION, model, userId, period]),
      )
      .digest('hex');
  }
  async status(userId: string, period = '7d') {
    const job = await this.jobs.findOne(
      { _id: this.scopeId(userId, period) } as any,
      { projection: { status: 1, next_attempt_at: 1, result: 1 } },
    );
    const status = !job
      ? 'IDLE'
      : job.status === 'PROCESSING'
      ? 'PENDING'
      : job.status === 'PENDING'
      ? new Date(job.next_attempt_at).getTime() > Date.now()
        ? 'DEFERRED'
        : 'PENDING'
      : job.status === 'IDLE' && job.result
      ? 'COMPLETED'
      : job.status === 'LIMIT_REACHED'
      ? 'LIMIT_REACHED'
      : 'UNAVAILABLE';
    return { status };
  }

  private reusable(job: any, topics: DiagnosisTopic[]) {
    const old = validateDiagnosis(job?.result, job?.result_topics || []);
    if (!old) return null;
    const items = old.diagnosed_weaknesses.filter((item) => {
      const previous = job.result_topics.find(
        (t) => t.topic_id === item.topic_id && t.skill === item.skill,
      );
      const current = topics.find(
        (t) => t.topic_id === item.topic_id && t.skill === item.skill,
      );
      return (
        current &&
        item.evidence_ids.every((id) => {
          const before = previous.sample_mistakes.find((m) => m.id === id),
            after = current.sample_mistakes.find((m) => m.id === id);
          return (
            before && after && JSON.stringify(before) === JSON.stringify(after)
          );
        })
      );
    });
    return items.length
      ? {
          ...old,
          diagnosed_weaknesses: items,
          headline:
            items.length === old.diagnosed_weaknesses.length
              ? old.headline
              : 'Gợi ý AI trước đây còn phù hợp với một số mẫu câu sai hiện tại.',
        }
      : null;
  }

  async readOrQueue(
    userId: string,
    weaknesses: any[],
    blindSpots: number,
    period = '7d',
    range?: any,
  ) {
    const [topicsOrNull, quota] = await Promise.all([
      Promise.all(weaknesses.map((w) => this.evidence(userId, w, range))),
      this.quota(userId),
    ]);
    const topics = topicsOrNull.filter(Boolean) as DiagnosisTopic[];
    if (!topics.length)
      return {
        status: 'INSUFFICIENT_EVIDENCE',
        source: 'RULES',
        result: null,
        generated_at: null,
        quota,
        stale: false,
      };
    const id = this.scopeId(userId, period);
    const hash = createHash('sha256')
      .update(JSON.stringify(topics))
      .digest('hex');
    const observations =
      range?.observations ??
      weaknesses.reduce((sum, w) => sum + w.total_attempts, 0);
    const now = new Date(),
      capturedAt = range?.end ? new Date(range.end) : now;
    await this.jobs
      .updateOne(
        { _id: id } as any,
        {
          $setOnInsert: {
            user_id: userId,
            version: DASHBOARD_DIAGNOSIS_VERSION,
            period,
            status: 'IDLE',
            attempts: 0,
            revision: 1,
            input_hash: hash,
            topics,
            observations,
            captured_at: capturedAt,
            next_attempt_at: now,
            lease_until: new Date(0),
            created_at: now,
            expires_at: new Date(Date.now() + 30 * 86400000),
          },
        },
        { upsert: true },
      )
      .catch((e) => {
        if (e.code !== 11000) throw e;
      });
    await this.jobs.updateOne(
      {
        _id: id,
        input_hash: { $ne: hash },
        captured_at: { $lte: capturedAt },
      } as any,
      {
        $set: {
          input_hash: hash,
          topics,
          observations,
          captured_at: capturedAt,
          attempts: 0,
        },
        $inc: { revision: 1 },
      },
    );
    let job = await this.jobs.findOne({ _id: id } as any);
    const result = this.reusable(job, topics);
    const changed = job.result_hash !== hash;
    const oldIds = (job.result_topics || [])
      .map((t) => `${t.skill}:${t.topic_id}`)
      .sort()
      .join('|');
    const newIds = topics
      .map((t) => `${t.skill}:${t.topic_id}`)
      .sort()
      .join('|');
    const newCount = Math.abs(observations - (job.result_observations || 0));
    const significant =
      !job.result ||
      (changed && (newCount >= 10 || (oldIds !== newIds && newCount >= 5)));
    const next = new Date(
      Math.max(
        job.completed_at
          ? new Date(job.completed_at).getTime() + 10 * 60000
          : 0,
        job.status === 'FAILED' ? new Date(job.next_attempt_at).getTime() : 0,
      ),
    );
    if (
      significant &&
      quota?.remaining > 0 &&
      quota.retry_attempts_remaining !== 0 &&
      job.attempts < 3 &&
      ['IDLE', 'FAILED', 'LIMIT_REACHED'].includes(job.status)
    ) {
      await this.jobs.updateOne(
        { _id: id, revision: job.revision, status: job.status } as any,
        { $set: { status: 'PENDING', next_attempt_at: next } },
      );
      job = await this.jobs.findOne({ _id: id } as any);
    }
    const pending = ['PENDING', 'PROCESSING'].includes(job.status);
    const status = pending
      ? job.status === 'PENDING' && new Date(job.next_attempt_at) > now
        ? 'DEFERRED'
        : 'PENDING'
      : !quota
      ? 'UNAVAILABLE'
      : quota.remaining <= 0
      ? 'LIMIT_REACHED'
      : quota.retry_attempts_remaining === 0
      ? 'UNAVAILABLE'
      : significant && job.attempts >= 3
      ? 'UNAVAILABLE'
      : result
      ? 'COMPLETED'
      : 'AWAITING_MORE_DATA';
    return {
      status,
      source: result ? 'AI' : 'RULES',
      result,
      generated_at: result ? new Date(job.completed_at).toISOString() : null,
      quota,
      stale: !!result && changed,
      minimum_new_attempts: 10,
    };
  }

  async drain() {
    if (this.running || this.stopping) return;
    this.running = true;
    try {
      const now = new Date(),
        owner = randomUUID();
      await this.jobs.updateMany(
        {
          version: DASHBOARD_DIAGNOSIS_VERSION,
          status: 'PROCESSING',
          attempts: { $gte: 3 },
          lease_until: { $lte: now },
        },
        { $set: { status: 'FAILED' }, $unset: { owner: '', lease_until: '' } },
      );
      const job = await this.jobs.findOneAndUpdate(
        {
          version: DASHBOARD_DIAGNOSIS_VERSION,
          attempts: { $lt: 3 },
          $or: [
            {
              status: { $in: ['PENDING', 'FAILED'] },
              next_attempt_at: { $lte: now },
            },
            { status: 'PROCESSING', lease_until: { $lte: now } },
          ],
        },
        {
          $set: {
            status: 'PROCESSING',
            owner,
            lease_until: new Date(Date.now() + 90000),
          },
          $inc: { attempts: 1 },
        },
        {
          sort: { next_attempt_at: 1 },
          returnDocument: 'after',
          includeResultMetadata: false,
        },
      );
      if (!job || this.stopping) return;
      const input = job.retry_input || {
        request_id: `${job._id}:${job.revision}`,
        topics: job.topics,
        hash: job.input_hash,
        observations: job.observations,
      };
      try {
        const output = await this.discovery.callService<any>(
          'ai',
          `/ai/evaluations/diagnose-weaknesses/${encodeURIComponent(
            job.user_id,
          )}`,
          {
            method: 'POST',
            body: {
              request_id: input.request_id,
              weaknesses: input.topics,
              blind_spots_count: 0,
            },
            timeout: 45000,
            deadlineAt: Date.now() + 45000,
            throwOnHttpError: true,
          },
        );
        const result = validateDiagnosis(output, input.topics);
        if (!result) throw new Error('Invalid diagnosis evidence');
        await this.jobs.updateOne(
          { _id: job._id, owner, status: 'PROCESSING' },
          {
            $set: {
              status: 'IDLE',
              result,
              result_topics: input.topics,
              result_hash: input.hash,
              result_observations: input.observations,
              completed_at: new Date(),
              quota: output.quota,
            },
            $unset: { owner: '', lease_until: '', retry_input: '' },
          },
        );
      } catch (error) {
        const limited =
          error?.status === 403 &&
          ['PRACTICE_ANALYSIS_LIMIT', 'PRACTICE_ANALYSIS_RETRY_LIMIT'].includes(
            error?.responseBody?.code,
          );
        await this.jobs.updateOne(
          { _id: job._id, owner, status: 'PROCESSING' },
          {
            $set: {
              status: limited ? 'LIMIT_REACHED' : 'FAILED',
              next_attempt_at: new Date(Date.now() + 300000),
              retry_input: input,
            },
            $unset: { owner: '', lease_until: '' },
          },
        );
        this.logger.warn(
          'Dashboard analysis unavailable; previous valid advice and statistics retained',
        );
      }
    } catch {
      this.logger.warn('Dashboard diagnosis queue temporarily unavailable');
    } finally {
      this.running = false;
    }
  }
}
