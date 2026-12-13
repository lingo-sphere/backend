import { validateWritingTask } from '@libs/common/src/utils/writing-grading.util';
import {
  parseCsvFilter,
  toMongoStringFilter,
} from '@libs/common/src/utils/multi-filter.util';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import { Model, Types } from 'mongoose';
import { calculateSrsReview } from '@libs/common/src/utils/srs-scheduling.util';
import {
  WritingLearningTarget,
  WRITING_GRAMMAR_RULES,
} from '@libs/common/src/utils/writing-learning.util';
import { SpacedRepetitionSchedule } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { WritingExercise } from '../schemas/writing-exercise.schema';
import { WritingSubmission } from '../schemas/writing-submission.schema';
import {
  WritingLearningEvidence,
  WritingReviewSession,
} from '../schemas/writing-learning.schema';
import { GrammarKnowledge } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { ContextService } from '../../taxonomy/services/context.service';

type Row = Record<string, any>;
export type WritingSrsSourceType = 'PRACTICE' | 'EXAM' | 'COURSE';
export interface ExternalWritingSrsEntry {
  submission_id: string;
  exercise_id: string;
  exercise_title: string;
  exercise_type: string;
  grading_standard?: string;
  cefr_level?: string;
  context_id?: string | null;
  observed_at?: string;
  ai_evaluation: Record<string, any>;
  source_meta?: Record<string, any>;
}
export interface ExternalWritingSrsIngestPayload {
  event_id: string;
  user_id: string;
  source_type: 'EXAM' | 'COURSE';
  entries: ExternalWritingSrsEntry[];
}
const DAY = 86400000;
const OBJECT_ID_RE = /^[a-f\d]{24}$/i;
const communication = {
  task_achievement: [
    'Hoàn thành mục đích giao tiếp',
    'Completing the communication task',
  ],
  coherence: ['Tổ chức và liên kết ý', 'Organizing and connecting ideas'],
  register: ['Văn phong phù hợp ngữ cảnh', 'Appropriate tone and register'],
};
@Injectable()
export class WritingSrsService {
  private readonly logger = new Logger(WritingSrsService.name);
  constructor(
    @InjectModel(SpacedRepetitionSchedule.name)
    private readonly schedules: Model<any>,
    @InjectModel(WritingLearningEvidence.name)
    private readonly evidence: Model<any>,
    @InjectModel(WritingReviewSession.name)
    private readonly sessions: Model<any>,
    @InjectModel(WritingSubmission.name)
    private readonly submissions: Model<any>,
    @InjectModel(WritingExercise.name) private readonly exercises: Model<any>,
    private readonly contexts: ContextService,
    @InjectModel(GrammarKnowledge.name) private readonly grammar: Model<any>,
  ) {}
  private id(id: string) {
    if (!/^[a-f\d]{24}$/i.test(id || ''))
      throw new BadRequestException('ID ôn Writing không hợp lệ');
    return new Types.ObjectId(id);
  }
  private base(user: string) {
    return {
      user_id: user,
      content_type: 'WRITING',
      writing: { $exists: true },
      isDeleted: false,
    };
  }
  private usable(exercise: Row) {
    if (!exercise) return false;
    try { validateWritingTask({ exercise_type: exercise.exercise_type, grading_standard: exercise.grading_standard || 'PRACTICAL', task_prompt: exercise.prompt_text || exercise.title, student_submission: 'Review availability check', rubric: exercise.rubric || {}, image_description: exercise.image_description || '', source_text: exercise.source_text || '', keywords: exercise.keywords || [], task_requirements: exercise.task_requirements || [], min_words: exercise.min_words || 0, max_words: exercise.max_words || 0 }); return true; }
    catch { return false; }
  }
  private fingerprint(text: string) {
    return createHash('sha256')
      .update(text.trim().toLowerCase().replace(/\s+/g, ' '))
      .digest('hex')
      .slice(0, 24)
      .toUpperCase();
  }
  private descriptor(item: Row): WritingLearningTarget {
    return {
      key: item.content_id,
      kind: item.writing.kind,
      label: item.writing.label,
      label_en: item.writing.label_en,
      guidance: String(item.writing.explanation || '').slice(0, 1000),
      example: String(item.writing.corrected || '').slice(0, 1000),
    };
  }
  async learningTargets(
    user: string,
    exercise: Row,
    reviewId?: string,
  ): Promise<WritingLearningTarget[]> {
    if (reviewId) {
      const session = (await this.sessions
        .findOne({
          _id: this.id(reviewId),
          user_id: user,
          exercise_id: String(exercise._id),
          expires_at: { $gt: new Date() },
        })
        .lean()) as Row;
      if (!session)
        throw new NotFoundException('Lượt ôn không tồn tại hoặc đã hết hạn');
      if (session.exercise_revision !== (exercise.revision || 0)) throw new ConflictException('Đề bài đã thay đổi. Nội dung được giữ lại; hãy bắt đầu lượt ôn mới.');
      if (session.submission_id)
        throw new ConflictException(
          'Lượt ôn này đã nộp; hãy mở kết quả đã lưu',
        );
      const items = await this.schedules
        .find({
          ...this.base(user),
          _id: { $in: session.target_ids.map((id) => this.id(id)) },
          status: 'PENDING',
        })
        .lean();
      if (items.length !== session.target_ids.length)
        throw new ConflictException(
          'Mục tiêu ôn đã thay đổi. Hãy bắt đầu lượt mới.',
        );
      return items.map((item) => this.descriptor(item));
    }
    const items = await this.schedules
      .find({
        ...this.base(user),
        status: 'PENDING',
        $or: [
          { 'writing.kind': { $ne: 'COMMUNICATION' } },
          {
            'writing.exercise_type': exercise.exercise_type,
            context_id: exercise.context_id || null,
          },
        ],
      })
      .sort({ due_at: 1, priority: -1 })
      .limit(3)
      .lean();
    return items.map((item) => this.descriptor(item));
  }
  private observations(submission: Row) {
    const result = submission.ai_evaluation || {},
      entries = new Map<string, Row>();
    if (result.task_assessment?.outcome === 'OFF_TOPIC' || result.task_assessment?.outcome === 'UNGRADABLE') {
      const key = `COMMUNICATION:TASK_ACHIEVEMENT:${submission.exercise_type}:${submission.context_id || 'GENERAL'}`.toUpperCase();
      entries.set(key, { key, kind: 'COMMUNICATION', label: communication.task_achievement[0], label_en: communication.task_achievement[1],
        outcome: 'ERROR', criterion: 'task_achievement', evidence: [], explanation: result.task_assessment.reason });
    }
    for (const error of (result.grammar_errors || [])
      .filter((error) =>
        ['GRAMMAR', 'VOCABULARY', 'SPELLING'].includes(error.category),
      )
      .slice(0, 3)) {
      if (entries.size >= 3) break;
      const rule = error.category === 'GRAMMAR' && error.rule_code && WRITING_GRAMMAR_RULES[error.rule_code];
      const phrase = error.target_phrase?.trim();
      const kind = error.category === 'GRAMMAR' ? 'GRAMMAR' : 'VOCABULARY';
      const key = rule
        ? `GRAMMAR:${error.rule_code}`
        : `${kind}:${this.fingerprint(
            phrase || `${error.original}=>${error.corrected}`,
          )}`;
      const labels = rule || [
        phrase || error.corrected,
        phrase || error.corrected,
      ];
      entries.set(key, {
        key,
        kind,
        label: labels[0].slice(0, 300),
        label_en: labels[1].slice(0, 300),
        outcome: 'ERROR',
        evidence: [error.original],
        corrected: error.corrected,
        explanation: error.explanation,
        rule_code: error.rule_code || null,
        phrase: phrase || null,
      });
    }
    // Context-specific communication targets are never inferred as global grammar weaknesses.
    for (const [criterion, labels] of Object.entries(communication)) {
      if (entries.size >= 3) break;
      const score = result.criteria_scores?.[criterion];
      if (typeof score === 'number' && score < 60) {
        const key = `COMMUNICATION:${criterion.toUpperCase()}:${
          submission.exercise_type
        }:${submission.context_id || 'GENERAL'}`.toUpperCase();
        const feedback = result.criteria_feedback?.[criterion];
        entries.set(key, {
          key,
          kind: 'COMMUNICATION',
          label: labels[0],
          label_en: labels[1],
          outcome: 'ERROR',
          evidence: feedback?.evidence || [],
          explanation: feedback?.comment || result.score_reason,
          criterion,
        });
      }
    }
    for (const observation of result.learning_observations || []) {
      // A correction for the same concept overrides a contradictory model success.
      if (!(observation.outcome === 'APPLIED' && result.task_assessment && ['OFF_TOPIC', 'UNGRADABLE'].includes(result.task_assessment.outcome) && observation.key.startsWith('COMMUNICATION:TASK_ACHIEVEMENT:')) && !entries.has(observation.key))
        entries.set(observation.key, observation);
    }
    return [...entries.values()];
  }
  /** Atomic evidence + schedules + completion marker. Requires the replica set already used by practice aggregate writes. */
  async record(submissionId: string, user: string) {
    const initial = (await this.submissions
      .findOne({
        _id: this.id(submissionId),
        user_id: user,
        status: 'COMPLETED',
        isDeleted: { $ne: true },
        grading_version: { $in: ['writing-v2', 'writing-v3', 'writing-v4'] },
      })
      .lean()) as Row;
    if (!initial || initial.writing_srs_version === 1) return;
    const context = initial.context_id
      ? await this.contexts.getContextById(initial.context_id).catch(() => null)
      : null;
    const observations = this.observations(initial);
    const grammarRows = await this.grammar
      .find({
        code: { $in: observations.map((row) => row.rule_code).filter(Boolean) },
        status: 'ACTIVE',
        isDeleted: { $ne: true },
      })
      .select('_id code')
      .lean();
    const grammarIds = new Map(
      grammarRows.map((row) => [row.code, String(row._id)]),
    );
    await this.submissions.db.transaction(async (session) => {
      const current = (await this.submissions
        .findOne({ _id: initial._id, user_id: user })
        .session(session)
        .lean()) as Row;
      if (!current || current.writing_srs_version === 1) return;
      const now = new Date(current.created_at),
        clock = new Date();
      const review = current.review_session_id
        ? ((await this.sessions
            .findOne({ _id: this.id(current.review_session_id), user_id: user })
            .session(session)
            .lean()) as Row)
        : null;
      if (
        current.review_session_id &&
        (!review ||
          (review.submission_id && review.submission_id !== submissionId))
      )
        throw new ConflictException('Lượt ôn không hợp lệ');
      const applied: Row[] = [];
      for (const observation of observations) {
        if (observation.outcome === 'NOT_OBSERVED') {
          applied.push({
            ...observation,
            credited: false,
            reason: 'NOT_OBSERVED',
          });
          continue;
        }
        let item = (await this.schedules
          .findOne({ ...this.base(user), content_id: observation.key })
          .session(session)
          .lean()) as Row;
        if (
          !item &&
          (observation.outcome !== 'ERROR' ||
            !observation.kind ||
            !observation.label)
        )
          continue;
        const isError = observation.outcome === 'ERROR';
        if (!item)
          item = {
            user_id: user,
            content_type: 'WRITING',
            content_id: observation.key,
            context_id: current.context_id,
            grammar_knowledge_id: grammarIds.get(observation.rule_code),
            isDeleted: false,
            status: 'PENDING',
            due_at: new Date(now.getTime() + DAY),
            due_type: 'LEARNING',
            interval_days: 1,
            repetitions: 0,
            ease_factor: 2.5,
            lapses: 0,
            total_reviews: 0,
            correct_reviews: 0,
            estimated_minutes: 5,
            priority: 50,
            writing: {
              kind: observation.kind,
              label: observation.label,
              label_en: observation.label_en,
              rule_code: observation.rule_code,
              phrase: observation.phrase,
              criterion: observation.criterion,
              exercise_type: current.exercise_type,
              cefr_level: current.writing_source?.cefr_level,
              grading_standard: current.grading_standard,
              error_count: 0,
              applied_count: 0,
              assisted_count: 0,
              independent_successes: 0,
              independent_exercise_ids: [],
              context_stats: [],
              state: 'MONITORING',
            },
          };
        const data = { ...item.writing },
          previousErrorAt = data.last_error_at;
        // Late reconciliation must not overwrite a newer target state.
        if (data.last_observed_at && new Date(data.last_observed_at) > now) {
          if (isError) data.error_count++;
          else data.applied_count++;
          const ctxKey = current.context_id || 'GENERAL';
          const stats = [...(data.context_stats || [])];
          let ctx = stats.find((row) => row.context_id === ctxKey);
          if (!ctx) {
            ctx = {
              context_id: ctxKey,
              name: context?.name_vi || context?.name_en || '',
              name_en: context?.name_en || '',
              errors: 0,
              applications: 0,
              independent_successes: 0,
            };
            stats.push(ctx);
          }
          if (isError) ctx.errors++;
          else ctx.applications++;
          data.context_stats = stats;
          await this.schedules.updateOne(
            { _id: item._id },
            { $set: { writing: data } },
            { session },
          );
          applied.push({
            ...observation,
            credited: false,
            reason: 'OLDER_EVIDENCE',
          });
          continue;
        }
        const sinceError = previousErrorAt
          ? now.getTime() - new Date(previousErrorAt).getTime()
          : 0;
        const sinceCredit = data.last_independent_at
          ? now.getTime() - new Date(data.last_independent_at).getTime()
          : Infinity;
        const specific =
          data.kind === 'COMMUNICATION' ||
          (data.kind === 'GRAMMAR' && Boolean(data.rule_code)) ||
          (data.kind === 'VOCABULARY' && Boolean(data.phrase));
        const independent =
          specific &&
          !isError &&
          !review?.assisted &&
          review?.mode !== 'REWRITE' &&
          String(current.exercise_id) !== data.last_error_exercise_id &&
          sinceError >= DAY &&
          sinceCredit >= DAY &&
          !(data.independent_exercise_ids || []).includes(
            String(current.exercise_id),
          );
        let transition: Row = {};
        if (isError) {
          data.error_count++;
          data.independent_successes = 0;
          data.independent_exercise_ids = [];
          data.state = data.error_count >= 2 ? 'NEEDS_PRACTICE' : 'MONITORING';
          data.last_error_submission_id = submissionId;
          data.last_error_exercise_title = current.writing_source?.title || '';
          data.last_error_at = now;
          data.last_error_exercise_id = String(current.exercise_id);
          data.last_error_source_type = 'PRACTICE';
          data.last_error_source_meta = null;
          data.last_independent_at = null;
          data.original = observation.evidence?.[0] || '';
          data.corrected = observation.corrected || data.corrected || '';
          data.explanation = observation.explanation;
          transition = calculateSrsReview(
            item as Parameters<typeof calculateSrsReview>[0],
            2,
            now,
          ); // Never based on essay total/native TOEIC score.
        } else {
          data.applied_count++;
          if (independent && item.status === 'PENDING') {
            data.independent_successes++;
            data.independent_exercise_ids = [
              ...(data.independent_exercise_ids || []),
              String(current.exercise_id),
            ].slice(-20);
            data.last_independent_at = now;
            data.state =
              data.independent_successes >= 2 ? 'STABLE' : 'IMPROVING';
            transition = calculateSrsReview(
              item as Parameters<typeof calculateSrsReview>[0],
              data.independent_successes >= 3 ? 5 : 4,
              now,
            );
          } else {
            data.assisted_count += review?.assisted ? 1 : 0;
          }
        }
        data.last_observed_at = now;
        data.last_submission_id = submissionId;
        data.last_exercise_id = String(current.exercise_id);
        data.last_exercise_title = current.writing_source?.title || '';
        data.last_source_type = 'PRACTICE';
        data.last_source_meta = null;
        const ctxKey = current.context_id || 'GENERAL',
          ctxs = [...(data.context_stats || [])];
        let ctx = ctxs.find((row) => row.context_id === ctxKey);
        if (!ctx) {
          ctx = {
            context_id: ctxKey,
            name:
              context?.name_vi ||
              context?.name_en ||
              current.writing_source?.context_name ||
              '',
            name_en: context?.name_en || '',
            errors: 0,
            applications: 0,
            independent_successes: 0,
          };
          ctxs.push(ctx);
        }
        if (isError) ctx.errors++;
        else ctx.applications++;
        if (independent && item.status === 'PENDING')
          ctx.independent_successes++;
        data.context_stats = ctxs;
        const { _id, __v, created_at, updated_at, ...fields } = item;
        const stored = {
          ...fields,
          ...transition,
          status: item.status,
          writing: data,
          priority: Math.min(
            100,
            40 + data.error_count * 5 - data.independent_successes * 10,
          ),
          updated_at: clock,
        };
        await this.schedules.updateOne(
          { ...this.base(user), content_id: observation.key },
          { $set: stored },
          { upsert: true, session },
        );
        applied.push({
          ...observation,
          credited: Boolean(independent && item.status === 'PENDING'),
          reason: isError
            ? 'ERROR'
            : independent
            ? 'INDEPENDENT_TRANSFER'
            : review?.assisted
            ? 'ASSISTED'
            : review?.mode === 'REWRITE'
            ? 'REWRITE'
            : !specific
            ? 'NEEDS_CLASSIFICATION'
            : 'NEEDS_DELAY_OR_NEW_EXERCISE',
        });
      }
      await this.evidence.create(
        [
          {
            user_id: user,
            submission_id: submissionId,
            exercise_id: String(current.exercise_id),
            context_id: current.context_id,
            review_session_id: current.review_session_id,
            source_type: 'PRACTICE',
            observed_at: now,
            observations: applied,
          },
        ],
        { session },
      );
      if (review)
        await this.sessions.updateOne(
          { _id: review._id, user_id: user },
          { $set: { submission_id: submissionId } },
          { session },
        );
      await this.submissions.updateOne(
        { _id: current._id },
        {
          $set: {
            writing_srs_version: 1,
            writing_srs_summary: applied.map((row) => ({
              key: row.key,
              outcome: row.outcome,
              credited: row.credited,
              reason: row.reason,
            })),
          },
        },
        { session },
      );
    });
  }
  async recordSafely(id: string, user: string) {
    try {
      await this.record(id, user);
      return true;
    } catch (error) {
      this.logger.warn(
        `Writing learning evidence remains pending; sync can retry safely (${
          error?.name || 'Error'
        }, code ${error?.code || 'n/a'})`,
      );
      return false;
    }
  }
  /** Idempotent server-to-server ingestion for Exam Writing and Course Test Writing. */
  async ingestExternal(payload: ExternalWritingSrsIngestPayload) {
    if (
      !payload ||
      !/^(?:exam|course)-writing-srs:[a-f\d]{24}$/i.test(payload.event_id || '') ||
      !payload.user_id ||
      !['EXAM', 'COURSE'].includes(payload.source_type) ||
      !Array.isArray(payload.entries)
    ) {
      throw new BadRequestException('Dữ liệu đồng bộ Writing SRS không hợp lệ');
    }
    const receipts = this.submissions.db.collection<any>(
      'writing_srs_external_receipts',
    );
    const validEntries = payload.entries.filter(
      (entry) =>
        entry &&
        typeof entry.submission_id === 'string' &&
        entry.submission_id.trim().length > 0 &&
        typeof entry.exercise_id === 'string' &&
        entry.exercise_id.trim().length > 0 &&
        entry.ai_evaluation &&
        typeof entry.ai_evaluation === 'object',
    );
    const preparedEntries = await Promise.all(
      validEntries.map(async (entry) => {
        const synthetic: Row = {
          exercise_type: entry.exercise_type || 'EXPRESS_OPINION',
          context_id: entry.context_id || null,
          grading_standard: entry.grading_standard || 'PRACTICAL',
          ai_evaluation: entry.ai_evaluation,
        };
        const observations = this.observations(synthetic);
        const context =
          entry.context_id && OBJECT_ID_RE.test(String(entry.context_id))
            ? await this.contexts
                .getContextById(String(entry.context_id))
                .catch(() => null)
            : null;
        return { entry, observations, context };
      }),
    );
    const allRuleCodes = Array.from(
      new Set(
        preparedEntries.flatMap((row) =>
          row.observations.map((ob) => ob.rule_code).filter(Boolean),
        ),
      ),
    );
    const grammarRows = allRuleCodes.length
      ? await this.grammar
          .find({
            code: { $in: allRuleCodes },
            status: 'ACTIVE',
            isDeleted: { $ne: true },
          })
          .select('_id code')
          .lean()
      : [];
    const grammarIds = new Map(
      grammarRows.map((row) => [row.code, String(row._id)]),
    );

    let recordedTargets = 0;
    try {
      await this.submissions.db.transaction(async (session) => {
        if (await receipts.findOne({ _id: payload.event_id }, { session })) {
          return;
        }
        await receipts.insertOne(
          {
            _id: payload.event_id,
            user_id: payload.user_id,
            source_type: payload.source_type,
            created_at: new Date(),
          },
          { session },
        );
        const clock = new Date();
        for (const { entry, observations, context } of preparedEntries) {
          if (!observations.length) continue;
          const parsedDate = entry.observed_at ? new Date(entry.observed_at) : clock;
          const now = Number.isFinite(parsedDate.getTime()) ? parsedDate : clock;
          const existingEvidence = await this.evidence
            .findOne({ submission_id: entry.submission_id })
            .session(session)
            .lean();
          if (existingEvidence) continue;

          const applied: Row[] = [];
          for (const observation of observations) {
            if (observation.outcome !== 'ERROR') continue;
            if (!observation.kind || !observation.label) continue;

            let item = (await this.schedules
              .findOne({ ...this.base(payload.user_id), content_id: observation.key })
              .session(session)
              .lean()) as Row;
            if (!item) {
              item = {
                user_id: payload.user_id,
                content_type: 'WRITING',
                content_id: observation.key,
                context_id:
                  entry.context_id && OBJECT_ID_RE.test(String(entry.context_id))
                    ? String(entry.context_id)
                    : null,
                grammar_knowledge_id: grammarIds.get(observation.rule_code),
                isDeleted: false,
                status: 'PENDING',
                due_at: new Date(now.getTime() + DAY),
                due_type: 'LEARNING',
                interval_days: 1,
                repetitions: 0,
                ease_factor: 2.5,
                lapses: 0,
                total_reviews: 0,
                correct_reviews: 0,
                estimated_minutes: 5,
                priority: 50,
                writing: {
                  kind: observation.kind,
                  label: observation.label,
                  label_en: observation.label_en,
                  rule_code: observation.rule_code,
                  phrase: observation.phrase,
                  criterion: observation.criterion,
                  exercise_type: entry.exercise_type || 'EXPRESS_OPINION',
                  cefr_level: entry.cefr_level || 'B1',
                  grading_standard: entry.grading_standard || 'PRACTICAL',
                  error_count: 0,
                  applied_count: 0,
                  assisted_count: 0,
                  independent_successes: 0,
                  independent_exercise_ids: [],
                  context_stats: [],
                  state: 'MONITORING',
                },
              };
            }

            const data = { ...item.writing };
            const ctxKey =
              entry.context_id && OBJECT_ID_RE.test(String(entry.context_id))
                ? String(entry.context_id)
                : 'GENERAL';
            const ctxs = [...(data.context_stats || [])];
            let ctx = ctxs.find((row) => row.context_id === ctxKey);
            if (!ctx) {
              ctx = {
                context_id: ctxKey,
                name: context?.name_vi || context?.name_en || '',
                name_en: context?.name_en || '',
                errors: 0,
                applications: 0,
                independent_successes: 0,
              };
              ctxs.push(ctx);
            }
            ctx.errors++;
            data.context_stats = ctxs;

            if (data.last_observed_at && new Date(data.last_observed_at) > now) {
              data.error_count++;
              await this.schedules.updateOne(
                { _id: item._id },
                { $set: { writing: data } },
                { session },
              );
              applied.push({
                ...observation,
                credited: false,
                reason: 'OLDER_EVIDENCE',
              });
              continue;
            }

            data.error_count++;
            data.independent_successes = 0;
            data.independent_exercise_ids = [];
            data.state = data.error_count >= 2 ? 'NEEDS_PRACTICE' : 'MONITORING';
            data.last_error_submission_id = entry.submission_id;
            data.last_error_exercise_title = entry.exercise_title || '';
            data.last_error_at = now;
            data.last_error_exercise_id = entry.exercise_id;
            data.last_error_source_type = payload.source_type;
            data.last_error_source_meta = entry.source_meta || null;
            data.last_independent_at = null;
            data.original = observation.evidence?.[0] || '';
            data.corrected = observation.corrected || data.corrected || '';
            data.explanation = observation.explanation;
            data.last_observed_at = now;
            data.last_submission_id = entry.submission_id;
            data.last_exercise_id = entry.exercise_id;
            data.last_exercise_title = entry.exercise_title || '';
            data.last_source_type = payload.source_type;
            data.last_source_meta = entry.source_meta || null;

            const transition = calculateSrsReview(
              item as Parameters<typeof calculateSrsReview>[0],
              2,
              now,
            );
            const { _id, __v, created_at, updated_at, ...fields } = item;
            const stored = {
              ...fields,
              ...transition,
              status: item.status,
              writing: data,
              priority: Math.min(
                100,
                40 + data.error_count * 5 - data.independent_successes * 10,
              ),
              updated_at: clock,
            };
            await this.schedules.updateOne(
              { ...this.base(payload.user_id), content_id: observation.key },
              { $set: stored },
              { upsert: true, session },
            );
            applied.push({
              ...observation,
              credited: false,
              reason: 'ERROR',
            });
            recordedTargets++;
          }

          if (applied.length > 0) {
            await this.evidence.create(
              [
                {
                  user_id: payload.user_id,
                  submission_id: entry.submission_id,
                  exercise_id: entry.exercise_id,
                  context_id:
                    entry.context_id && OBJECT_ID_RE.test(String(entry.context_id))
                      ? String(entry.context_id)
                      : undefined,
                  source_type: payload.source_type,
                  source_meta: entry.source_meta || undefined,
                  observed_at: now,
                  observations: applied,
                },
              ],
              { session },
            );
          }
        }
      });
    } catch (error) {
      if (
        error?.code !== 11000 ||
        !(await receipts.findOne({ _id: payload.event_id }))
      ) {
        throw error;
      }
    }
    return {
      accepted: true,
      event_id: payload.event_id,
      recorded: recordedTargets,
    };
  }

