// DTO kiểm tra dữ liệu đầu vào khi quản trị viên đổi tên phòng chat cộng đồng.
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateRoomTitleDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tên nhóm phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên nhóm không được để trống' })
  @MinLength(3, { message: 'Tên nhóm phải có ít nhất 3 ký tự' })
  @MaxLength(100, { message: 'Tên nhóm không được vượt quá 100 ký tự' })
  title: string;
}
