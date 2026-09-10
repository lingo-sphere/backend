// DTO định nghĩa dữ liệu cập nhật cài đặt phòng chat chung.
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

export class UpdateRoomSettingDto {
  @IsOptional()
  @IsBoolean({ message: 'is_chat_enabled phải là kiểu boolean' })
  is_chat_enabled?: boolean;

  @IsOptional()
  @IsInt({ message: 'slow_mode_seconds phải là số nguyên' })
  @Min(0, { message: 'slow_mode_seconds không được nhỏ hơn 0' })
  @Max(120, { message: 'slow_mode_seconds không được vượt quá 120 giây' })
  slow_mode_seconds?: number;
}
