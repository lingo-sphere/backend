import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, Roles, UserRole } from '@libs/common/src';

@Controller('permissions')
export class PermissionGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo quyền mới thành công')
  @Post()
  async createPermission(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/permissions', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách quyền thành công')
  @Get()
  async getAllPermissions(@Query('module') module: string, @Headers() headers: any) {
    const query = module ? `?module=${module}` : '';
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/permissions${query}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy chi tiết quyền thành công')
  @Get(':id')
  async getPermissionById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/permissions/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật quyền thành công')
  @Put(':id')
  async updatePermission(@Param('id') id: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/permissions/${id}/update`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Xóa quyền thành công')
  @Delete(':id')
  async deletePermission(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/permissions/${id}/delete`, undefined, headers);
  }
}
