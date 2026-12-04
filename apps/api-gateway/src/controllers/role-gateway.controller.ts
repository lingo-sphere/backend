// Controller tiếp nhận và xử lý các tuyến API HTTP quản lý vai trò và phân quyền.

import { Body, Controller, Delete, ForbiddenException, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { DatabaseSeederService } from '@apps/api-gateway/src/services/database-seeder.service';
import { IUser, ResponseMessage, Roles, User, UserRole } from '@libs/common/src';
import { AssignUserRoleDto, CreateRoleDto, UpdateRoleDto } from '@apps/auth-service/src/dto/role.dto';

@Controller('roles')
export class RoleGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly databaseSeederService: DatabaseSeederService,
  ) {}

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Tạo vai trò mới thành công')
  @Post()
  async createRole(
    @Body() body: CreateRoleDto,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/roles', body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy danh sách vai trò thành công')
  @Get()
  async getAllRoles(
    @Query() query: Record<string, string>,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Lấy chi tiết vai trò thành công')
  @Get(':id')
  async getRoleById(
    @Param('id') id: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Cập nhật vai trò thành công')
  @Put(':id')
  async updateRole(
    @Param('id') id: string,
    @Body() body: UpdateRoleDto,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/update`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Xóa vai trò thành công')
  @Delete(':id')
  async deleteRole(
    @Param('id') id: string,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/${id}/delete`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Gán vai trò cho người dùng thành công')
  @Post('assign/:userId')
  async assignUserRole(
    @Param('userId') userId: string,
    @Body() body: AssignUserRoleDto,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/roles/assign/${userId}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Khởi tạo quyền và vai trò mặc định thành công')
  @Post('seed-default')
  async seedDefaultRolesAndPermissions() {
    return this.databaseSeederService.seedDefaultRolesAndPermissions();
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách quyền của vai trò thành công')
  @Get(':roleIdOrName/permissions')
  async getRolePermissions(
    @Param('roleIdOrName') roleIdOrName: string,
    @User() user: IUser,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ) {
    const userRole = String(user?.role || '').toUpperCase();
    const ownRoleId = String(user?.role_id || '').toUpperCase();
    const requested = decodeURIComponent(roleIdOrName).toUpperCase();
    if (userRole !== 'ADMIN' && requested !== userRole && (!ownRoleId || requested !== ownRoleId)) {
      throw new ForbiddenException('Bạn chỉ được phép xem danh sách quyền của chính vai trò của mình');
    }
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/roles/${encodeURIComponent(roleIdOrName)}/permissions`, undefined, headers);
  }
}
