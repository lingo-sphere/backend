import { PracticeDailyLimitService } from './practice-daily-limit.service';
import { DiscoveryClientService } from '@libs/config/src';
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException, Inject, forwardRef, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PipelineStage, Types } from 'mongoose';
import { ReadingAttempt, ReadingAttemptModel } from '../schemas/reading-attempt.schema';
import { ReadingPassage, ReadingPassageModel } from '../schemas/reading-passage.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ReadingAIExplanation, ReadingAIExplanationDocument } from '../schemas/reading-ai-explanation.schema';
import { Model } from 'mongoose';
import { OutboxService } from '@libs/common/src';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { StartReadingSessionDto, SaveReadingDraftDto, ReadingHistoryQueryDto } from '../dto/reading-session.dto';
import { SubmitReadingAttemptDto } from '../dto/reading.dto';
import { gradeReading, learnerReadingPassage, readingAnswers } from './reading-policy';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { MistakeSourceType } from '../../common/enums/mistake.enums';
import { ContextService } from '../../taxonomy/services/context.service';

@Injectable()
export class ReadingSessionsService {
  private indexes?: Promise<unknown>;
  private readonly logger = new Logger(ReadingSessionsService.name);
  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(ReadingPassage.name) private readonly passages: ReadingPassageModel,
    @InjectModel(PracticeItem.name) private readonly questions: PracticeItemModel,
    @InjectModel(ReadingAttempt.name) private readonly attempts: ReadingAttemptModel,
    @InjectModel(ReadingAIExplanation.name) private readonly explanations: Model<ReadingAIExplanationDocument>,
    private readonly outbox: OutboxService,
    private readonly profiles: UserPracticeProfileService,
    @Inject(forwardRef(() => MistakeService)) private readonly mistakes: MistakeService,
    @Optional() private readonly contexts?: ContextService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) {}
  private collection() { return this.attempts.db.collection<any>('reading_sessions'); }
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('Mã phiên không hợp lệ'); return new Types.ObjectId(id); }
  private response(row: any) { return { session_id: String(row._id), revision: row.revision, status: row.status, time_mode: 'UNTIMED', started_at: row.started_at, deadline_at: null, time_limit_seconds: null, server_now: new Date(), answers: row.answers, passage: learnerReadingPassage(row.snapshot, row.status === 'SUBMITTED'), result: row.result }; }

  async start(userId: string, dto: StartReadingSessionDto) {
    const collection = this.collection();
    this.indexes ??= Promise.all([collection.createIndex({ user_id: 1, session_key: 1 }, { unique: true }), collection.createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 })]);
    await this.indexes;
    const existing = await collection.findOne({ user_id: userId, session_key: dto.session_key });
    if (existing) { if (existing.passage_id !== dto.passage_id) throw new ConflictException('Mã mở phiên đã dùng'); return this.response(existing); }
    const passage = await this.passages.findOne({ _id: this.id(dto.passage_id), status: 'PUBLISHED' }).lean();
    if (!passage) throw new NotFoundException('Bài đọc không còn được xuất bản');
    const questions = await this.questions.find({ domain: 'READING', passage_id: dto.passage_id, status: 'PUBLISHED' }).sort({ question_number: 1 }).lean();
    if (!questions.length) throw new BadRequestException('Bài đọc chưa có câu hỏi');
    const started = new Date();
    const context = passage.context_id && this.contexts ? await this.contexts.getContextById(passage.context_id).catch(() => null) : null;
    const context_info = passage.context_id ? { id: passage.context_id, code: context?.code, name_en: context?.name_en, name_vi: context?.name_vi } : null;
    const row = { _id: new Types.ObjectId(), user_id: userId, passage_id: dto.passage_id, session_key: dto.session_key, snapshot: { ...passage, questions, context_info }, time_mode: 'UNTIMED', time_limit_seconds: null, started_at: started, deadline_at: null, expires_at: new Date(started.getTime() + 7 * 86400000), revision: 0, answers: {}, status: 'OPEN' };
    try { await this.dailyLimits.withAttempt(userId, 'READING', session => collection.insertOne(row, { session })); } catch (error) {
      if (error.code !== 11000) throw error;
      const saved = await collection.findOne({ user_id: userId, session_key: dto.session_key });
      if (!saved || saved.passage_id !== dto.passage_id) throw new ConflictException('Mã mở phiên đã dùng');
      return this.response(saved);
    }
    return this.response(row);
  }
  async get(userId: string, id: string) { const row = await this.collection().findOne({ _id: this.id(id), user_id: userId }); if (!row) throw new NotFoundException('Không tìm thấy phiên của bạn'); return this.response(row); }
  async active(userId: string) { const rows = await this.collection().find({ user_id: userId, status: 'OPEN', expires_at: { $gt: new Date() } }).sort({ started_at: -1 }).limit(30).toArray(); return rows.map(row => ({ session_id: String(row._id), passage_title: row.snapshot.title_vi || row.snapshot.title, time_mode: 'UNTIMED', started_at: row.started_at, deadline_at: null, reading_type: row.snapshot.reading_type })); }
  async draft(userId: string, id: string, dto: SaveReadingDraftDto) {
    const filter = { _id: this.id(id), user_id: userId };
    const row = await this.collection().findOne(filter); if (!row) throw new NotFoundException('Không tìm thấy phiên của bạn');
    const answers = readingAnswers(row.snapshot.questions, dto.answers);
    const result = await this.collection().updateOne({ ...filter, status: 'OPEN', revision: dto.expected_revision }, { $set: { answers, updated_at: new Date() }, $inc: { revision: 1 } });
    if (!result.modifiedCount) {
      const saved = await this.collection().findOne(filter);
      if (saved?.status === 'OPEN' && JSON.stringify(readingAnswers(saved.snapshot.questions, saved.answers)) === JSON.stringify(answers)) return { revision: saved.revision };
      throw new ConflictException('Bản nháp đã đổi hoặc phiên đã nộp. Hãy tải lại phiên.');
    }
    return { revision: dto.expected_revision + 1 };
  }

  @AiWorkflow('PRACTICE', 'READING', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submit(userId: string, dto: SubmitReadingAttemptDto) {
    if (!dto.session_id) throw new BadRequestException('Hãy mở phiên Reading trước khi nộp');
    if (!Array.isArray(dto.answers)) throw new BadRequestException('Danh sách đáp án không hợp lệ');
    const answerMap: Record<string, string> = Object.create(null);
    for (const answer of dto.answers) { if (!answer || typeof answer.question_id !== 'string' || Object.prototype.hasOwnProperty.call(answerMap, answer.question_id) || typeof answer.user_answer !== 'string') throw new BadRequestException('Đáp án bị trùng hoặc không hợp lệ'); answerMap[answer.question_id] = answer.user_answer; }
    const transaction = await this.attempts.db.startSession();
    let result: any, created = false, snapshot: any;
    try {
      await transaction.withTransaction(async () => {
        created = false;
        const filter = { _id: this.id(dto.session_id!), user_id: userId, passage_id: dto.passage_id };
        const row = await this.collection().findOne(filter, { session: transaction });
        if (!row) throw new NotFoundException('Không tìm thấy phiên của bạn');
        readingAnswers(row.snapshot.questions, answerMap);
        if (row.status === 'SUBMITTED') { result = row.result; return; }
        const now = new Date();
        if (dto.expected_revision !== undefined && dto.expected_revision !== row.revision) throw new ConflictException('Bản nháp đã thay đổi ở nơi khác. Hãy tải lại phiên.');
        const answers = answerMap;
        const elapsed = Math.max(0, Math.round((now.getTime() - new Date(row.started_at).getTime()) / 1000));
        const graded = gradeReading(row.snapshot, answers, elapsed);
        const [attempt] = await this.attempts.create([{ user_id: userId, passage_id: dto.passage_id, reading_session_id: dto.session_id, answers: graded.answers, skill_scores: graded.skill_scores, total_questions: graded.total_questions, correct_count: graded.correct_count, score_percent: graded.score_percent, time_spent_seconds: elapsed, started_at: row.started_at, completed_at: now, status: 'COMPLETED', passage_snapshot: row.snapshot, classification_snapshot: { context_id: row.snapshot.context_id, cefr_level: row.snapshot.cefr_level, passage_difficulty: row.snapshot.difficulty_level } }], { session: transaction });
        result = { ...graded, attempt_id: String(attempt._id), profile_updated: true, submitted_after_deadline: false };
        await this.passages.updateOne({ _id: row.snapshot._id }, { $inc: { total_attempts: 1 } }, { session: transaction });
        await this.profiles.updateReadingStats(userId, { questionsAttempted: graded.total_questions, questionsCorrect: graded.correct_count, scorePercent: graded.score_percent, cefrLevel: row.snapshot.cefr_level, passageType: row.snapshot.reading_type, skillScores: graded.skill_scores }, transaction);
        await this.outbox.createEvent('user_queue', 'READING_COMPLETED', { event_id: `reading:${dto.session_id}`, event: 'READING_COMPLETED', user_id: userId, attempt_id: String(attempt._id), passage_id: dto.passage_id, domain: 'READING', score_percent: graded.score_percent, duration_seconds: elapsed }, transaction);
        if (graded.wrong_count) {
          const [explanation] = await this.explanations.create([{ user_id: userId, attempt_id: String(attempt._id), passage_id: dto.passage_id, passage_title: row.snapshot.title, passage_title_vi: row.snapshot.title_vi, reading_type: row.snapshot.reading_type, status: 'PENDING', retry_count: 0 }], { session: transaction });
          await this.outbox.createEvent('ai_reading_explanation', 'PENDING', { explanation_id: String(explanation._id), user_id: userId, attempt_id: String(attempt._id) }, transaction);
        }
        await this.collection().updateOne({ ...filter, status: 'OPEN' }, { $set: { status: 'SUBMITTED', result, answers: Object.fromEntries(graded.answers.map(a => [a.question_id, a.user_answer])), submitted_at: now } }, { session: transaction });
        snapshot = row.snapshot; created = true;
      });
    } catch (error) { if (error.code === 20 || /Transaction numbers|replica set/i.test(error.message || '')) throw new ServiceUnavailableException('Reading cần MongoDB replica set để lưu kết quả an toàn'); throw error; }
    finally { await transaction.endSession(); }
    if (created && this.mistakes) {
      const passageText = String(
        snapshot.content ||
          snapshot.content_summary ||
          snapshot.passage_metadata?.scenario ||
          snapshot.passage_metadata?.text ||
          snapshot.passage_metadata?.content ||
          (Array.isArray(snapshot.passage_metadata?.documents)
            ? snapshot.passage_metadata.documents
                .map((doc: any) =>
                  typeof doc === 'string'
                    ? doc
                    : doc?.content || doc?.text || doc?.body || '',
                )
                .filter(Boolean)
                .join('\n\n')
            : '') ||
          '',
      )
        .trim()
        .slice(0, 1500);
      for (const answer of result.wrong_answers) {
        const question = snapshot.questions.find(q => String(q._id) === answer.question_id);
        try { await this.mistakes.createMistake({ user_id: userId, question_id: answer.question_id, source_type: MistakeSourceType.PRACTICE_SESSION, source_title: snapshot.title_vi || snapshot.title, question_text: question.question_text_en, question_text_vi: question.question_text_vi, options: question.question_data?.options || [], ...(passageText ? { question_data: { passage: passageText } } : {}), user_answer: answer.user_answer, correct_answer: answer.correct_answer, explanation: answer.explanation, explanation_vi: answer.explanation_vi, question_type: question.question_type, exercise_type: answer.exercise_type || question.exercise_type, classification_snapshot: { domain: 'READING', passage_id: String(snapshot._id), context_id: snapshot.context_id, cefr_level: snapshot.cefr_level } }); } catch (error) { this.logger.warn('Chưa đồng bộ được lỗi Reading vào sổ tay'); }
      }
    }
    return result;
  }
  async history(userId: string, passageId?: string, limit = 20, page = 1, options: ReadingHistoryQueryDto = {}) {
    const count = Math.min(50, Math.max(1, Math.floor(Number(limit) || 20)));
    const current = Math.max(1, Math.floor(Number(page) || 1));
    // Snapshot metadata remains stable even if the published passage is edited.
    // The lookup supplies metadata for older attempts without a snapshot.
    const pipeline: PipelineStage[] = [
      { $match: { user_id: userId, status: 'COMPLETED', isDeleted: { $ne: true }, ...(passageId ? { passage_id: this.id(passageId) } : {}) } },
      { $lookup: { from: this.passages.collection.name, localField: 'passage_id', foreignField: '_id', as: 'current_passage' } },
      { $set: { history_passage: { $ifNull: ['$passage_snapshot', { $arrayElemAt: ['$current_passage', 0] }] } } },
      { $set: { attempt_id: { $toString: '$_id' }, passage_title: '$history_passage.title', passage_title_vi: '$history_passage.title_vi', reading_type: '$history_passage.reading_type', cefr_level: { $ifNull: ['$classification_snapshot.cefr_level', '$history_passage.cefr_level'] }, difficulty_level: { $ifNull: ['$classification_snapshot.passage_difficulty', '$history_passage.difficulty_level'] } } },
      ...(options.reading_type ? [{ $match: { reading_type: options.reading_type } }] : []),
    ];
    const sort: Record<string, 1 | -1> = options.sort === 'highest' ? { score_percent: -1, completed_at: -1, _id: -1 } : options.sort === 'lowest' ? { score_percent: 1, completed_at: -1, _id: -1 } : { completed_at: -1, _id: -1 };
    const items: PipelineStage.FacetPipelineStage[] = [{ $sort: sort }, { $skip: (current - 1) * count }, { $limit: count }, { $project: { passage_snapshot: 0, current_passage: 0, history_passage: 0 } }];
    // Use the explicit owner/deletion filter above. The model's aggregate hook
    // rewrites every $match to isDeleted:false, excluding older valid records.
    if (options.paginated !== 'true') return this.attempts.collection.aggregate([...pipeline, ...items]).toArray();
    const [result] = await this.attempts.collection.aggregate([...pipeline, { $facet: { items, count: [{ $count: 'total' }] } }]).toArray();
    const total = result?.count[0]?.total || 0;
    return { items: result?.items || [], total, page: current, limit: count, total_pages: Math.ceil(total / count) };
  }
  async review(userId: string, id: string) {
    const attempt = await this.attempts.findOne({ _id: this.id(id), user_id: userId, status: 'COMPLETED' }).lean();
    if (!attempt) throw new NotFoundException('Không tìm thấy kết quả của bạn');
    let snapshot = attempt.passage_snapshot as any;
    if (!snapshot) { const passage = await this.passages.findById(attempt.passage_id).lean(); if (passage) snapshot = { ...passage, questions: await this.questions.find({ passage_id: String(attempt.passage_id), domain: 'READING' }).lean() }; }
    if (!snapshot) throw new NotFoundException('Không còn nội dung bài đọc này');
    const answers = Object.fromEntries(attempt.answers.map(a => [a.question_id, a.user_answer]));
    return { passage: learnerReadingPassage(snapshot, true), result: { ...gradeReading(snapshot, answers, attempt.time_spent_seconds), attempt_id: String(attempt._id), score_percent: attempt.score_percent, correct_count: attempt.correct_count, total_questions: attempt.total_questions } };
  }
}
