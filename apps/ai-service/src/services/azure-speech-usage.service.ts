import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { AZURE_USAGE_STATUSES, AzureSpeechUsage, AzureSpeechUsageDocument, AzureUsageStatus } from '../schemas/azure-speech-usage.schema';
import { parseCsvFilter, toMongoStringFilter } from '@libs/common/src/utils/multi-filter.util';
import { aiAuditQuery } from './ai-audit-query';

export interface AzureUsageContext {
  execution_id: string; user_id: string; request_id: string; exercise_id: string; exercise_type: string;
  turn_number: number; call_index: number; audio_sha256: string; region: string; locale: string; mode: 'SCRIPTED' | 'UNSCRIPTED';
  exercise_title?: string; attempt_id?: string; learner_quota_log_id?: string; assessment_version?: string;
  audio_duration_seconds?: number; estimated_rate_usd_per_hour?: number; prosody_enabled?: boolean;
}
const active = ['STARTED', 'SENT'];
const optionalNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

@Injectable()
export class AzureSpeechUsageService {
  constructor(@InjectModel(AzureSpeechUsage.name) private readonly logs: Model<AzureSpeechUsageDocument>, private readonly config: ConfigService) {}

  /** Internal instrumentation only. No public endpoint can manufacture provider usage. */
  async begin(context: AzureUsageContext) {
    const strings = ['execution_id', 'user_id', 'request_id', 'exercise_id', 'exercise_type', 'region', 'locale'] as const;
    if (strings.some(key => typeof context[key] !== 'string' || !context[key].trim() || context[key].length > 200) || !/^[\w-]{8,100}$/.test(context.execution_id) || !/^[a-f\d]{64}$/i.test(context.audio_sha256) || !['SCRIPTED', 'UNSCRIPTED'].includes(context.mode) || !Number.isInteger(context.turn_number) || context.turn_number < 0 || !Number.isInteger(context.call_index) || context.call_index < 1)
      throw new BadRequestException('Ngữ cảnh nhật ký Azure không hợp lệ');
    if ((context.audio_duration_seconds !== undefined && optionalNumber(context.audio_duration_seconds) === null) || (context.estimated_rate_usd_per_hour !== undefined && optionalNumber(context.estimated_rate_usd_per_hour) === null)) throw new BadRequestException('Thời lượng hoặc đơn giá Azure không hợp lệ');
    const row = {
      _id: context.execution_id, user_id: context.user_id, request_id: context.request_id, exercise_id: context.exercise_id,
      exercise_type: context.exercise_type, turn_number: context.turn_number, call_index: context.call_index,
      audio_sha256: context.audio_sha256.toLowerCase(), region: context.region, locale: context.locale, mode: context.mode,
      prosody_enabled: context.prosody_enabled === true, audio_duration_seconds: optionalNumber(context.audio_duration_seconds),
      estimated_rate_usd_per_hour: optionalNumber(context.estimated_rate_usd_per_hour),
      exercise_title: context.exercise_title?.slice(0, 300), attempt_id: context.attempt_id?.slice(0, 200),
      learner_quota_log_id: context.learner_quota_log_id?.slice(0, 200), assessment_version: context.assessment_version?.slice(0, 100),
    };
    try { return await this.logs.create(row); }
    catch (error) {
      if (error?.code !== 11000) throw error;
      const previous = await this.logs.findOne({ user_id: row.user_id, request_id: row.request_id, turn_number: row.turn_number, call_index: row.call_index }).lean();
      if (!previous || previous._id !== row._id || previous.user_id !== row.user_id || previous.exercise_id !== row.exercise_id || previous.audio_sha256 !== row.audio_sha256 || previous.region !== row.region || previous.locale !== row.locale || previous.mode !== row.mode || previous.prosody_enabled !== row.prosody_enabled || previous.audio_duration_seconds !== row.audio_duration_seconds || previous.estimated_rate_usd_per_hour !== row.estimated_rate_usd_per_hour) throw new ConflictException('Mã thực thi Azure đã dùng cho một lần gọi khác');
      return previous;
    }
  }

