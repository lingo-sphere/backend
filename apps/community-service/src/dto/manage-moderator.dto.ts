// DTO định nghĩa dữ liệu phân quyền phó nhóm phòng chat.
import { IsBoolean, IsNotEmpty, IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ModeratorPermissionsDto {
  @IsOptional()
  @IsBoolean()
  can_delete_messages?: boolean;

  @IsOptional()
  @IsBoolean()
  can_mute_members?: boolean;

  @IsOptional()
  @IsBoolean()
  can_kick_members?: boolean;

  @IsOptional()
  @IsBoolean()
  can_ban_members?: boolean;

  @IsOptional()
  @IsBoolean()
  can_toggle_room_chat?: boolean;

  @IsOptional()
  @IsBoolean()
  can_pin_messages?: boolean;
}

export class SetModeratorDto {
  @IsNotEmpty({ message: 'user_id không được để trống' })
  @IsString({ message: 'user_id phải là chuỗi ký tự' })
  user_id: string;

  @IsNotEmpty({ message: 'Quyền hạn phó nhóm không được để trống' })
  @IsObject({ message: 'Quyền hạn phó nhóm phải là object' })
  @ValidateNested()
  @Type(() => ModeratorPermissionsDto)
  permissions: ModeratorPermissionsDto;
}
