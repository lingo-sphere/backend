import { IsArray, IsEnum, IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';
import { BaselineSource } from '@apps/progress-service/src/schemas/user-course-progress.schema';

export class EnrollCourseDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

  @IsInt({ message: 'Tổng số bài học phải là số nguyên' })
  @Min(1, { message: 'Tổng số bài học của khóa học phải lớn hơn hoặc bằng 1' })
  total_lessons_count: number;

  @IsInt({ message: 'Tổng số chương học phải là số nguyên' })
  @Min(1, { message: 'Tổng số chương học phải lớn hơn hoặc bằng 1' })
  @IsOptional()
  total_modules_count?: number;
}

export class CompleteLessonDto {
  @IsString({ message: 'ID khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID khóa học không được để trống' })
  course_id: string;

  @IsString({ message: 'ID chương học phải là chuỗi ký tự' })
  @IsOptional()
  module_id?: string;

  @IsString({ message: 'ID bài học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ID bài học không được để trống' })
  lesson_id: string;

  @IsInt({ message: 'Điểm số bài học phải là số nguyên' })
  @Min(0, { message: 'Điểm số không được nhỏ hơn 0' })
  @IsOptional()
  score?: number;

  @IsInt({ message: 'Thời gian học phải là số nguyên (giây)' })
  @Min(0, { message: 'Thời gian học không được nhỏ hơn 0' })
  @IsOptional()
  time_spent_seconds?: number;
}

export class EstablishBaselineDto {
  @IsEnum(BaselineSource, { message: 'Nguồn Baseline không hợp lệ (PRE_TEST_4K, PRE_TEST_2K, SELF_DECLARED, POST_MINI_CH1)' })
  @IsNotEmpty({ message: 'Nguồn Baseline không được để trống' })
  baseline_source: BaselineSource;

  @IsInt({ message: 'Điểm số Baseline phải là số nguyên' })
  @Min(0, { message: 'Điểm số Baseline tối thiểu là 0' })
  @Max(990, { message: 'Điểm số Baseline tối đa là 990' })
  @IsNotEmpty({ message: 'Điểm số Baseline không được để trống' })
  baseline_score: number;

  @IsObject({ message: 'Chi tiết điểm từng kỹ năng phải là Object' })
  @IsOptional()
  baseline_skills?: Record<string, number>;
}

export class SubmitChallengeDto {
  @IsString({ message: 'ID lượt làm bài thi Challenge phải là chuỗi' })
  @IsNotEmpty({ message: 'ID lượt làm bài không được để trống' })
  challenge_attempt_id: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsNotEmpty({ message: 'Điểm số không được để trống' })
  score: number;

  @IsInt({ message: 'Điểm chuẩn để vượt qua phải là số nguyên' })
  @Min(0, { message: 'Điểm chuẩn tối thiểu là 0' })
  @IsOptional()
  passing_score?: number;
}

export class SubmitPostMiniDto {
  @IsString({ message: 'ID lượt làm bài Post-mini test phải là chuỗi' })
  @IsNotEmpty({ message: 'ID lượt làm bài không được để trống' })
  post_mini_attempt_id: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsNotEmpty({ message: 'Điểm số không được để trống' })
  score: number;

  @IsArray({ message: 'Danh sách chi tiết câu làm phải là Array' })
  @IsOptional()
  answers?: Array<{
    question_id: string;
    question_text?: string;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
  }>;
}

export class SubmitFinalTestDto {
  @IsString({ message: 'ID lượt làm bài thi Final test phải là chuỗi' })
  @IsNotEmpty({ message: 'ID lượt làm bài không được để trống' })
  final_test_attempt_id: string;

  @IsInt({ message: 'Điểm số đạt được phải là số nguyên' })
  @Min(0, { message: 'Điểm số tối thiểu là 0' })
  @IsNotEmpty({ message: 'Điểm số không được để trống' })
  score: number;

  @IsArray({ message: 'Danh sách chi tiết câu làm phải là Array' })
  @IsOptional()
  answers?: Array<{
    question_id: string;
    question_text?: string;
    user_answer: string;
    correct_answer: string;
    is_correct: boolean;
  }>;
}
