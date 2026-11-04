/**
 * @file user-weakness.service.ts
 * =============================================================================
 * SERVICE - USER WEAKNESS TRACKING
 * =============================================================================
 *
 * ENGLISH:
 *   Service managing per-topic weakness tracking for users.
 *   Each document = one weakness topic being monitored.
 *   Replaces embedded weakness arrays inside user_practice_profiles.
 *
 * VIETNAMESE:
 *   Service quản lý theo dõi điểm yếu theo topic cho user.
 *   Mỗi document = 1 topic đang được theo dõi.
 *
 * =============================================================================
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { differenceInDays } from 'date-fns';
import { UserWeakness, UserWeaknessModel, WeaknessType } from '../schemas/user-weakness.schema';

export interface TrackWeaknessInput {
  userId: string;
  weaknessType: WeaknessType;
  targetId: string;
  topicName?: string;
  isCorrect: boolean;
  cefrLevel?: string;
}

export interface GetWeaknessesResult {
  grammarWeaknesses: UserWeakness[];
  contextWeaknesses: UserWeakness[];
  allWeaknesses: UserWeakness[];
}

@Injectable()
export class UserWeaknessService {

  constructor(
    @InjectModel(UserWeakness.name)
    private readonly weaknessModel: UserWeaknessModel,
  ) {}

  /**
   * Track a weakness (create or update)
   */
  async track(input: TrackWeaknessInput): Promise<void> {
    const { userId, weaknessType, targetId, topicName, isCorrect, cefrLevel } = input;

    const existing = await this.weaknessModel.findOne({
      user_id: userId,
      weakness_type: weaknessType,
      target_id: targetId,
      isDeleted: { $ne: true },
    }).lean();

    if (existing) {
      // Update existing weakness
      const newTotalAttempts = (existing.total_attempts || 0) + 1;
      const newTotalMistakes = isCorrect
        ? existing.total_mistakes || 0
        : (existing.total_mistakes || 0) + 1;
      const newAccuracy = newTotalAttempts > 0
        ? Math.round(((newTotalAttempts - newTotalMistakes) / newTotalAttempts) * 100)
        : 0;

      // Calculate priority
      const priority = this.calculatePriority(newAccuracy, newTotalMistakes, existing.last_mistake_at);

      // Update last 5 attempts
      const last5 = [...(existing.last_5_attempts || []), !isCorrect].slice(-5);

      await this.weaknessModel.updateOne(
        { _id: existing._id },
        {
          $set: {
            total_attempts: newTotalAttempts,
            total_mistakes: newTotalMistakes,
            accuracy_rate: newAccuracy,
            priority,
            trend: this.calculateTrend(last5),
            last_5_attempts: last5,
            ...(!isCorrect ? { last_mistake_at: new Date() } : {}),
            ...(topicName ? { topic_name: topicName } : {}),
          },
        },
      );
    } else {
      // Create new weakness
      const newWeakness = {
        user_id: userId,
        weakness_type: weaknessType,
        target_id: targetId,
        topic_name: topicName,
        total_attempts: 1,
        total_mistakes: isCorrect ? 0 : 1,
        accuracy_rate: isCorrect ? 100 : 0,
        priority: isCorrect ? 0 : 70,
        trend: 'STABLE' as const,
        last_5_attempts: [!isCorrect],
        first_mistake_at: !isCorrect ? new Date() : undefined,
        last_mistake_at: !isCorrect ? new Date() : undefined,
        cefr_level: cefrLevel,
      };

      await this.weaknessModel.create(newWeakness);
    }
  }

  /**
   * Update trend when user gets correct answer
   */
  async updateTrend(userId: string, weaknessType: WeaknessType, targetId: string, isCorrect: boolean): Promise<void> {
    const existing = await this.weaknessModel.findOne({
      user_id: userId,
      weakness_type: weaknessType,
      target_id: targetId,
      isDeleted: { $ne: true },
    }).lean();

    if (!existing) return;

    const last5 = [...(existing.last_5_attempts || []), isCorrect].slice(-5);
    const priority = this.calculatePriority(
      existing.accuracy_rate || 0,
      existing.total_mistakes || 0,
      existing.last_mistake_at,
    );

    await this.weaknessModel.updateOne(
      { _id: existing._id },
      {
        $set: {
          trend: this.calculateTrend(last5),
          last_5_attempts: last5,
          priority,
        },
      },
    );
  }

  /**
   * Get all weaknesses for a user
   */
  async getUserWeaknesses(userId: string): Promise<GetWeaknessesResult> {
    const weaknesses = await this.weaknessModel
      .find({
        user_id: userId,
        isDeleted: { $ne: true },
      })
      .lean();

    const grammarWeaknesses = weaknesses.filter((w) => w.weakness_type === 'grammar');
    const contextWeaknesses = weaknesses.filter((w) => w.weakness_type === 'context');

    return {
      grammarWeaknesses,
      contextWeaknesses,
      allWeaknesses: weaknesses,
    };
  }

  /**
   * Get top N weaknesses sorted by priority
   */
  async getTopWeaknesses(userId: string, limit: number = 10): Promise<UserWeakness[]> {
    return this.weaknessModel
      .find({
        user_id: userId,
        isDeleted: { $ne: true },
        total_mistakes: { $gt: 0 }, // Only include topics with mistakes
      })
      .sort({ priority: -1 })
      .limit(limit)
      .lean();
  }

  /**
   * Remove weakness (when user masters it)
   */
  async remove(userId: string, weaknessType: WeaknessType, targetId: string): Promise<void> {
    await this.weaknessModel.updateOne(
      {
        user_id: userId,
        weakness_type: weaknessType,
        target_id: targetId,
      },
      {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
        },
      },
    );
  }

  /**
   * Calculate priority for a weakness
   * Formula: (1 - accuracy) * 50 + recency_bonus * 30 + frequency_bonus * 20
   */
  private calculatePriority(
    accuracyRate: number,
    totalMistakes: number,
    lastMistakeAt?: Date,
  ): number {
    const accuracyScore = (1 - (accuracyRate || 0) / 100) * 50;

    // Recency bonus: mới sai gần đây = bonus cao hơn
    let recencyBonus = 0;
    if (lastMistakeAt) {
      const daysSince = differenceInDays(new Date(), lastMistakeAt);
      recencyBonus = Math.max(0, (7 - daysSince) / 7) * 30;
    }

    // Frequency bonus: sai nhiều = bonus cao hơn
    const frequencyBonus = Math.min((totalMistakes || 0) / 10, 1) * 20;

    return Math.round(accuracyScore + recencyBonus + frequencyBonus);
  }

  /**
   * Calculate trend from last 5 attempts
   */
  private calculateTrend(last5Attempts: boolean[]): 'IMPROVING' | 'STABLE' | 'DECLINING' {
    if (last5Attempts.length < 3) return 'STABLE';

    const recent = last5Attempts.slice(-3);
    const older = last5Attempts.slice(-5, -3);

    const recentCorrect = recent.filter((a) => a).length;
    const olderCorrect = older.filter((a) => a).length;

    if (recentCorrect > olderCorrect) return 'IMPROVING';
    if (recentCorrect < olderCorrect) return 'DECLINING';
    return 'STABLE';
  }
}
