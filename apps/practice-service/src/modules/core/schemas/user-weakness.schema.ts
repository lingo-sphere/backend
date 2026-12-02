/**
 * @file user-weakness.schema.ts
 * =============================================================================
 * SCHEMA: USER WEAKNESS TRACKING
 * =============================================================================
 *
 * ENGLISH:
 *   Tracks grammar and context weaknesses per user. Each document represents
 *   one weakness topic being monitored. This replaces embedded weakness arrays
 *   inside user_practice_profiles.
 *
 * VIETNAMESE:
 *   Theo dõi điểm yếu ngữ pháp và ngữ cảnh per user.
 *   Mỗi document = 1 topic đang được theo dõi.
 *   Thay thế embedded arrays trong user_practice_profiles.
 *
 * DATA FLOW:
 *   - MistakeService → recordBatchMistakes() → UserWeaknessService.track()
 *   - updateWeakness() → upsert into UserWeakness
 *   - updateWeaknessTrend() → update last_5_attempts + trend
 *
 * WEAKNESS TYPES:
 *   - grammar: tracks grammar_knowledge_id mistakes
 *   - context: tracks context_id mistakes (reading/listening context)
 *
 * =============================================================================
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserWeaknessDocument = UserWeakness & Document;
export type UserWeaknessModel = SoftDeleteModel<UserWeaknessDocument>;

export type WeaknessType = 'grammar' | 'context';

@Schema({
  collection: 'user_weaknesses',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserWeakness {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, enum: ['grammar', 'context'], index: true })
  weakness_type: WeaknessType;

  // Target ID (grammar_knowledge_id or context_id)
  @Prop({ required: true, index: true })
  target_id: string;

  @Prop()
  topic_name?: string;

  // Stats
  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  total_mistakes: number;

  @Prop({ default: 0 })
  accuracy_rate: number;

  // Priority: cao hơn = ưu tiên hơn
  @Prop({ default: 0 })
  priority: number;

  // Trend tracking
  @Prop({ default: 'STABLE', enum: ['IMPROVING', 'STABLE', 'DECLINING'] })
  trend: 'IMPROVING' | 'STABLE' | 'DECLINING';

  @Prop({ type: [Boolean], default: [] })
  last_5_attempts: boolean[];

  @Prop()
  history_version?: number;

  @Prop()
  stats_version?: number;

  @Prop()
  domain?: string;

  // Timestamps
  @Prop()
  first_mistake_at?: Date;

  @Prop()
  last_mistake_at?: Date;

  // CEFR level at time of tracking
  @Prop()
  cefr_level?: string;

  // Soft delete
  @Prop({ default: false })
  isDeleted?: boolean;
}

export const UserWeaknessSchema = SchemaFactory.createForClass(UserWeakness);
UserWeaknessSchema.plugin(softDeletePlugin);

// Indexes
UserWeaknessSchema.index({ user_id: 1, weakness_type: 1, target_id: 1 }, { unique: true });
UserWeaknessSchema.index({ user_id: 1, priority: -1 });
UserWeaknessSchema.index({ user_id: 1, weakness_type: 1, last_mistake_at: -1 });
