import { BadRequestException, ConflictException, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { createHmac, createHash } from 'crypto';
import { performance } from 'perf_hooks';
import { AiPerformance } from '../schemas/ai-performance.schema';
import { aiAuditQuery } from './ai-audit-query';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { AI_TELEMETRY_VERSION } from '@libs/common/src/utils/ai-telemetry.util';

const text = (s: any, max = 160) => typeof s === 'string' ? s.slice(0, max) : null;
const number = (n: any, max = Number.MAX_SAFE_INTEGER) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : null;
export function performanceRowMetrics(stages: any[]) {
  const completions = stages.filter(s => s.kind === 'COMPLETION');
  return { provider_http_attempts: stages.filter(s => s.kind === 'PROVIDER_HTTP').length,
    failed_http_attempts: stages.filter(s => s.kind === 'PROVIDER_HTTP' && s.status === 'FAILED').length,
    azure_provider_calls: stages.filter(s => s.name === 'AZURE_RECOGNITION').length,
    input_tokens: completions.reduce((n,s) => n+(number(s.input_tokens)||0),0), output_tokens: completions.reduce((n,s) => n+(number(s.output_tokens)||0),0),
    cost_usd: completions.reduce((n,s) => n+(number(s.cost_usd)||0),0),
    token_records: completions.filter(s => number(s.input_tokens)!==null && number(s.output_tokens)!==null).length,
    cost_records: completions.filter(s => number(s.cost_usd)!==null).length,
    estimated_token_records: completions.filter(s => s.tokens_estimated!==false).length,
    estimated_cost_records: completions.filter(s => s.cost_estimated!==false).length };
}
export const percentile = (sorted: number[], p: number) => {
  if (!sorted.length) return null; const index = (sorted.length - 1) * p, lo = Math.floor(index), hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
};
export function performanceSummary(rows: any[]) {
  const durations = rows.map(r => number(r.duration_ms)).filter((n): n is number => n !== null).sort((a, b) => a - b);
  const success = rows.filter(r => r.status === 'SUCCESS').length;
  const cache = rows.filter(r => r.quality?.cache_hit).length;
  const sum = durations.reduce((a, b) => a + b, 0), mean = durations.length ? sum / durations.length : null;
  const variance = durations.length > 1 ? durations.reduce((n, x) => n + (x - mean!) ** 2, 0) / (durations.length - 1) : null;
  const df = durations.length - 1;
  const critical = [0,12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.160,2.145,2.131,2.120,2.110,2.101,2.093,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.048,2.045,2.042];
  const z = 1.959963984540054;
  const t = df <= 0 ? null : df <= 30 ? critical[df] : z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
  const half = variance !== null && t !== null ? t * Math.sqrt(variance / durations.length) : null;
  const allPairs = rows.map(r => r.quality?.teacher_pair).filter(p => number(p?.ai_score, 100) !== null && number(p?.teacher_score, 100) !== null);
  const pairs = allPairs.filter(p => p.independent === true);
  const errors = pairs.map(p => p.ai_score - p.teacher_score);
  const metrics = rows.map(r => r.metrics || performanceRowMetrics(r.stages || []));
  const metric = (key: string) => metrics.reduce((n, r) => n + (r[key] || 0), 0);
  const completed = rows.filter(r => r.status !== 'RUNNING').length;
  return { n: rows.length, completed_n: completed, running: rows.length - completed, measured_duration_n: durations.length, success, failed: rows.filter(r => ['FAILED','PARTIAL'].includes(r.status)).length,
    success_rate: completed ? success / completed : null, cache_hits: cache, cache_rate: rows.length ? cache / rows.length : null,
    ai_called: rows.filter(r => r.ai_called).length, mean_ms: mean, median_ms: percentile(durations, .5), p90_ms: percentile(durations, .9), p95_ms: percentile(durations, .95), p99_ms: percentile(durations, .99),
    mean_ci95_ms: mean !== null && half !== null ? [Math.max(0, mean - half), mean + half] : null,
    ci_method: 'APPROXIMATE_STUDENT_T_MEAN_IID_ASSUMPTION',
    provider_http_attempts: metric('provider_http_attempts'), failed_http_attempts: metric('failed_http_attempts'), azure_provider_calls: metric('azure_provider_calls'),
    input_tokens: metric('input_tokens'), output_tokens: metric('output_tokens'), cost_usd: metric('cost_usd'),
    token_records: metric('token_records'), cost_records: metric('cost_records'), estimated_token_records: metric('estimated_token_records'), estimated_cost_records: metric('estimated_cost_records'),
    teacher_agreement: { reviewed_pairs: allPairs.length, observational_mae: allPairs.length ? allPairs.reduce((n, p) => n + Math.abs(p.ai_score - p.teacher_score), 0) / allPairs.length : null, independent_pairs: pairs.length, mae: errors.length ? errors.reduce((n, e) => n + Math.abs(e), 0) / errors.length : null,
      rmse: errors.length ? Math.sqrt(errors.reduce((n, e) => n + e * e, 0) / errors.length) : null,
      ai_minus_teacher_bias: errors.length ? errors.reduce((n, e) => n + e, 0) / errors.length : null } };
}

@Injectable()
export class AiPerformanceService implements OnModuleDestroy {
  private readonly logger = new Logger(AiPerformanceService.name);
  private readonly pending = new Set<Promise<any>>();
  constructor(@InjectModel(AiPerformance.name) private readonly logs: Model<any>, private readonly config: ConfigService) {}
  async save(input: any) {
    if (!input || !/^[\w-]{8,100}$/.test(input.execution_id || '') || !/^[\w-]{8,100}$/.test(input.trace_id || '') ||
      !['AI_REQUEST','WORKFLOW'].includes(input.scope) || !['PRACTICE','COURSE','EXAM','DIRECT'].includes(input.source_service) ||
      !['GRAMMAR','WRITING','READING','SPEAKING','LISTENING','MIXED','UNKNOWN'].includes(input.skill) || number(input.duration_ms) === null ||
      !['SUCCESS','FAILED','PARTIAL','DENIED','CANCELLED'].includes(input.status) || !Number.isFinite(Date.parse(input.created_at)) || !Number.isFinite(Date.parse(input.completed_at)))
      throw new BadRequestException('Nhật ký đo AI không hợp lệ');
    const quality = input.quality || {}, confidence = quality.confidence || {}, incoming = input.input_metrics || {};
    const clean: any = { execution_id: input.execution_id, trace_id: input.trace_id, scope: input.scope, source_service: input.source_service, skill: input.skill,
      operation: text(input.operation, 60), user_id: text(input.user_id), source_id: text(input.source_id), exercise_id: text(input.exercise_id),
      created_at: new Date(input.created_at), completed_at: new Date(input.completed_at), duration_ms: input.duration_ms, status: input.status,
      error_code: /^[A-Z][A-Z0-9_:.-]{1,119}$/.test(input.error_code || '') ? input.error_code : null,
      instrumentation_version: AI_TELEMETRY_VERSION, clock: 'PROCESS_MONOTONIC', ai_called: input.ai_called === true, stages_dropped: number(input.stages_dropped) || 0,
      input_metrics: { task_definition_sha256: /^[a-f\d]{64}$/.test(incoming.task_definition_sha256 || '') ? incoming.task_definition_sha256 : null,
        text_word_count: number(incoming.text_word_count), audio_bytes: number(incoming.audio_bytes), submitted_audio_count: number(incoming.submitted_audio_count), question_count: number(incoming.question_count),
        exercise_type: /^[A-Z_]{1,60}$/.test(incoming.exercise_type || '') ? incoming.exercise_type : null,
        grading_standard: ['PRACTICAL','TOEIC'].includes(incoming.grading_standard) ? incoming.grading_standard : null,
        level: /^(A1|A2|B1|B2|C1|C2)$/.test(incoming.level || '') ? incoming.level : null },
      stages: (Array.isArray(input.stages) ? input.stages : []).slice(0, 160).map(s => ({
        stage_id: text(s.stage_id, 100), parent_id: text(s.parent_id, 100), name: text(s.name, 80), kind: text(s.kind, 40), status: text(s.status, 30),
        offset_ms: number(s.offset_ms), duration_ms: number(s.duration_ms), http_status: number(s.http_status, 599),
        error_code: /^[A-Z][A-Z0-9_:.-]{1,119}$/.test(s.error_code || '') ? s.error_code : null,
        model: text(s.model, 160), provider_model_version: text(s.provider_model_version, 160), input_tokens: number(s.input_tokens), output_tokens: number(s.output_tokens), cost_usd: number(s.cost_usd),
        tokens_estimated: s.tokens_estimated !== false, cost_estimated: s.cost_estimated !== false, finish_reason: text(s.finish_reason, 80),
      })),
      quality: { evaluation_id: text(quality.evaluation_id), cache_hit: quality.cache_hit === true, prompt_version: text(quality.prompt_version), grading_version: text(quality.grading_version),
        score: number(quality.score, 100), raw_score: number(quality.raw_score, 100), max_score: number(quality.max_score, 100), task_outcome: text(quality.task_outcome, 40), image_input: text(quality.image_input, 40),
        criteria_scores: quality.criteria_scores ? Object.fromEntries(['pronunciation','fluency','grammatical_accuracy','lexical_resource','task_achievement','naturalness','coherence','register'].map(k => [k, number(quality.criteria_scores[k], 100)])) : null,
        audio_duration_seconds: number(quality.audio_duration_seconds),
        rubric_weights: quality.rubric_weights ? Object.fromEntries(['pronunciation','fluency','grammar','vocabulary','content','coherence','task_achievement','grammatical_accuracy','lexical_resource','naturalness','register'].map(k => [k, number(quality.rubric_weights[k], 100)])) : null,
        confidence: { grading_probability: null, grading_probability_reason: 'NOT_CALIBRATED_AGAINST_TEACHERS', asr_mean: number(confidence.asr_mean, 1), asr_min: number(confidence.asr_min, 1),
          asr_samples: number(confidence.asr_samples) || 0, asr_source: confidence.asr_source === 'AZURE_RECOGNITION_CONFIDENCE' ? confidence.asr_source : null,
          task_verified: confidence.task_verified === true ? true : null, transcription_warning_count: number(confidence.transcription_warning_count) },
        ...(quality.teacher_pair ? { teacher_pair: { ai_score: number(quality.teacher_pair.ai_score, 100), teacher_score: number(quality.teacher_pair.teacher_score, 100),
          independent: quality.teacher_pair.independent === true && quality.teacher_pair.independence_basis === 'REVIEWER_DECLARED_BLIND',
          independence_basis: quality.teacher_pair.independent === true && quality.teacher_pair.independence_basis === 'REVIEWER_DECLARED_BLIND' ? 'REVIEWER_DECLARED_BLIND' : 'NON_BLIND_ROUTINE_REVIEW',
          original_execution_id: text(quality.teacher_pair.original_execution_id, 100), reviewer_id: text(quality.teacher_pair.reviewer_id) } } : {}),
      } };
    clean.metrics = performanceRowMetrics(clean.stages);
    await this.logs.updateOne({ execution_id: clean.execution_id }, { $setOnInsert: clean }, { upsert: true });
    await this.logs.updateOne({ execution_id: clean.execution_id, status: 'RUNNING' }, { $set: clean });
    return { saved: true, execution_id: clean.execution_id };
  }
  async start(input: any) {
    if (!/^[\w-]{8,100}$/.test(input?.execution_id || '') || !/^[\w-]{8,100}$/.test(input?.trace_id || '') || !['AI_REQUEST','WORKFLOW'].includes(input.scope)) throw new BadRequestException('Mã đo không hợp lệ');
    const created = new Date(input.created_at); if (!Number.isFinite(+created)) throw new BadRequestException('Mốc đo không hợp lệ');
    await this.logs.updateOne({ execution_id: input.execution_id }, { $setOnInsert: { execution_id: input.execution_id, trace_id: input.trace_id,
      scope: input.scope, source_service: text(input.source_service, 30), skill: text(input.skill, 30), operation: text(input.operation, 60),
      user_id: text(input.user_id), source_id: text(input.source_id), exercise_id: text(input.exercise_id), created_at: created,
      status: 'RUNNING', duration_ms: null, stages: [], instrumentation_version: AI_TELEMETRY_VERSION, clock: 'PROCESS_MONOTONIC', ai_called: false } }, { upsert: true });
    return { saved: true };
  }
  private async bounded(write: Promise<any>) {
    const task = write.catch(() => this.logger.warn('AI_TELEMETRY_WRITE_FAILED'));
    this.pending.add(task); void task.finally(() => this.pending.delete(task));
    let timer: ReturnType<typeof setTimeout>;
    await Promise.race([task, new Promise<void>(resolve => { timer = setTimeout(resolve, 100); })]); clearTimeout(timer!);
  }
  async bestEffort(input: any) { await this.bounded(this.save(input)); }
  async startBestEffort(input: any) { await this.bounded(this.start(input)); }
  async onModuleDestroy() {
    let timer: ReturnType<typeof setTimeout>;
    await Promise.race([Promise.allSettled([...this.pending]), new Promise<void>(resolve => { timer = setTimeout(resolve, 2000); })]); clearTimeout(timer!);
  }
  async teacherReview(executionId: string, input: any) {
    const started = performance.now();
    const createdAt = new Date();
    if (!/^[\w-]{8,100}$/.test(executionId) || number(input?.teacher_score, 100) === null || typeof input.independent !== 'boolean' || !/^[\w-]{1,160}$/.test(input.reviewer_id || '')) throw new BadRequestException('Điểm đối chứng không hợp lệ');
    const original: any = await this.logs.findOne({ execution_id: executionId, scope: 'AI_REQUEST', operation: 'GRADING', status: 'SUCCESS' }).lean();
    if (!original || number(original.quality?.score, 100) === null) throw new BadRequestException('Lượt này chưa có điểm AI hợp lệ để đối chứng');
    const id = createHash('sha256').update(`teacher-review:${executionId}:${input.reviewer_id}`).digest('hex');
    const previous: any = await this.logs.findOne({ execution_id: id }).lean();
    if (previous) {
      if (previous.quality?.teacher_pair?.teacher_score !== input.teacher_score || previous.quality?.teacher_pair?.independent !== input.independent) throw new ConflictException('Đối chứng đã được lưu; không ghi đè minh chứng cũ');
      return { saved: true, execution_id: id, already_saved: true };
    }
    const now = new Date();
    const saved = await this.save({ ...original, execution_id: id, scope: 'WORKFLOW', operation: 'TEACHER_REVIEW', created_at: createdAt, completed_at: now, duration_ms: performance.now() - started,
      ai_called: false, stages: [], status: 'SUCCESS', quality: { ...original.quality, cache_hit: false,
        teacher_pair: { ai_score: original.quality.score, teacher_score: input.teacher_score, independent: input.independent,
          independence_basis: input.independent ? 'REVIEWER_DECLARED_BLIND' : 'NON_BLIND_ROUTINE_REVIEW', original_execution_id: executionId, reviewer_id: input.reviewer_id } } });
    const stored: any = await this.logs.findOne({ execution_id: id }).lean();
    if (stored?.quality?.teacher_pair?.teacher_score !== input.teacher_score || stored?.quality?.teacher_pair?.independent !== input.independent) throw new ConflictException('Đối chứng đã được lưu; không ghi đè minh chứng cũ');
    return saved;
  }
  async list(query: Record<string, string>) {
    if (Object.entries(query).some(([k,v]) => !['page','page_size','from','to','scope','skill','source_service','status','operation','q','export'].includes(k) || typeof v !== 'string')) throw new BadRequestException('Bộ lọc không hợp lệ');
    const { page, pageSize, match } = aiAuditQuery(Object.fromEntries(Object.entries(query).filter(([k]) => ['page','page_size','from','to'].includes(k))));
    delete match.isDeleted;
    for (const [key, allowed] of Object.entries({ scope: ['AI_REQUEST','WORKFLOW'], operation: ['GRADING','EXPLANATION','RULE_GRADING','TEACHER_REVIEW'], skill: ['GRAMMAR','WRITING','READING','SPEAKING','LISTENING','MIXED','UNKNOWN'], source_service: ['PRACTICE','COURSE','EXAM','DIRECT'], status: ['RUNNING','SUCCESS','FAILED','PARTIAL','DENIED','CANCELLED'] })) {
      if (query[key]) {
        const tokens = parseCsvFilter(query[key]);
        if (tokens.some((token) => !allowed.includes(token))) throw new BadRequestException('Bộ lọc không hợp lệ');
        const clause = toMongoStringFilter(tokens);
        if (clause) match[key] = clause;
      }
    }
    match.scope ??= 'AI_REQUEST';
    if (query.q) { if (query.q.length > 200) throw new BadRequestException('Từ khóa quá dài'); const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); match.$or = ['trace_id','source_id','exercise_id','user_id','quality.prompt_version','quality.grading_version','input_metrics.task_definition_sha256'].map(k => ({ [k]: { $regex: escaped, $options: 'i' } })); }
    if (query.export && query.export !== '1') throw new BadRequestException('Định dạng xuất không hợp lệ');
    const limit = 10000;
    const [total, sample, items] = await Promise.all([this.logs.countDocuments(match), this.logs.find(match).sort({ created_at: -1, _id: -1 }).limit(limit)
      .select(query.export === '1' ? '' : 'duration_ms status ai_called source_service skill operation metrics quality.cache_hit quality.prompt_version quality.teacher_pair').lean(),
      query.export === '1' ? Promise.resolve(null) : this.logs.find(match).sort({ created_at: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean()]);
    const groups = [...new Set(sample.map((r: any) => `${r.source_service}:${r.skill}`))].map(key => ({ group: key, ...performanceSummary(sample.filter((r: any) => `${r.source_service}:${r.skill}` === key)) }));
    let rows: any[] = items || sample;
    if (query.export === '1') {
      const salt = this.config.get<string>('AI_RESEARCH_EXPORT_SALT') || this.config.getOrThrow<string>('INTERNAL_GATEWAY_SECRET');
      const pseudonym = (id: any) => id ? createHmac('sha256', salt).update(String(id)).digest('hex') : null;
      rows = rows.map(({ _id, user_id, source_id, exercise_id, ...row }) => {
        const { reviewer_id, ...pair } = row.quality?.teacher_pair || {};
        return { ...row, ...(row.quality?.teacher_pair ? { quality: { ...row.quality, teacher_pair: { ...pair, reviewer_pseudonym: pseudonym(reviewer_id) } } } : {}),
          user_pseudonym: pseudonym(user_id), source_pseudonym: pseudonym(source_id), exercise_pseudonym: pseudonym(exercise_id) };
      });
    }
    return { items: rows, total, page, page_size: pageSize, summary: performanceSummary(sample), groups,
      manifest: { schema_version: AI_TELEMETRY_VERSION, generated_at: new Date().toISOString(), timezone: 'Asia/Bangkok', filters: query.export === '1' && query.q ? { ...query, q: 'REDACTED_SEARCH_TERM' } : query,
        population_n: total, statistics_n: sample.length, truncated: total > limit, max_rows: limit, sampling: total > limit ? 'LATEST_MATCHING_10000' : 'ALL_MATCHING',
        duration_scope: match.scope, duration_clock: 'PROCESS_MONOTONIC', export_pseudonymized: query.export === '1', historical_backfill: false,
        confidence_note: 'ASR confidence is recognition confidence, not grading accuracy. Teacher agreement requires independently graded pairs. Mean CI assumes independent observations; filter repeated users/tasks when designing the study.' } };
  }
}
