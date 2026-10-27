import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'course_measurement_profiles', timestamps: true, minimize: false })
export class CourseMeasurementProfile {
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) version: string;
  @Prop({ required: true }) comparison_group: string;
  @Prop({ type: Object, required: true }) blueprint: Record<string, any>;
  @Prop({ type: Object, required: true }) validation: Record<string, any>;
  @Prop({ type: Object, required: true }) curves: Record<string, any>;
  @Prop({ required: true }) approved_by: string;
  @Prop({ required: true }) approved_at: Date;
}
export const CourseMeasurementProfileSchema = SchemaFactory.createForClass(CourseMeasurementProfile);
CourseMeasurementProfileSchema.index({ name: 1, version: 1 }, { unique: true });
