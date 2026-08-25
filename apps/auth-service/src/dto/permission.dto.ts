import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreatePermissionDto {
  @IsNotEmpty({ message: 'Tên quyền không được để trống' })
  @IsString()
  name: string;

  @IsNotEmpty({ message: 'Đường dẫn API (api_path) không được để trống' })
  @IsString()
  api_path: string;

  @IsNotEmpty({ message: 'Phương thức HTTP (method) không được để trống' })
  @IsString()
  method: string; // GET, POST, PUT, DELETE, PATCH

  @IsNotEmpty({ message: 'Phân hệ (module) không được để trống' })
  @IsString()
  module: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdatePermissionDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  api_path?: string;

  @IsOptional()
  @IsString()
  method?: string;

  @IsOptional()
  @IsString()
  module?: string;

  @IsOptional()
  @IsString()
  description?: string;
}
