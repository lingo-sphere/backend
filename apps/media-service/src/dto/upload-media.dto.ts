import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { MediaOwnerType } from '@apps/media-service/src/schemas/media-file.schema';

export class UploadMediaDto {
  @IsEnum(MediaOwnerType, { message: 'Loại chủ sở hữu media không hợp lệ' })
  @IsOptional()
  media_owner_type?: MediaOwnerType;
}

export class PresignedUploadDto {
  @IsString({ message: 'Tên file phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên file không được để trống' })
  filename: string;

  @IsString({ message: 'MIME type phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'MIME type không được để trống' })
  mime_type: string;

  @IsInt({ message: 'Kích thước file phải là số nguyên (bytes)' })
  @Min(1, { message: 'Kích thước file phải lớn hơn 0' })
  @IsOptional()
  file_size_bytes?: number;

  @IsEnum(MediaOwnerType, { message: 'Loại chủ sở hữu media không hợp lệ' })
  @IsOptional()
  media_owner_type?: MediaOwnerType;
}
