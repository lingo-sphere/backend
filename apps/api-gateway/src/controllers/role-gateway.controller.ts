/**
 * @file role-gateway.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ role-gateway
 */

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { DatabaseSeederService } from '@apps/api-gateway/src/services/database-seeder.service';
import { ResponseMessage } from '@libs/common/src';

@Controller('roles')
export class RoleGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly databaseSeederService: DatabaseSeederService,
  ) {}

  @ResponseMessage('Tạo vai trò mới thành công')
  @Post()
  async createRole(@Body() body: Record<string, unknown>, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/roles', body, headers as any);
  }

  @ResponseMessage('Lấy danh sách vai trò thành công')
  @Get()
  async getAllRoles(@Query() query: Record<string, string>, @Headers() headers: Record<string, unknown>) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles${queryString ? '?' + queryString : ''}`, undefined, headers as any);
  }

  @ResponseMessage('Lấy chi tiết vai trò thành công')
  @Get(':id')
  async getRoleById(@Param('id') id: string, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles/${id}`, undefined, headers as any);
  }

  @ResponseMessage('Cập nhật vai trò thành công')
  @Put(':id')
  async updateRole(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/update`, body, headers as any);
  }

  @ResponseMessage('Xóa vai trò thành công')
  @Delete(':id')
  async deleteRole(@Param('id') id: string, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/delete`, undefined, headers as any);
  }

  @ResponseMessage('Gán vai trò cho người dùng thành công')
  @Post('assign/:userId')
  async assignUserRole(@Param('userId') userId: string, @Body('role') role: string, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/assign/${userId}`, { role }, headers as any);
  }

  @ResponseMessage('Khởi tạo quyền và vai trò mặc định thành công')
  @Post('seed-default')
  async seedDefaultRolesAndPermissions() {
    return this.databaseSeederService.seedDefaultRolesAndPermissions();
  }

  @ResponseMessage('Lấy danh sách quyền của vai trò thành công')
  @Get(':roleIdOrName/permissions')
  async getRolePermissions(@Param('roleIdOrName') roleIdOrName: string, @Headers() headers: Record<string, unknown>) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles/${encodeURIComponent(roleIdOrName)}/permissions`, undefined, headers as any);
  }
}
