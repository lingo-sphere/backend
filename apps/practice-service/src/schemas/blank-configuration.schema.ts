import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type BlankConfigurationDocument = BlankConfiguration & Document;
export type BlankConfigurationModel = SoftDeleteModel<BlankConfigurationDocument>;

@Schema({
  collection: 'blank_configurations',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class BlankConfiguration {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ListeningExercise', index: true, unique: true })
  exercise_id: string;

  @Prop({ required: true, default: 'DICTATION' })
  config_type: string; // DICTATION, FILL_BLANK

  @Prop({ required: true, default: 'WORD' })
  blank_mode: string; // NONE, WORD, MULTIPLE_WORDS, FULL_SENTENCE

  @Prop({ required: false, default: 'MEDIUM' })
  default_difficulty: string;

  // Adaptive difficulty configs
  @Prop({ type: Object, default: { hide_ratio: 0.2, hide_important_only: true } })
  easy_config: Record<string, any>;

  @Prop({ type: Object, default: { hide_ratio: 0.5, hide_content_words: true } })
  medium_config: Record<string, any>;

  @Prop({ type: Object, default: { hide_ratio: 0.8, hide_most: true } })
  hard_config: Record<string, any>;

  @Prop({ type: Object, default: { entire_sentence: true } })
  full_sentence_config: Record<string, any>;

  @Prop({ type: [Object], default: [] })
  blanks: any[];

  @Prop({ type: Object, default: { enabled: true, max_hints: 3, hint_types: ['FIRST_LETTER', 'LENGTH', 'VOCABULARY'] } })
  hint_config: Record<string, any>;

  @Prop({ type: Object, default: { auto_adjust: true, correct_threshold: 0.8, fail_threshold: 0.5 } })
  adaptive_rules: Record<string, any>;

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
