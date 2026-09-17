/**
 * @file practice-context.schema.ts
 * @description Schema taxonomy cho context
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PracticeContextDocument = PracticeContext & Document;
export type PracticeContextModel = SoftDeleteModel<PracticeContextDocument>;

@Schema({ collection: 'practice_contexts', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } })
export class PracticeContext {
  @Prop({ required: true, unique: true, index: true }) code: string;
  @Prop({ required: true }) name_en: string;
  @Prop() name_vi?: string;
  @Prop() description?: string;
  @Prop({ index: true }) parent_id?: string;
  @Prop({ required: true, default: 0 }) level: number;
  @Prop({ type: [String], default: [] }) path: string[];
  @Prop({ required: true }) path_string: string;
  @Prop({ default: true }) is_selectable: boolean;
  @Prop({ default: 0 }) sort_order: number;
  @Prop({ default: 0 }) usage_count: number;
  @Prop({ required: true, default: 'ACTIVE', index: true }) status: string;
  @Prop({ default: false }) isDeleted?: boolean;
  @Prop() deletedAt?: Date;
}

export const PracticeContextSchema = SchemaFactory.createForClass(PracticeContext);
PracticeContextSchema.plugin(softDeletePlugin);
PracticeContextSchema.index({ parent_id: 1, sort_order: 1 });
PracticeContextSchema.index({ level: 1, is_selectable: 1 });
PracticeContextSchema.index({ path: 1 });