  async sync(user: string) {
    const pending = await this.submissions
      .find({
        user_id: user,
        status: 'COMPLETED',
        grading_version: { $in: ['writing-v2', 'writing-v3', 'writing-v4'] },
        writing_srs_version: { $ne: 1 },
        isDeleted: { $ne: true },
      })
      .sort({ created_at: 1 })
      .limit(20)
      .select('_id')
      .lean();
    let processed = 0;
    for (const row of pending)
      if (await this.recordSafely(String(row._id), user)) processed++;
    const remaining = await this.submissions.countDocuments({
      user_id: user,
      status: 'COMPLETED',
      grading_version: { $in: ['writing-v2', 'writing-v3', 'writing-v4'] },
      writing_srs_version: { $ne: 1 },
      isDeleted: { $ne: true },
    });
    return { processed, remaining, retry_needed: remaining > 0 };
  }
  async list(user: string, query: Row = {}) {
    const page = Math.max(1, Math.min(100000, Number(query.page) || 1));
    const parsedLimit = query.limit === undefined ? 12 : Number(query.limit);
    const limit = Math.max(1, Math.min(50, parsedLimit));
    const rawStatus = query.status === undefined ? 'DUE' : String(query.status);
    const statuses = parseCsvFilter(rawStatus);
    const kinds = parseCsvFilter(query.kind);
    const contextIdsInput = parseCsvFilter(query.context_id);
    if (
      !Number.isInteger(page) ||
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      query.search?.length > 120 ||
      statuses.some((s) => !['DUE', 'PAUSED', 'STABLE'].includes(s)) ||
      kinds.some((k) => !['GRAMMAR', 'VOCABULARY', 'COMMUNICATION'].includes(k))
    )
      throw new BadRequestException('Bộ lọc ôn Writing không hợp lệ');
    const base = this.base(user),
      filter: Row = { ...base };
    const andClauses: Row[] = [];
    if (statuses.length > 0 && rawStatus.toUpperCase() !== 'ALL') {
      const now = new Date();
      const statusClauses: Row[] = [];
      if (statuses.includes('DUE')) {
        statusClauses.push({ status: 'PENDING', due_at: { $lte: now } });
      }
      if (statuses.includes('PAUSED')) {
        statusClauses.push({ status: 'PAUSED' });
      }
      if (statuses.includes('STABLE')) {
        statusClauses.push({ 'writing.state': 'STABLE' });
      }
      if (statusClauses.length === 1) {
        Object.assign(filter, statusClauses[0]);
      } else if (statusClauses.length > 1) {
        andClauses.push({ $or: statusClauses });
      }
    }
    const kindFilter = toMongoStringFilter(kinds);
    if (kindFilter) filter['writing.kind'] = kindFilter;
    if (contextIdsInput.length > 0) {
      contextIdsInput.forEach((cid) => this.id(cid));
      const descendantGroups = await Promise.all(
        contextIdsInput.map((cid) => this.contexts.getContextDescendantIds(cid)),
      );
      filter['writing.context_stats.context_id'] = {
        $in: Array.from(new Set(descendantGroups.flat())),
      };
    }
    if (query.search?.trim()) {
      const pattern = query.search
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andClauses.push({
        $or: [
          'writing.label',
          'writing.label_en',
          'writing.original',
          'writing.corrected',
        ].map((key) => ({ [key]: { $regex: pattern, $options: 'i' } })),
      });
    }
    if (andClauses.length > 0) {
      filter.$and = andClauses;
    }
    const [items, total, summaryRows, contextRows, pending] = await Promise.all(
      [
        this.schedules
          .find(filter)
          .sort({ priority: -1, due_at: 1, _id: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        this.schedules.countDocuments(filter),
        this.schedules.aggregate([
          { $match: base },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              due: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$status', 'PENDING'] },
                        { $lte: ['$due_at', new Date()] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              stable: {
                $sum: { $cond: [{ $eq: ['$writing.state', 'STABLE'] }, 1, 0] },
              },
              paused: {
                $sum: { $cond: [{ $eq: ['$status', 'PAUSED'] }, 1, 0] },
              },
            },
          },
        ]),
        this.schedules.aggregate([
          { $match: base },
          { $unwind: '$writing.context_stats' },
          {
            $group: {
              _id: '$writing.context_stats.context_id',
              name: { $first: '$writing.context_stats.name' },
              name_en: { $first: '$writing.context_stats.name_en' },
              errors: { $sum: '$writing.context_stats.errors' },
              applications: { $sum: '$writing.context_stats.applications' },
              independent_successes: {
                $sum: '$writing.context_stats.independent_successes',
              },
            },
          },
          { $sort: { errors: -1, _id: 1 } },
        ]),
        this.submissions.countDocuments({
          user_id: user,
          status: 'COMPLETED',
          grading_version: { $in: ['writing-v2', 'writing-v3', 'writing-v4'] },
          writing_srs_version: { $ne: 1 },
          isDeleted: { $ne: true },
        }),
      ],
    );
    return {
      items,
      total,
      page,
      limit,
      summary: summaryRows[0] || { total: 0, due: 0, stable: 0, paused: 0 },
      contexts: contextRows,
      pending_submissions: pending,
    };
  }
  async detail(user: string, id: string) {
    const item = (await this.schedules
      .findOne({ ...this.base(user), _id: this.id(id) })
      .lean()) as Row;
    if (!item) throw new NotFoundException('Không tìm thấy mục ôn Writing');
    const history = await this.evidence
      .find({ user_id: user, 'observations.key': item.content_id })
      .sort({ observed_at: -1 })
      .limit(10)
      .lean();
    const data = item.writing;
    const contexts = (data.context_stats || [])
      .map((row) => row.context_id)
      .filter((id) => /^[a-f\d]{24}$/i.test(id));
    const clauses: Row[] = [];
    if (contexts.length) clauses.push({ context_id: { $in: contexts } });
    if (data.phrase)
      clauses.push({
        keywords: {
          $regex: `^${data.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
          $options: 'i',
        },
      });
    if (item.grammar_knowledge_id)
      clauses.push({ grammar_knowledge_id: item.grammar_knowledge_id });
    if (data.rule_code)
      clauses.push({ target_grammar_structures: { $in: [data.rule_code] } });
    const hasValidPracticeExerciseId = OBJECT_ID_RE.test(
      String(data.last_error_exercise_id || ''),
    );
    const isPracticeSource =
      (data.last_error_source_type || 'PRACTICE') === 'PRACTICE' &&
      hasValidPracticeExerciseId;
    const excludeExerciseFilter = hasValidPracticeExerciseId
      ? { _id: { $ne: new Types.ObjectId(data.last_error_exercise_id) } }
      : {};
    const candidates = clauses.length
      ? await this.exercises
          .find({
            status: 'PUBLISHED',
            isDeleted: { $ne: true },
            ...(data.cefr_level ? { cefr_level: data.cefr_level } : {}),
            exercise_type: {
              $in: [
                'DESCRIBE_PICTURE',
                'WRITE_EMAIL',
                'EXPRESS_OPINION',
                'SENTENCE_COMPLETION',
              ],
            },
            ...excludeExerciseFilter,
            $or: clauses,
          })
          .sort({ created_at: -1 })
          .limit(12)
          .lean()
      : [];
    let usable = candidates.filter(
      (row) =>
        this.usable(row) &&
        (data.kind !== 'COMMUNICATION' ||
          (row.exercise_type === data.exercise_type &&
            (row.grading_standard || 'PRACTICAL') === data.grading_standard)),
    );
    // For external sources (Exam / Course) or items without context/taxonomy links,
    // suggest matching published Practice writing exercises so learners can complete TRANSFER review.
    if (usable.length === 0) {
      const fallbackCandidates = await this.exercises
        .find({
          status: 'PUBLISHED',
          isDeleted: { $ne: true },
          ...(data.kind === 'COMMUNICATION' && data.exercise_type
            ? { exercise_type: data.exercise_type }
            : {
                exercise_type: {
                  $in: [
                    'DESCRIBE_PICTURE',
                    'WRITE_EMAIL',
                    'EXPRESS_OPINION',
                    'SENTENCE_COMPLETION',
                  ],
                },
              }),
          ...excludeExerciseFilter,
        })
        .sort({ created_at: -1 })
        .limit(8)
        .lean();
      usable = fallbackCandidates
        .filter(
          (row) =>
            this.usable(row) &&
            (data.kind !== 'COMMUNICATION' ||
              (row.grading_standard || 'PRACTICAL') ===
                (data.grading_standard || 'PRACTICAL')),
        )
        .slice(0, 6);
    }
    const source = isPracticeSource
      ? ((await this.exercises
          .findOne({
            _id: this.id(data.last_error_exercise_id),
            status: 'PUBLISHED',
            isDeleted: { $ne: true },
          })
          .lean()) as Row)
      : null;
    return {
      item,
      history: history.map((row) => ({
        submission_id: row.submission_id,
        exercise_id: row.exercise_id,
        source_type: row.source_type || 'PRACTICE',
        source_meta: row.source_meta || null,
        created_at: row.observed_at || row.created_at,
        observations: row.observations.filter(
          (ob) => ob.key === item.content_id,
        ),
      })),
      candidates: usable.map((row) => ({
        id: String(row._id),
        title: row.title,
        title_vi: row.title_vi,
        exercise_type: row.exercise_type,
        cefr_level: row.cefr_level,
        context_id: row.context_id,
        match: contexts.includes(row.context_id) ? 'CONTEXT' : 'TARGET',
      })),
      can_rewrite: isPracticeSource && this.usable(source),
    };
  }
  async start(user: string, id: string, input: Row) {
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      !['REWRITE', 'TRANSFER'].includes(input.mode)
    )
      throw new BadRequestException('Chọn cách ôn hợp lệ');
    const detail = await this.detail(user, id);
    if (detail.item.status !== 'PENDING')
      throw new ConflictException('Mục ôn đang tạm dừng');
    const exerciseId =
      input.mode === 'REWRITE'
        ? detail.item.writing.last_error_exercise_id
        : input.exercise_id;
    if (
      input.mode === 'REWRITE'
        ? !detail.can_rewrite
        : !detail.candidates.some((row) => row.id === exerciseId)
    )
      throw new ConflictException(
        'Bài luyện không còn phù hợp hoặc không khả dụng. Hãy tải lại.',
      );
    const selectedExercise = await this.exercises.findOne({ _id: this.id(exerciseId), status: 'PUBLISHED', isDeleted: { $ne: true } }).lean() as Row;
    if (!this.usable(selectedExercise)) throw new ConflictException('Bài luyện chưa đủ dữ kiện để chấm. Hãy chọn bài khác.');
    const session = await this.sessions.create({
      exercise_revision: selectedExercise.revision || 0,
      user_id: user,
      exercise_id: exerciseId,
      target_ids: [id],
      mode: input.mode,
      expires_at: new Date(Date.now() + DAY),
    });
    return { review_session_id: String(session._id), exercise_id: exerciseId };
  }
  async session(user: string, id: string) {
    const session = (await this.sessions
      .findOne({
        _id: this.id(id),
        user_id: user,
        expires_at: { $gt: new Date() },
      })
      .lean()) as Row;
    if (!session)
      throw new NotFoundException('Lượt ôn đã hết hạn hoặc không tồn tại');
    const targets = await this.schedules
      .find({
        ...this.base(user),
        _id: { $in: session.target_ids.map((id) => this.id(id)) },
      })
      .lean();
    const currentExercise = await this.exercises.findOne({ _id: this.id(session.exercise_id), status: 'PUBLISHED', isDeleted: { $ne: true } }).lean() as Row;
    return {
      _id: String(session._id),
      exercise_id: session.exercise_id,
      mode: session.mode,
      assisted: Boolean(session.assisted),
      can_submit:
        this.usable(currentExercise) && session.exercise_revision === (currentExercise?.revision || 0) && !session.submission_id &&
        targets.length === session.target_ids.length &&
        targets.every((item) => item.status === 'PENDING'),
      submission_id: session.submission_id,
      expires_at: session.expires_at,
      targets: targets.map((item) => ({
        id: String(item._id),
        ...this.descriptor(item),
        ...(session.assisted
          ? {
              original: item.writing.original,
              corrected: item.writing.corrected,
              explanation: item.writing.explanation,
            }
          : {}),
      })),
    };
  }
  async hint(user: string, id: string) {
    const updated = await this.sessions.findOneAndUpdate(
      {
        _id: this.id(id),
        user_id: user,
        expires_at: { $gt: new Date() },
        submission_id: { $exists: false },
      },
      { $set: { assisted: true } },
      { new: true },
    );
    if (!updated)
      throw new ConflictException('Lượt ôn đã kết thúc hoặc hết hạn');
    return this.session(user, id);
  }
  async pause(user: string, id: string, paused: boolean) {
    if (typeof paused !== 'boolean')
      throw new BadRequestException('Trạng thái tạm dừng không hợp lệ');
    const row = await this.schedules.findOneAndUpdate(
      { ...this.base(user), _id: this.id(id) },
      { $set: { status: paused ? 'PAUSED' : 'PENDING' } },
      { new: true },
    );
    if (!row) throw new NotFoundException('Không tìm thấy mục ôn Writing');
    return { success: true };
  }
}
