/**
 * @file upload-media.dto.ts
 * @description DTO tải lên file đa phương tiện (ảnh, video, audio) lên Cloudflare R2
 */

import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';
import { MediaContentType, MediaOwnerType } from '@apps/media-service/src/schemas/media-file.schema';

export class UploadMediaDto {
  @IsEnum(MediaOwnerType, { message: 'Loại chủ sở hữu media không hợp lệ' })
  @IsOptional()
  media_owner_type?: string;

  @IsEnum(MediaContentType, { message: 'Loại nội dung không hợp lệ (AUDIO, IMAGE, VIDEO, DOCUMENT)' })
  @IsOptional()
  content_type?: string;

  @IsOptional()
  @IsString()
  user_content_type?: string;

  @IsOptional()
  @IsString()
  content_id?: string;

  @IsOptional()
  @IsInt()
  meaning_index?: number;

  @IsOptional()
  @IsString()
  alt_text_en?: string;

  @IsOptional()
  @IsString()
  alt_text_vi?: string;

  @IsOptional()
  @IsString()
  source_context?: string;

  @IsOptional()
  @IsString()
  folder?: string;
}

export class PresignedUploadDto {
  @IsOptional()
  @IsString()
  folder?: string;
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
  media_owner_type?: string;

  @IsEnum(MediaContentType)
  @IsOptional()
  content_type?: string;

  @IsOptional()
  @IsString()
  user_content_type?: string;

  @IsOptional()
  @IsString()
  content_id?: string;

  @IsOptional()
  @IsString()
  source_context?: string;
}
