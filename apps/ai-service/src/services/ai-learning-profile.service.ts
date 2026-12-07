// Service tổng hợp và lưu trữ hồ sơ năng lực học tập thực tế của người dùng cho AI Tutor.
import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import {
  UserLearningProfile,
  UserLearningProfileDocument,
} from '@apps/ai-service/src/schemas/user-learning-profile.schema';
import {
  AiEvaluationResult,
  AiEvaluationResultDocument,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';

const PROFILE_SYNC_TTL_MS = 5 * 60 * 1000;

function mapScoreOrLevelToCefr(score?: number, rawLevel?: string): string {
  const num = Number(score || 0);
  if (num >= 850) return 'C1';
  if (num >= 650) return 'B2';
  if (num >= 450) return 'B1';
  if (num >= 300) return 'A2';
  if (num > 0) return 'A1';
  const lvl = String(rawLevel || '').trim().toUpperCase();
  if (lvl === 'ADVANCED') return 'C1';
  if (lvl === 'UPPER_INTERMEDIATE') return 'B2';
  if (lvl === 'INTERMEDIATE') return 'B1';
  if (lvl === 'ELEMENTARY') return 'A2';
  return 'A1';
}

@Injectable()
export class AiLearningProfileService {
  private readonly logger = new Logger(AiLearningProfileService.name);

  constructor(
    @InjectModel(UserLearningProfile.name) private readonly profileModel: Model<UserLearningProfileDocument>,
    @InjectModel(AiEvaluationResult.name) private readonly evaluationModel: Model<AiEvaluationResultDocument>,
    @Optional() private readonly discovery?: DiscoveryClientService,
  ) {}

  private isStale(profile: UserLearningProfileDocument | null): boolean {
    if (!profile) return true;
    const updatedAt = profile.last_profile_update ? new Date(profile.last_profile_update).getTime() : 0;
    return !Number.isFinite(updatedAt) || Date.now() - updatedAt > PROFILE_SYNC_TTL_MS;
  }

  private async fetchLiveProfileSnapshot(userId: string) {
    if (!this.discovery || !userId) return null;
    const encodedId = encodeURIComponent(userId);
    const [userRes, weaknessesRes, summaryRes, vocabRes] = await Promise.all([
      this.discovery.callService<any>('user', `/users/profile/${encodedId}`, { timeout: 2500 }).catch(() => null),
      this.discovery.callService<any>('practice', `/practice/analytics/${encodedId}/weaknesses/all?period=30d`, { timeout: 2500 }).catch(() => null),
      this.discovery.callService<any>('practice', `/practice/analytics/${encodedId}/summary?period=30d`, { timeout: 2500 }).catch(() => null),
      this.discovery.callService<any>('vocabulary', `/vocabulary/dashboard/overview/${encodedId}`, { timeout: 2500 }).catch(() => null),
    ]);

    if (!userRes && !weaknessesRes && !summaryRes && !vocabRes) return null;

    const userProfile = userRes?.profile || userRes?.data?.profile || userRes || {};
    const currentScore = Number(
      userProfile?.current_estimated_score ||
        userProfile?.placement_test_score ||
        userProfile?.placement_4skills_test_score ||
        userProfile?.placement_2skills_test_score ||
        0,
    );
    const targetScore = Number(
      userProfile?.target_toeic_score ||
        userProfile?.target_toeic_4skills_score ||
        userProfile?.target_toeic_2skills_score ||
        0,
    );
    const dailyMinutes = Number(userProfile?.learning_goal_minutes_per_day || 30);
    const estimatedLevel = mapScoreOrLevelToCefr(currentScore, userProfile?.estimated_level);

    const weaknessItems: any[] = Array.isArray(weaknessesRes?.weaknesses)
      ? weaknessesRes.weaknesses
      : Array.isArray(weaknessesRes)
        ? weaknessesRes
        : [];
    const weakTopics = [...new Set(
      weaknessItems
        .map((w) => String(w?.display_topic || w?.topic_name || w?.dimension_name || w?.skill || '').trim())
        .filter(Boolean),
    )].slice(0, 6);

    const skillSummaries = summaryRes?.skills || summaryRes?.skill_breakdown || {};
    const strongTopics: string[] = [];
    if (skillSummaries && typeof skillSummaries === 'object') {
      for (const [skillKey, stat] of Object.entries<any>(skillSummaries)) {
        const acc = Number(stat?.accuracy ?? stat?.avg_score ?? 0);
        const count = Number(stat?.total_questions ?? stat?.attempts ?? stat?.total_attempts ?? 0);
        if (count > 0 && acc >= 80) {
          strongTopics.push(`${skillKey.toUpperCase()} (${Math.round(acc)}%)`);
        }
      }
    }

    const vocabSummary = vocabRes?.summary || vocabRes || {};
    const masteredWords = Number(vocabSummary?.mastered_count || 0);
    const totalWords = Number(vocabSummary?.total_words || 0);
    const dueToday = Number(vocabSummary?.due_today_count || 0);
    const activeWeakVocab = Number(vocabSummary?.active_weak_count || 0);
    const topWeakWords: string[] = Array.isArray(vocabRes?.top_weak_words)
      ? vocabRes.top_weak_words
          .map((w: any) => String(w?.word || '').trim())
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const vocabRange =
      totalWords > 0
        ? `${masteredWords} mastered / ${totalWords} learned (${dueToday} due, ${activeWeakVocab} weak)`
        : 'Chưa có dữ liệu từ vựng';

    return {
      estimated_level: estimatedLevel,
      vocabulary_range: vocabRange,
      strong_topics: strongTopics.slice(0, 5),
      weak_topics: weakTopics,
      goals: {
        current_toeic: currentScore,
        target_toeic: targetScore || 650,
        daily_minutes: dailyMinutes,
        due_vocab_today: dueToday,
        active_weak_vocab: activeWeakVocab,
        top_weak_words: topWeakWords,
      },
      last_profile_update: new Date(),
    };
  }

  async getOrCreateProfile(userId: string, forceRefresh = false): Promise<UserLearningProfileDocument> {
    let profile = await this.profileModel.findOne({ user_id: userId });

    if (forceRefresh || this.isStale(profile)) {
      try {
        const snapshot = await this.fetchLiveProfileSnapshot(userId);
        if (snapshot) {
          profile = await this.profileModel.findOneAndUpdate(
            { user_id: userId },
            {
              $set: {
                ...snapshot,
                preferred_learning_style: profile?.preferred_learning_style || 'PRACTICE_WITH_AI',
              },
              $setOnInsert: { user_id: userId },
            },
            { upsert: true, new: true },
          );
          if (profile) return profile;
        }
      } catch (err: unknown) {
        this.logger.warn(
          `[AiLearningProfile] Failed to refresh live profile for ${userId}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        estimated_level: 'A1',
        vocabulary_range: 'Chưa có dữ liệu từ vựng',
        strong_topics: [],
        weak_topics: [],
        preferred_learning_style: 'PRACTICE_WITH_AI',
        goals: { current_toeic: 0, target_toeic: 650, daily_minutes: 30 },
        last_profile_update: new Date(0),
      });
    }
    return profile;
  }

  async buildTutorContextPrompt(userId: string): Promise<string> {
    const profile = await this.getOrCreateProfile(userId);
    const goals = (profile.goals || {}) as Record<string, any>;
    const lines: string[] = [];

    lines.push(`- Trình độ ước tính (CEFR): ${profile.estimated_level || 'Chưa xác định'}`);
    if (Number(goals.current_toeic) > 0 || Number(goals.target_toeic) > 0) {
      lines.push(
        `- Điểm TOEIC: hiện tại ${Number(goals.current_toeic) > 0 ? goals.current_toeic : 'chưa test đầu vào'} | mục tiêu ${goals.target_toeic || 650} (${goals.daily_minutes || 30} phút/ngày)`,
      );
    }
    if (profile.vocabulary_range) {
      lines.push(`- Từ vựng: ${profile.vocabulary_range}`);
    }
    if (Array.isArray(profile.weak_topics) && profile.weak_topics.length > 0) {
      lines.push(`- Điểm yếu cần ưu tiên khắc phục: ${profile.weak_topics.join(', ')}`);
    }
    if (Array.isArray(goals.top_weak_words) && goals.top_weak_words.length > 0) {
      lines.push(`- Từ vựng hay sai gần đây: ${goals.top_weak_words.join(', ')}`);
    }
    if (Array.isArray(profile.strong_topics) && profile.strong_topics.length > 0) {
      lines.push(`- Điểm mạnh hiện tại: ${profile.strong_topics.join(', ')}`);
    }

    return lines.join('\n');
  }

  async getMyProfile(userId: string) {
    const profile = await this.getOrCreateProfile(userId, true);
    const recentEvaluations = await this.evaluationModel
      .find({ user_id: userId })
      .sort({ created_at: -1 })
      .limit(5)
      .exec();

    return {
      profile,
      recent_evaluations_summary: recentEvaluations.map((e) => ({
        type: e.evaluation_type,
        overall_score: e.output_data?.overall_score,
        estimated_band: e.output_data?.estimated_band,
        created_at: (e as any).created_at,
      })),
    };
  }
}
