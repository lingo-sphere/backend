import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { AiFeedbackType } from '@apps/ai-service/src/schemas/ai-response-feedback.schema';

export class CreateAiFeedbackDto {
  @IsOptional()
  @IsString()
  source_service?: string;

  @IsOptional()
  @IsString()
  source_type?: string;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsNotEmpty({ message: 'feedback_type không được để trống' })
  @IsEnum(AiFeedbackType)
  feedback_type: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsString()
  improvement_suggestion?: string;

  @IsOptional()
  @IsArray()
  response_quality_tags?: string[];
}