  /** Call immediately before the real SDK/provider invocation, after conversion. */
  async dispatched(executionId: string) {
    return this.logs.findOneAndUpdate({ _id: executionId, status: 'STARTED' }, [{ $set: {
      status: 'SENT', provider_dispatched: true, dispatched_at: { $literal: new Date() },
      audio_seconds_submitted: '$audio_duration_seconds',
      cost_usd_estimate: { $cond: [{ $and: [{ $ne: ['$audio_duration_seconds', null] }, { $ne: ['$estimated_rate_usd_per_hour', null] }] }, { $divide: [{ $multiply: ['$audio_duration_seconds', '$estimated_rate_usd_per_hour'] }, 3600] }, null] },
    } }], { new: true });
  }

  async finish(executionId: string, result: { status: Exclude<AzureUsageStatus, 'STARTED' | 'SENT' | 'CACHE_HIT'>; provider_result_id?: string; error_code?: string }) {
    if (!['SUCCESS', 'FAILED', 'TIMED_OUT', 'CANCELLED'].includes(result.status)) throw new BadRequestException('Trạng thái Azure không hợp lệ');
    const allowed = result.status === 'SUCCESS' ? ['SENT'] : active;
    // Only safe symbolic error codes, never SDK error strings that may contain URLs/keys.
    const error = result.status === 'SUCCESS' ? undefined : /^[A-Z0-9_]{1,64}$/.test(result.error_code || '') ? result.error_code : 'PROVIDER_ERROR';
    const now = new Date();
    return this.logs.findOneAndUpdate({ _id: executionId, status: { $in: allowed } }, [{ $set: {
      status: result.status, completed_at: now,
      processing_time_ms: { $subtract: [now, { $ifNull: ['$dispatched_at', '$created_at'] }] },
      provider_result_id: { $literal: result.provider_result_id?.slice(0, 200) || null },
      error_code: { $literal: error || null },
      audio_seconds_submitted: { $cond: ['$provider_dispatched', '$audio_seconds_submitted', 0] },
      cost_usd_estimate: { $cond: ['$provider_dispatched', '$cost_usd_estimate', 0] },
    } }], { new: true });
  }

  async cacheHit(executionId: string) {
    return this.logs.findOneAndUpdate({ _id: executionId, status: 'STARTED' }, { $set: { status: 'CACHE_HIT', completed_at: new Date(), provider_dispatched: false, audio_seconds_submitted: 0, cost_usd_estimate: 0, processing_time_ms: 0 } }, { new: true });
  }

  /** Trusted practice-service supplies the persisted attempt after grading completes. */
  async bindAttempt(userId: string, body: { request_id: string; exercise_id: string; attempt_id: string }) {
    if (typeof userId !== 'string' || !userId || typeof body?.request_id !== 'string' || !/^[\w-]{8,100}$/.test(body.request_id) || typeof body.exercise_id !== 'string' || !/^[a-f\d]{24}$/i.test(body.exercise_id) || typeof body.attempt_id !== 'string' || !/^[a-f\d]{24}$/i.test(body.attempt_id)) throw new BadRequestException('Liên kết bài chấm Azure không hợp lệ');
    const result = await this.logs.updateMany({ user_id: userId, request_id: body.request_id, exercise_id: body.exercise_id, $or: [{ attempt_id: { $exists: false } }, { attempt_id: body.attempt_id }] }, { $set: { attempt_id: body.attempt_id } });
    return { matched: result.matchedCount };
  }

