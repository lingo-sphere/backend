/**
 * @file pronunciation-exercise.schema.ts
 * @description Schema bài tập phát âm/IPA
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';
import { PronunciationExerciseType } from '../../common/enums';

export type PronunciationExerciseDocument = PronunciationExercise & Document;
export type PronunciationExerciseModel = SoftDeleteModel<PronunciationExerciseDocument>;

export interface MinimalPairData {
  word_a: string;
  word_b: string;
  ipa_a: string;
  ipa_b: string;
  phoneme_contrast: string;
  audio_a?: string;
  audio_b?: string;
}

export interface PronunciationRubric {
  pronunciation_score: number;
  rhythm_score: number;
  intonation_score: number;
  clarity_score: number;
  accuracy_score: number;
}

export interface PronunciationExercisePlain {
  _id: unknown;
  title: string;
  title_vi?: string;
  domain: string;
  exercise_type: string;
  prompt_text?: string;
  prompt_text_vi?: string;
  instruction?: string;
  instruction_vi?: string;
  target_phonemes: string[];
  target_words: string[];
  target_ipa?: string;
  target_ipa_uk?: string;
  stress_pattern?: string;
  word_with_stress?: string;
  audio_id?: string;
  audio_type?: string;
  options: string[];
  correct_answer?: string;
  minimal_pair: MinimalPairData | null;
  lexical_item_id?: string;
  phonetics_knowledge_id?: string;
  context_id?: string;
  context_path: string[];
  difficulty_level?: string;
  cefr_level?: string;
  rubric: PronunciationRubric;
  target_sentence?: string;
  target_sentence_vi?: string;
  total_attempts: number;
  avg_score: number;
  status: string;
  creator_id?: string;
}

@Schema({ collection: 'pronunciation_exercises', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PronunciationExercise {
  @Prop({ required: true }) title: string;
  @Prop({ required: false }) title_vi?: string;
  @Prop({ required: true, default: 'PRONUNCIATION', index: true }) domain: string;
  @Prop({ required: true, enum: PronunciationExerciseType }) exercise_type: string;
  @Prop({ required: false }) prompt_text?: string;
  @Prop({ required: false }) prompt_text_vi?: string;
  @Prop({ required: false }) instruction?: string;
  @Prop({ required: false }) instruction_vi?: string;
  @Prop({ type: [String], default: [] }) target_phonemes: string[];
  @Prop({ type: [String], default: [] }) target_words: string[];
  @Prop({ required: false }) target_ipa?: string;
  @Prop({ required: false }) target_ipa_uk?: string;
  @Prop({ required: false }) stress_pattern?: string;
  @Prop({ required: false }) word_with_stress?: string;
  @Prop({ required: false }) audio_id?: string;
  @Prop({ required: false }) audio_type?: string;
  @Prop({ type: [String], default: [] }) options: string[];
  @Prop({ required: false }) correct_answer?: string;
  @Prop({ type: Object, default: null }) minimal_pair: MinimalPairData | null;
  @Prop({ required: false, index: true }) lexical_item_id?: string;
  @Prop({ required: false, index: true }) phonetics_knowledge_id?: string;
  @Prop({ required: false, index: true }) context_id?: string;
  @Prop({ type: [String], default: [] }) context_path: string[];
  @Prop({ required: false, default: 'MEDIUM', index: true }) difficulty_level?: string;
  @Prop({ required: false, default: 'B1', index: true }) cefr_level?: string;
  @Prop({ type: Object, default: {} }) rubric: PronunciationRubric;
  @Prop({ required: false }) target_sentence?: string;
  @Prop({ required: false }) target_sentence_vi?: string;
  @Prop({ default: 0 }) total_attempts: number;
  @Prop({ default: 0 }) avg_score: number;
  @Prop({ required: true, default: 'PUBLISHED', index: true }) status: string;
  @Prop({ required: false }) creator_id?: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop({ required: false }) deletedAt?: Date;
}

export const PronunciationExerciseSchema = SchemaFactory.createForClass(PronunciationExercise);
PronunciationExerciseSchema.plugin(softDeletePlugin);
PronunciationExerciseSchema.index({ exercise_type: 1, status: 1 });
PronunciationExerciseSchema.index({ phonetics_knowledge_id: 1, status: 1 });
PronunciationExerciseSchema.index({ context_id: 1, status: 1 });
PronunciationExerciseSchema.index({ cefr_level: 1, difficulty_level: 1 });
PronunciationExerciseSchema.index({ lexical_item_id: 1 });
