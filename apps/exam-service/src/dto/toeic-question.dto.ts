import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { PassageType } from '@apps/exam-service/src/schemas/toeic-passage.schema';

export class ToeicQuestionOptionDto {
  @IsNotEmpty()
  @IsString()
  key: string; // "A", "B", "C", "D"

  @IsNotEmpty()
  @IsString()
  text_en: string;

  @IsOptional()
  @IsString()
  text_vi?: string;
}

export class CreateToeicQuestionDto {
  @IsNotEmpty({ message: 'part_id không được để trống' })
  @IsString()
  part_id: string;

  @IsNotEmpty({ message: 'part_number không được để trống' })
  @IsNumber()
  part_number: number; // 1-7

  @IsOptional()
  @IsString()
  question_type?: string;

  @IsOptional()
  @IsString()
  question_text_en?: string;

  @IsOptional()
  @IsString()
  question_text_vi?: string;

  @IsOptional()
  @IsString()
  instruction_en?: string;

  @IsArray({ message: 'options phải là danh sách lựa chọn A, B, C, D' })
  @ValidateNested({ each: true })
  @Type(() => ToeicQuestionOptionDto)
  options: ToeicQuestionOptionDto[];

  @IsNotEmpty({ message: 'correct_option không được để trống' })
  @IsString()
  correct_option: string;

  @IsOptional()
  @IsString()
  explanation_en?: string;

  @IsOptional()
  @IsString()
  explanation_vi?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  @IsOptional()
  @IsString()
  skill_type?: string;

  @IsOptional()
  @IsString()
  topic_id?: string;

  @IsOptional()
  @IsString()
  grammar_point_id?: string;

  @IsOptional()
  @IsArray()
  lexical_item_ids?: string[];

  @IsOptional()
  @IsString()
  audio_media_id?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  @IsOptional()
  @IsString()
  passage_id?: string;
}

export class UpdateToeicQuestionDto {
  @IsOptional()
  @IsString()
  question_text_en?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ToeicQuestionOptionDto)
  options?: ToeicQuestionOptionDto[];

  @IsOptional()
  @IsString()
  correct_option?: string;

  @IsOptional()
  @IsString()
  explanation_en?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;
}

export class CreateToeicPassageDto {
  @IsNotEmpty()
  @IsString()
  part_id: string;

  @IsNotEmpty()
  @IsEnum(PassageType)
  passage_type: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsNotEmpty()
  @IsString()
  content_en: string;

  @IsOptional()
  @IsString()
  content_vi?: string;

  @IsOptional()
  @IsString()
  transcript_en?: string;

  @IsOptional()
  @IsString()
  transcript_vi?: string;

  @IsOptional()
  @IsString()
  audio_media_id?: string;

  @IsOptional()
  @IsString()
  image_media_id?: string;

  @IsOptional()
  @IsNumber()
  question_count?: number;
}

export class AddExamQuestionItemDto {
  @IsNotEmpty()
  @IsString()
  question_id: string;

  @IsNotEmpty()
  @IsNumber()
  question_number: number; // 1 - 200

  @IsNotEmpty()
  @IsNumber()
  part_number: number;

  @IsOptional()
  @IsNumber()
  order_index?: number;

  @IsOptional()
  @IsNumber()
  group_index?: number;
}

export class AddQuestionsToExamDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AddExamQuestionItemDto)
  items: AddExamQuestionItemDto[];
}
