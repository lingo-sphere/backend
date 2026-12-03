import { Body, Controller, Post } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { UserSkillSubmission } from './schemas/user-skill-submission.schema';
import { DiscoveryClientService } from '@libs/config/src';

@Controller('progress/internal/submitted-recordings')
export class CourseSubmittedRecordingsController {
  constructor(@InjectModel(UserSkillSubmission.name) private readonly submissions: Model<any>, private readonly discovery: DiscoveryClientService) {}
  private async context(input: any) {
    if (!Types.ObjectId.isValid(input?.source_id || '')) return null;
    const row: any = await this.submissions.findOne({ _id: input.source_id, user_id: input.user_id, skill: 'SPEAKING', recording_group: input.exercise_id }).lean();
    if (!row?.recording_refs?.some((ref: any) => ref.media_id === input.media_id)) return null;
    const key = { user_id: input.user_id, skill: 'SPEAKING', recording_group: input.exercise_id };
    const [first, best]: any[] = await Promise.all([
      this.submissions.findOne({ ...key, 'recording_refs.0': { $exists: true } }).sort({ submitted_at: 1, _id: 1 }).select('_id').lean(),
      this.submissions.findOne({ ...key, final_score: { $type: 'number' }, isDeleted: { $ne: true } }).sort({ final_score: -1, submitted_at: 1, _id: 1 }).select('_id').lean(),
    ]);
    return { row, first, best };
  }
  @Post('policy')
  async policy(@Body() input: any) {
    const value = await this.context(input);
    if (!value) return { allow_deletion: false, reason: 'UNKNOWN_REFERENCE' };
    const { row, first, best } = value;
    const keep = String(first?._id) === input.source_id || String(best?._id) === input.source_id ||
      ['WAITING_TEACHER', 'TEACHER_GRADING', 'REVIEW_REQUIRED'].includes(row.status) ||
      (row.status === 'PROCESSING' && +new Date(row.grading_started_at) > Date.now() - 10 * 60000);
    return { allow_deletion: !keep, reason: keep ? 'BASELINE_BEST_OR_ACTIVE_REVIEW' : 'ORDINARY_SUBMISSION' };
  }
  @Post('expired')
  async expired(@Body() input: any) {
    const value = await this.context(input);
    if (!value) return { cleaned: false };
    await this.submissions.collection.updateOne({ _id: value.row._id }, { $unset: { audio_url: '' }, $set: { audio_deleted_at: new Date() } });
    const result = await this.discovery.callService<any>('ai-service', '/ai/internal/submitted-recordings/compact', { method: 'POST', timeout: 10000,
      body: { source_service: 'COURSE', source_id: input.source_id, user_id: input.user_id } });
    return { cleaned: result?.compacted === true };
  }
}
