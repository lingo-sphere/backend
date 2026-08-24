import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type ToeicImportBatchDocument = ToeicImportBatch & Document;
export type ToeicImportBatchModel = SoftDeleteModel<ToeicImportBatchDocument>;
export type ToeicImportQuestionDocument = ToeicImportQuestion & Document;
export type ToeicImportQuestionModel = SoftDeleteModel<ToeicImportQuestionDocument>;

@Schema({
  collection: 'toeic_import_batches',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class ToeicImportBatch {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, default: 'PDF' })
  source_type: string; // IMAGE, PDF, DOCX, EXCEL, MANUAL

  @Prop({ required: false })
  source_file_id: string;

  @Prop({ required: false })
  source_file_name: string;

  @Prop({ required: true, default: 'OCR' })
  extraction_method: string; // OCR, AI, MANUAL

  @Prop({ required: true, default: 'PENDING', index: true })
  status: string; // PENDING, EXTRACTING, EXTRACTED, REVIEWING, APPROVED, REJECTED

  @Prop({ default: 0 })
  total_questions: number;

  @Prop({ default: 0 })
  extracted_questions: number;

  @Prop({ default: 0 })
  approved_count: number;

  @Prop({ required: false, index: true })
  imported_by: string;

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
  options_json: any[];

  @Prop({ required: true })
  correct_option: string;

  @Prop({ required: false })
  explanation_en: string;

  @Prop({ required: false })
  passage_text: string;

  @Prop({ required: true, default: 'SUCCESS', index: true })
  extraction_status: string; // SUCCESS, FAILED, NEEDS_REVIEW

  @Prop({ required: false })
  mapped_question_id: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}
export const ToeicImportQuestionSchema = SchemaFactory.createForClass(ToeicImportQuestion);
ToeicImportQuestionSchema.plugin(softDeletePlugin);
