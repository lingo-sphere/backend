/**
 * @file ai-learning-profile.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-learning-profile
 */

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  UserLearningProfile,
  UserLearningProfileDocument,
} from '@apps/ai-service/src/schemas/user-learning-profile.schema';
import {
  AiEvaluationResult,
  AiEvaluationResultDocument,
} from '@apps/ai-service/src/schemas/ai-evaluation-result.schema';

@Injectable()
export class AiLearningProfileService {
  private readonly logger = new Logger(AiLearningProfileService.name);

  constructor(
    @InjectModel(UserLearningProfile.name) private readonly profileModel: Model<UserLearningProfileDocument>,
    @InjectModel(AiEvaluationResult.name) private readonly evaluationModel: Model<AiEvaluationResultDocument>,
  ) {}

  async getOrCreateProfile(userId: string): Promise<UserLearningProfileDocument> {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        estimated_level: 'B1',
        vocabulary_range: '1500-2500 words',
        strong_topics: ['Daily Communication', 'Travel'],
        weak_topics: ['Business Finance', 'Contract Terms', 'TOEIC Part 7'],
        preferred_learning_style: 'PRACTICE_WITH_AI',
      });
    }
    return profile;
  }

  async getMyProfile(userId: string) {
    const profile = await this.getOrCreateProfile(userId);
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
