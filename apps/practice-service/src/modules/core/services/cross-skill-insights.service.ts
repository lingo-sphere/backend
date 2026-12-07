/**
 * @file cross-skill-insights.service.ts
 * =============================================================================
 * SERVICE: CROSS-SKILL INSIGHTS
 * =============================================================================
 *
 * Phase 4: Cross-Skill Rule Engine
 * Phát hiện mối liên hệ giữa các kỹ năng và đưa ra gợi ý học tập
 *
 * Rule-based approach (không dùng LLM):
 * - Grammar yếu → Ảnh hưởng Writing & Speaking
 * - Vocabulary yếu → Ảnh hưởng Reading Inference & Writing
 * - Listening Part 4 yếu → Ảnh hưởng Reading Long Passage
 *
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { PracticeAnalyticsService, SkillType } from './practice-analytics.service';
import { UserPracticeProfile, UserPracticeProfileDocument } from '../schemas/user-practice-profile.schema';
import { UserWeakness, UserWeaknessDocument } from '../schemas/user-weakness.schema';

export interface CrossSkillInsight {
  rule_id: string;
  triggered: boolean;
  trigger_skill: SkillType;
  trigger_dimension: string;
  affected_skills: Array<{
    skill: SkillType;
    dimension?: string;
    current_score: number;
    predicted_impact?: number;
  }>;
  insight: string;
  recommended_action: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
}

interface CrossSkillRule {
  id: string;
  trigger: {
    skill: SkillType;
    dimension?: string;
    condition: 'LOW_ACCURACY' | 'DECLINING' | 'HIGH_DECAY';
    threshold: number;
  };
  affected_skills: Array<{
    skill: SkillType;
    dimension?: string;
    impact_type: 'DIRECT' | 'INDIRECT';
  }>;
  insight_template: string;
  action_template: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  min_confidence: 'LOW' | 'MEDIUM' | 'HIGH';
}

const CROSS_SKILL_RULES: CrossSkillRule[] = [
  {
    id: 'grammar-writing',
    trigger: { skill: 'grammar', condition: 'LOW_ACCURACY', threshold: 60 },
    affected_skills: [
      { skill: 'writing', impact_type: 'DIRECT' },
      { skill: 'speaking', impact_type: 'DIRECT' },
    ],
    insight_template: 'Ngữ pháp yếu ({accuracy}%) → Ảnh hưởng đến {affected_skill}',
    action_template: 'Ưu tiên ôn ngữ pháp cơ bản để cải thiện {affected_skill}',
    priority: 'HIGH',
    min_confidence: 'MEDIUM',
  },
  {
    id: 'vocab-reading-inference',
    trigger: { skill: 'grammar', dimension: 'VOCABULARY_IN_CONTEXT', condition: 'LOW_ACCURACY', threshold: 60 },
    affected_skills: [
      { skill: 'reading', dimension: 'INFERENCE', impact_type: 'INDIRECT' },
      { skill: 'writing', dimension: 'LEXICAL_RESOURCE', impact_type: 'DIRECT' },
    ],
    insight_template: 'Từ vựng trong ngữ cảnh yếu ({accuracy}%) → Khó khăn suy luận & viết',
    action_template: 'Học thêm từ vựng theo chủ đề để cải thiện reading & writing',
    priority: 'HIGH',
    min_confidence: 'MEDIUM',
  },
  {
    id: 'listening-part4-reading',
    trigger: { skill: 'listening', dimension: 'PART4', condition: 'LOW_ACCURACY', threshold: 55 },
    affected_skills: [
      { skill: 'reading', dimension: 'LONG_PASSAGE', impact_type: 'INDIRECT' },
    ],
    insight_template: 'Listening Part 4 yếu ({accuracy}%) → Cần cải thiện nghe thông tin gián tiếp',
    action_template: 'Luyện nghe Part 4 để cải thiện kỹ năng xử lý thông tin dài',
    priority: 'MEDIUM',
    min_confidence: 'LOW',
  },
  {
    id: 'reading-vocab-writing',
    trigger: { skill: 'reading', dimension: 'VOCABULARY_IN_CONTEXT', condition: 'LOW_ACCURACY', threshold: 60 },
    affected_skills: [
      { skill: 'writing', dimension: 'LEXICAL_RESOURCE', impact_type: 'INDIRECT' },
    ],
    insight_template: 'Vocabulary in Context yếu ({accuracy}%) → Vốn từ hạn chế ảnh hưởng writing',
    action_template: 'Học từ vựng theo ngữ cảnh để cải thiện cả reading & writing',
    priority: 'MEDIUM',
    min_confidence: 'MEDIUM',
  },
];

@Injectable()
export class CrossSkillInsightsService {

  constructor(
    private readonly analyticsService: PracticeAnalyticsService,
    @InjectModel(UserPracticeProfile.name)
    private readonly profileModel: Model<UserPracticeProfileDocument>,
    @InjectModel(UserWeakness.name)
    private readonly weaknessModel: Model<UserWeaknessDocument>,
  ) {}

  /**
   * Analyze cross-skill insights for a user
   */
  async analyze(userId: string): Promise<CrossSkillInsight[]> {
    const insights: CrossSkillInsight[] = [];

    // Get user skill stats
    const skillStats = await this.getSkillStatsMap(userId);

    // Check each rule
    for (const rule of CROSS_SKILL_RULES) {
      const result = await this.evaluateRule(userId, rule, skillStats);
      if (result) {
        insights.push(result);
      }
    }

    // Sort by priority
    const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    insights.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return insights;
  }

  private async getSkillStatsMap(userId: string): Promise<Record<string, any>> {
    const skills: SkillType[] = ['grammar', 'reading', 'listening', 'speaking', 'writing'];
    const entries = await Promise.all(
      skills.map(async (skill) => {
        try {
          const stats = await this.analyticsService.getSkillStats(userId, skill, '30d');
          return [skill, stats] as const;
        } catch {
          return [skill, null] as const;
        }
      }),
    );

    return Object.fromEntries(entries);
  }

  private async evaluateRule(
    userId: string,
    rule: CrossSkillRule,
    skillStats: Record<string, any>,
  ): Promise<CrossSkillInsight | null> {
    const triggerStats = skillStats[rule.trigger.skill];
    if (!triggerStats) return null;

    // Get trigger value based on condition
    let triggerValue: number;
    let triggerDimension: string;

    if (rule.trigger.dimension) {
      triggerDimension = rule.trigger.dimension;
      const dimStats = triggerStats.by_dimension?.[rule.trigger.dimension];
      if (!dimStats || (dimStats.total ?? 0) === 0) return null;
      triggerValue = dimStats.accuracy ?? 0;
    } else {
      if (
        triggerStats.has_data === false ||
        ((triggerStats.total_questions ?? 0) === 0 &&
          (triggerStats.graded_attempts ?? 0) === 0 &&
          (triggerStats.dictation_words ?? 0) === 0)
      ) {
        return null;
      }
      triggerDimension = 'overall';
      triggerValue = triggerStats.accuracy ?? 0;
    }

    // Check if trigger condition is met
    let conditionMet = false;
    switch (rule.trigger.condition) {
      case 'LOW_ACCURACY':
        conditionMet = triggerValue < rule.trigger.threshold;
        break;
      case 'DECLINING':
        conditionMet = triggerStats.trend === 'DECLINING';
        break;
      case 'HIGH_DECAY':
        conditionMet = triggerValue < rule.trigger.threshold;
        break;
    }

    if (!conditionMet) return null;

    // Calculate confidence
    const confidence = this.calculateConfidence(triggerStats.evidence);

    // Check if confidence meets minimum requirement
    const confidenceOrder = { LOW: 0, MEDIUM: 1, HIGH: 2 };
    if (confidenceOrder[confidence] < confidenceOrder[rule.min_confidence]) {
      return null;
    }

    // Build affected skills array
    const affectedSkills = rule.affected_skills.map(affected => ({
      skill: affected.skill,
      dimension: affected.dimension,
      current_score: skillStats[affected.skill]?.accuracy || 0,
      predicted_impact: this.calculateImpact(affected.impact_type, triggerValue),
    }));

    // Generate insight text
    const insight = rule.insight_template
      .replace('{accuracy}', triggerValue.toFixed(0))
      .replace('{affected_skill}', affectedSkills.map(s => s.skill).join(' & '));

    const recommendedAction = rule.action_template
      .replace('{affected_skill}', affectedSkills.map(s => s.skill).join(' & '));

    return {
      rule_id: rule.id,
      triggered: true,
      trigger_skill: rule.trigger.skill,
      trigger_dimension: triggerDimension,
      affected_skills: affectedSkills,
      insight,
      recommended_action: recommendedAction,
      priority: rule.priority,
      confidence,
    };
  }

  private calculateConfidence(evidence: any): 'LOW' | 'MEDIUM' | 'HIGH' {
    if (!evidence) return 'LOW';
    if (evidence.level === 'HIGH') return 'HIGH';
    if (evidence.level === 'MEDIUM') return 'MEDIUM';
    return 'LOW';
  }

  private calculateImpact(impactType: 'DIRECT' | 'INDIRECT', triggerValue: number): number {
    // Simple impact calculation
    const baseImpact = (100 - triggerValue) * 0.1; // Higher impact for lower trigger value
    const impact = impactType === 'DIRECT' ? baseImpact : baseImpact * 0.5;
    return Math.round(impact * 100) / 100;
  }
}
