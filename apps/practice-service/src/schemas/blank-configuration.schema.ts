/**
 * @file blank-configuration.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể blank-configuration
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type BlankConfigurationDocument = BlankConfiguration & Document;
export type BlankConfigurationModel = SoftDeleteModel<BlankConfigurationDocument>;

export interface BlankItem {
  index: number;
  word: string;
  start_char?: number;
  end_char?: number;
  hint?: string;
  is_key_word?: boolean;
}

export interface DifficultyConfig {
  hide_ratio: number;
  hide_important_only?: boolean;
  hide_content_words?: boolean;
  hide_most?: boolean;
}

@Schema({
  collection: 'blank_configurations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class BlankConfiguration {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise', index: true, unique: true })
  exercise_id: string;

  @Prop({ required: true, default: 'DICTATION' })
  config_type: string;

  @Prop({ required: true, default: 'WORD' })
  blank_mode: string;

  @Prop({ required: false, default: 'MEDIUM' })
  default_difficulty: string;

  @Prop({ type: Object, default: { hide_ratio: 0.2, hide_important_only: true } })
  easy_config: DifficultyConfig;

  @Prop({ type: Object, default: { hide_ratio: 0.5, hide_content_words: true } })
  medium_config: DifficultyConfig;

  @Prop({ type: Object, default: { hide_ratio: 0.8, hide_most: true } })
  hard_config: DifficultyConfig;

  @Prop({ type: Object, default: { entire_sentence: true } })
  full_sentence_config: Record<string, boolean>;

  @Prop({ type: [Object], default: [] })
  blanks: BlankItem[];

  @Prop({ type: Object, default: { enabled: true, max_hints: 3, hint_types: ['FIRST_LETTER', 'LENGTH', 'VOCABULARY'] } })
  hint_config: { enabled: boolean; max_hints: number; hint_types: string[] };

  @Prop({ type: Object, default: { auto_adjust: true, correct_threshold: 0.8, fail_threshold: 0.5 } })
  adaptive_rules: { auto_adjust: boolean; correct_threshold: number; fail_threshold: number };

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: 1 })
  version: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const BlankConfigurationSchema = SchemaFactory.createForClass(BlankConfiguration);
BlankConfigurationSchema.plugin(softDeletePlugin);
