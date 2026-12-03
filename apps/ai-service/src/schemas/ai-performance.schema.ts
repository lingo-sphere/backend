import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
@Schema({ collection: 'ai_performance_logs', versionKey: false })
export class AiPerformance {
  @Prop({ required: true, unique: true }) execution_id: string;
  @Prop({ required: true, index: true }) trace_id: string;
  @Prop({ required: true }) scope: string;
  @Prop({ required: true }) source_service: string;
  @Prop({ required: true }) skill: string;
  @Prop({ required: true }) operation: string;
  @Prop() user_id?: string;
  @Prop() source_id?: string;
  @Prop() exercise_id?: string;
  @Prop({ required: true }) created_at: Date;
  @Prop() completed_at?: Date;
  @Prop() duration_ms?: number;
  @Prop() status?: string;
  @Prop() error_code?: string;
  @Prop() instrumentation_version: string;
  @Prop() clock: string;
  @Prop() ai_called: boolean;
  @Prop() stages_dropped: number;
  @Prop({ type: [Object], default: [] }) stages: any[];
  @Prop({ type: Object }) quality?: any;
  @Prop({ type: Object }) metrics?: any;
  @Prop({ type: Object }) input_metrics?: any;
}
export const AiPerformanceSchema = SchemaFactory.createForClass(AiPerformance);
AiPerformanceSchema.index({ scope: 1, created_at: -1 });
AiPerformanceSchema.index({ skill: 1, source_service: 1, created_at: -1 });
