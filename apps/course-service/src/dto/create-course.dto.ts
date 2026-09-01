import { IsArray, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { CourseCategory, CourseLevel, SkillType } from '@apps/course-service/src/schemas/course.schema';

export class CreateCourseDto {
  @IsString({ message: 'Tên khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên khóa học không được để trống' })
  title: string;

  @IsString({ message: 'Slug khóa học phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Slug khóa học không được để trống' })
  slug: string;

  @IsString({ message: 'Mô tả khóa học phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @IsString({ message: 'Ảnh đại diện khóa học phải là chuỗi ký tự' })
  @IsOptional()
  thumbnail_url?: string;

  @IsInt({ message: 'Điểm mục tiêu phải là số nguyên' })
  @Min(0, { message: 'Điểm mục tiêu tối thiểu là 0' })
  @Max(990, { message: 'Điểm mục tiêu tối đa là 990' })
  @IsOptional()
  target_score?: number;

  @IsEnum(CourseCategory, { message: 'Danh mục khóa học không hợp lệ' })
  @IsNotEmpty({ message: 'Danh mục khóa học không được để trống' })
  category: CourseCategory;

  @IsArray({ message: 'Danh sách kỹ năng phải là một mảng' })
  @IsEnum(SkillType, { each: true, message: 'Kỹ năng không hợp lệ (LISTENING, READING, SPEAKING, WRITING)' })
  @IsOptional()
  skills?: SkillType[];

  @IsEnum(CourseLevel, { message: 'Cấp độ khóa học không hợp lệ (BEGINNER, INTERMEDIATE, ADVANCED)' })
  @IsOptional()
  level?: CourseLevel;

  @IsInt({ message: 'Giá khóa học phải là số nguyên' })
  @Min(0, { message: 'Giá khóa học không được nhỏ hơn 0' })
  @IsOptional()
  price?: number;

  @IsInt({ message: 'Giá khuyến mãi phải là số nguyên' })
  @Min(0, { message: 'Giá khuyến mãi không được nhỏ hơn 0' })
  @IsOptional()
  discount_price?: number;

  @IsString({ message: 'ID tác giả phải là chuỗi' })
  @IsOptional()
  author_id?: string;

  @IsString({ message: 'ID bài thi Pre-test phải là chuỗi' })
  @IsOptional()
  pre_test_exam_id?: string;

  @IsString({ message: 'ID bài thi Final-test phải là chuỗi' })
  @IsOptional()
  final_test_exam_id?: string;

  @IsInt({ message: 'Điểm đạt bài thi cuối khóa phải là số nguyên' })
  @IsOptional()
  final_test_passing_score?: number;

  @IsArray({ message: 'Danh sách câu hỏi bài thi cuối khóa phải là mảng' })
  @IsOptional()
  final_test_questions?: Array<Record<string, unknown>>;

  @IsOptional()
  is_published?: boolean;

  @IsOptional()
  modules?: Array<Record<string, unknown>>;
}

export class UpdateCourseDto {
  @IsString({ message: 'Tên khóa học phải là chuỗi ký tự' })
  @IsOptional()
  title?: string;

  @IsString({ message: 'Slug khóa học phải là chuỗi ký tự' })
  @IsOptional()
  slug?: string;

  @IsString({ message: 'Mô tả khóa học phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @IsString({ message: 'Ảnh đại diện khóa học phải là chuỗi ký tự' })
  @IsOptional()
  thumbnail_url?: string;

  @IsOptional()
  target_score?: number;

  @IsEnum(CourseCategory, { message: 'Danh mục khóa học không hợp lệ' })
  @IsOptional()
  category?: CourseCategory;

  @IsArray({ message: 'Danh sách kỹ năng phải là một mảng' })
  @IsEnum(SkillType, { each: true, message: 'Kỹ năng không hợp lệ (LISTENING, READING, SPEAKING, WRITING)' })
  @IsOptional()
  skills?: SkillType[];

  @IsEnum(CourseLevel, { message: 'Cấp độ khóa học không hợp lệ (BEGINNER, INTERMEDIATE, ADVANCED)' })
  @IsOptional()
  level?: CourseLevel;

  @IsInt({ message: 'Giá khóa học phải là số nguyên' })
  @IsOptional()
  price?: number;

  @IsInt({ message: 'Giá khuyến mãi phải là số nguyên' })
  @IsOptional()
  discount_price?: number;

  @IsString({ message: 'ID bài thi Pre-test phải là chuỗi' })
  @IsOptional()
  pre_test_exam_id?: string;

  @IsString({ message: 'ID bài thi Final-test phải là chuỗi' })
  @IsOptional()
  final_test_exam_id?: string;

  @IsInt({ message: 'Điểm đạt bài thi cuối khóa phải là số nguyên' })
  @IsOptional()
  final_test_passing_score?: number;

  @IsArray({ message: 'Danh sách câu hỏi bài thi cuối khóa phải là mảng' })
  @IsOptional()
  final_test_questions?: Array<Record<string, unknown>>;

  @IsOptional()
  is_published?: boolean;

  @IsOptional()
  modules?: Array<Record<string, unknown>>;
}
