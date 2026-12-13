// DTO xác thực dữ liệu khi cập nhật thông tin cá nhân và điểm đánh giá năng lực của người dùng.

import { IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Gender } from '@apps/user-service/src/schemas/user-profile.schema';

export class UpdateUserProfileDto {
  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @IsOptional()
  full_name?: string;

  @IsString({ message: 'Đường dẫn ảnh đại diện phải là chuỗi ký tự' })
  @IsOptional()
  avatar_url?: string;

  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @IsOptional()
  phone_number?: string;

  @IsEnum(Gender, { message: 'Giới tính phải là MALE, FEMALE hoặc OTHER' })
  @IsOptional()
  gender?: Gender;

  @IsDateString({}, { message: 'Ngày sinh phải là định dạng ngày hợp lệ (YYYY-MM-DD)' })
  @IsOptional()
  date_of_birth?: string;

  @IsInt({ message: 'Điểm TOEIC mục tiêu phải là số nguyên' })
  @Min(0, { message: 'Điểm TOEIC mục tiêu tối thiểu là 0' })
  @Max(1390, { message: 'Điểm TOEIC mục tiêu tối đa là 1390' })
  @IsOptional()
  target_toeic_score?: number;

  @IsInt({ message: 'Điểm TOEIC 2 kỹ năng mục tiêu phải là số nguyên' })
  @Min(0, { message: 'Điểm TOEIC mục tiêu tối thiểu là 0' })
  @Max(990, { message: 'Điểm TOEIC 2 kỹ năng mục tiêu tối đa là 990' })
  @IsOptional()
  target_toeic_2skills_score?: number;

  @IsInt({ message: 'Điểm TOEIC 4 kỹ năng mục tiêu phải là số nguyên' })
  @Min(0, { message: 'Điểm TOEIC mục tiêu tối thiểu là 0' })
  @Max(990, { message: 'Điểm mục tiêu Nghe & Đọc (4 kỹ năng) tối đa là 990' })
  @IsOptional()
  target_toeic_4skills_score?: number;

  @IsInt({ message: 'Điểm mục tiêu Nói & Viết phải là số nguyên' })
  @Min(0, { message: 'Điểm mục tiêu Nói & Viết tối thiểu là 0' })
  @Max(400, { message: 'Điểm mục tiêu Nói & Viết tối đa là 400' })
  @IsOptional()
  target_toeic_4skills_sw_score?: number;

  @IsNumber({}, { message: 'Điểm 2 kỹ năng phải là số' })
  @IsOptional()
  placement_2skills_test_score?: number;

  @IsNumber({}, { message: 'Điểm nghe 2 kỹ năng phải là số' })
  @IsOptional()
  placement_2skills_listening_score?: number;

  @IsNumber({}, { message: 'Điểm đọc 2 kỹ năng phải là số' })
  @IsOptional()
  placement_2skills_reading_score?: number;

  @IsNumber({}, { message: 'Điểm 4 kỹ năng phải là số' })
  @IsOptional()
  placement_4skills_test_score?: number;

  @IsNumber({}, { message: 'Điểm nghe 4 kỹ năng phải là số' })
  @IsOptional()
  placement_4skills_listening_score?: number;

  @IsNumber({}, { message: 'Điểm đọc 4 kỹ năng phải là số' })
  @IsOptional()
  placement_4skills_reading_score?: number;

  @IsNumber({}, { message: 'Điểm nói 4 kỹ năng phải là số' })
  @IsOptional()
  placement_4skills_speaking_score?: number;

  @IsNumber({}, { message: 'Điểm viết 4 kỹ năng phải là số' })
  @IsOptional()
  placement_4skills_writing_score?: number;

  @IsInt({ message: 'Mục tiêu học tập hàng ngày phải là số nguyên' })
  @Min(1, { message: 'Mục tiêu học tập tối thiểu là 1 phút/ngày' })
  @IsOptional()
  learning_goal_minutes_per_day?: number;

  @IsString({ message: 'Chức danh / Học vị phải là chuỗi ký tự' })
  @IsOptional()
  academic_title?: string;

  @IsString({ message: 'Tiểu sử cá nhân phải là chuỗi ký tự' })
  @IsOptional()
  bio?: string;

  @IsNumber({}, { message: 'Điểm test đầu vào phải là số' })
  @IsOptional()
  placement_test_score?: number;

  @IsNumber({}, { message: 'Điểm nghe test đầu vào phải là số' })
  @IsOptional()
  placement_listening_score?: number;

  @IsNumber({}, { message: 'Điểm đọc test đầu vào phải là số' })
  @IsOptional()
  placement_reading_score?: number;

  @IsNumber({}, { message: 'Điểm nói test đầu vào phải là số' })
  @IsOptional()
  placement_speaking_score?: number;

  @IsNumber({}, { message: 'Điểm viết test đầu vào phải là số' })
  @IsOptional()
  placement_writing_score?: number;

  @IsString({ message: 'Loại bài thi đánh giá năng lực phải là chuỗi' })
  @IsOptional()
  placement_skills_type?: string;

  @IsDateString({}, { message: 'Thời gian làm bài test đầu vào phải là ngày hợp lệ' })
  @IsOptional()
  placement_tested_at?: string;

  @IsNumber({}, { message: 'Điểm ước tính hiện tại phải là số' })
  @IsOptional()
  current_estimated_score?: number;

  @IsString({ message: 'Trình độ ước tính phải là chuỗi ký tự' })
  @IsOptional()
  estimated_level?: string;

  @IsBoolean({ message: 'is_score_manually_edited phải là boolean' })
  @IsOptional()
  is_score_manually_edited?: boolean;
}
