/**
 * @file ai-prompt.schema.ts
 * @description DTO quản lý cấu hình System Prompt và mô hình AI
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiPromptDocument = AiPrompt & Document;

export enum AiPromptCategory {
  EVALUATION = 'EVALUATION',
  RECOMMENDATION = 'RECOMMENDATION',
  TRANSLATION = 'TRANSLATION',
  ANALYSIS = 'ANALYSIS',
  CHAT = 'CHAT',
  TUTOR = 'TUTOR',
}

@Schema({
  collection: 'ai_prompts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiPrompt {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true, unique: true })
  prompt_code: string;

  @Prop({ required: true, enum: AiPromptCategory, default: AiPromptCategory.EVALUATION })
  category: string;

  @Prop({ required: false })
  system_prompt: string;

  @Prop({ required: false })
  user_template: string;

  @Prop({ required: false })
  example_input: string;

  @Prop({ required: false })
  example_output: string;

  @Prop({ type: [String], default: [] })
  variables: string[];

  @Prop({ required: false })
  model_id: string;

  @Prop({ type: Object, required: false, default: {} })
  settings_override: Record<string, any>;

  @Prop({ default: 1 })
  version: number;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiPromptSchema = SchemaFactory.createForClass(AiPrompt);
AiPromptSchema.plugin(softDeletePlugin);
