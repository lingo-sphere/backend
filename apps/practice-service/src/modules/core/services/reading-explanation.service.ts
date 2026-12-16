import { DiscoveryClientService } from '@libs/config/src';
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage, markAiTraceFailure } from '@libs/common/src/utils/ai-telemetry.util';
import { BadRequestException, Injectable, Optional, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { OutboxService } from '@libs/common/src';
import { nextDailyAiResetIso } from '@libs/common/src/utils/ai-quota-reset.util';
import { ReadingAttempt, ReadingAttemptModel } from '../schemas/reading-attempt.schema';
import { ReadingAIExplanation, ReadingAIExplanationDocument } from '../schemas/reading-ai-explanation.schema';

@Injectable()
export class ReadingExplanationService {
  private validResult(result: any, numbers: number[]) {
    if (
      !result ||
      typeof result.summary !== 'string' ||
      !result.summary.trim() ||
      !Array.isArray(result.explanations) ||
      result.explanations.length !== numbers.length
    ) {
      return false;
    }
    const normalized = result.explanations.map((r: any) => ({
      ...r,
      question_number: Number(r?.question_number),
    }));
    const uniqueNumbers = new Set(normalized.map((r: any) => r.question_number));
    if (uniqueNumbers.size !== numbers.length) return false;
    const validItems = normalized.every(
      (r: any) =>
        numbers.includes(r.question_number) &&
        ['why_wrong', 'why_correct'].every(
          (key) => typeof r[key] === 'string' && r[key].trim(),
        ),
    );
    if (validItems) {
      result.explanations = normalized;
    }
    return validItems;
  }
  constructor(
    @InjectModel(ReadingAttempt.name) private readonly attempts: ReadingAttemptModel,
    @InjectModel(ReadingAIExplanation.name) private readonly explanations: Model<ReadingAIExplanationDocument>,
    private readonly outbox: OutboxService, private readonly http: HttpService, private readonly config: ConfigService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) {}
  private async own(userId: string, id: string) {
    if (!userId || !/^[a-f\d]{24}$/i.test(id)) throw new NotFoundException('Không tìm thấy kết quả của bạn');
    const row = await this.attempts.findOne({ _id: id, user_id: userId }).lean();
    if (!row) throw new NotFoundException('Không tìm thấy kết quả của bạn'); return row;
  }
  async get(userId: string, id: string) {
    const attempt = await this.own(userId, id);
    const explanation: any = await this.explanations.findOne({ attempt_id: id, user_id: userId }).select('-processing_token').lean();
    const invalidCompleted = explanation?.status === 'COMPLETED' && !this.validResult(explanation.ai_result, attempt.answers.filter(a => !a.is_correct).map(a => a.question_number));
    const status = invalidCompleted ? 'FAILED' : explanation?.status || 'FAILED';
    const rawError = String(explanation?.error_message || '');
    const isQuotaExceeded =
      status === 'FAILED' &&
      (explanation?.error_code === 'QUOTA_EXCEEDED' ||
        /hết.*lượt|quota|nâng cấp vip|status code 403/i.test(rawError));
    const friendlyError = isQuotaExceeded && /status code 403/i.test(rawError)
      ? 'Bạn đã sử dụng hết lượt giải thích lỗi Reading/Test AI miễn phí hôm nay. Lượt được làm mới lúc 0 giờ Việt Nam ngày mai hoặc nâng cấp VIP để sử dụng không giới hạn.'
      : explanation?.error_message || null;
    return {
      status,
      explanation: invalidCompleted ? null : explanation || null,
      error_message: status === 'FAILED' ? friendlyError : null,
      error_code: status === 'FAILED' ? (isQuotaExceeded ? 'QUOTA_EXCEEDED' : explanation?.error_code || null) : null,
      quota_resets_at: isQuotaExceeded ? nextDailyAiResetIso() : null,
      retry_after_seconds: 5,
      can_retry: !explanation || (status === 'FAILED' && (explanation.retry_count || 0) < 10),
    };
  }
  async retry(userId: string, id: string) {
    const attempt = await this.own(userId, id);
    if (!attempt.answers.some(a => !a.is_correct)) throw new BadRequestException('Bài không có câu sai cần phân tích');
    const session = await this.attempts.db.startSession();
    let queuedExplanationId: string | null = null;
    try {
      await session.withTransaction(async () => {
        let row: any = await this.explanations.findOne({ attempt_id: id, user_id: userId }).session(session);
        const completedValid = row?.status === 'COMPLETED' && this.validResult(row.ai_result, attempt.answers.filter(a => !a.is_correct).map(a => a.question_number));
        const activeProcessing = row?.status === 'PROCESSING' && row.started_at && new Date(row.started_at).getTime() >= Date.now() - 120000;
        const freshPending = row?.status === 'PENDING' && row.updated_at && new Date(row.updated_at).getTime() >= Date.now() - 15000;
        if (completedValid || activeProcessing || freshPending) return;
        if (row && (row.retry_count || 0) >= 10) throw new BadRequestException('Đã hết số lần phân tích AI cho bài này');
        if (!row) {
          [row] = await this.explanations.create([{ user_id: userId, attempt_id: id, passage_id: String(attempt.passage_id), passage_title: attempt.passage_snapshot?.title || 'Reading', status: 'PENDING', retry_count: 0 }], { session });
        } else { row.status = 'PENDING' as any; row.error_message = undefined; row.error_code = undefined; await row.save({ session }); }
        queuedExplanationId = String(row._id);
        await this.outbox.createEvent('ai_reading_explanation', 'PENDING', { explanation_id: queuedExplanationId, user_id: userId, attempt_id: id }, session);
      });
    } finally { await session.endSession(); }
    if (queuedExplanationId) {
      const targetId = queuedExplanationId;
      setTimeout(() => {
        void this.process({ explanation_id: targetId, user_id: userId, attempt_id: id }).catch(() => {});
      }, 150).unref();
    }
    return this.get(userId, id);
  }
  @AiWorkflow('PRACTICE', 'READING', 'EXPLANATION', a => ({ user_id: a[0]?.user_id, source_id: a[0]?.attempt_id }))
  async process(job: { explanation_id?: string; user_id: string; attempt_id: string }) {
    // Old queued messages can be restored through the same owned retry path.
    if (!job.explanation_id) { await this.retry(job.user_id, job.attempt_id); return; }
    const token = randomUUID();
    const row = await this.explanations.findOneAndUpdate({ _id: job.explanation_id, user_id: job.user_id, attempt_id: job.attempt_id, $or: [{ status: 'PENDING' }, { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 120000) } }], retry_count: { $lt: 10 } }, { $set: { status: 'PROCESSING', started_at: new Date(), processing_token: token }, $inc: { retry_count: 1 } }, { new: true }).lean();
    if (!row) return;
    try {
      const attempt = await this.own(job.user_id, job.attempt_id);
      let snapshot = attempt.passage_snapshot as any;
      if (!snapshot) {
        const passage = await this.attempts.db.collection('reading_passages').findOne({ _id: new Types.ObjectId(String(attempt.passage_id)) });
        const questions = await this.attempts.db.collection('practice_items').find({ _id: { $in: attempt.answers.map(a => new Types.ObjectId(a.question_id)) }, domain: 'READING' }).toArray();
        snapshot = passage && { ...passage, questions };
      }
      if (!snapshot) throw new Error('Không còn đủ nội dung gốc để phân tích');
      const wrong = attempt.answers.filter(a => !a.is_correct);
      const wrongQuestions = wrong.map(answer => {
        const q = snapshot.questions.find(q => String(q._id) === answer.question_id);
        if (!q) throw new Error('Không còn câu hỏi gốc');
        return { question_number: answer.question_number || q.question_number, question_text: q.question_text_en || q.instruction_en, user_selected_answer: answer.user_answer || '(Chưa trả lời)', correct_answer: answer.correct_answer, options: (q.question_data?.options || []).map(o => ({ key: o.key, text: o.text })), question_context: { instruction_en: q.instruction_en, instruction_vi: q.instruction_vi, grammar_knowledge_id: q.grammar_knowledge_id, paragraph_index: q.paragraph_index, line_start: q.line_start, line_end: q.line_end } };
      });
      const host = this.config.getOrThrow<string>('ai.host').replace('0.0.0.0', '127.0.0.1'), port = this.config.getOrThrow<number>('ai.port');
      const secret = this.config.getOrThrow<string>('INTERNAL_GATEWAY_SECRET');
      const response = await measureAiStage('AI_SERVICE_REQUEST', () => this.http.axiosRef.post(`http://${host}:${port}/ai/evaluations/explain-test-errors/${encodeURIComponent(job.user_id)}`, { test_title: snapshot.title, test_type: `Reading - ${snapshot.reading_type}`, reading_context: { content: snapshot.content, metadata: snapshot.passage_metadata, has_media: Boolean(snapshot.media_id) }, wrong_questions: wrongQuestions }, { timeout: 60000, headers: { 'Content-Type': 'application/json', 'x-internal-secret': secret, authorization: `Bearer internal_${secret}`, 'x-ai-trace-id': currentAiTrace()?.trace_id || randomUUID(), 'x-ai-source-service': 'PRACTICE' } }), 'AI_CLIENT');
      const result = response.data?.data || response.data;
      if (!this.validResult(result, wrongQuestions.map(q => q.question_number))) throw new Error('AI chưa trả về giải thích đầy đủ');
      await this.explanations.updateOne({ _id: row._id, processing_token: token }, { $set: { status: 'COMPLETED', ai_result: result, processed_at: new Date() }, $unset: { processing_token: 1, error_message: 1, error_code: 1 } });
    } catch (error: any) {
      markAiTraceFailure(error);
      const axiosStatus = error?.response?.status;
      const rawMsg = error?.response?.data?.message || (error instanceof Error ? error.message : 'Chưa phân tích được bài');
      const errorMessage = (Array.isArray(rawMsg) ? rawMsg.join('. ') : String(rawMsg)).slice(0, 500);
      const isQuotaExceeded = axiosStatus === 403 && /hết.*lượt|quota|vip|tạm khóa/i.test(errorMessage);
      await this.explanations.updateOne(
        { _id: row._id, processing_token: token },
        {
          $set: {
            status: 'FAILED',
            error_message: errorMessage,
            ...(isQuotaExceeded ? { error_code: 'QUOTA_EXCEEDED' } : {}),
          },
          ...(isQuotaExceeded ? { $inc: { retry_count: -1 } } : {}),
          $unset: {
            processing_token: 1,
            ...(isQuotaExceeded ? {} : { error_code: 1 }),
          },
        },
      );
    }
  }
  async history(userId: string, limit = 20, page = 1) {
    const count = Math.min(50, Math.max(1, Number(limit) || 20)), current = Math.max(1, Number(page) || 1);
    const [items, total] = await Promise.all([this.explanations.find({ user_id: userId }).select('-processing_token').sort({ created_at: -1 }).skip((current - 1) * count).limit(count).lean(), this.explanations.countDocuments({ user_id: userId })]);
    return { items, total, page: current, limit: count, total_pages: Math.ceil(total / count) };
  }
  async recoverStale() {
    const rows = await this.explanations
      .find({
        $or: [
          { status: 'PROCESSING', started_at: { $lt: new Date(Date.now() - 120000) } },
          { status: 'PENDING', updated_at: { $lt: new Date(Date.now() - 20000) } },
        ],
      })
      .limit(10)
      .lean();
    for (const row of rows) {
      if ((row.retry_count || 0) >= 10) { await this.explanations.updateOne({ _id: row._id }, { $set: { status: 'FAILED', error_message: 'Lượt phân tích bị gián đoạn' }, $unset: { processing_token: 1 } }); continue; }
      await this.process({ explanation_id: String(row._id), user_id: row.user_id, attempt_id: row.attempt_id });
    }
  }
}
