import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class GenerateQuizForTeacherDto {
  @IsString({ message: 'Nội dung bài đọc hoặc chủ đề phải là chuỗi' })
  @IsNotEmpty({ message: 'Nội dung bài đọc hoặc chủ đề không được để trống' })
  content_or_topic: string;

  @IsString({ message: 'Trình độ CEFR phải là chuỗi' })
  @IsOptional()
  cefr_level?: string; // A1, A2, B1, B2, C1, TOEIC_500, TOEIC_750

  @IsInt({ message: 'Số lượng câu hỏi phải là số nguyên' })
  @Min(1, { message: 'Tối thiểu 1 câu hỏi' })
  @Max(10, { message: 'Tối đa 10 câu hỏi mỗi lần tạo' })
  @IsOptional()
  question_count?: number;

  @IsString({ message: 'Dạng bài phải là chuỗi' })
  @IsOptional()
  quiz_type?: string; // READING_COMPREHENSION, VOCABULARY_IN_CONTEXT, GRAMMAR_FOCUS
}
