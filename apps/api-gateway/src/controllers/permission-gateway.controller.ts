// Controller tiếp nhận và xử lý các tuyến API HTTP quản lý danh mục quyền hạn và đồng bộ từ Controller Backend.

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { DatabaseSeederService } from '@apps/api-gateway/src/services/database-seeder.service';
import { ResponseMessage, Roles, UpdatePermissionDto, UserRole } from '@libs/common/src';

@Roles(UserRole.ADMIN)
@Controller('permissions')
export class PermissionGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly databaseSeederService: DatabaseSeederService,
  ) {}

  @ResponseMessage('Đồng bộ danh mục quyền hạn từ Backend thành công')
  @Post('sync')
  async syncPermissionsFromBackend() {
    return this.databaseSeederService.syncPermissionsFromBackend();
  }

  @ResponseMessage('Lấy danh sách quyền thành công')
  @Get()
  async getAllPermissions(
    @Query() query: Record<string, string>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/permissions${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @ResponseMessage('Lấy chi tiết quyền thành công')
  @Get(':id')
  async getPermissionById(
    @Param('id') id: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/permissions/${id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật thông tin quyền hạn thành công')
  @Put(':id')
  async updatePermission(
    @Param('id') id: string,
    @Body() body: UpdatePermissionDto,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/permissions/${id}/update`, body, headers);
  }

  @ResponseMessage('Xóa quyền thành công')
  @Delete(':id')
  async deletePermission(
    @Param('id') id: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/permissions/${id}/delete`, undefined, headers);
  }
}
