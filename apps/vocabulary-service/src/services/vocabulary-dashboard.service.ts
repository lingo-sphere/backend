import { readVocabularyMap } from './vocabulary-reader';
/**
 * @file vocabulary-dashboard.service.ts
 * @description Service tổng hợp dữ liệu phân tích học tập (Learning Analytics) cho Vocabulary Dashboard
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  UserVocabularyProgress,
  UserVocabularyProgressModel,
} from '../schemas/user-vocabulary-progress.schema';
import {
  ReviewSession,
  ReviewSessionModel,
} from '../schemas/review-session.schema';
import {
  UserWrongWord,
  UserWrongWordModel,
} from '../schemas/user-wrong-word.schema';
import { Vocabulary, VocabularyModel } from '../schemas/vocabulary.schema';
import { ValidateObjectId } from '@libs/common/src';

export interface DashboardOverviewResponse {
  selected_period: string;
  period_summary: { attempts: number; tested: number; correct: number; accuracy: number | null };
  activity_period: Array<{ date: string; reviews_count: number; accuracy: number | null }>;
  summary: {
    total_words: number;
    unique_words: number;
    mastered_count: number;
    learning_count: number;
    new_count: number;
    net_retained_words: number;
    due_today_count: number;
    overdue_count: number;
    retention_rate_30d: number | null;
    net_mastered_growth_30d: number;
    active_weak_count: number;
    recovered_weak_count: number;
  };
  memory_strength: {
    deep_memory: { count: number; percentage: number }; // interval >= 30d
    stable: { count: number; percentage: number }; // 7 <= interval < 30d
    learning: { count: number; percentage: number }; // 1 <= interval < 7d
    fragile: { count: number; percentage: number }; // interval < 1d or new
  };
  cefr_breakdown: Record<
    string,
    { total: number; mastered: number; learning: number }
  >;
  activity_30d: Array<{
    date: string;
    reviews_count: number;
    accuracy: number | null;
  }>;
  top_weak_words: Array<{
    lexical_item_id: string;
    word: string;
    ipa?: string;
    part_of_speech?: string;
    meaning_vi?: string;
    wrong_count: number;
    consecutive_correct: number;
    last_wrong_at?: Date;
    rescue_priority_score: number;
  }>;
}

@Injectable()
export class VocabularyDashboardService {
  private readonly logger = new Logger(VocabularyDashboardService.name);

  constructor(
    @InjectModel(UserVocabularyProgress.name)
    private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(ReviewSession.name)
    private readonly sessionModel: ReviewSessionModel,
    @InjectModel(UserWrongWord.name)
    private readonly wrongWordModel: UserWrongWordModel,
    @InjectModel(Vocabulary.name)
    private readonly vocabModel: VocabularyModel,
  ) { }

  @ValidateObjectId()
  async getDashboardOverview(
    userId: string,
    requestedPeriod = '30d',
  ): Promise<DashboardOverviewResponse> {
    const now = new Date();
    const period = ['today', '7d', '30d', '90d', 'all'].includes(requestedPeriod) ? requestedPeriod : '30d';
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // 1. Lấy toàn bộ progress của user kèm populate từ vựng gốc
    const progressItems = await this.progressModel
      .find({ user_id: userId, isDeleted: { $ne: true } })
      .lean()
      .exec();

    const progressWords = await readVocabularyMap(
      this.progressModel.db,
      progressItems.map((item) => String(item.lexical_item_id)),
    );
    for (const item of progressItems)
      item.lexical_item_id = (progressWords.get(String(item.lexical_item_id)) ||
        (item as any).custom_snapshot) as any;
    const totalWords = progressItems.length;

    let masteredCount = 0;
    let learningCount = 0;
    let newCount = 0;
    let dueTodayCount = 0;
    let overdueCount = 0;
    let deepMemoryCount = 0;
    let stableCount = 0;
    let shortLearningCount = 0;
    let fragileCount = 0;
    let estimatedRetainedSum = 0;
    let netMasteredGrowth30d = 0;

    const cefrMap: Record<
      string,
      { total: number; mastered: number; learning: number }
    > = {
      A1: { total: 0, mastered: 0, learning: 0 },
      A2: { total: 0, mastered: 0, learning: 0 },
      B1: { total: 0, mastered: 0, learning: 0 },
      B2: { total: 0, mastered: 0, learning: 0 },
      C1: { total: 0, mastered: 0, learning: 0 },
      C2: { total: 0, mastered: 0, learning: 0 },
    };

    for (const item of progressItems) {
      const interval = item.interval_days || 0;
      const reps = item.repetitions || 0;
      const status = item.status;
      const isMastered = status === 'MASTERED' || interval >= 21;
      const isLearning = status === 'LEARNING' || (interval > 0 && !isMastered);
      const isNew = status === 'NEW' || (reps === 0 && interval === 0);

      if (isMastered) masteredCount++;
      else if (isLearning) learningCount++;
      else newCount++;

      // Due dates
      if (item.due_at) {
        const dueDate = new Date(item.due_at);
        if (dueDate <= now) dueTodayCount++;
        if (dueDate < oneDayAgo) overdueCount++;
      }

      // Mastered trong 30 ngày qua
      if (item.mastered_at && new Date(item.mastered_at) >= thirtyDaysAgo) {
        netMasteredGrowth30d++;
      }

      // Memory Strength phân tầng
      if (interval >= 30) deepMemoryCount++;
      else if (interval >= 7) stableCount++;
      else if (interval >= 1) shortLearningCount++;
      else fragileCount++;

      // Retained estimation: R = e^(-delta_t / S)
      if (interval > 0 && item.last_reviewed_at) {
        const daysElapsed = Math.max(
          0,
          (now.getTime() - new Date(item.last_reviewed_at).getTime()) /
          (24 * 3600 * 1000),
        );
        const stability = Math.max(1, item.stability || interval);
        const r = Math.exp(-daysElapsed / stability);
        estimatedRetainedSum += r;
      } else if (isMastered) {
        estimatedRetainedSum += 0.9;
      } else if (interval === 0 && reps === 0) {
        estimatedRetainedSum += 0;
      } else {
        estimatedRetainedSum += 0.4;
      }

      // Phân bổ theo CEFR
      const vocabDoc = item.lexical_item_id as any;
      const level = (vocabDoc?.l || vocabDoc?.cefr_level || '').toUpperCase();
      if (level && cefrMap[level]) {
        cefrMap[level].total++;
        if (isMastered) cefrMap[level].mastered++;
        else if (isLearning) cefrMap[level].learning++;
      }
    }

    const netRetainedWords = Math.round(estimatedRetainedSum);

    // Daily records contain accepted attempts, including unfinished sessions.
    const dailyMap: Record<
      string,
      { reviews: number; tested: number; correct: number }
    > = {};
    for (let d = 29; d >= 0; d--) {
      const key = new Date(Date.now() - d * 86400000).toLocaleDateString(
        'sv-SE',
        { timeZone: 'Asia/Ho_Chi_Minh' },
      );
      dailyMap[key] = { reviews: 0, tested: 0, correct: 0 };
    }
    const days = period === 'today' ? 1 : period === '7d' ? 7 : period === '90d' ? 90 : 30;
    const periodStart = period === 'all' ? null : new Date(Date.now() - (days - 1) * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const periodEnd = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const activityStart = periodStart === null ? null :
      (periodStart < Object.keys(dailyMap)[0] ? periodStart : Object.keys(dailyMap)[0]);
    const dailyRows = await this.progressModel.db
      .collection('vocabulary_daily_stats')
      .find({ user_id: userId, date: { ...(activityStart ? { $gte: activityStart } : {}), $lte: periodEnd } })
      .toArray();
    let totalCards30d = 0,
      totalCorrect30d = 0;
    for (const day of dailyRows) {
      if (!dailyMap[day.date]) continue;
      const tested = day.quiz_attempts || 0,
        correct = day.quiz_correct || 0;
      totalCards30d += tested;
      totalCorrect30d += correct;
      dailyMap[day.date] = { reviews: day.attempts || 0, tested, correct };
    }
    const retentionRate30d = totalCards30d
      ? Math.round((totalCorrect30d / totalCards30d) * 100)
      : null;
    const activity30d = Object.entries(dailyMap).map(([date, data]) => ({
      date,
      reviews_count: data.reviews,
      accuracy: data.tested
        ? Math.round((data.correct / data.tested) * 100)
        : null,
    }));

    const periodRows = dailyRows
      .filter((row) => (!periodStart || row.date >= periodStart) && row.date <= periodEnd)
      .sort((a, b) => a.date.localeCompare(b.date));
    const periodMap = new Map<string, { reviews: number; tested: number; correct: number }>();
    if (period !== 'all') for (let d = days - 1; d >= 0; d--) {
      const key = new Date(Date.now() - d * 86400000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      periodMap.set(key, { reviews: 0, tested: 0, correct: 0 });
    }
    for (const row of periodRows) {
      const day = periodMap.get(row.date) || { reviews: 0, tested: 0, correct: 0 };
      day.reviews += row.attempts || 0; day.tested += row.quiz_attempts || 0; day.correct += row.quiz_correct || 0;
      periodMap.set(row.date, day);
    }
    const periodTotals = [...periodMap.values()].reduce((a, x) => ({ attempts: a.attempts + x.reviews, tested: a.tested + x.tested, correct: a.correct + x.correct }), { attempts: 0, tested: 0, correct: 0 });
    const activityPeriod = [...periodMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, day]) => ({ date, reviews_count: day.reviews, accuracy: day.tested ? Math.round(day.correct / day.tested * 100) : null }));

    // 3. Query User Wrong Words (Từ yếu & phục hồi)
    const wrongWordsList = await this.wrongWordModel
      .find({ user_id: userId, isDeleted: false })
      .lean()
      .exec();

    const weakWords = await readVocabularyMap(
      this.progressModel.db,
      wrongWordsList.map((item) => String(item.lexical_item_id)),
    );
    let activeWeakCount = 0;
    let recoveredWeakCount = 0;
    const topWeakList: Array<any> = [];

    for (const item of wrongWordsList) {
      const rawLexicalId =
        typeof item.lexical_item_id === 'string'
          ? item.lexical_item_id
          : (item.lexical_item_id as any)?._id
            ? String((item.lexical_item_id as any)._id)
            : item.lexical_item_id && String(item.lexical_item_id) !== '[object Object]'
              ? String(item.lexical_item_id)
              : '';
      const vocab = (weakWords.get(rawLexicalId) ||
        (item as any).custom_snapshot) as any;

      if (item.status === 'RECOVERED') {
        recoveredWeakCount++;
      } else {
        activeWeakCount++;
        if (vocab) {
          const wrongCount = item.wrong_count || 1;
          const consecutive = item.consecutive_correct || 0;
          // Priority score: càng sai nhiều và ít đúng liên tiếp thì điểm ưu tiên cứu càng cao
          const priorityScore = wrongCount * 20 - consecutive * 10;

          // Lấy nghĩa đầu tiên
          const meaning = vocab.m?.[item.meaning_index ?? 0];
          const meaningVi = meaning?.sm || meaning?.d || '';

          topWeakList.push({
            lexical_item_id: String(vocab._id || rawLexicalId || item._id || ''),
            word: vocab.w || '',
            ipa: vocab.p || vocab.pronunciation || '',
            part_of_speech: meaning?.p || '',
            meaning_vi: meaningVi,
            wrong_count: wrongCount,
            consecutive_correct: consecutive,
            last_wrong_at:
              (item as any).updatedAt || (item as any).last_wrong_at,
            rescue_priority_score: priorityScore,
          });
        }
      }
    }

    // Sắp xếp từ yếu theo rescue_priority_score giảm dần, lấy top 8
    topWeakList.sort(
      (a, b) => b.rescue_priority_score - a.rescue_priority_score,
    );
    const topWeakWords = topWeakList.slice(0, 8);

    // Tính % cho memory strength
    const calcPct = (count: number) =>
      totalWords > 0 ? Math.round((count / totalWords) * 100) : 0;

    return {
      selected_period: period,
      period_summary: { ...periodTotals, accuracy: periodTotals.tested ? Math.round(periodTotals.correct / periodTotals.tested * 100) : null },
      activity_period: activityPeriod,
      summary: {
        total_words: totalWords,
        unique_words: new Set(
          progressItems.map((item: any) =>
            String(
              item.lexical_item_id?._id ||
              item.custom_snapshot?._id ||
              item._id,
            ),
          ),
        ).size,
        mastered_count: masteredCount,
        learning_count: learningCount,
        new_count: newCount,
        net_retained_words: netRetainedWords,
        due_today_count: dueTodayCount,
        overdue_count: overdueCount,
        retention_rate_30d: retentionRate30d,
        net_mastered_growth_30d: netMasteredGrowth30d,
        active_weak_count: activeWeakCount,
        recovered_weak_count: recoveredWeakCount,
      },
      memory_strength: {
        deep_memory: {
          count: deepMemoryCount,
          percentage: calcPct(deepMemoryCount),
        },
        stable: { count: stableCount, percentage: calcPct(stableCount) },
        learning: {
          count: shortLearningCount,
          percentage: calcPct(shortLearningCount),
        },
        fragile: { count: fragileCount, percentage: calcPct(fragileCount) },
      },
      cefr_breakdown: cefrMap,
      activity_30d: activity30d,
      top_weak_words: topWeakWords,
    };
  }
}