  async list(query: Record<string, string>) {
    if (Object.values(query).some(value => typeof value !== 'string')) throw new BadRequestException('Tham số bộ lọc phải là chuỗi');
    const paginationAndDates = Object.fromEntries(['page', 'page_size', 'from', 'to'].filter(key => query[key] !== undefined).map(key => [key, query[key]]));
    const { match, page, pageSize } = aiAuditQuery(paginationAndDates);
    const statuses = parseCsvFilter(query.status);
    if (statuses.length > 0) {
      if (statuses.some((s) => !(AZURE_USAGE_STATUSES as readonly string[]).includes(s))) {
        throw new BadRequestException('Trạng thái Azure không hợp lệ');
      }
      match.status = toMongoStringFilter(statuses);
    }
    const modes = parseCsvFilter(query.mode);
    if (modes.length > 0) {
      if (modes.some((m) => !['SCRIPTED', 'UNSCRIPTED'].includes(m))) {
        throw new BadRequestException('Chế độ Azure không hợp lệ');
      }
      match.mode = toMongoStringFilter(modes);
    }
    if (query.q?.trim()) {
      if (query.q.length > 200) throw new BadRequestException('Từ khóa tối đa 200 ký tự');
      const literal = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      match.$or = ['user_id', 'request_id', 'attempt_id', 'exercise_id', 'exercise_title', 'provider_result_id', 'learner_quota_log_id'].map(field => ({ [field]: { $regex: literal, $options: 'i' } }));
    }
    const [result] = await this.logs.aggregate([
      { $match: match }, { $sort: { created_at: -1, _id: -1 } }, { $facet: {
        items: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }, { $project: {
          _id: 1, user_id: 1, request_id: 1, attempt_id: 1, learner_quota_log_id: 1, exercise_id: 1, exercise_title: 1, exercise_type: 1,
          turn_number: 1, call_index: 1, region: 1, locale: 1, mode: 1, prosody_enabled: 1, assessment_version: 1, status: 1,
          provider_dispatched: 1, audio_duration_seconds: 1, audio_seconds_submitted: 1, estimated_rate_usd_per_hour: 1, cost_usd_estimate: 1,
          provider_result_id: 1, error_code: 1, created_at: 1, dispatched_at: 1, completed_at: 1, processing_time_ms: 1,
        } }],
        summary: [{ $group: { _id: null, total: { $sum: 1 }, provider_calls: { $sum: { $cond: ['$provider_dispatched', 1, 0] } },
          cache_hits: { $sum: { $cond: [{ $eq: ['$status', 'CACHE_HIT'] }, 1, 0] } },
          failed: { $sum: { $cond: [{ $in: ['$status', ['FAILED', 'TIMED_OUT', 'CANCELLED']] }, 1, 0] } },
          audio_seconds_submitted: { $sum: '$audio_seconds_submitted' }, cost_usd_estimate: { $sum: '$cost_usd_estimate' },
          unknown_audio_calls: { $sum: { $cond: [{ $and: ['$provider_dispatched', { $eq: ['$audio_seconds_submitted', null] }] }, 1, 0] } },
          unknown_cost_calls: { $sum: { $cond: [{ $and: ['$provider_dispatched', { $eq: ['$cost_usd_estimate', null] }] }, 1, 0] } },
        } }],
      } },
    ]);
    const summary = result?.summary?.[0] || { total: 0, provider_calls: 0, cache_hits: 0, failed: 0, audio_seconds_submitted: 0, cost_usd_estimate: 0, unknown_audio_calls: 0, unknown_cost_calls: 0 };
    delete summary._id;
    return { items: (result?.items || []).map(row => ({ ...row, timing_valid: typeof row.processing_time_ms === 'number' && row.processing_time_ms >= 0, timing_warning: row.processing_time_ms < 0 ? 'LEGACY_CLOCK_SKEW' : null, processing_time_ms: row.processing_time_ms >= 0 ? row.processing_time_ms : null })), summary, total: summary.total, page, page_size: pageSize,
      generated_at: new Date().toISOString(), timezone: 'Asia/Ho_Chi_Minh',
      integration_status: 'ADAPTER_IMPLEMENTED',
      azure_enabled: this.config.get<string>('AZURE_SPEECH_ENABLED') === 'true',
      credentials_configured: Boolean(this.config.get<string>('AZURE_SPEECH_KEY') && this.config.get<string>('AZURE_SPEECH_REGION')),
    };
  }
}
