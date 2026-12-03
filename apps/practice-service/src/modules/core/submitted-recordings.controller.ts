import { Body, Controller, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SpeakingAttempt } from './schemas/speaking-attempt.schema';
import { SpeakingGradingRequest } from './schemas/speaking-grading-request.schema';
import { DiscoveryClientService } from '@libs/config/src';

/** InternalSecretGuard protects service routes; never exposed as a public purge API. */
@Controller('practice/internal/submitted-recordings')
export class SubmittedRecordingsController {
  constructor(@InjectModel(SpeakingGradingRequest.name) private readonly requests: Model<any>,
    @InjectModel(SpeakingAttempt.name) private readonly attempts: Model<any>, private readonly discovery: DiscoveryClientService) {}

  private async context(input: any) {
    const key = { user_id: input.user_id, exercise_id: input.exercise_id };
    const request: any = await this.requests.findOne({ ...key, request_id: input.source_id }).lean();
    if (!request?.recordings?.some((ref: any) => ref.media_id === input.media_id)) return null;
    const [first, best, attempt]: any[] = await Promise.all([
      this.requests.findOne({ ...key, 'recordings.0': { $exists: true } }).sort({ createdAt: 1, _id: 1 }).select('request_id').lean(),
      this.attempts.findOne({ ...key, status: 'COMPLETED', isDeleted: { $ne: true } }).sort({ overall_score: -1, created_at: 1, _id: 1 }).lean(),
      this.attempts.findOne({ ...key, request_id: input.source_id }).lean(),
    ]);
    return { request, first, best, attempt };
  }

  @Post('policy')
  async policy(@Body() input: any) {
    const row = await this.context(input);
    if (!row) return { allow_deletion: false, reason: 'UNKNOWN_REFERENCE' };
    const protectedRecord = row.first?.request_id === input.source_id || row.best?.request_id === input.source_id ||
      ['REQUESTED', 'CLAIMED'].includes(row.request.support_review?.status) ||
      ['REQUESTED', 'CLAIMED'].includes(row.attempt?.practice_review?.status) ||
      (row.request.status === 'PROCESSING' && +new Date(row.request.started_at) > Date.now() - 10 * 60000);
    return { allow_deletion: !protectedRecord, reason: protectedRecord ? 'BASELINE_BEST_OR_ACTIVE_REVIEW' : 'ORDINARY_SUBMISSION' };
  }

  @Post('expired')
  async expired(@Body() input: any) {
    const row = await this.context(input);
    if (!row) return { cleaned: false };
    const ref = row.request.recordings.find((item: any) => item.media_id === input.media_id);
    const prefix = ref.turn_number === 0 ? 'input' : `input.dialogue_turns_results.$[turn]`;
    await this.requests.collection.updateOne({ _id: row.request._id, ...(ref.turn_number ? { 'input.dialogue_turns_results': { $exists: true } } : {}) }, { $unset: {
      [`${prefix}.audio_data`]: '', [`${prefix}.audio_url`]: '', [`${prefix}.recording_media_id`]: '', [`${prefix}.recording_storage_key`]: '',
    }, $set: { audio_deleted_at: new Date() } }, ref.turn_number === 0 ? {} : { arrayFilters: [{ 'turn.turn_number': ref.turn_number }] });
    if (row.attempt) {
      const field = ref.turn_number === 0 ? '' : 'dialogue_turns_results.$[turn].';
      await this.attempts.collection.updateOne({ _id: row.attempt._id }, { $unset: { [`${field}audio_url`]: '', [`${field}recording_media_id`]: '', [`${field}recording_storage_key`]: '' },
        $set: { audio_deleted_at: new Date() } }, ref.turn_number === 0 ? {} : { arrayFilters: [{ 'turn.turn_number': ref.turn_number }] });
    }
    const compacted = await this.discovery.callService<any>('ai-service', '/ai/internal/submitted-recordings/compact', { method: 'POST', timeout: 10000,
      body: { user_id: input.user_id, source_service: 'PRACTICE', source_id: input.source_id } });
    return { cleaned: compacted?.compacted === true };
  }
}
