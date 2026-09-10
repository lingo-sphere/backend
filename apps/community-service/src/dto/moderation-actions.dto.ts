// DTO định nghĩa các thao tác kiểm duyệt cấm chat, đuổi và chặn thành viên.
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';

export class MuteMemberDto {
  @IsNotEmpty({ message: 'target_user_id không được để trống' })
  @IsString({ message: 'target_user_id phải là chuỗi' })
  target_user_id: string;

  @IsNotEmpty({ message: 'duration_minutes không được để trống' })
  @IsInt({ message: 'duration_minutes phải là số nguyên' })
  @Min(1, { message: 'Thời gian cấm chat tối thiểu là 1 phút' })
  @Max(43200, { message: 'Thời gian cấm chat tối đa là 30 ngày' })
  duration_minutes: number;

  @IsOptional()
  @IsString({ message: 'Lý do phải là chuỗi' })
  reason?: string;

  @IsOptional()
  @IsString({ message: 'Tên học viên phải là chuỗi' })
  user_name?: string;

  @IsOptional()
  @IsString({ message: 'Avatar phải là chuỗi' })
  user_avatar?: string;
}

export class KickMemberDto {
  @IsNotEmpty({ message: 'target_user_id không được để trống' })
  @IsString({ message: 'target_user_id phải là chuỗi' })
  target_user_id: string;

  @IsOptional()
  @IsInt({ message: 'cooldown_minutes phải là số nguyên' })
  @Min(1, { message: 'Thời gian chờ tối thiểu 1 phút' })
  @Max(10080, { message: 'Thời gian chờ tối đa 7 ngày' })
  cooldown_minutes?: number;

  @IsOptional()
  @IsString({ message: 'Lý do phải là chuỗi' })
  reason?: string;

  @IsOptional()
  @IsString({ message: 'Tên học viên phải là chuỗi' })
  user_name?: string;

  @IsOptional()
  @IsString({ message: 'Avatar phải là chuỗi' })
  user_avatar?: string;
}

export class BanMemberDto {
  @IsNotEmpty({ message: 'target_user_id không được để trống' })
  @IsString({ message: 'target_user_id phải là chuỗi' })
  target_user_id: string;

  @IsNotEmpty({ message: 'Lý do cấm không được để trống' })
  @IsString({ message: 'Lý do phải là chuỗi' })
  reason: string;

  @IsOptional()
  @IsString({ message: 'Tên học viên phải là chuỗi' })
  user_name?: string;

  @IsOptional()
  @IsString({ message: 'Avatar phải là chuỗi' })
  user_avatar?: string;
}
