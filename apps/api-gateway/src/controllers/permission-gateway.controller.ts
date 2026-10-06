// Controller tiếp nhận và xử lý các tuyến API HTTP quản lý quyền hạn hệ thống.

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, Roles, UserRole } from '@libs/common/src';

@Roles(UserRole.ADMIN)
@Controller('permissions')
export class PermissionGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Tạo quyền mới thành công')
  @Post()
  async createPermission(
    @Body() body: Record<string, unknown>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/permissions', body, headers);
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

  @ResponseMessage('Cập nhật quyền thành công')
  @Put(':id')
  async updatePermission(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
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
