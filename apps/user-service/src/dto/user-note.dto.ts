/**
 * @file user-note.dto.ts
 * @description DTO tạo và cập nhật ghi chú học tập cá nhân của người dùng
 */

import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { NoteTargetType } from '@apps/user-service/src/schemas/user-note.schema';

export class CreateUserNoteDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsNotEmpty({ message: 'Nội dung ghi chú không được để trống' })
  @IsString()
  content: string;

  @IsNotEmpty()
  @IsEnum(NoteTargetType)
  target_type: string;

  @IsNotEmpty({ message: 'target_id không được để trống' })
  @IsString()
  target_id: string;

  @IsOptional()
  @IsBoolean()
  is_pinned?: boolean;
}

export class UpdateUserNoteDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsBoolean()
  is_pinned?: boolean;

  @IsOptional()
  @IsString()
  status?: string;
}
