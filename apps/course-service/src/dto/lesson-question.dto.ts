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
import { LessonQuestionType } from '@apps/course-service/src/schemas/lesson-question.schema';

export class QuestionOptionDto {
  @IsNotEmpty({ message: 'Khóa lựa chọn (A, B, C, D) không được để trống' })
  @IsString()
  key: string;

  @IsNotEmpty({ message: 'Nội dung lựa chọn không được để trống' })
  @IsString()
  text: string;
}

export class CreateLessonQuestionDto {
  @IsNotEmpty({ message: 'Loại câu hỏi không được để trống' })
  @IsEnum(LessonQuestionType, {
    message: 'question_type phải là MULTIPLE_CHOICE, FILL_IN_BLANK hoặc AUDIO_LISTENING',
  })
  question_type: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsNotEmpty({ message: 'Nội dung câu hỏi (prompt) không được để trống' })
  @IsString()
  prompt: string;

  @IsArray({ message: 'options phải là danh sách mảng' })
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options: QuestionOptionDto[];

  @IsNotEmpty({ message: 'Đáp án đúng (correct_option) không được để trống' })
  @IsString()
  correct_option: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsNumber()
  order_index?: number;
}

export class UpdateLessonQuestionDto {
  @IsOptional()
  @IsEnum(LessonQuestionType)
  question_type?: string;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  image_url?: string;

  @IsOptional()
  @IsString()
  prompt?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsString()
  correct_option?: string;

  @IsOptional()
  @IsString()
  explanation?: string;

  @IsOptional()
  @IsNumber()
  order_index?: number;
}

export class CompleteLessonDto {
  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}

export class QuizAnswerItemDto {
  @IsNotEmpty({ message: 'question_id không được để trống' })
  @IsString()
  question_id: string;

  @IsNotEmpty({ message: 'selected_option không được để trống' })
  @IsString()
  selected_option: string;
}

export class SubmitLessonQuizDto {
  @IsArray({ message: 'answers phải là danh sách các câu trả lời' })
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerItemDto)
  answers: QuizAnswerItemDto[];

  @IsOptional()
  @IsNumber()
  time_spent_seconds?: number;
}
