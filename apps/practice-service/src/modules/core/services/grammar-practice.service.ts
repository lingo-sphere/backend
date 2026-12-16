import { PracticeDailyLimitService } from './practice-daily-limit.service';
import { DiscoveryClientService } from '@libs/config/src';
import {
  parseCsvFilter,
  toMongoStringFilter,
} from '@libs/common/src/utils/multi-filter.util';
import { AiWorkflow, AiStage, currentAiTrace, noteAiTeacherPair, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { practiceRange } from '../utils/practice-period';
import {
  loadAttemptStatsByQuestionId,
  selectFairRandom,
} from '../utils/fair-random-selection';
import { grammarAnswer } from '@libs/common/src/utils/grammar-answer.util';
import {
  Injectable, Optional,
  NotFoundException,
  BadRequestException,
  Logger,
  Inject,
  forwardRef,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { randomUUID } from 'crypto';
import { InjectModel } from '@nestjs/mongoose';
import {
  PracticeItem,
  PracticeItemModel,
} from '../schemas/practice-item.schema';
import {
  PracticeSession,
  PracticeSessionModel,
} from '../schemas/practice-session.schema';
import {
  PracticeAttempt,
  PracticeAttemptModel,
} from '../schemas/practice-attempt.schema';
import {
  GrammarKnowledge,
  GrammarKnowledgeModel,
} from '../../taxonomy/schemas/grammar-knowledge.schema';
import {
  UserPracticeProfile,
  UserPracticeProfileModel,
} from '../schemas/user-practice-profile.schema';
import { UserPracticeProfileService } from './user-practice-profile.service';
import { UserWeaknessService } from './user-weakness.service';
import { MistakeService } from '../../mistakes/services/mistake.service';
import { SessionStatus } from '../../common/enums';
import {
  SaveGrammarDraftDto,
  CreateGrammarSessionDto,
  SubmitGrammarAnswerDto,
  SubmitGrammarSessionDto,
  GrammarTopicItemDto,
  GrammarLevelSummaryDto,
  GrammarSessionResultDto,
} from '../dto/grammar-practice.dto';

import { OutboxService } from '@libs/common/src';
import type { SpeakingGrammarSource } from '@libs/common/src/utils/speaking-grammar.util';
import { ContextService } from '../../taxonomy/services/context.service';

const CEFR_LEVEL_METADATA: Record<
  string,
  { display_name: string; meaning: string }
> = {
  A1: { display_name: 'Beginner', meaning: 'Ngữ pháp nền tảng' },
  A2: { display_name: 'Elementary', meaning: 'Ngữ pháp giao tiếp cơ bản' },
  B1: { display_name: 'Intermediate', meaning: 'Ngữ pháp giao tiếp độc lập' },
  B2: {
    display_name: 'Upper-Intermediate',
    meaning: 'Cấu trúc phức tạp, diễn đạt chính xác',
  },
  C1: {
    display_name: 'Advanced',
    meaning: 'Cấu trúc nâng cao, sắc thái và văn viết',
  },
};

export function countGrammarAnsweredQuestions(row: {
  answers?: Record<string, unknown> | null;
  grammar_checked?: Record<string, unknown> | null;
  total_questions?: number;
}): number {
  const answeredKeys = new Set<string>();
  for (const [key, value] of Object.entries(row.answers || {})) {
    if (typeof value === 'string' ? value.trim().length > 0 : value !== null && value !== undefined) {
      answeredKeys.add(key);
    }
  }
  for (const key of Object.keys(row.grammar_checked || {})) {
    answeredKeys.add(key);
  }
  const total = Number(row.total_questions || 0);
  return total > 0 ? Math.min(total, answeredKeys.size) : answeredKeys.size;
}

@Injectable()
export class GrammarPracticeService {
  private sessionIndex?: Promise<string>;
  private readonly logger = new Logger(GrammarPracticeService.name);

  constructor(
    private readonly dailyLimits: PracticeDailyLimitService,
    @InjectModel(PracticeItem.name)
    private readonly practiceItemModel: PracticeItemModel,
    @InjectModel(PracticeSession.name)
    private readonly sessionModel: PracticeSessionModel,
    @InjectModel(PracticeAttempt.name)
    private readonly attemptModel: PracticeAttemptModel,
    @InjectModel(GrammarKnowledge.name)
    private readonly grammarModel: GrammarKnowledgeModel,
    @InjectModel(UserPracticeProfile.name)
    private readonly profileModel: UserPracticeProfileModel,
    private readonly profileService: UserPracticeProfileService,
    private readonly weaknessService: UserWeaknessService,
    @Inject(forwardRef(() => MistakeService))
    private readonly mistakeService: MistakeService,
    private readonly outboxService: OutboxService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
    @Optional() private readonly contextService?: ContextService,
  ) {}

  private async activeTopicIds(transaction?: ClientSession): Promise<string[]> {
    const rows = await this.grammarModel
      .find({})
      .session(transaction || null)
      .lean()
      .exec();
    return rows
      .filter((row) => {
        const seen = new Set<string>();
        let current: any = row;
        while (current) {
          const id = String(current._id);
          if (seen.has(id) || current.status !== 'ACTIVE') return false;
          seen.add(id);
          const parent = current.parent_id
            ? rows.find(
                (item) => String(item._id) === String(current.parent_id),
              )
            : current.parent_code
            ? rows.find((item) => item.code === current.parent_code)
            : null;
          if ((current.parent_id || current.parent_code) && !parent)
            return false;
          current = parent;
        }
        return true;
      })
      .map((row) => String(row._id));
  }
  private authenticated(userId?: string): asserts userId is string {
    if (!userId) throw new UnauthorizedException('Hãy đăng nhập để luyện tập');
  }
  private id(value: string) {
    if (!/^[a-f\d]{24}$/i.test(value))
      throw new BadRequestException('Mã phiên không hợp lệ');
    return new Types.ObjectId(value);
  }
  private async owned(userId: string, id: string, transaction?: ClientSession) {
    this.authenticated(userId);
    const row = await this.sessionModel
      .findOne({ _id: this.id(id), user_id: userId, domain: 'GRAMMAR' })
      .session(transaction || null)
      .lean();
    if (!row)
      throw new NotFoundException('Không tìm thấy phiên Grammar của bạn');
    return row;
  }
  private async snapshot(row: any, transaction?: ClientSession) {
    if (row.grammar_snapshot) return row.grammar_snapshot;
    const questions = await this.practiceItemModel.collection
      .find(
        {
          _id: { $in: row.question_ids.map((id) => this.id(id)) },
          domain: { $in: ['GRAMMAR', 'VOCABULARY'] },
        },
        { session: transaction },
      )
      .toArray();
    if (questions.length !== row.total_questions)
      throw new ConflictException(
        'Phiên cũ thiếu nội dung gốc. Hãy mở phiên mới.',
      );
    const topic = row.grammar_knowledge_id
      ? await this.grammarModel
          .findById(row.grammar_knowledge_id)
          .session(transaction || null)
          .lean()
      : null;
    return {
      topic_name_en: topic?.name_en || 'Grammar Practice',
      topic_name_vi: topic?.name_vi || topic?.name_en || 'Luyện ngữ pháp',
      questions: row.question_ids.map((id) =>
        questions.find((q) => String(q._id) === id),
      ),
    };
  }
  private viewQuestion(item: any, index: number) {
    return {
      question_index: index,
      question_id: String(item._id),
      question_type: item.question_type,
      exercise_type: item.exercise_type,
      question_text_en: item.question_text_en,
      question_text_vi: item.question_text_vi,
      instruction_en: item.instruction_en,
      instruction_vi: item.instruction_vi,
      media_id: item.media_id,
      options: (item.question_data?.options || []).map((o) => ({
        key: o.key,
        text: o.text,
      })),
      ordering_items: item.question_data?.ordering_items || [],
      target_vocabularies: item.target_vocabularies || [],
    };
  }
  private async response(row: any) {
    const snapshot = await this.snapshot(row);
    let result = row.grammar_result || null;
    if (!result && row.status === SessionStatus.COMPLETED) {
      const attempts = await this.attemptModel
        .find({ session_id: row._id, user_id: row.user_id, domain: 'GRAMMAR' })
        .sort({ created_at: -1, _id: -1 })
        .lean();
      const details = snapshot.questions.flatMap((q, i) => {
        const stored = attempts.find(
          (a) => String(a.question_id) === String(q._id),
        );
        return stored
          ? [
              {
                question_index: i,
                question_id: String(q._id),
                question_text_en: q.question_text_en,
                user_answer: stored.user_answer,
                correct_answer: stored.correct_answer,
                is_correct: stored.is_correct,
                explanation: q.question_data?.explanation,
                explanation_vi: q.question_data?.explanation_vi,
                target_vocabularies: q.target_vocabularies || [],
              },
            ]
          : [];
      });
      const skipped = details.filter((d) => !d.user_answer).length;
      result = {
        session_id: String(row._id),
        total_questions: row.total_questions,
        correct_count: row.correct_answers || 0,
        skipped_count: skipped,
        incorrect_count: Math.max(
          0,
          row.total_questions - (row.correct_answers || 0) - skipped,
        ),
        accuracy_rate: row.score_percent || 0,
        total_time_seconds: row.time_spent_seconds || 0,
        details,
      };
    }
    return {
      session_id: String(row._id),
      grammar_knowledge_id: row.grammar_knowledge_id,
      speaking_grammar_source: row.speaking_grammar_source || null,
      topic_name_en: snapshot.topic_name_en,
      topic_name_vi: snapshot.topic_name_vi,
      cefr_level: row.cefr_level,
      total_questions: row.total_questions,
      status: row.status,
      revision: row.grammar_revision || 0,
      answers: row.answers || {},
      checked: row.grammar_checked || {},
      current_index: row.grammar_current_index || 0,
      time_spent_seconds: row.time_spent_seconds || 0,
      questions: snapshot.questions.map((q, index) =>
        this.viewQuestion(q, index),
      ),
      result,
    };
  }
  private revision(row: any) {
    return row.grammar_revision === undefined
      ? {
          $or: [
            { grammar_revision: { $exists: false } },
            { grammar_revision: 0 },
          ],
        }
      : { grammar_revision: row.grammar_revision };
  }
  private answerMap(
    snapshot: any,
    input: Record<string, string>,
    checked: Record<string, any> = {},
  ) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new BadRequestException('Danh sách đáp án không hợp lệ');
    for (const [key, value] of Object.entries(input)) {
      if (
        !/^(0|[1-9]\d*)$/.test(key) ||
        Number(key) >= snapshot.questions.length ||
        typeof value !== 'string' ||
        value.length > 10000
      )
        throw new BadRequestException('Đáp án hoặc chỉ số không hợp lệ');
      const q = snapshot.questions[Number(key)];
      if (
        value &&
        q.question_type === 'MULTIPLE_CHOICE' &&
        !q.question_data?.options?.some((o) => o.key === value)
      )
        throw new BadRequestException('Lựa chọn không thuộc câu hỏi');
      if (checked[key] && value !== checked[key].user_answer)
        throw new ConflictException('Câu đã kiểm tra không thể đổi đáp án');
    }
    return Object.fromEntries(
      snapshot.questions.map((_q, i) => [String(i), input[String(i)] || '']),
    );
  }
  async getGrammarLevels(
    userId?: string,
    transaction?: ClientSession,
  ): Promise<GrammarLevelSummaryDto[]> {
    const activeIds = await this.activeTopicIds(transaction);
    const queries: any[] = [
      this.grammarModel
        .find({ _id: { $in: activeIds } })
        .session(transaction || null)
        .lean(),
      this.practiceItemModel
        .aggregate([
          {
            $match: {
              domain: { $in: ['GRAMMAR', 'VOCABULARY'] },
              status: 'PUBLISHED',
              isDeleted: { $ne: true },
              question_type: {
                $in: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'],
              },
              grammar_knowledge_id: { $in: activeIds },
            },
          },
          { $group: { _id: '$grammar_knowledge_id', total: { $sum: 1 } } },
        ])
        .session(transaction || null),
      userId
        ? this.profileModel
            .findOne({ user_id: userId })
            .session(transaction || null)
            .lean()
        : null,
    ];
    const [topics, counts, profile] = transaction
      ? [await queries[0], await queries[1], await queries[2]]
      : await Promise.all(queries);
    const countMap = new Map<string, number>(
      counts.map((c) => [String(c._id), Number(c.total)]),
    );
    const stats = profile?.skills?.grammar;
    let unlocked = true;
    return Object.entries(CEFR_LEVEL_METADATA).map(([level, meta]) => {
      const available = topics.filter(
        (t) =>
          t.cefr_level === level && (countMap.get(String(t._id)) || 0) >= 6,
      );
      const completed = available.filter(
        (t) => (stats?.by_topic?.[String(t._id)]?.total || 0) >= 6,
      ).length;
      const levelStats = stats?.by_level?.[level];
      const accuracy = levelStats?.total
        ? Math.round((levelStats.correct / levelStats.total) * 100)
        : 0;
      const completion = available.length
        ? Math.round((completed / available.length) * 100)
        : 0;
      unlocked = unlocked || Boolean(stats?.unlocked_levels?.includes(level));
      const row = {
        level,
        ...meta,
        is_unlocked: unlocked,
        total_topics: available.length,
        completed_topics: completed,
        accuracy_rate: accuracy,
        total_attempts: levelStats?.total || 0,
        total_correct: levelStats?.correct || 0,
        completion_rate: completion,
      };
      if (available.length)
        unlocked =
          unlocked &&
          completed / available.length >= 0.8 &&
          Boolean(
            levelStats?.total && levelStats.correct / levelStats.total >= 0.8,
          );
      return row;
    });
  }
  private async resolveContextFilterIds(contextId?: string): Promise<Array<string | Types.ObjectId>> {
    const requestedContexts = parseCsvFilter(contextId);
    if (!requestedContexts.length) return [];
    const descendantGroups = await Promise.all(
      requestedContexts.map(async (id) => {
        if (!this.contextService) return [id];
        try {
          return await this.contextService.getContextDescendantIds(id);
        } catch {
          return [id];
        }
      }),
    );
    const uniqueIds = Array.from(new Set(descendantGroups.flat()));
    return uniqueIds.flatMap((id) =>
      Types.ObjectId.isValid(id) ? [id, new Types.ObjectId(id)] : [id],
    );
  }

  async getGrammarTopics(
    level?: string,
    userId?: string,
    contextId?: string,
  ): Promise<GrammarTopicItemDto[]> {
    if (level && !CEFR_LEVEL_METADATA[level.toUpperCase()])
      throw new BadRequestException('Cấp độ không hợp lệ');
    const contextFilterIds = await this.resolveContextFilterIds(contextId);
    const [topics, profile, levels] = await Promise.all([
      this.grammarModel
        .find({
          status: 'ACTIVE',
          _id: { $in: await this.activeTopicIds() },
          ...(level ? { cefr_level: level.toUpperCase() } : {}),
        })
        .sort({ level: 1, code: 1 })
        .lean(),
      userId ? this.profileModel.findOne({ user_id: userId }).lean() : null,
      this.getGrammarLevels(userId),
    ]);
    const rows = await Promise.all(
      topics.map(async (t) => {
        const id = String(t._id),
          stat = profile?.skills?.grammar?.by_topic?.[id];
        const baseItemFilter: Record<string, unknown> = {
          domain: { $in: ['GRAMMAR', 'VOCABULARY'] },
          grammar_knowledge_id: id,
          status: 'PUBLISHED',
          question_type: {
            $in: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'],
          },
        };
        const [totalQuestions, contextMatchCount] = await Promise.all([
          this.practiceItemModel.countDocuments(baseItemFilter),
          contextFilterIds.length
            ? this.practiceItemModel.countDocuments({
                ...baseItemFilter,
                context_id: { $in: contextFilterIds },
              })
            : Promise.resolve(-1),
        ]);
        return {
          _id: id,
          code: t.code,
          name_en: t.name_en,
          name_vi: t.name_vi,
          category: t.category,
          cefr_level: t.cefr_level || 'A1',
          structure_pattern: t.structure_pattern,
          description_vi: t.description_vi,
          total_questions: totalQuestions,
          context_question_count: contextMatchCount >= 0 ? contextMatchCount : undefined,
          user_attempts: stat?.total || 0,
          user_accuracy: stat?.total
            ? Math.round((stat.correct / stat.total) * 100)
            : 0,
          is_completed: (stat?.total || 0) >= 6,
          is_unlocked: Boolean(
            levels.find((l) => l.level === (t.cefr_level || 'A1'))?.is_unlocked,
          ),
        };
      }),
    );
    if (contextFilterIds.length) {
      return rows.filter((row) => (row.context_question_count || 0) > 0);
    }
    return rows;
  }
  async createSession(
    userId: string | undefined,
    dto: CreateGrammarSessionDto,
    source?: SpeakingGrammarSource,
  ) {
    this.authenticated(userId);
    this.sessionIndex ??= this.sessionModel.collection.createIndex(
      { user_id: 1, grammar_session_key: 1 },
      {
        unique: true,
        partialFilterExpression: {
          domain: 'GRAMMAR',
          grammar_session_key: { $type: 'string' },
        },
      },
    );
    await this.sessionIndex;
    if (dto.session_key && !/^[a-zA-Z0-9_-]{8,100}$/.test(dto.session_key))
      throw new BadRequestException('Khóa phiên không hợp lệ');
    const sessionKey = dto.session_key || randomUUID();
    const existing = await this.sessionModel
      .findOne({
        user_id: userId,
        domain: 'GRAMMAR',
        grammar_session_key: sessionKey,
      })
      .lean();
    if (existing) {
      if (source && ((existing.speaking_grammar_source?.source_kind || 'SPEAKING') !== (source.source_kind || 'SPEAKING') || existing.speaking_grammar_source?.attempt_id !== source.attempt_id || existing.speaking_grammar_source?.issue_id !== source.issue_id))
        throw new ConflictException('Khóa phiên đã dùng cho nguồn khác');
      if (
        dto.grammar_knowledge_id &&
        existing.grammar_knowledge_id !== dto.grammar_knowledge_id
      )
        throw new ConflictException('Khóa mở phiên đã dùng');
      return this.response(existing);
    }
    const count = dto.question_count ?? 10;
    if (!Number.isInteger(count) || count < 4 || count > 30)
      throw new BadRequestException('Số câu phải từ 4 đến 30');
    const activeIds = await this.activeTopicIds();
    const topic = dto.grammar_knowledge_id
      ? await this.grammarModel
          .findById(this.id(dto.grammar_knowledge_id))
          .lean()
      : null;
    if (
      dto.grammar_knowledge_id &&
      (!topic || !activeIds.includes(String(topic._id)))
    )
      throw new BadRequestException(
        'Chủ điểm không tồn tại hoặc không hoạt động',
      );
    const level = (topic?.cefr_level || dto.cefr_level || 'A1').toUpperCase();
    if (!CEFR_LEVEL_METADATA[level])
      throw new BadRequestException('Cấp độ không hợp lệ');
    if (
      !(await this.getGrammarLevels(userId)).find((l) => l.level === level)
        ?.is_unlocked
    )
      throw new ForbiddenException('Cấp độ này chưa được mở khóa');
    const candidates = await this.practiceItemModel
      .find({
        domain: { $in: ['GRAMMAR', 'VOCABULARY'] },
        grammar_knowledge_id: dto.grammar_knowledge_id || { $in: activeIds },
        ...(topic ? {} : { cefr_level: level }),
        status: 'PUBLISHED',
        question_type: { $in: ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'] },
      })
      .lean();
    if (candidates.length < 6)
      throw new BadRequestException(
        'Chủ điểm cần ít nhất 6 câu hỏi đã xuất bản',
      );
    if (source && candidates.length < 10) throw new BadRequestException('Bài luyện từ Speaking cần đủ 10 câu đã xuất bản');
    const contextFilterIds = await this.resolveContextFilterIds(dto.context_id);
    const contextIdSet = new Set(contextFilterIds.map((id) => String(id)));
    const attemptStats = await loadAttemptStatsByQuestionId(
      this.attemptModel,
      userId,
      candidates.map((c: any) => c._id),
      'GRAMMAR',
    );
    let selected: any[];
    if (contextIdSet.size > 0) {
      const matchedContextCandidates = candidates.filter((c: any) =>
        Boolean(c.context_id) && contextIdSet.has(String(c.context_id)),
      );
      const otherCandidates = candidates.filter(
        (c: any) => !c.context_id || !contextIdSet.has(String(c.context_id)),
      );
      const prioritized = selectFairRandom(
        matchedContextCandidates as any[],
        count,
        (c: any) => String(c._id),
        attemptStats,
      );
      selected =
        prioritized.length < count
          ? [
              ...prioritized,
              ...selectFairRandom(
                otherCandidates as any[],
                count - prioritized.length,
                (c: any) => String(c._id),
                attemptStats,
              ),
            ]
          : prioritized;
    } else {
      selected = selectFairRandom(
        candidates as any[],
        count,
        (c: any) => String(c._id),
        attemptStats,
      );
    }
    const snapshot = {
      topic_name_en: topic?.name_en || `${level} Grammar Practice`,
      topic_name_vi:
        topic?.name_vi || topic?.name_en || `Luyện ngữ pháp ${level}`,
      questions: selected,
    };
    try {
      const row = await this.dailyLimits.create(userId, 'GRAMMAR', this.sessionModel, {
        user_id: userId,
        domain: 'GRAMMAR',
        practice_mode: 'CONTEXT',
        grammar_session_key: sessionKey,
        grammar_snapshot: snapshot,
        speaking_grammar_source: source || null,
        grammar_knowledge_id: dto.grammar_knowledge_id,
        cefr_level: level,
        question_ids: selected.map((q) => String(q._id)),
        total_questions: selected.length,
        status: SessionStatus.IN_PROGRESS,
        started_at: new Date(),
      });
      return this.response(row.toObject());
    } catch (error: unknown) {
      if (
        typeof error !== 'object' ||
        error === null ||
        !('code' in error) ||
        error.code !== 11000
      )
        throw error;
      const row = await this.sessionModel
        .findOne({
          user_id: userId,
          domain: 'GRAMMAR',
          grammar_session_key: sessionKey,
        })
        .lean();
      if (row?.grammar_knowledge_id !== dto.grammar_knowledge_id)
        throw new ConflictException('Khóa mở phiên đã dùng');
      if (source && ((row?.speaking_grammar_source?.source_kind || 'SPEAKING') !== (source.source_kind || 'SPEAKING') || row?.speaking_grammar_source?.attempt_id !== source.attempt_id || row?.speaking_grammar_source?.issue_id !== source.issue_id))
        throw new ConflictException('Khóa phiên đã dùng cho nguồn khác');
      return this.response(row);
    }
  }
  async getSession(userId: string, id: string) {
    return this.response(await this.owned(userId, id));
  }
  async saveDraft(userId: string, id: string, dto: SaveGrammarDraftDto) {
    const row = await this.owned(userId, id),
      snapshot = await this.snapshot(row);
    if (row.status !== SessionStatus.IN_PROGRESS)
      throw new ConflictException('Phiên đã hoàn tất');
    if (
      !Number.isInteger(dto.expected_revision) ||
      !Number.isInteger(dto.current_index) ||
      dto.current_index < 0 ||
      dto.current_index >= row.total_questions ||
      !Number.isInteger(dto.time_spent_seconds) ||
      dto.time_spent_seconds < 0 ||
      dto.time_spent_seconds > 604800
    )
      throw new BadRequestException('Bản nháp không hợp lệ');
    const answers = this.answerMap(
      snapshot,
      { ...row.answers, ...dto.answers },
      row.grammar_checked,
    );
    const seconds = Math.max(
      row.time_spent_seconds || 0,
      Math.min(
        dto.time_spent_seconds,
        Math.max(
          0,
          Math.floor((Date.now() - new Date(row.started_at).getTime()) / 1000),
        ),
      ),
    );
    if ((row.grammar_revision || 0) !== dto.expected_revision) {
      if (
        JSON.stringify(answers) ===
          JSON.stringify(this.answerMap(snapshot, row.answers || {})) &&
        row.grammar_current_index === dto.current_index
      )
        return { revision: row.grammar_revision };
      throw new ConflictException('Bản nháp đã thay đổi. Hãy tải lại phiên.');
    }
    const saved = await this.sessionModel.updateOne(
      {
        _id: row._id,
        status: SessionStatus.IN_PROGRESS,
        ...this.revision(row),
      },
      {
        $set: {
          answers,
          grammar_snapshot: snapshot,
          grammar_current_index: dto.current_index,
          time_spent_seconds: seconds,
        },
        $inc: { grammar_revision: 1 },
      },
    );
    if (!saved.modifiedCount)
      throw new ConflictException('Phiên đã thay đổi. Hãy tải lại.');
    return { revision: dto.expected_revision + 1 };
  }
  async submitAnswer(userId: string | undefined, dto: SubmitGrammarAnswerDto) {
    this.authenticated(userId);
    const row = await this.owned(userId, dto.session_id);
    if (row.status !== SessionStatus.IN_PROGRESS)
      throw new ConflictException('Phiên đã hoàn tất');
    if (
      !Number.isInteger(dto.question_index) ||
      dto.question_index < 0 ||
      dto.question_index >= row.total_questions ||
      typeof dto.answer !== 'string' ||
      !dto.answer.trim()
    )
      throw new BadRequestException('Câu trả lời không hợp lệ');
    const snapshot = await this.snapshot(row),
      key = String(dto.question_index),
      answer = dto.answer.trim();
    this.answerMap(
      snapshot,
      { ...row.answers, [key]: answer },
      row.grammar_checked,
    );
    if (row.grammar_checked?.[key])
      return {
        ...row.grammar_checked[key],
        revision: row.grammar_revision || 0,
      };
    const q = snapshot.questions[dto.question_index];
    const feedback = {
      success: true,
      is_correct: this.checkIsCorrect(q, answer),
      user_answer: answer,
      correct_answer: this.extractCorrectAnswer(q),
      explanation: q.question_data?.explanation,
      explanation_vi:
        q.question_data?.explanation_vi || q.question_data?.explanation,
    };
    const saved = await this.sessionModel.updateOne(
      {
        _id: row._id,
        status: SessionStatus.IN_PROGRESS,
        ...this.revision(row),
      },
      {
        $set: {
          [`answers.${key}`]: answer,
          [`grammar_checked.${key}`]: feedback,
          grammar_snapshot: snapshot,
        },
        $inc: { grammar_revision: 1 },
      },
    );
    if (!saved.modifiedCount)
      throw new ConflictException(
        'Phiên đã thay đổi. Hãy tải lại trước khi kiểm tra.',
      );
    return { ...feedback, revision: (row.grammar_revision || 0) + 1 };
  }
  @AiWorkflow('PRACTICE', 'GRAMMAR', 'RULE_GRADING', a => ({ user_id: a[0], source_id: a[1]?.session_id }))
  async submitSession(
    userId: string | undefined,
    dto: SubmitGrammarSessionDto,
  ): Promise<GrammarSessionResultDto> {
    this.authenticated(userId);
    const transaction = await this.sessionModel.db.startSession();
    let result: any;
    try {
      await transaction.withTransaction(async () => {
        const row = await this.owned(userId, dto.session_id, transaction);
        if (row.status === SessionStatus.COMPLETED) {
          if (!row.grammar_result)
            throw new ConflictException(
              'Phiên cũ đã hoàn tất. Không thể nộp lại.',
            );
          result = row.grammar_result;
          return;
        }
        if (row.status !== SessionStatus.IN_PROGRESS)
          throw new ConflictException('Phiên không thể nộp');
        const snapshot = await this.snapshot(row, transaction);
        const answers = this.answerMap(
          snapshot,
          { ...row.answers, ...(dto.answers || {}) },
          row.grammar_checked,
        );
        if (
          dto.skipped_indices?.some(
            (i) => !Number.isInteger(i) || i < 0 || i >= row.total_questions,
          )
        )
          throw new BadRequestException('Chỉ số bỏ qua không hợp lệ');
        const duration = dto.total_time_seconds ?? row.time_spent_seconds ?? 0;
        if (!Number.isInteger(duration) || duration < 0 || duration > 604800)
          throw new BadRequestException('Thời gian không hợp lệ');
        const seconds = Math.min(
          Math.max(duration, row.time_spent_seconds || 0),
          Math.max(
            0,
            Math.floor(
              (Date.now() - new Date(row.started_at).getTime()) / 1000,
            ),
          ),
          604800,
        );
        const details = snapshot.questions.map((q, i) => ({
          question_index: i,
          question_id: String(q._id),
          question_text_en: q.question_text_en,
          user_answer: answers[String(i)],
          correct_answer: this.extractCorrectAnswer(q),
          is_correct: Boolean(
            answers[String(i)] && this.checkIsCorrect(q, answers[String(i)]),
          ),
          explanation: q.question_data?.explanation,
          explanation_vi:
            q.question_data?.explanation_vi || q.question_data?.explanation,
          target_vocabularies: q.target_vocabularies || [],
        }));
        const correct = details.filter((d) => d.is_correct).length,
          skipped = details.filter((d) => !d.user_answer).length;
        for (const [i, detail] of details.entries()) {
          const q = snapshot.questions[i],
            classification = {
              domain: 'GRAMMAR',
              question_type: q.question_type,
              exercise_type: q.exercise_type,
              cefr_level: q.cefr_level || row.cefr_level,
              grammar_knowledge_id:
                q.grammar_knowledge_id || row.grammar_knowledge_id,
              context_id: q.context_id,
            };
          const [attempt] = await this.attemptModel.create(
            [
              {
                user_id: userId,
                session_id: dto.session_id,
                question_id: detail.question_id,
                domain: 'GRAMMAR',
                user_answer: detail.user_answer,
                correct_answer: detail.correct_answer,
                is_correct: detail.is_correct,
                was_skipped: !detail.user_answer,
                question_index: i,
                time_spent_seconds:
                  Math.floor(seconds / row.total_questions) +
                  (i < seconds % row.total_questions ? 1 : 0),
                classification_snapshot: classification,
              },
            ],
            { session: transaction },
          );
          await this.profileService.updateGrammarAttempt(
            userId,
            attempt as any,
            transaction,
          );
          if (classification.grammar_knowledge_id)
            await this.weaknessService.track(
              {
                userId,
                weaknessType: 'grammar',
                domain: 'grammar',
                targetId: classification.grammar_knowledge_id,
                topicName: snapshot.topic_name_vi,
                isCorrect: detail.is_correct,
                cefrLevel: classification.cefr_level,
              },
              transaction,
            );
          if (
            classification.context_id &&
            classification.context_id !== 'general'
          )
            await this.weaknessService.track(
              {
                userId,
                weaknessType: 'context',
                domain: 'grammar',
                targetId: classification.context_id,
                isCorrect: detail.is_correct,
                cefrLevel: classification.cefr_level,
              },
              transaction,
            );
          if (!detail.is_correct)
            await this.mistakeService.createMistake(
              {
                user_id: userId,
                question_id: detail.question_id,
                source_type: 'PRACTICE_SESSION',
                source_id: dto.session_id,
                source_title: snapshot.topic_name_vi,
                question_text: q.question_text_en,
                question_text_vi: q.question_text_vi,
                options: q.question_data?.options || [],
                question_type: q.question_type,
                ordering_items: q.question_data?.ordering_items || [],
                question_data: q.question_data,
                user_answer: detail.user_answer || '(Bỏ qua)',
                correct_answer: detail.correct_answer,
                explanation: detail.explanation,
                explanation_vi: detail.explanation_vi,
                classification_snapshot: classification,
                topic_name_vi: snapshot.topic_name_vi,
              },
              transaction,
            );
        }
        const opened = (await this.getGrammarLevels(userId, transaction))
          .filter(
            (level) =>
              level.is_unlocked &&
              (level.total_topics > 0 || level.level === 'A1'),
          )
          .map((level) => level.level);
        await this.profileModel.updateOne(
          { user_id: userId },
          {
            $addToSet: { 'skills.grammar.unlocked_levels': { $each: opened } },
          },
          { session: transaction },
        );
        result = JSON.parse(
          JSON.stringify({
            session_id: dto.session_id,
            total_questions: row.total_questions,
            correct_count: correct,
            incorrect_count: row.total_questions - correct - skipped,
            skipped_count: skipped,
            accuracy_rate: Math.round((correct / row.total_questions) * 100),
            total_time_seconds: seconds,
            details,
          }),
        );
        await this.outboxService.createEvent(
          'user_queue',
          'GRAMMAR_COMPLETED',
          {
            event_id: `grammar:${dto.session_id}`,
            event: 'GRAMMAR_COMPLETED',
            user_id: userId,
            session_id: dto.session_id,
            domain: 'GRAMMAR',
            duration_seconds: seconds,
            accuracy_percent: result.accuracy_rate,
            correct_count: correct,
            total_questions: row.total_questions,
          },
          transaction,
        );
        const saved = await this.sessionModel.updateOne(
          { _id: row._id, status: SessionStatus.IN_PROGRESS },
          {
            $set: {
              answers,
              grammar_snapshot: snapshot,
              grammar_result: result,
              answered_questions: row.total_questions - skipped,
              correct_answers: correct,
              score_percent: result.accuracy_rate,
              time_spent_seconds: seconds,
              status: SessionStatus.COMPLETED,
              completed_at: new Date(),
            },
            $inc: { grammar_revision: 1 },
          },
          { session: transaction },
        );
        if (!saved.modifiedCount)
          throw new ConflictException('Phiên đã thay đổi');
      });
    } catch (error: unknown) {
      if (
        (typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 20) ||
        (error instanceof Error &&
          /Transaction numbers|replica set/i.test(error.message))
      )
        throw new ServiceUnavailableException(
          'Grammar cần MongoDB replica set để lưu kết quả an toàn',
        );
      throw error;
    } finally {
      await transaction.endSession();
    }
    return result;
  }
  async getGrammarSessions(userId?: string, limit = 10, page = 1, status?: string, level?: string, period?: string) {
    this.authenticated(userId);
    const count = Math.min(50, Math.max(1, Math.floor(Number(limit) || 10))),
      current = Math.max(1, Math.floor(Number(page) || 1));
    const statuses = parseCsvFilter(status);
    if (statuses.some((s) => !['IN_PROGRESS', 'COMPLETED', 'ABANDONED'].includes(s)))
      throw new BadRequestException('Trạng thái phiên không hợp lệ');
    const levels = parseCsvFilter(level);
    if (levels.some((l) => !['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(l)))
      throw new BadRequestException('Cấp độ ngữ pháp không hợp lệ');
    const statusFilter = toMongoStringFilter(statuses);
    const levelFilter = toMongoStringFilter(levels);
    const filter = {
      user_id: userId, domain: 'GRAMMAR', isDeleted: { $ne: true },
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(levelFilter ? { cefr_level: levelFilter } : {}),
      ...(period ? { completed_at: { $gte: practiceRange(period).gte, $lte: practiceRange(period).lte }, status: 'COMPLETED' } : {}),
    };
    const sortByCompleted = statuses.length === 1 && statuses[0] === 'COMPLETED';
    const [total, rows] = await Promise.all([
      this.sessionModel.countDocuments(filter),
      this.sessionModel
        .find(filter)
        .sort(sortByCompleted ? { completed_at: -1, _id: -1 } : { updated_at: -1, _id: -1 })
        .skip((current - 1) * count)
        .limit(count)
        .lean(),
    ]);
    return {
      total,
      page: current,
      limit: count,
      items: rows.map((row) => ({
        session_id: String(row._id),
        grammar_knowledge_id: row.grammar_knowledge_id,
        topic_name_vi: row.grammar_snapshot?.topic_name_vi || 'Luyện ngữ pháp',
        topic_name_en: row.grammar_snapshot?.topic_name_en || 'Grammar practice',
        cefr_level: row.cefr_level,
        total_questions: row.total_questions,
        answered_questions: countGrammarAnsweredQuestions(row),
        score_percent: row.score_percent,
        correct_count: row.correct_answers || 0,
        total_time_seconds: row.time_spent_seconds || 0,
        status: row.status,
        completed_at: row.completed_at,
        started_at: row.started_at,
      })),
    };
  }

  private checkIsCorrect(practiceItem: any, userAnswer: string): boolean {
    if (!userAnswer) return false;
    const qData = practiceItem.question_data || {};
    const normUserAns = grammarAnswer(userAnswer);

    // Multiple Choice
    if (practiceItem.question_type === 'MULTIPLE_CHOICE') {
      const options = qData.options || [];
      // answerMap validates choice keys. Comparing the key to answer text would
      // incorrectly accept option A whenever the correct English word is "a".
      return options.find((o: any) => o.key === userAnswer)?.is_correct === true;
    }

    // Fill in the Blank
    if (
      practiceItem.question_type === 'FILL_BLANK' ||
      practiceItem.question_type === 'SHORT_ANSWER'
    ) {
      const correct = grammarAnswer(qData.correct_answer);
      if (normUserAns === correct) return true;

      const alts = (qData.alternative_answers || []).map((a: string) =>
        grammarAnswer(a),
      );
      return alts.includes(normUserAns);
    }

    // Ordering / Sentence Reordering
    if (practiceItem.question_type === 'ORDERING') {
      const correct = grammarAnswer(qData.correct_answer);
      if (normUserAns === correct) return true;
    }

    return false;
  }

  /**
   * Helper trích xuất text đáp án đúng hiển thị cho user
   */
  private extractCorrectAnswer(practiceItem: any): string {
    const qData = practiceItem.question_data || {};
    if (practiceItem.question_type === 'MULTIPLE_CHOICE') {
      const options = qData.options || [];
      const correctOpt = options.find((o: any) => o.is_correct);
      return correctOpt ? `${correctOpt.key}. ${correctOpt.text}` : '';
    }
    return qData.correct_answer || (qData.alternative_answers || [])[0] || '';
  }
}
