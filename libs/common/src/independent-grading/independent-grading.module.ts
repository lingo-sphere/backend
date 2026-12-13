import { Module } from '@nestjs/common';
import { MongooseModule, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { IndependentGradingService } from './independent-grading.service';

// A single teacher decision, stored separately from the original AI evaluation.
@Schema({ collection: 'independent_teacher_assessments', timestamps: true, minimize: false })
export class IndependentTeacherAssessment {
  @Prop({ required: true }) source_key: string;
  @Prop({ required: true }) reviewer_id: string;
  @Prop() reviewer_name?: string;
  @Prop({ required: true }) source_hash: string;
  @Prop({ required: true }) opened_at: Date;
  @Prop() submitted_at?: Date;
  @Prop({ default: false }) ai_viewed: boolean;
  @Prop({ default: false }) read_only: boolean;
  @Prop({ type: Object }) assessment?: Record<string, unknown>;
}
export const independentAssessmentSchema = SchemaFactory.createForClass(IndependentTeacherAssessment);
const schema = independentAssessmentSchema;
schema.index({ source_key: 1, reviewer_id: 1 }, { unique: true });

@Schema({ collection: 'independent_grading_cases', timestamps: true, minimize: false })
export class IndependentGradingCase {
  @Prop({ required: true, unique: true }) source_key: string;
  @Prop({ required: true }) source_hash: string;
  @Prop({ default: 0 }) revision: number;
  @Prop({ default: 'OPEN', index: true }) grading_status: string;
  @Prop({ type: [Object], default: [] }) votes: Record<string, any>[];
  @Prop({ type: [Object], default: [] }) leases: Record<string, any>[];
  @Prop({ type: [String], default: [] }) excluded_reviewers: string[];
  @Prop({ type: [String], default: [] }) view_only_reviewers: string[];
  @Prop({ type: Object }) context: Record<string, any>;
  @Prop({ type: Object }) rubric: Record<string, any>;
  @Prop({ type: Object }) ai_baseline: Record<string, any>;
  @Prop() workflow_version?: string;
  @Prop({ type: [Object], default: [] }) legacy_history: Record<string, any>[];
  @Prop({ type: Object, default: null }) consensus: Record<string, any>;
  @Prop({ type: Object, default: null }) pending_recheck?: Record<string, any> | null;
  @Prop({ default: 'NONE', index: true }) delivery_status: string;
  @Prop() delivery_lease_until?: Date;
  @Prop() delivery_token?: string;
  @Prop() delivery_error?: string;
}
export const independentCaseSchema = SchemaFactory.createForClass(IndependentGradingCase);
const caseSchema = independentCaseSchema;
caseSchema.index({ grading_status: 1, createdAt: 1 });
caseSchema.index({ 'context.session_id': 1 });

@Module({
  imports: [MongooseModule.forFeature([{ name: IndependentTeacherAssessment.name, schema }, { name: IndependentGradingCase.name, schema: caseSchema }])],
  providers: [IndependentGradingService], exports: [IndependentGradingService],
})
export class IndependentGradingModule {}
