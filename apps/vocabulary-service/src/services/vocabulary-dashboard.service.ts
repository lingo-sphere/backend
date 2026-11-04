/**
 * @file vocabulary-dashboard.service.ts
 * @description Service tổng hợp dữ liệu phân tích học tập (Learning Analytics) cho Vocabulary Dashboard
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserVocabularyProgress, UserVocabularyProgressModel } from '../schemas/user-vocabulary-progress.schema';
import { ReviewSession, ReviewSessionModel } from '../schemas/review-session.schema';
import { UserWrongWord, UserWrongWordModel } from '../schemas/user-wrong-word.schema';
import { Vocabulary, VocabularyModel } from '../schemas/vocabulary.schema';
import { ValidateObjectId } from '@libs/common/src';

export interface DashboardOverviewResponse {
  summary: {
    total_words: number;
    mastered_count: number;
    learning_count: number;
    new_count: number;
    net_retained_words: number;
    due_today_count: number;
    overdue_count: number;
    retention_rate_30d: number;
    net_mastered_growth_30d: number;
    active_weak_count: number;
    recovered_weak_count: number;
  };
  memory_strength: {
    deep_memory: { count: number; percentage: number }; // interval >= 30d
    stable: { count: number; percentage: number };      // 7 <= interval < 30d
    learning: { count: number; percentage: number };    // 1 <= interval < 7d
    fragile: { count: number; percentage: number };     // interval < 1d or new
  };
  cefr_breakdown: Record<string, { total: number; mastered: number; learning: number }>;
  activity_30d: Array<{ date: string; reviews_count: number; accuracy: number }>;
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

  constructor(
    @InjectModel(UserVocabularyProgress.name)
    private readonly progressModel: UserVocabularyProgressModel,
    @InjectModel(ReviewSession.name)
    private readonly sessionModel: ReviewSessionModel,
    @InjectModel(UserWrongWord.name)
    private readonly wrongWordModel: UserWrongWordModel,
    @InjectModel(Vocabulary.name)
    private readonly vocabModel: VocabularyModel,
  ) {}

  @ValidateObjectId()
  async getDashboardOverview(userId: string): Promise<DashboardOverviewResponse> {
    const now = new Date();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // 1. Lấy toàn bộ progress của user kèm populate từ vựng gốc
    const progressItems = await this.progressModel
      .find({ user_id: userId, isDeleted: { $ne: true } })
      .populate('lexical_item_id')
      .lean()
      .exec();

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

    const cefrMap: Record<string, { total: number; mastered: number; learning: number }> = {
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
        const daysElapsed = Math.max(0, (now.getTime() - new Date(item.last_reviewed_at).getTime()) / (24 * 3600 * 1000));
        const stability = Math.max(1, item.stability || interval);
        const r = Math.exp(-daysElapsed / stability);
        estimatedRetainedSum += r;
      } else if (isMastered) {
        estimatedRetainedSum += 0.9;
      } else {
        estimatedRetainedSum += 0.4;
      }

      // Phân bổ theo CEFR
      const vocabDoc = item.lexical_item_id as any;
      const level = (vocabDoc?.cefr_level || '').toUpperCase();
      if (level && cefrMap[level]) {
        cefrMap[level].total++;
        if (isMastered) cefrMap[level].mastered++;
        else if (isLearning) cefrMap[level].learning++;
      }
    }

    const netRetainedWords = Math.round(estimatedRetainedSum);

    // 2. Query 30 ngày qua từ review_sessions
    const pastSessions = await this.sessionModel
      .find({
        user_id: userId,
        $or: [
          { started_at: { $gte: thirtyDaysAgo } },
          { created_at: { $gte: thirtyDaysAgo } } as any,
        ],
      })
      .lean()
      .exec();

    let totalCards30d = 0;
    let totalCorrect30d = 0;

    // Nhóm theo ngày (YYYY-MM-DD)
    const dailyMap: Record<string, { reviews: number; correct: number }> = {};
    for (let d = 29; d >= 0; d--) {
      const dayDate = new Date(Date.now() - d * 24 * 60 * 60 * 1000);
      const key = dayDate.toISOString().split('T')[0];
      dailyMap[key] = { reviews: 0, correct: 0 };
    }

    for (const session of pastSessions) {
      const cards = session.cards_reviewed || session.total_cards || 0;
      const correct = session.correct_count || 0;
      totalCards30d += cards;
      totalCorrect30d += correct;

      const sessionDate = (session as any).created_at || (session as any).started_at;
      if (sessionDate) {
        const key = new Date(sessionDate).toISOString().split('T')[0];
        if (dailyMap[key]) {
          dailyMap[key].reviews += cards;
          dailyMap[key].correct += correct;
        }
      }
    }

    const retentionRate30d = totalCards30d > 0
      ? Math.round((totalCorrect30d / totalCards30d) * 100)
      : 100;

    const activity30d = Object.entries(dailyMap).map(([date, data]) => ({
      date,
      reviews_count: data.reviews,
      accuracy: data.reviews > 0 ? Math.round((data.correct / data.reviews) * 100) : 0,
    }));

    // 3. Query User Wrong Words (Từ yếu & phục hồi)
    const wrongWordsList = await this.wrongWordModel
      .find({ user_id: userId, isDeleted: false })
      .populate('lexical_item_id')
      .lean()
      .exec();

    let activeWeakCount = 0;
    let recoveredWeakCount = 0;
    const topWeakList: Array<any> = [];

    for (const item of wrongWordsList) {
      if (item.status === 'RECOVERED') {
        recoveredWeakCount++;
      } else {
        activeWeakCount++;
        const vocab = item.lexical_item_id as any;
        if (vocab) {
          const wrongCount = item.wrong_count || 1;
          const consecutive = item.consecutive_correct || 0;
          // Priority score: càng sai nhiều và ít đúng liên tiếp thì điểm ưu tiên cứu càng cao
          const priorityScore = wrongCount * 20 - consecutive * 10;

          // Lấy nghĩa đầu tiên
          const meaningVi = vocab.meanings?.[0]?.meaning_vi || vocab.meaning || '';

          topWeakList.push({
            lexical_item_id: String(vocab._id || item.lexical_item_id),
            word: vocab.word || '',
            ipa: vocab.p || vocab.pronunciation || '',
            part_of_speech: vocab.meanings?.[0]?.part_of_speech || '',
            meaning_vi: meaningVi,
            wrong_count: wrongCount,
            consecutive_correct: consecutive,
            last_wrong_at: (item as any).updatedAt || (item as any).last_wrong_at,
            rescue_priority_score: priorityScore,
          });
        }
      }
    }

    // Sắp xếp từ yếu theo rescue_priority_score giảm dần, lấy top 8
    topWeakList.sort((a, b) => b.rescue_priority_score - a.rescue_priority_score);
    const topWeakWords = topWeakList.slice(0, 8);

    // Tính % cho memory strength
    const calcPct = (count: number) => (totalWords > 0 ? Math.round((count / totalWords) * 100) : 0);

    return {
      summary: {
        total_words: totalWords,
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
        deep_memory: { count: deepMemoryCount, percentage: calcPct(deepMemoryCount) },
        stable: { count: stableCount, percentage: calcPct(stableCount) },
        learning: { count: shortLearningCount, percentage: calcPct(shortLearningCount) },
        fragile: { count: fragileCount, percentage: calcPct(fragileCount) },
      },
      cefr_breakdown: cefrMap,
      activity_30d: activity30d,
      top_weak_words: topWeakWords,
    };
  }
}
