import { ClientSession } from 'mongoose';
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

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  UserWeakness,
  UserWeaknessModel,
  WeaknessType,
} from '../schemas/user-weakness.schema';

export interface TrackWeaknessInput {
  userId: string;
  weaknessType: WeaknessType;
  targetId: string;
  topicName?: string;
  isCorrect: boolean;
  cefrLevel?: string;
  domain?: string;
}

export interface GetWeaknessesResult {
  grammarWeaknesses: UserWeakness[];
  contextWeaknesses: UserWeakness[];
  allWeaknesses: UserWeakness[];
}

@Injectable()
export class UserWeaknessService {
  private readonly logger = new Logger(UserWeaknessService.name);

  constructor(
    @InjectModel(UserWeakness.name)
    private readonly weaknessModel: UserWeaknessModel,
  ) {}

  /**
   * Track a weakness (create or update)
   */
  async track(
    input: TrackWeaknessInput,
    session?: ClientSession,
  ): Promise<void> {
    await this.record(input, true, session);
  }

  // A correct answer is also an attempt: update both counters and history.
  async updateTrend(
    userId: string,
    weaknessType: WeaknessType,
    targetId: string,
    isCorrect: boolean,
    domain?: string,
  ): Promise<void> {
    await this.record(
      { userId, weaknessType, targetId, isCorrect, domain },
      false,
    );
  }

  private async record(
    input: TrackWeaknessInput,
    upsert: boolean,
    session?: ClientSession,
  ) {
    const {
      userId,
      weaknessType,
      targetId,
      isCorrect,
      topicName,
      cefrLevel,
      domain,
    } = input;
    const now = new Date();
    // Legacy arrays mix inverted and non-inverted booleans. Never invert them blindly.
    // Only version 2 history has a defined meaning: true = correct.
    const last5 = {
      $slice: [
        {
          $concatArrays: [
            {
              $cond: [
                { $eq: ['$history_version', 2] },
                { $ifNull: ['$last_5_attempts', []] },
                [],
              ],
            },
            [isCorrect],
          ],
        },
        -5,
      ],
    };
    const update = (allowUpsert: boolean) => this.weaknessModel.updateOne(
      {
        user_id: userId,
        weakness_type: weaknessType,
        target_id: targetId,
        ...(!upsert ? { isDeleted: { $ne: true } } : {}),
      },
      [
        {
          $set: {
            user_id: { $literal: userId },
            weakness_type: { $literal: weaknessType },
            target_id: { $literal: targetId },
            total_attempts: { $add: [{ $ifNull: ['$total_attempts', 0] }, 1] },
            total_mistakes: {
              $add: [{ $ifNull: ['$total_mistakes', 0] }, isCorrect ? 0 : 1],
            },
            stats_version: {
              $ifNull: [
                '$stats_version',
                {
                  $cond: [
                    { $gt: [{ $ifNull: ['$total_attempts', 0] }, 0] },
                    1,
                    2,
                  ],
                },
              ],
            },
            last_5_attempts: last5,
            history_version: 2,
            isDeleted: false,
            created_at: { $ifNull: ['$created_at', now] },
            updated_at: now,
            ...(!isCorrect
              ? {
                  last_mistake_at: now,
                  first_mistake_at: { $ifNull: ['$first_mistake_at', now] },
                }
              : {}),
            ...(topicName ? { topic_name: { $literal: topicName } } : {}),
            ...(cefrLevel ? { cefr_level: { $literal: cefrLevel } } : {}),
            ...(domain
              ? {
                  domain: {
                    $cond: [
                      {
                        $or: [
                          { $eq: [{ $ifNull: ['$domain', domain] }, domain] },
                          { $eq: ['$total_attempts', 0] },
                        ],
                      },
                      domain,
                      'mixed',
                    ],
                  },
                }
              : {}),
          },
        },
        {
          $set: {
            accuracy_rate: {
              $round: [
                {
                  $multiply: [
                    {
                      $divide: [
                        { $subtract: ['$total_attempts', '$total_mistakes'] },
                        '$total_attempts',
                      ],
                    },
                    100,
                  ],
                },
                0,
              ],
            },
          },
        },
        {
          $set: {
            priority: {
              $round: [
                {
                  $add: [
                    {
                      $multiply: [
                        {
                          $subtract: [1, { $divide: ['$accuracy_rate', 100] }],
                        },
                        50,
                      ],
                    },
                    {
                      $multiply: [
                        {
                          $max: [
                            0,
                            {
                              $subtract: [
                                1,
                                {
                                  $divide: [
                                    {
                                      $subtract: [
                                        now,
                                        {
                                          $ifNull: [
                                            '$last_mistake_at',
                                            new Date(0),
                                          ],
                                        },
                                      ],
                                    },
                                    604800000,
                                  ],
                                },
                              ],
                            },
                          ],
                        },
                        30,
                      ],
                    },
                    {
                      $multiply: [
                        { $min: [{ $divide: ['$total_mistakes', 10] }, 1] },
                        20,
                      ],
                    },
                  ],
                },
                0,
              ],
            },
            trend: {
              $cond: [
                { $lt: [{ $size: '$last_5_attempts' }, 5] },
                'STABLE',
                {
                  $let: {
                    vars: {
                      recent: {
                        $avg: {
                          $map: {
                            input: { $slice: ['$last_5_attempts', -3] },
                            as: 'v',
                            in: { $cond: ['$$v', 1, 0] },
                          },
                        },
                      },
                      older: {
                        $avg: {
                          $map: {
                            input: { $slice: ['$last_5_attempts', 2] },
                            as: 'v',
                            in: { $cond: ['$$v', 1, 0] },
                          },
                        },
                      },
                    },
                    in: {
                      $switch: {
                        branches: [
                          {
                            case: { $gt: ['$$recent', '$$older'] },
                            then: 'IMPROVING',
                          },
                          {
                            case: { $lt: ['$$recent', '$$older'] },
                            then: 'DECLINING',
                          },
                        ],
                        default: 'STABLE',
                      },
                    },
                  },
                },
              ],
            },
          },
        },
      ],
      { upsert: allowUpsert, session },
    );
    try {
      await update(upsert);
    } catch (error) {
      if (!upsert || error?.code !== 11000) throw error;
      if (session) {
        // A duplicate-key error aborts the transaction. Retry the whole unit of
        // work through withTransaction, rather than continuing an aborted session.
        error.addErrorLabel?.('TransientTransactionError');
        throw error;
      }
      // Another request inserted this exact unique topic first. Its failed
      // competitor applied no increment, so increment the existing row once.
      await update(false);
    }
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

    const grammarWeaknesses = weaknesses.filter(
      (w) => w.weakness_type === 'grammar',
    );
    const contextWeaknesses = weaknesses.filter(
      (w) => w.weakness_type === 'context',
    );

    return {
      grammarWeaknesses,
      contextWeaknesses,
      allWeaknesses: weaknesses,
    };
  }

  /**
   * Get top N weaknesses sorted by priority
   */
  async getTopWeaknesses(
    userId: string,
    limit: number = 10,
  ): Promise<UserWeakness[]> {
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
  async remove(
    userId: string,
    weaknessType: WeaknessType,
    targetId: string,
  ): Promise<void> {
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
}
