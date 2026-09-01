/**
 * @file role.dto.ts
 * @description DTO phân quyền vai trò người dùng (Admin, Teacher, Student)
 */

import { IsArray, IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateRoleDto {
  @IsNotEmpty({ message: 'Tên vai trò không được để trống' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  permissions?: string[];
}

export class UpdateRoleDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsArray()
  permissions?: string[];
}

export class AssignUserRoleDto {
  @IsNotEmpty({ message: 'Role ID hoặc Role Name không được để trống' })
  @IsString()
  role_id_or_name: string;
}
