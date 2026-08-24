import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type AiModelDocument = AiModel & Document;

@Schema({
  collection: 'ai_models',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class AiModel {
  @Prop({ required: true })
  model_name: string;

  @Prop({ required: true })
  provider: string; // OLLAMA, OPENAI, ANTHROPIC, GOOGLE, etc.

  @Prop({ type: [String], required: true, default: ['TEXT'] })
  capabilities: string[]; // TEXT, SPEECH, VISION, EMBEDDING, MULTIMODAL

  @Prop({ type: Object, required: false, default: {} })
  pricing: Record<string, any>; // { input_token_cost_usd, output_token_cost_usd }

  @Prop({ type: Object, required: false, default: {} })
  default_settings: Record<string, any>; // { temperature, max_tokens, top_p }

  @Prop({ required: false, default: 60 })
  rate_limit_per_minute: number;

  @Prop({ required: false, default: 10 })
  max_batch_size: number;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  is_primary: boolean;

  @Prop({ required: false })
  fallback_model_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const AiModelSchema = SchemaFactory.createForClass(AiModel);
AiModelSchema.plugin(softDeletePlugin);
