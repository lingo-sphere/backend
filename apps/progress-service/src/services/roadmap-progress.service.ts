// Service theo dõi tiến độ hoàn thành lộ trình học tập cá nhân hóa và các cột mốc checkpoint.

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { UserRoadmapProgress, UserRoadmapProgressModel } from '@apps/progress-service/src/schemas/user-roadmap-progress.schema';

@Injectable()
export class RoadmapProgressService {
  constructor(
    @InjectModel(UserRoadmapProgress.name) private readonly roadmapProgressModel: UserRoadmapProgressModel,
  ) {}

  async enrollRoadmap(userId: string, dto: {
    roadmap_id: string;
    roadmap_title?: string;
    baseline_score?: Record<string, unknown>;
    target_score?: number;
  }) {
    const { roadmap_id, roadmap_title, baseline_score = {}, target_score = 750 } = dto;
    let record = await this.roadmapProgressModel.findOne({ user_id: userId, roadmap_id });

    const baselineTotal = Number(baseline_score?.total ?? baseline_score?.placement_test_score ?? 0);
    const todayStr = new Date().toISOString().split('T')[0];

    if (!record) {
      record = await this.roadmapProgressModel.create({
        user_id: userId,
        roadmap_id,
        roadmap_title: roadmap_title || 'Lộ trình TOEIC Cá nhân hóa',
        current_stage_order: 1,
        status: 'IN_PROGRESS',
        baseline_score: {
          total: baselineTotal,
          listening: Number(baseline_score?.listening || baseline_score?.placement_listening_score || 0),
          reading: Number(baseline_score?.reading || baseline_score?.placement_reading_score || 0),
          speaking: Number(baseline_score?.speaking || baseline_score?.placement_speaking_score || 0),
          writing: Number(baseline_score?.writing || baseline_score?.placement_writing_score || 0),
          tested_at: new Date(),
        },
        current_estimated_score: {
          total: baselineTotal,
          listening: Number(baseline_score?.listening || baseline_score?.placement_listening_score || 0),
          reading: Number(baseline_score?.reading || baseline_score?.placement_reading_score || 0),
          speaking: Number(baseline_score?.speaking || baseline_score?.placement_speaking_score || 0),
          writing: Number(baseline_score?.writing || baseline_score?.placement_writing_score || 0),
        },
        stage_milestones: [],
        growth_chart_data: [
          { label: 'Đầu vào', score: baselineTotal, date: todayStr },
          { label: `Mục tiêu ${target_score}+`, score: target_score, is_target: true },
        ],
        enrolled_at: new Date(),
        last_activity_at: new Date(),
      });
    }

    return record;
  }

  async getUserRoadmapProgress(userId: string, roadmapId?: string) {
    const filter: Record<string, any> = { user_id: userId };
    if (roadmapId) filter.roadmap_id = roadmapId;
    return this.roadmapProgressModel.findOne(filter).sort({ last_activity_at: -1 }).exec();
  }

  async recordCheckpointResult(userId: string, dto: {
    roadmap_id: string;
    stage_order: number;
    course_id: string;
    checkpoint_score: number;
    total_questions?: number;
    correct_count?: number;
  }) {
    const { roadmap_id, stage_order, course_id, checkpoint_score } = dto;
    let progress = await this.roadmapProgressModel.findOne({ user_id: userId, roadmap_id });

    if (!progress) {
      progress = await this.enrollRoadmap(userId, { roadmap_id });
    }

    const prevScore = progress.current_estimated_score?.total ?? progress.baseline_score?.total ?? 0;
    const scoreGrowth = Math.max(0, checkpoint_score - prevScore);
    const todayStr = new Date().toISOString().split('T')[0];

    const existingMilestoneIndex = progress.stage_milestones.findIndex((m) => m.stage_order === stage_order);
    const milestoneData = {
      stage_order,
      course_id,
      pre_stage_score: prevScore,
      checkpoint_score,
      score_growth: scoreGrowth,
      is_completed: true,
      completed_at: new Date(),
    };

    if (existingMilestoneIndex > -1) {
      progress.stage_milestones[existingMilestoneIndex] = milestoneData as any;
    } else {
      progress.stage_milestones.push(milestoneData as any);
    }

    progress.current_estimated_score = {
      ...progress.current_estimated_score,
      total: Math.max(prevScore, checkpoint_score),
    };

    const targetPoint = progress.growth_chart_data.find((p) => p.is_target);
    const nonTargetPoints = progress.growth_chart_data.filter((p) => !p.is_target);

    nonTargetPoints.push({
      label: `Hết Chặng ${stage_order}`,
      score: checkpoint_score,
      date: todayStr,
      is_target: false,
    });

    progress.growth_chart_data = targetPoint ? [...nonTargetPoints, targetPoint] : nonTargetPoints;
    progress.current_stage_order = Math.max(progress.current_stage_order, stage_order + 1);
    progress.last_activity_at = new Date();

    await progress.save();
    return progress;
  }
}
