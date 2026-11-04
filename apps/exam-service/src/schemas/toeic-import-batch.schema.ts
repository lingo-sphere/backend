// Định nghĩa schema lưu trữ lô nhập dữ liệu câu hỏi TOEIC.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicImportBatchDocument = ToeicImportBatch & Document;
export type ToeicImportBatchModel = SoftDeleteModel<ToeicImportBatchDocument>;

export enum ImportStatus {
  PENDING = 'PENDING',
  PARSING = 'PARSING',
  REVIEWING = 'REVIEWING',
  IMPORTING = 'IMPORTING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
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
