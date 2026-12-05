// DTO xác thực cập nhật thông tin hiển thị quyền hạn và kiểu kết quả đồng bộ quyền từ Backend.

import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class UpdatePermissionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Tên quyền hạn không được để trống' })
  name?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Phân hệ (module) không được để trống' })
  module?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export interface UnmatchedPermissionSummary {
  _id: string;
  method: string;
  api_path: string;
  name: string;
}

export interface SyncPermissionsResult {
  message: string;
  added_count: number;
  existing_count: number;
  total_permissions: number;
  discovered_routes_count: number;
  unmatched_permissions_count: number;
  unmatched_permissions: UnmatchedPermissionSummary[];
}
