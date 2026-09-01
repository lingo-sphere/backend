/**
 * @file toeic-import-batch.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể toeic-import-batch
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicImportBatchDocument = ToeicImportBatch & Document;
export type ToeicImportBatchModel = SoftDeleteModel<ToeicImportBatchDocument>;

export type ToeicImportQuestionDocument = ToeicImportQuestion & Document;
export type ToeicImportQuestionModel = SoftDeleteModel<ToeicImportQuestionDocument>;

export enum ImportStatus {
  PENDING = 'PENDING',
  PARSING = 'PARSING',
  REVIEWING = 'REVIEWING',
  IMPORTING = 'IMPORTING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export interface ToeicImportOptionItem {
  key: string;
  text_en: string;
  text_vi?: string;
}

@Schema({
  collection: 'toeic_import_batches',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicImportBatch {
  @Prop({ required: true })
  file_name: string;

  @Prop({ required: true })
  file_url: string;

  @Prop({ required: true, default: 'PDF' })
  file_type: string;

  @Prop({ required: true, default: 'AUTO_PARSER' })
  ai_parser_type: string;

  @Prop({ default: 0 })
  total_questions_detected: number;

  @Prop({ default: 0 })
  total_questions_imported: number;

  @Prop({ default: 0 })
  total_errors: number;

  @Prop({ required: true, enum: ImportStatus, default: ImportStatus.PENDING, index: true })
  status: string;

  @Prop({ required: false })
  error_log?: string;

  @Prop({ required: false })
  target_exam_id?: string;

  @Prop({ required: true })
  created_by: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicImportBatchSchema = SchemaFactory.createForClass(ToeicImportBatch);
ToeicImportBatchSchema.plugin(softDeletePlugin);

@Schema({
  collection: 'toeic_import_questions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicImportQuestion {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'ToeicImportBatch', index: true })
  batch_id: string;

  @Prop({ required: true })
  part_number: number;

  @Prop({ required: false })
  question_text_en: string;

  @Prop({ required: false })
  question_text_vi: string;

  @Prop({ type: [Object], default: [] })
  options_json: ToeicImportOptionItem[];

  @Prop({ required: true })
  correct_option: string;

  @Prop({ required: false })
  explanation_en: string;

  @Prop({ required: false })
  passage_text: string;

  @Prop({ required: true, default: 'SUCCESS', index: true })
  extraction_status: string;

  @Prop({ required: false })
  confidence_score?: number;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicImportQuestionSchema = SchemaFactory.createForClass(ToeicImportQuestion);
ToeicImportQuestionSchema.plugin(softDeletePlugin);
