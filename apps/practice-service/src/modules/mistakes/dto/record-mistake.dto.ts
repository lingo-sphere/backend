// DTO định nghĩa cấu trúc dữ liệu ghi nhận câu hỏi làm sai vào sổ tay câu sai

import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { MistakeSourceType } from '../../common/enums';

export class MistakeOptionDto {
  @IsNotEmpty({ message: 'Key đáp án không được để trống' })
  @IsString()
  key: string;

  @IsNotEmpty({ message: 'Nội dung đáp án không được để trống' })
  @IsString()
  text: string;
}

export class RecordMistakeItemDto {
  @IsNotEmpty({ message: 'Question ID không được để trống' })
  @IsString()
  question_id: string;

  @IsNotEmpty({ message: 'Loại nguồn không được để trống' })
  @IsEnum(MistakeSourceType, { message: 'Nguồn câu hỏi không hợp lệ' })
  source_type: string;

  @IsOptional()
  @IsString()
  source_id?: string;

  @IsOptional()
  @IsString()
  source_title?: string;

  @IsNotEmpty({ message: 'Nội dung câu hỏi không được để trống' })
  @IsString()
  question_text: string;

  @IsArray({ message: 'Danh sách lựa chọn phải là mảng' })
  @ValidateNested({ each: true })
  @Type(() => MistakeOptionDto)
  options: MistakeOptionDto[];

  @IsNotEmpty({ message: 'Đáp án người dùng chọn không được để trống' })
  @IsString()
  user_answer: string;

  @IsNotEmpty({ message: 'Đáp án chính xác không được để trống' })
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsArray({ message: 'Tags chủ đề phải là mảng chuỗi' })
  @IsString({ each: true })
  topic_tags?: string[];

  @IsOptional()
  @IsString()
  topic_name_vi?: string;

  @IsOptional()
  @IsString()
  difficulty_level?: string;

  // Classification fields
  @IsOptional()
  @IsString()
  exercise_type?: string;

  @IsOptional()
  @IsString()
  cefr_level?: string;

  @IsOptional()
  @IsString()
  grammar_knowledge_id?: string;

  @IsOptional()
  @IsString()
  context_id?: string;

  @IsOptional()
  @IsString()
  domain?: string;
}

export class BatchRecordMistakesDto {
  @IsArray({ message: 'Danh sách câu hỏi sai phải là mảng' })
  @ValidateNested({ each: true })
  @Type(() => RecordMistakeItemDto)
  mistakes: RecordMistakeItemDto[];
}
