import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ListeningExerciseDocument = ListeningExercise & Document;
export type ListeningExerciseModel = SoftDeleteModel<ListeningExerciseDocument>;

@Schema({
  collection: 'listening_exercises',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ListeningExercise {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  title_vi?: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ required: false })
  description_vi?: string;

  @Prop({ required: true, default: 'LISTENING', index: true })
  domain: string;

  @Prop({ required: false, index: true })
  toeic_part?: number; // 1-4

  @Prop({ required: true, index: true })
  media_id: string; // Tham chiếu sang Media Service (Cloudflare R2)

  @Prop({ required: true, default: 'AUDIO' })
  media_type: string; // AUDIO, VIDEO

  @Prop({ required: false, default: 0 })
  duration_seconds: number;

  @Prop({ required: false })
  transcript?: string;

  @Prop({ type: Object, default: {} })
  settings: Record<string, any>;

  @Prop({ required: false, index: true })
  topic_id?: string;

  @Prop({ required: false, default: 'MEDIUM', index: true })
  difficulty_level?: string; // EASY, MEDIUM, HARD

  @Prop({ required: false, default: 'B1' })
  cefr_level?: string;

  @Prop({ type: [String], default: [] })
  target_lexical_item_ids: string[]; // Từ vựng mục tiêu cần luyện trong bài nghe

  @Prop({ default: 0 })
  total_attempts: number;

  @Prop({ default: 0 })
  avg_score: number;

  @Prop({ required: true, default: 'PUBLISHED', index: true })
  status: string; // DRAFT, PUBLISHED, ARCHIVED

  @Prop({ required: false })
  creator_id?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const ListeningExerciseSchema = SchemaFactory.createForClass(ListeningExercise);
ListeningExerciseSchema.plugin(softDeletePlugin);
ListeningExerciseSchema.index({ domain: 1, difficulty_level: 1, status: 1 });
