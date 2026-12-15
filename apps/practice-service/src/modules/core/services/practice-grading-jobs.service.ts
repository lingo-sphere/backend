import { holdSubmittedRecordings } from '@libs/common/src/utils/submitted-recording.util';
import { DiscoveryClientService } from '@libs/config/src';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { OutboxService } from '@libs/common/src';
import {
  isAiQuotaExceededText,
  nextMonthlyAiResetIso,
} from '@libs/common/src/utils/ai-quota-reset.util';
import { WritingGradingRequest } from '../schemas/writing-grading-request.schema';
import { SpeakingGradingRequest } from '../schemas/speaking-grading-request.schema';

@Injectable()
export class PracticeGradingJobsService
  implements OnModuleInit, OnModuleDestroy
{
  private timer?: ReturnType<typeof setInterval>;
  private notifying = false;
  private readonly logger = new Logger(PracticeGradingJobsService.name);
  constructor(
    @InjectModel(SpeakingGradingRequest.name)
    private readonly speaking: Model<any>,
    @InjectModel(WritingGradingRequest.name)
    private readonly writing: Model<any>,
    private readonly outbox: OutboxService,
    @Optional() private readonly discovery?: DiscoveryClientService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.notifyCompleted(), 5000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private model(skill: string) {
    if (!['SPEAKING', 'WRITING'].includes(skill))
      throw new BadRequestException('Kỹ năng không hợp lệ');
    return skill === 'SPEAKING' ? this.speaking : this.writing;
  }
  async list(skill: string, userId: string) {
    const rows = await this.model(skill)
      .find({ user_id: userId })
      .select(
        '_id request_id exercise_id status error error_code next_grading_at next_retry_at failure_category retryable completed_turns pending_turns createdAt attempt_id submission_id support_review.status support_review.initiated_by context.exercise.title exercise_snapshot.title',
      )
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return rows.map((row) => {
      const isQuotaExceeded =
        row.status === 'FAILED' &&
        (row.error_code === 'AI_QUOTA_EXCEEDED' ||
          isAiQuotaExceededText(row.error));
      return {
        id: String(row._id),
        request_id: row.request_id,
        exercise_id: row.exercise_id,
        status: row.status,
        error: row.status === 'FAILED' ? row.error : undefined,
        error_code: isQuotaExceeded ? 'AI_QUOTA_EXCEEDED' : row.error_code,
        quota_resets_at: isQuotaExceeded ? nextMonthlyAiResetIso() : undefined,
        next_retry_at: skill === 'WRITING' ? row.next_retry_at : row.next_grading_at,
        failure_category: row.failure_category,
        retryable: row.retryable,
        completed_turns: row.completed_turns,
        pending_turns: row.pending_turns,
        submitted_at: row.createdAt,
        result_id: row.attempt_id || row.submission_id,
        title:
          row.context?.exercise?.title ||
          row.exercise_snapshot?.title ||
          'Bài luyện tập',
        support_status:
          row.support_review?.initiated_by === 'SYSTEM' &&
          row.support_review?.status === 'REQUESTED'
            ? undefined
            : row.support_review?.status,
      };
    });
  }
  private checkId(id: string) {
    if (!/^[a-f\d]{24}$/i.test(id))
      throw new BadRequestException('ID bài nộp không hợp lệ');
  }
  async retry(skill: string, id: string, userId: string) {
    this.checkId(id);
    if (skill === 'SPEAKING') { const current: any = await this.model(skill).findOne({ _id: id, user_id: userId }).select('recordings').lean(); await holdSubmittedRecordings(this.discovery, userId, current?.recordings); }
    const row = await this.model(skill).findOneAndUpdate(
      {
        _id: id,
        user_id: userId,
        status: 'FAILED',
        retryable: { $ne: false },
        'support_review.status': { $ne: 'CLAIMED' },
      },
      {
        $set: { status: 'PENDING', 'input.async_grading': true, ...(skill === 'SPEAKING' ? { grading_attempts: 0 } : {}) },
        $unset: { error: 1, error_code: 1, next_grading_at: 1, support_review: 1, ...(skill === 'WRITING' ? { next_retry_at: 1 } : {}) },
      },
      { new: true },
    );
    if (!row)
      throw new ConflictException(
        'Bài đang được xử lý hoặc đã chuyển giáo viên. Hãy tải lại trạng thái.',
      );
    return { status: row.status, request_id: row.request_id };
  }
  async requestSupport(skill: string, id: string, userId: string) {
    this.checkId(id);
    const model = this.model(skill);
    if (skill === 'SPEAKING') { const current: any = await model.findOne({ _id: id, user_id: userId }).select('recordings').lean(); await holdSubmittedRecordings(this.discovery, userId, current?.recordings); }
    const row = await model.findOneAndUpdate(
      {
        _id: id,
        user_id: userId,
        status: 'FAILED',
        'support_review.status': { $nin: ['REQUESTED', 'CLAIMED', 'RESOLVED'] },
      },
      {
        $set: {
          support_review: { status: 'REQUESTED', requested_at: new Date() },
        },
        $inc: { review_revision: 1 },
      },
      { new: true },
    );
    if (!row) {
      const existing: any = await model
        .findOne({ _id: id, user_id: userId })
        .select('support_review.status')
        .lean();
      if (!existing)
        throw new NotFoundException('Không tìm thấy bài nộp của bạn');
      if (!['REQUESTED', 'CLAIMED'].includes(existing.support_review?.status))
        throw new ConflictException(
          'Chỉ yêu cầu hỗ trợ khi AI chưa chấm được bài',
        );
    }
    return { accepted: true };
  }
  async notifyCompleted() {
    if (this.notifying) return;
    this.notifying = true;
    try {
      for (const skill of ['SPEAKING', 'WRITING']) {
        const model = this.model(skill);
        const rows = await model
          .find({
            status: { $in: ['COMPLETED', 'FAILED'] },
            notification_pending: true,
          })
          .select('_id user_id status request_id attempt_id submission_id')
          .sort({ updatedAt: 1 })
          .limit(30)
          .lean();
        for (const row of rows) {
          const resultId = row.attempt_id || row.submission_id;
          const failed = row.status === 'FAILED';
          if (!failed && !resultId) continue;
          const key = `practice-grade:${skill}:${row.request_id}:${row.user_id}:${row.status}`;
          const event = failed
            ? 'PRACTICE_GRADING_FAILED'
            : 'PRACTICE_GRADING_COMPLETED';
          await this.outbox.createEvent('notification_queue', event, {
            event,
            event_id: key,
            idempotency_key: key,
            user_id: row.user_id,
            skill,
            submission_id: resultId,
            action_url: failed
              ? `/${skill.toLowerCase()}/history`
              : `/${skill.toLowerCase()}/result/${resultId}`,
          });
          await model.updateOne(
            { _id: row._id, status: row.status },
            { $set: { notification_pending: false } },
          );
        }
      }
    } catch {
      this.logger.warn('Practice result notifications will retry');
    } finally {
      this.notifying = false;
    }
  }
}
