// DTO đồng bộ đáp án tạm thời trong quá trình làm bài thi TOEIC.

import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';

export class SyncAnswerItemDto {
  @IsString({ message: 'ID câu hỏi phải là chuỗi' })
  question_id: string;

  @IsOptional()
  @IsString({ message: 'Đáp án lựa chọn phải là chuỗi' })
  selected_option?: string;

  @IsOptional()
  @IsNumber({}, { message: 'Thứ tự câu hỏi phải là số' })
  question_number?: number;
}

export class SyncExamAnswersDto {
  @IsArray({ message: 'answers phải là danh sách câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => SyncAnswerItemDto)
  answers: SyncAnswerItemDto[];

  @IsOptional()
  @IsNumber({}, { message: 'Thời gian đã làm phải là số giây' })
  time_spent_seconds?: number;
}
