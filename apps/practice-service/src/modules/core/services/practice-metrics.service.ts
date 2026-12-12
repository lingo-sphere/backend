import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import {
  PracticeAttempt,
  PracticeAttemptModel,
} from '../schemas/practice-attempt.schema';
import {
  METRIC_COLLECTIONS,
  metricFacets,
  practiceMetricPipeline,
} from '../utils/practice-metrics.pipeline';
import {
  practiceDay,
  practiceDayStart,
  practiceRange,
  percentage,
} from '../utils/practice-period';
import { calculateEvidenceLevel } from '../schemas/analytics-common.schema';

export const PRACTICE_SKILLS = [
  'grammar',
  'reading',
  'listening',
  'speaking',
  'writing',
  'pronunciation',
  'vocabulary',
];
const LABELS = {
  grammar: 'Ngữ pháp',
  reading: 'Đọc hiểu',
  listening: 'Nghe hiểu',
  speaking: 'Nói',
  writing: 'Viết',
  pronunciation: 'Ngữ âm',
  vocabulary: 'Từ vựng',
};
const zero = () => ({
  activities: 0,
  questions: 0,
  correct: 0,
  words: 0,
  words_correct: 0,
  score_sum: 0,
  graded: 0,
  submissions: 0,
  seconds: 0,
});
const sumInto = (target: any, source: any) => {
  for (const key of Object.keys(zero()))
    target[key] = (target[key] || 0) + (source[key] || 0);
  if (
    source.occurred_at &&
    (!target.occurred_at ||
      new Date(source.occurred_at) > new Date(target.occurred_at))
  )
    target.occurred_at = source.occurred_at;
  return target;
};
const secondsText = (seconds: number) =>
  `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;

@Injectable()
export class PracticeMetricsService implements OnModuleInit {
  private readonly inFlight = new Map<string, Promise<any>>();
  constructor(
    @InjectModel(PracticeAttempt.name)
    private readonly attempts: PracticeAttemptModel,
  ) {}
  async onModuleInit() {
    await this.attempts.db
      .collection('practice_review_events')
      .createIndex({ user_id: 1, occurred_at: -1 });
    await this.attempts.db
      .collection('vocabulary_stats_receipts')
      .createIndex({ user_id: 1, occurred_at: -1 });
  }
  read(userId: string, period = '7d', now = new Date()): Promise<any> {
    const range = practiceRange(period, now);
    const key = `${userId}:${period}:${practiceDay(now)}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const promise = (async () => {
      const session = await this.attempts.db.startSession({ snapshot: true });
      try {
        return await this.load(userId, range, session);
      } finally {
        await session.endSession();
      }
    })().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }

  private async taxonomy(collection: string, keys: string[], session: any) {
    const ids = keys
      .filter((k) => /^[a-f\d]{24}$/i.test(k))
      .map((k) => new Types.ObjectId(k));
    const codes = keys.filter(
      (k) => k && k !== 'general' && !/^[a-f\d]{24}$/i.test(k),
    );
    const conditions = [
      ...(ids.length ? [{ _id: { $in: ids } }] : []),
      ...(codes.length ? [{ code: { $in: codes } }] : []),
    ];
    const map = new Map<string, any>();
    if (!conditions.length) return map;
    const rows = await this.attempts.db
      .collection(collection)
      .find(
        { $or: conditions, isDeleted: { $ne: true } },
        {
          session,
          projection: {
            name_vi: 1,
            name_en: 1,
            code: 1,
            cefr_level: 1,
            category: 1,
            structure_pattern: 1,
          },
        },
      )
      .toArray();
    for (const row of rows) {
      map.set(String(row._id), row);
      if (row.code) map.set(String(row.code), row);
    }
    return map;
  }

  private async load(
    userId: string,
    range: ReturnType<typeof practiceRange>,
    session: any,
  ) {
    const fetchStart =
      range.period === 'all'
        ? new Date(0)
        : new Date(
            Math.min(
              range.previousGte.getTime(),
              range.today.getTime() - 29 * 86400000,
            ),
          );
    const facets: any[] = [];
    // One read-only Mongo snapshot across all collections; do not parallelize a session.
    for (const collection of METRIC_COLLECTIONS) {
      const [result] = await this.attempts.db
        .collection(collection)
        .aggregate(
          [
            ...practiceMetricPipeline(
              collection,
              userId,
              fetchStart,
              range.lte,
            ),
            ...metricFacets(range.gte, range.lte),
          ],
          { allowDiskUse: true, maxTimeMS: 15000, session },
        )
        .toArray();
      facets.push(result || {});
    }
    const flat = (key: string): any[] => facets.flatMap((f) => f[key] || []);
    const grammarNames = await this.taxonomy(
      'grammar_knowledge',
      [
        ...new Set([
          ...flat('dimensions')
            .filter((r) => r._id.skill === 'grammar')
            .map((r) => String(r._id.topic)),
          ...flat('rolling')
            .filter((r) => r.skill === 'grammar' && r.topic)
            .map((r) => String(r.topic)),
        ]),
      ],
      session,
    );
    const contextNames = await this.taxonomy(
      'practice_contexts',
      [
        ...new Set([
          ...flat('contexts').map((r) => String(r._id.context)),
          ...flat('rolling')
            .filter((r) => r.context)
            .map((r) => String(r.context)),
        ]),
      ],
      session,
    );
    const unsupportedVocabularyReceipts = await this.attempts.db
      .collection('vocabulary_stats_receipts')
      .countDocuments(
        { user_id: userId, event: { $exists: false } },
        { session },
      );
    const totals: Record<string, any> = Object.fromEntries(
      PRACTICE_SKILLS.map((s) => [s, zero()]),
    );
    for (const row of flat('totals'))
      sumInto((totals[row._id] ||= zero()), row);
    const skills: Record<string, any> = {};
    const rawDimensions = new Map<string, any>();
    for (const row of flat('dimensions')) {
      const grammar =
        row._id.skill === 'grammar' ? grammarNames.get(row._id.topic) : null;
      const key = `${row._id.skill}:${
        grammar ? String(grammar._id) : row._id.topic
      }`;
      const current = rawDimensions.get(key) || {
        skill: row._id.skill,
        id: grammar ? String(grammar._id) : row._id.topic,
        aliases: [],
        total: 0,
        correct: 0,
        attempts: 0,
        last_5: [],
        grammar,
        cefr: row.cefr,
      };
      current.activities ||= new Set();
      for (const id of row.activities || []) current.activities.add(id);
      current.aliases.push(row._id.topic);
      if (
        row._id.skill === 'reading' &&
        String(row._id.topic || '').toUpperCase() === 'INFO_MATCHING' &&
        !current.aliases.includes('PARAGRAPH_MATCHING')
      ) {
        current.aliases.push('PARAGRAPH_MATCHING');
      }
      current.total += row.total;
      current.correct += row.correct;
      current.attempts = current.activities.size;
      current.last_5.push(...row.last_5);
      rawDimensions.set(key, current);
    }
    const dimensions = [...rawDimensions.values()];
    for (const skill of PRACTICE_SKILLS) {
      const t = totals[skill],
        rubric = ['speaking', 'writing'].includes(skill),
        dictationOnly =
          skill === 'listening' && t.questions === 0 && t.words > 0;
      const dictationAccuracy = percentage(t.words_correct, t.words);
      const evidenceCount = rubric
        ? t.graded
        : dictationOnly
        ? t.words
        : t.questions;
      const evidence = calculateEvidenceLevel(t.activities, evidenceCount);
      const byDimension: Record<string, any> = {};
      for (const d of dimensions.filter((d) => d.skill === skill))
        byDimension[d.id] = {
          correct: d.correct,
          total: d.total,
          accuracy: percentage(d.correct, d.total),
          name: d.grammar?.name_vi || d.grammar?.name_en || d.id,
        };
      if (t.words)
        byDimension.dictation = {
          correct: t.words_correct,
          total: t.words,
          accuracy: dictationAccuracy,
          name: 'Ô chép chính tả',
          unit: 'WORD',
        };
      const avg = t.graded
        ? Math.round((t.score_sum / t.graded) * 100) / 100
        : 0;
      const resolvedAccuracy = rubric
        ? avg
        : dictationOnly
        ? dictationAccuracy
        : percentage(t.correct, t.questions);
      skills[skill] = {
        skill,
        total_attempts: t.activities,
        total_questions: rubric ? t.submissions : t.questions,
        correct_count: t.correct,
        total_correct: t.correct,
        accuracy: resolvedAccuracy,
        accuracy_rate: resolvedAccuracy,
        has_data: rubric ? t.graded > 0 : t.questions > 0 || dictationOnly,
        total_submissions: t.submissions,
        graded_attempts: t.graded,
        avg_score: avg,
        avg_overall_score: avg,
        ungraded_submissions: t.submissions - t.graded,
        dictation_words: t.words,
        dictation_correct: t.words_correct,
        dictation_accuracy: dictationAccuracy,
        time_spent_seconds: Math.round(t.seconds),
        evidence: {
          total_attempts: t.activities,
          total_questions: evidenceCount,
          level: evidence.level,
          confidence_percent: evidence.confidence,
          last_updated_at: range.lte,
        },
        trend: 'INSUFFICIENT_DATA',
        trend_score: 0,
        last_practiced_at: t.occurred_at,
        by_dimension: byDimension,
        by_context: {},
      };
    }
    const isUnclassifiedContext = (value?: string | null) => {
      const normalized = String(value || '')
        .trim()
        .toLowerCase();
      return (
        !normalized ||
        normalized === 'general' ||
        normalized === 'unknown' ||
        normalized === 'unclassified'
      );
    };
    const contextMap = new Map<string, any>();
    for (const row of flat('contexts')) {
      const ctx = contextNames.get(row._id.context),
        id = ctx ? String(ctx._id) : row._id.context;
      if (!ctx && isUnclassifiedContext(id)) continue;
      const c = contextMap.get(id) || {
        context_id: id,
        aliases: [],
        context_name: ctx?.name_vi || ctx?.name_en || id,
        total_questions: 0,
        correct_count: 0,
        domains: [],
        by_skill: {},
      };
      if (!c.aliases.includes(row._id.context)) c.aliases.push(row._id.context);
      if (!c.domains.includes(row._id.skill)) c.domains.push(row._id.skill);
      const s = (c.by_skill[row._id.skill] ||= {
        total: 0,
        correct: 0,
        questions: 0,
        correct_questions: 0,
        words: 0,
        words_correct: 0,
        graded: 0,
        score_sum: 0,
        rubric_passed: 0,
        last_5: [],
        attempts: 0,
      });
      s.questions += row.questions || 0;
      s.correct_questions += row.correct_questions || 0;
      s.words += row.words || 0;
      s.words_correct += row.words_correct || 0;
      s.graded += row.graded || 0;
      s.score_sum += row.score_sum || 0;
      s.rubric_passed += row.rubric_passed || 0;
      s.attempts += row.attempts || 0;
      s.last_5.push(...(row.last_5 || []));
      contextMap.set(id, c);
    }
    for (const ctx of contextMap.values()) {
      let weightedScoreSum = 0;
      ctx.total_questions = 0;
      ctx.correct_count = 0;
      for (const [skill, value] of Object.entries<any>(ctx.by_skill)) {
        const isRubricOnly =
          value.questions === 0 && value.words === 0 && value.graded > 0;
        if (value.questions > 0) {
          value.total = value.questions;
          value.correct = value.correct_questions;
          value.accuracy = percentage(value.correct_questions, value.questions);
          weightedScoreSum += value.correct_questions * 100;
        } else if (value.words > 0) {
          value.total = value.words;
          value.correct = value.words_correct;
          value.accuracy = percentage(value.words_correct, value.words);
          weightedScoreSum += value.words_correct * 100;
        } else if (value.graded > 0) {
          value.total = value.graded;
          value.correct = value.rubric_passed;
          value.accuracy =
            Math.round((value.score_sum / value.graded) * 100) / 100;
          value.avg_score = value.accuracy;
          weightedScoreSum += value.score_sum;
        } else {
          value.total = 0;
          value.correct = 0;
          value.accuracy = 0;
        }
        ctx.total_questions += value.total;
        ctx.correct_count += value.correct;
        skills[skill].by_context[ctx.context_id] = {
          total: value.total,
          correct: value.correct,
          accuracy: value.accuracy,
          context_name: ctx.context_name,
          ...(isRubricOnly ? { avg_score: value.avg_score } : {}),
          ...(value.words > 0
            ? {
                dictation_words: value.words,
                dictation_correct: value.words_correct,
              }
            : {}),
        };
      }
      ctx.accuracy =
        ctx.total_questions > 0
          ? Math.round((weightedScoreSum / ctx.total_questions) * 100) / 100
          : 0;
    }
    const weak = (
      id: string,
      aliases: string[],
      skill: string,
      name: string,
      total: number,
      correct: number,
      history: any[],
      type: string,
      grammar?: any,
      accuracyOverride?: number,
      extra?: Record<string, any>,
    ) => {
      const last = history
        .filter((h) => typeof h.correct === 'boolean')
        .sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
        .slice(-5)
        .map((h) => h.correct);
      const accuracy =
        typeof accuracyOverride === 'number'
          ? accuracyOverride
          : percentage(correct, total);
      return {
        skill,
        domain: skill,
        target_id: id,
        target_aliases: aliases,
        dimension_id: id,
        dimension_name: name,
        topic_name: name,
        weakness_type: type,
        total_attempts: total,
        attempts: total,
        questions: total,
        total_mistakes: Math.max(0, total - correct),
        accuracy,
        accuracy_rate: accuracy,
        stats_version: 2,
        history_version: 2,
        last_5_attempts: last,
        grammar_knowledge: grammar,
        cefr_level: grammar?.cefr_level,
        trend: 'STABLE',
        trend_score: 0,
        evidence_level: calculateEvidenceLevel(total, total).level,
        weakness_score:
          Math.round((100 - accuracy) * Math.min(total / 5, 1) * 100) / 100,
        recommended_actions:
          total < 5
            ? ['Làm thêm bài để có đủ bằng chứng']
            : ['Xem lại câu sai và luyện đúng chủ đề'],
        ...(extra || {}),
      };
    };
    const weaknesses = dimensions
      .filter((d) => d.correct < d.total && percentage(d.correct, d.total) < 80)
      .map((d) =>
        weak(
          d.id,
          d.aliases,
          d.skill,
          d.grammar?.name_vi || d.grammar?.name_en || d.id,
          d.total,
          d.correct,
          d.last_5,
          d.skill === 'grammar' ? 'grammar' : 'dimension',
          d.grammar,
        ),
      )
      .sort(
        (a, b) =>
          b.weakness_score - a.weakness_score ||
          a.dimension_id.localeCompare(b.dimension_id),
      );
    const topicWeaknesses = [...contextMap.values()]
      .filter((c) => c.context_id !== 'general')
      .flatMap((c) =>
        Object.entries<any>(c.by_skill)
          .filter(([, s]) => s.correct < s.total && s.accuracy < 80)
          .map(([skill, s]) =>
            weak(
              c.context_id,
              c.aliases,
              skill,
              c.context_name,
              s.total,
              s.correct,
              s.last_5,
            'context',
            undefined,
            s.graded > 0 && s.questions === 0 && s.words === 0
              ? s.accuracy
              : undefined,
            {
              is_rubric: s.graded > 0 && s.questions === 0 && s.words === 0,
              is_dictation: s.words > 0 && s.questions === 0,
            },
          ),
        ),
    );
    const grammarContext = {
      by_grammar_topic: {} as Record<string, any>,
      by_context: {} as Record<string, any>,
    };
    for (const row of flat('grammar_context')) {
      const g = grammarNames.get(row._id.topic),
        c = contextNames.get(row._id.context);
      const gid = g ? String(g._id) : row._id.topic,
        cid = c ? String(c._id) : row._id.context;
      const group = (grammarContext.by_grammar_topic[gid] ||= {
        name_vi: g?.name_vi || g?.name_en || gid,
        cefr_level: g?.cefr_level || '',
        total: 0,
        correct: 0,
        by_context: {},
      });
      group.total += row.total;
      group.correct += row.correct;
      group.accuracy = percentage(group.correct, group.total);
      if (!c && isUnclassifiedContext(cid)) continue;
      const context = (group.by_context[cid] ||= {
        context_name: c?.name_vi || c?.name_en || cid,
        total: 0,
        correct: 0,
      });
      context.total += row.total;
      context.correct += row.correct;
      context.accuracy = percentage(context.correct, context.total);
      const byCtx = (grammarContext.by_context[cid] ||= {
        context_name: context.context_name,
        total: 0,
        correct: 0,
        grammar_topics: [],
      });
      byCtx.total += row.total;
      byCtx.correct += row.correct;
      byCtx.accuracy = percentage(byCtx.correct, byCtx.total);
      if (!byCtx.grammar_topics.includes(group.name_vi))
        byCtx.grammar_topics.push(group.name_vi);
    }
    const daily = new Map<string, any>();
    for (const row of flat('daily')) {
      const day = daily.get(row._id.day) || {
        date: row._id.day,
        by_skill: {},
        ...zero(),
      };
      sumInto(day, row);
      sumInto((day.by_skill[row._id.skill] ||= zero()), row);
      daily.set(day.date, day);
    }
    const days = [...daily.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    const rangeStartDay = practiceDay(range.gte);
    const rangeEndDay = practiceDay(range.lte);
    for (const skill of PRACTICE_SKILLS) {
      const rubric = ['speaking', 'writing'].includes(skill);
      const dictationOnlyListening =
        skill === 'listening' &&
        totals.listening.questions === 0 &&
        totals.listening.words > 0;
      const history = days
        .filter((d) => {
          if (d.date < rangeStartDay || d.date > rangeEndDay) return false;
          const row = d.by_skill[skill];
          if (!row) return false;
          if (rubric) return row.graded > 0;
          if (dictationOnlyListening) return row.words > 0;
          return row.questions > 0;
        })
        .map((d) => {
          const row = d.by_skill[skill];
          if (rubric) return Math.round((row.score_sum / row.graded) * 100) / 100;
          if (dictationOnlyListening)
            return percentage(row.words_correct, row.words);
          return percentage(row.correct, row.questions);
        });
      if (history.length >= 2) {
        const delta =
          Math.round((history[history.length - 1] - history[0]) * 100) / 100;
        skills[skill].trend_score = Math.round((delta / 100) * 10000) / 10000;
        skills[skill].trend =
          delta > 5 ? 'IMPROVING' : delta < -5 ? 'DECLINING' : 'STABLE';
      }
    }
    const rolling = flat('rolling')
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 20)
      .map((r) => {
        const rawTopic = r.topic ? String(r.topic) : '';
        const grammar =
          r.skill === 'grammar' && rawTopic ? grammarNames.get(rawTopic) : null;
        const rawContext = r.context ? String(r.context) : '';
        const ctxDoc =
          rawContext && !isUnclassifiedContext(rawContext)
            ? contextNames.get(rawContext)
            : null;
        const contextName =
          ctxDoc?.name_vi ||
          ctxDoc?.name_en ||
          (!isUnclassifiedContext(rawContext) ? rawContext : undefined);
        return {
          ...r,
          topic: grammar?.name_vi || grammar?.name_en || rawTopic,
          topic_vi: grammar?.name_vi || undefined,
          topic_en: grammar?.name_en || undefined,
          context_name: contextName,
        };
      });
    const quality = flat('quality').reduce(
      (acc, row) => ({
        invalid_units: acc.invalid_units + row.invalid_units,
        counter_mismatches:
          acc.counter_mismatches + (row.counter_mismatches || 0),
        ungraded_submissions:
          acc.ungraded_submissions + row.ungraded_submissions,
      }),
      { invalid_units: 0, counter_mismatches: 0, ungraded_submissions: 0 },
    );
    const levels: Record<string, any> = {};
    for (const row of flat('levels')) {
      if (!['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(row._id.level))
        continue;
      const target = ((levels[row._id.skill] ||= {})[row._id.level] ||= {
        attempts: 0,
        correct: 0,
        total: 0,
        questions: 0,
        correct_questions: 0,
        words: 0,
        words_correct: 0,
        graded: 0,
        score_sum: 0,
        rubric_passed: 0,
        accuracy: 0,
      });
      target.attempts += row.attempts || 0;
      target.questions += row.questions || 0;
      target.correct_questions += row.correct_questions || 0;
      target.words += row.words || 0;
      target.words_correct += row.words_correct || 0;
      target.graded += row.graded || 0;
      target.score_sum += row.score_sum || 0;
      target.rubric_passed += row.rubric_passed || 0;
    }
    for (const skillLevels of Object.values<any>(levels)) {
      for (const target of Object.values<any>(skillLevels)) {
        if (target.questions > 0) {
          target.total = target.questions;
          target.correct = target.correct_questions;
          target.accuracy = percentage(
            target.correct_questions,
            target.questions,
          );
        } else if (target.words > 0) {
          target.total = target.words;
          target.correct = target.words_correct;
          target.accuracy = percentage(target.words_correct, target.words);
        } else if (target.graded > 0) {
          target.total = target.graded;
          target.correct = target.rubric_passed;
          target.accuracy =
            Math.round((target.score_sum / target.graded) * 100) / 100;
        }
      }
    }
    const RUBRIC_MEASUREMENT_KEYS = [
      'pronunciation',
      'fluency',
      'grammar',
      'vocabulary',
      'coherence',
      'content',
      'task_achievement',
      'lexical_resource',
      'grammatical_accuracy',
      'naturalness',
      'register',
    ];
    const measurements: Record<string, any> = {};
    const measurementAccum = new Map<
      string,
      {
        row: Record<string, any>;
        rubric: Record<string, { sum: number; count: number }>;
      }
    >();
    for (const row of flat('measurements')) {
      const skillKey = row._id;
      if (!skillKey) continue;
      let acc = measurementAccum.get(skillKey);
      if (!acc) {
        acc = {
          row: {
            _id: skillKey,
            word_count: 0,
            word_records: 0,
            replays: 0,
            replay_records: 0,
          },
          rubric: {},
        };
        measurementAccum.set(skillKey, acc);
      }
      acc.row.word_count += Number(row.word_count) || 0;
      acc.row.word_records += Number(row.word_records) || 0;
      acc.row.replays += Number(row.replays) || 0;
      acc.row.replay_records += Number(row.replay_records) || 0;
      for (const key of RUBRIC_MEASUREMENT_KEYS) {
        if (typeof row[key] === 'number' && Number.isFinite(row[key])) {
          const weight =
            typeof row[`${key}_count`] === 'number' && row[`${key}_count`] > 0
              ? row[`${key}_count`]
              : 1;
          const cur = (acc.rubric[key] ||= { sum: 0, count: 0 });
          cur.sum += row[key] * weight;
          cur.count += weight;
        }
      }
    }
    for (const [skillKey, acc] of measurementAccum.entries()) {
      for (const key of RUBRIC_MEASUREMENT_KEYS) {
        const stat = acc.rubric[key];
        acc.row[key] = stat && stat.count > 0 ? stat.sum / stat.count : null;
      }
      measurements[skillKey] = acc.row;
    }
    const RADAR_AXES: Record<string, string[]> = {
      speaking: [
        'pronunciation',
        'fluency',
        'grammatical_accuracy',
        'lexical_resource',
        'task_achievement',
        'naturalness',
      ],
      writing: [
        'task_achievement',
        'coherence',
        'lexical_resource',
        'grammatical_accuracy',
        'naturalness',
        'register',
      ],
    };
    const NON_SCORE_MEASUREMENT_KEYS = new Set([
      '_id',
      'word_count',
      'word_records',
      'replays',
      'replay_records',
    ]);
    const RUBRIC_AXIS_LABELS: Record<string, string> = {
      task_achievement: 'Hoàn thành yêu cầu',
      coherence: 'Mạch lạc & liên kết',
      lexical_resource: 'Vốn từ vựng',
      grammatical_accuracy: 'Độ chính xác ngữ pháp',
      naturalness: 'Diễn đạt tự nhiên',
      register: 'Văn phong',
      pronunciation: 'Phát âm',
      fluency: 'Độ trôi chảy',
    };
    for (const skill of ['speaking', 'writing']) {
      const m = measurements[skill] || {};
      const axes = RADAR_AXES[skill] || [];
      skills[skill].radar_chart = axes
        .filter((key) => typeof m[key] === 'number')
        .map((key) => {
          const rounded = Math.round(m[key] * 100) / 100;
          return { axis: key, key, value: rounded, fullMark: 100 };
        });
      for (const [key, value] of Object.entries(m))
        if (!NON_SCORE_MEASUREMENT_KEYS.has(key) && typeof value === 'number')
          skills[skill][`avg_${key}_score`] = Math.round(value * 100) / 100;

      const s = skills[skill];
      if (s.graded_attempts > 0) {
        const sortedAxes = [...s.radar_chart].sort(
          (a: any, b: any) => a.value - b.value,
        );
        const lowestAxis = sortedAxes[0];
        const RUBRIC_WEAK_THRESHOLD = 75;
        const isLowestAxisWeak = Boolean(lowestAxis && lowestAxis.value < RUBRIC_WEAK_THRESHOLD);
        if (s.avg_score < RUBRIC_WEAK_THRESHOLD || isLowestAxisWeak) {
          const targetId = lowestAxis?.key || 'overall';
          const topicName = lowestAxis
            ? `${LABELS[skill]} — ${
                RUBRIC_AXIS_LABELS[lowestAxis.key] || lowestAxis.key
              }`
            : `Kỹ năng ${LABELS[skill]}`;
          const displayedScore = isLowestAxisWeak
            ? Math.round(lowestAxis.value * 100) / 100
            : s.avg_score;
          weaknesses.push(
            weak(
              targetId,
              [targetId, skill, 'overall'],
              skill,
              topicName,
              s.graded_attempts,
              s.correct_count,
              [],
              skill,
              undefined,
              displayedScore,
              {
                is_rubric: true,
                avg_score: s.avg_score,
                graded_attempts: s.graded_attempts,
                weakest_criterion: lowestAxis?.key,
                weakest_criterion_score: lowestAxis?.value,
              },
            ),
          );
        }
      }
    }

    if (
      totals.listening?.words > 0 &&
      totals.listening.words_correct < totals.listening.words &&
      percentage(totals.listening.words_correct, totals.listening.words) < 80 &&
      !weaknesses.some(
        (w) => w.skill === 'listening' && w.dimension_id === 'dictation',
      )
    ) {
      weaknesses.push(
        weak(
          'dictation',
          ['dictation', 'DICTATION'],
          'listening',
          'Chép chính tả (Dictation)',
          totals.listening.words,
          totals.listening.words_correct,
          [],
          'dictation',
          undefined,
          undefined,
          { is_dictation: true, unit: 'WORD' },
        ),
      );
    }

    weaknesses.sort(
      (a, b) =>
        b.weakness_score - a.weakness_score ||
        a.dimension_id.localeCompare(b.dimension_id),
    );

    const snapshot = {
      levels,
      measurements,
      period: range.period,
      as_of: range.lte.toISOString(),
      range: {
        start: range.gte.toISOString(),
        end: range.lte.toISOString(),
        timezone: range.timezone,
      },
      skills,
      weaknesses,
      topic_weaknesses: topicWeaknesses,
      contexts: [...contextMap.values()],
      grammar_context: grammarContext,
      totals,
      days,
      recent: flat('recent')
        .sort(
          (a, b) =>
            new Date(b.occurred_at).getTime() -
            new Date(a.occurred_at).getTime(),
        )
        .slice(0, 10),
      rolling,
      data_quality: {
        ...quality,
        unsupported_vocabulary_receipts: unsupportedVocabularyReceipts,
        source: 'CANONICAL_PRACTICE_EVIDENCE',
        consistency: 'SNAPSHOT',
        version: 'practice-metrics-v1',
      },
      behavior: flat('behavior'),
    };
    return snapshot;
  }

  dayView(snapshot: any, date: string) {
    practiceDayStart(date);
    const day = snapshot.days.find((d) => d.date === date) || {
      ...zero(),
      by_skill: {},
    };
    const practiced = Object.entries<any>(day.by_skill).map(([skill, s]) => {
      const isRubric = ['speaking', 'writing'].includes(skill);
      const avgScore = s.graded
        ? Math.round((s.score_sum / s.graded) * 100) / 100
        : null;
      const skillAccuracy = isRubric
        ? avgScore ?? 0
        : s.questions > 0
        ? percentage(s.correct, s.questions)
        : s.words > 0
        ? percentage(s.words_correct, s.words)
        : 0;
      return {
        skill,
        skill_name: LABELS[skill],
        icon: '📚',
        is_rubric: isRubric,
        questions_attempted: s.questions,
        questions_correct: s.correct,
        accuracy: skillAccuracy,
        exercises_completed: s.activities,
        exercises_count: s.activities,
        submissions: s.submissions,
        graded_submissions: s.graded,
        overall_score: avgScore,
        avg_overall_score: avgScore,
        dictation_words: s.words,
        dictation_correct: s.words_correct,
        time_spent_seconds: Math.round(s.seconds),
        avg_time_per_question: s.questions ? s.seconds / s.questions : 0,
      };
    });
    const hasQuestions = day.questions > 0;
    const hasWords = day.words > 0;
    const hasGraded = day.graded > 0;
    let summaryAccuracy = 0;
    if (hasQuestions && !hasWords && !hasGraded) {
      summaryAccuracy = percentage(day.correct, day.questions);
    } else if (!hasQuestions && hasWords && !hasGraded) {
      summaryAccuracy = percentage(day.words_correct, day.words);
    } else if (!hasQuestions && !hasWords && hasGraded) {
      summaryAccuracy = Math.round((day.score_sum / day.graded) * 100) / 100;
    } else if (hasQuestions || hasWords || hasGraded) {
      let weightedSum = 0;
      let totalWeight = 0;
      if (hasQuestions) {
        const questionWeight = Math.max(
          1,
          Object.entries<any>(day.by_skill).reduce((sum, [skill, s]) => {
            if (['speaking', 'writing'].includes(skill) || s.questions <= 0)
              return sum;
            const dictationReserve =
              skill === 'listening' && s.words > 0 ? 1 : 0;
            return sum + Math.max(1, (s.activities || 1) - dictationReserve);
          }, 0),
        );
        weightedSum += percentage(day.correct, day.questions) * questionWeight;
        totalWeight += questionWeight;
      }
      if (hasWords) {
        const listeningRow = day.by_skill?.listening;
        const dictationWeight =
          listeningRow?.questions > 0
            ? 1
            : Math.max(1, listeningRow?.activities || 1);
        weightedSum +=
          percentage(day.words_correct, day.words) * dictationWeight;
        totalWeight += dictationWeight;
      }
      if (hasGraded) {
        weightedSum += day.score_sum;
        totalWeight += day.graded;
      }
      summaryAccuracy =
        totalWeight > 0
          ? Math.round((weightedSum / totalWeight) * 100) / 100
          : 0;
    }
    return {
      date,
      day_name: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][
        new Date(`${date}T12:00:00+07:00`).getUTCDay()
      ],
      full_date_label: date,
      has_activity: day.activities > 0,
      summary: {
        practice_time_seconds: Math.round(day.seconds),
        practice_time_formatted: secondsText(day.seconds),
        exercises_completed: day.activities,
        questions_attempted: day.questions,
        questions_correct: day.correct,
        accuracy: summaryAccuracy,
      },
      skills_practiced: practiced,
      skill_breakdown: Object.fromEntries(
        practiced.map((s) => [
          s.skill,
          { exercises: s.exercises_count, questions: s.questions_attempted },
        ]),
      ),
      source: snapshot.data_quality.source,
      as_of: snapshot.as_of,
    };
  }

  dashboard(snapshot: any) {
    const now = new Date(snapshot.as_of),
      range = practiceRange(snapshot.period, now);
    const aggregate = (start: string, end: string) => {
      const total: any = { ...zero(), by_skill: {} };
      for (const day of snapshot.days.filter(
        (d) => d.date >= start && d.date <= end,
      )) {
        sumInto(total, day);
        for (const [skill, row] of Object.entries(day.by_skill))
          sumInto((total.by_skill[skill] ||= zero()), row);
      }
      return total;
    };
    const start = practiceDay(range.gte),
      end = practiceDay(range.lte);
    const current = aggregate(start, end),
      previous = range.previousGte
        ? aggregate(
            practiceDay(range.previousGte),
            practiceDay(range.previousLte),
          )
        : { ...zero(), by_skill: {} };
    const delta = (a: number, b: number) =>
      b ? Math.round(((a - b) / b) * 10000) / 100 : 0;
    const currentAccuracy = percentage(current.correct, current.questions),
      previousAccuracy = percentage(previous.correct, previous.questions);
    const daily = (days: number) =>
      Array.from({ length: days }, (_, i) => {
        const date = practiceDay(
          new Date(range.today.getTime() - (days - i - 1) * 86400000),
        );
        const view = this.dayView(snapshot, date),
          s = view.summary;
        return {
          date,
          day_name: view.day_name,
          full_date_label: date,
          attempts: s.questions_attempted,
          correct: s.questions_correct,
          accuracy: s.accuracy,
          time_spent_seconds: s.practice_time_seconds,
          time_spent_formatted: s.practice_time_formatted,
          exercises_count: s.exercises_completed,
          questions_attempted: s.questions_attempted,
          questions_correct: s.questions_correct,
          has_activity: view.has_activity,
          skills_practiced: view.skills_practiced,
          skill_breakdown: view.skill_breakdown,
        };
      });
    const round2 = (v: number) => Math.round(v * 100) / 100;
    const week = (offset: number): Record<string, any> => {
      const rows = aggregate(
        practiceDay(new Date(range.today.getTime() - (offset + 6) * 86400000)),
        practiceDay(new Date(range.today.getTime() - offset * 86400000)),
      );
      return Object.fromEntries(
        PRACTICE_SKILLS.map((skill) => {
          const s = rows.by_skill[skill] || zero();
          const dictationOnly =
            skill === 'listening' && s.questions === 0 && s.words > 0;
          return [
            skill,
            ['speaking', 'writing'].includes(skill)
              ? {
                  submissions: s.submissions,
                  graded_submissions: s.graded,
                  avg_score: s.graded ? round2(s.score_sum / s.graded) : null,
                }
              : {
                  attempts: s.questions,
                  correct: s.correct,
                  accuracy: dictationOnly
                    ? percentage(s.words_correct, s.words)
                    : percentage(s.correct, s.questions),
                  reviewed: skill === 'vocabulary' ? s.questions : undefined,
                  ...(skill === 'listening' && s.words > 0
                    ? {
                        dictation_words: s.words,
                        dictation_correct: s.words_correct,
                      }
                    : {}),
                },
          ];
        }),
      );
    };
    const thisWeek = week(0),
      lastWeek = week(7);
    const weekly: Record<string, any> = {
      this_week: thisWeek,
      last_week: lastWeek,
      period: '7d',
      timezone: range.timezone,
    };
    for (const skill of PRACTICE_SKILLS) {
      if (['speaking', 'writing'].includes(skill)) {
        weekly[`${skill}_improvement`] =
          thisWeek[skill].graded_submissions &&
          lastWeek[skill].graded_submissions
            ? round2(thisWeek[skill].avg_score - lastWeek[skill].avg_score)
            : 0;
      } else {
        const hasThis =
          thisWeek[skill].attempts > 0 ||
          (skill === 'listening' && (thisWeek[skill].dictation_words || 0) > 0);
        const hasLast =
          lastWeek[skill].attempts > 0 ||
          (skill === 'listening' && (lastWeek[skill].dictation_words || 0) > 0);
        weekly[`${skill}_improvement`] =
          hasThis && hasLast
            ? round2(thisWeek[skill].accuracy - lastWeek[skill].accuracy)
            : 0;
      }
    }
    const rolling = [...snapshot.rolling].reverse();
    const recentAccuracy = percentage(
      rolling.reduce((sum, r) => sum + r.correct, 0),
      rolling.length,
    );
    const momentum =
      rolling.length && current.questions
        ? recentAccuracy - currentAccuracy
        : 0;
    const confidence: any = {
      high_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      medium_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      low_confidence: { attempts: 0, correct: 0, accuracy: 0 },
      blind_spots_count: 0,
    };
    let withHints = 0,
      withHintsCorrect = 0,
      withoutHints = 0,
      withoutHintsCorrect = 0;
    for (const row of snapshot.behavior) {
      const key = `${row._id.confidence}_confidence`,
        c = confidence[key];
      if (c) {
        c.attempts += row.total;
        c.correct += row.correct;
        c.accuracy = percentage(c.correct, c.attempts);
      }
      if (row._id.confidence === 'high')
        confidence.blind_spots_count += row.total - row.correct;
      if (row._id.hints) {
        withHints += row.total;
        withHintsCorrect += row.correct;
      } else if (row._id.hints === false) {
        withoutHints += row.total;
        withoutHintsCorrect += row.correct;
      }
    }
    const trend =
      current.questions && previous.questions
        ? round2(currentAccuracy - previousAccuracy)
        : 0;
    const round1 = (v: number) => Math.round(v * 10) / 10;
    const behavior = {
      writing: {
        avg_word_count: null as number | null,
        avg_writing_time_minutes: snapshot.totals.writing.activities
          ? round1(
              snapshot.totals.writing.seconds /
                snapshot.totals.writing.activities /
                60,
            )
          : 0,
        words_per_minute: null as number | null,
        total_submissions: snapshot.totals.writing.submissions,
      },
      speaking: {
        avg_speaking_time_seconds: snapshot.totals.speaking.activities
          ? Math.round(
              snapshot.totals.speaking.seconds /
                snapshot.totals.speaking.activities,
            )
          : 0,
        total_recordings: snapshot.totals.speaking.activities,
      },
      listening: {
        avg_replays: null as number | null,
        avg_time_seconds: snapshot.totals.listening.activities
          ? Math.round(
              snapshot.totals.listening.seconds /
                snapshot.totals.listening.activities,
            )
          : 0,
        total_completed: snapshot.totals.listening.activities,
      },
      reading: {
        avg_reading_speed_wpm: null as number | null,
        avg_time_per_question_seconds: snapshot.totals.reading.questions
          ? Math.round(
              snapshot.totals.reading.seconds /
                snapshot.totals.reading.questions,
            )
          : 0,
        total_passages_completed: snapshot.totals.reading.activities,
        total_questions_attempted: snapshot.totals.reading.questions,
        total_reading_time_seconds: snapshot.totals.reading.seconds,
      },
    };
    const writingMeasure = snapshot.measurements.writing;
    if (writingMeasure?.word_records) {
      behavior.writing.avg_word_count = Math.round(
        writingMeasure.word_count / writingMeasure.word_records,
      );
      behavior.writing.words_per_minute = snapshot.totals.writing.seconds
        ? Math.round(
            (writingMeasure.word_count / snapshot.totals.writing.seconds) * 60,
          )
        : null;
    }
    const listeningMeasure = snapshot.measurements.listening;
    if (listeningMeasure?.replay_records)
      behavior.listening.avg_replays = round1(
        listeningMeasure.replays / listeningMeasure.replay_records,
      );
    return {
      skills: snapshot.skills,
      analytics: {
        skills: snapshot.skills,
        weaknesses: snapshot.weaknesses,
        grammar_context: snapshot.grammar_context,
      },
      period: snapshot.period,
      as_of: snapshot.as_of,
      range: snapshot.range,
      data_quality: snapshot.data_quality,
      weekly_comparison: weekly,
      today_stats: this.dayView(snapshot, practiceDay(now)).skills_practiced,
      recent_history: snapshot.recent.map((r) => {
        const skill = r._id.skill,
          rubric = ['speaking', 'writing'].includes(skill);
        const score = rubric
          ? r.graded
            ? r.score_sum / r.graded
            : null
          : r.questions
          ? percentage(r.correct, r.questions)
          : r.words
          ? percentage(r.words_correct, r.words)
          : null;
        const numericScore = score === null ? null : round2(score);
        const id = r._id.activity.slice(r._id.activity.indexOf(':') + 1);
        return {
          id,
          skill,
          skill_label: LABELS[skill],
          title: LABELS[skill],
          created_at: new Date(r.occurred_at).toISOString(),
          score: numericScore,
          accuracy: numericScore,
          score_display:
            numericScore === null
              ? 'Chưa đủ dữ liệu điểm'
              : rubric
              ? `${numericScore}/100 điểm`
              : `${numericScore}% (${
                  r.questions ? r.correct : r.words_correct
                }/${r.questions || r.words})`,
          is_passed:
            numericScore === null
              ? null
              : numericScore >= (skill === 'pronunciation' ? 70 : 60),
          time_spent_formatted: secondsText(r.seconds),
          review_url: skill === 'pronunciation' ? '/ipa' : `/${skill}`,
        };
      }),
      growth_analytics: {
        rolling_performance: {
          window_size: 20,
          recent_accuracy: recentAccuracy,
          lifetime_accuracy: currentAccuracy,
          baseline_scope: snapshot.period,
          momentum_delta: Math.round(momentum * 100) / 100,
          momentum_status:
            momentum >= 5
              ? 'ACCELERATING'
              : momentum <= -5
              ? 'DECLINING'
              : 'STABLE',
          status_label: rolling.length
            ? 'So với khoảng thời gian đã chọn'
            : 'Chưa có câu đã chấm',
          recent_attempts_count: rolling.length,
          writing_recent_avg: snapshot.skills.writing.avg_score,
          speaking_recent_avg: snapshot.skills.speaking.avg_score,
          recent_scores_sparkline: rolling.map((r) => r.correct * 100),
          sparkline_details: rolling.map((r, i) => ({
            order: i + 1,
            is_correct: r.correct === 1,
            score: r.correct * 100,
            skill: r.skill,
            skill_label: LABELS[r.skill],
            topic: r.topic,
            topic_vi: r.topic_vi,
            topic_en: r.topic_en,
            context_name: r.context_name,
            cefr_level: r.cefr || undefined,
            created_at: new Date(r.at).toISOString(),
            time_spent_seconds: r.seconds,
          })),
          skills_recent: Object.fromEntries(
            PRACTICE_SKILLS.map((s) => [
              s,
              {
                accuracy: snapshot.skills[s].accuracy,
                avg_score: snapshot.skills[s].avg_score,
                total: snapshot.skills[s].total_questions,
                submissions: snapshot.skills[s].graded_attempts,
                has_data: snapshot.skills[s].has_data,
              },
            ]),
          ),
        },
        activity_overview: {
          this_week_time_seconds: Math.round(current.seconds),
          this_week_time_formatted: secondsText(current.seconds),
          last_week_time_seconds: Math.round(previous.seconds),
          time_growth_pct: delta(current.seconds, previous.seconds),
          this_week_exercises: current.activities,
          this_week_questions: current.questions,
          this_week_correct: current.correct,
          this_week_accuracy: currentAccuracy,
        },
        time_growth: {
          period_label:
            snapshot.period === 'all'
              ? 'Toàn bộ thời gian'
              : `${range.days} ngày lịch Việt Nam`,
          this_week_total: current.activities,
          last_week_total: previous.activities,
          activity_growth_pct: delta(current.activities, previous.activities),
          study_velocity:
            current.activities /
            (range.days || Math.max(1, snapshot.days.length)),
          overall_delta_accuracy: trend,
          has_accuracy_comparison:
            current.questions > 0 && previous.questions > 0,
          trend_direction: trend > 0 ? 'UP' : trend < 0 ? 'DOWN' : 'STEADY',
          trend_label: current.questions
            ? 'Theo dữ liệu trong khoảng đã chọn'
            : 'Chưa đủ dữ liệu',
          skills_delta: Object.fromEntries(
            PRACTICE_SKILLS.map((s) => {
              const a = current.by_skill[s] || zero(),
                b = previous.by_skill[s] || zero();
              let difference = 0;
              if (['speaking', 'writing'].includes(s)) {
                if (a.graded && b.graded) {
                  difference = a.score_sum / a.graded - b.score_sum / b.graded;
                }
              } else {
                const aHas =
                  a.questions > 0 || (s === 'listening' && a.words > 0);
                const bHas =
                  b.questions > 0 || (s === 'listening' && b.words > 0);
                if (aHas && bHas) {
                  const aAcc =
                    a.questions > 0
                      ? percentage(a.correct, a.questions)
                      : percentage(a.words_correct, a.words);
                  const bAcc =
                    b.questions > 0
                      ? percentage(b.correct, b.questions)
                      : percentage(b.words_correct, b.words);
                  difference = aAcc - bAcc;
                }
              }
              return [s, round2(difference)];
            }),
          ),
          daily_breakdown_7d: daily(7),
          daily_breakdown_14d: daily(14),
          daily_breakdown_30d: daily(30),
        },
        context_performance: snapshot.contexts,
        advanced_insights: {
          confidence_accuracy: confidence,
          hint_analysis: {
            total_with_hints: withHints,
            total_without_hints: withoutHints,
            accuracy_with_hints: percentage(withHintsCorrect, withHints),
            accuracy_without_hints: percentage(
              withoutHintsCorrect,
              withoutHints,
            ),
            hint_dependency_pct: percentage(
              withHints,
              withHints + withoutHints,
            ),
          },
          behavioral_metrics: behavior,
        },
      },
    };
  }
}
