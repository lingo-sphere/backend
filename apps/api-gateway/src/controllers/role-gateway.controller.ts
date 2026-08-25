import { Body, Controller, Delete, Get, Headers, Param, Post, Put } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, Roles, UserRole } from '@libs/common/src';

@Controller('roles')
export class RoleGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo vai trò mới thành công')
  @Post()
  async createRole(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/roles', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách vai trò thành công')
  @Get()
  async getAllRoles(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', '/auth/roles', undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy chi tiết vai trò thành công')
  @Get(':id')
  async getRoleById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật vai trò thành công')
  @Put(':id')
  async updateRole(@Param('id') id: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/update`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Xóa vai trò thành công')
  @Delete(':id')
  async deleteRole(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/delete`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Gán vai trò cho người dùng thành công')
  @Post('assign/:userId')
  async assignUserRole(@Param('userId') userId: string, @Body('role') role: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/assign/${userId}`, { role }, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Khởi tạo quyền và vai trò mặc định thành công')
  @Post('seed-default')
  async seedDefaultRolesAndPermissions(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/roles/seed-default', undefined, headers);
  }
}
