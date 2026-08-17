import { IsArray, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ExamCategory } from '@apps/exam-service/src/schemas/toeic-exam.schema';

export class CreateToeicExamDto {
  @IsString({ message: 'Tên đề thi phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên đề thi không được để trống' })
  title: string;

  @IsString({ message: 'Mã đề thi phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Mã đề thi không được để trống' })
  code: string;

  @IsInt({ message: 'Thời gian làm bài phải là số nguyên (phút)' })
  @Min(1, { message: 'Thời gian làm bài tối thiểu là 1 phút' })
  @IsOptional()
  duration_minutes?: number;

  @IsEnum(ExamCategory, { message: 'Danh mục đề thi không hợp lệ (FULL_TEST, PARTIAL_TEST, MINI_TEST)' })
  @IsNotEmpty({ message: 'Danh mục đề thi không được để trống' })
  category: ExamCategory;

  @IsInt({ message: 'Phần thi mục tiêu phải là số nguyên' })
  @Min(1, { message: 'Phần thi mục tiêu từ Part 1 đến Part 7' })
  @Max(7, { message: 'Phần thi mục tiêu từ Part 1 đến Part 7' })
  @IsOptional()
  target_part?: number;
}

export class UserAnswerItem {
  @IsString({ message: 'ID câu hỏi phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID câu hỏi không được để trống' })
  question_id: string;

  @IsInt({ message: 'Số thứ tự câu hỏi phải là số nguyên' })
  question_number: number;

  @IsString({ message: 'Đáp án người dùng chọn phải là chuỗi ký tự (A, B, C, D)' })
  @IsOptional()
  user_choice?: string;

  @IsInt({ message: 'Thời gian làm câu hỏi phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời gian làm câu hỏi không được nhỏ hơn 0' })
  @IsOptional()
  time_spent_seconds?: number;
}

export class SubmitExamDto {
  @IsArray({ message: 'Danh sách đáp án phải là một mảng' })
  @ValidateNested({ each: true })
  @Type(() => UserAnswerItem)
  answers: UserAnswerItem[];

  @IsInt({ message: 'Tổng thời gian làm bài phải là số nguyên (giây)' })
  @Min(0, { message: 'Tổng thời gian làm bài không được nhỏ hơn 0' })
  @IsOptional()
  time_spent_seconds?: number;
}
