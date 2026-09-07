/**
 * @file rbac.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ rbac
 */

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import mongoose, { Model } from 'mongoose';
import { CreatePermissionDto, UpdatePermissionDto } from '@apps/auth-service/src/dto/permission.dto';
import { CreateRoleDto, UpdateRoleDto } from '@apps/auth-service/src/dto/role.dto';
import { AuthAccount, AuthAccountDocument } from '@apps/auth-service/src/schemas/auth-account.schema';
import { Permission, PermissionModel } from '@apps/auth-service/src/schemas/permission.schema';
import { Role, RoleModel } from '@apps/auth-service/src/schemas/role.schema';
import { RedisService, ValidateObjectId, paginateWithAqp } from '@libs/common/src';

@Injectable()
export class RbacService {
  constructor(
    @InjectModel(Role.name) private roleModel: RoleModel,
    @InjectModel(Permission.name) private permissionModel: PermissionModel,
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    private redisService: RedisService,
  ) {}

  async createPermission(dto: CreatePermissionDto) {
    const { name, api_path, method, module, description } = dto;
    const cleanMethod = method.toUpperCase();
    const cleanModule = module.toUpperCase();

    const existing = await this.permissionModel.findOne({
      api_path,
      method: cleanMethod,
    });
    if (existing) {
      throw new ConflictException(`Quyền cho endpoint [${cleanMethod} ${api_path}] đã tồn tại`);
    }

    return this.permissionModel.create({
      name,
      api_path,
      method: cleanMethod,
      module: cleanModule,
      description,
    });
  }

  async getAllPermissions(queryString: string | Record<string, unknown> = '') {
    return paginateWithAqp(this.permissionModel, queryString, {
      defaultLimit: 10,
      defaultSort: { module: 1, api_path: 1 },
    });
  }

  @ValidateObjectId()
  async getPermissionById(id: string) {
    const permission = await this.permissionModel.findById(id).exec();
    if (!permission) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return permission;
  }

  @ValidateObjectId()
  async updatePermission(id: string, dto: UpdatePermissionDto) {
    const { name, api_path, method, module, description } = dto;
    const current = await this.permissionModel.findById(id);
    if (!current) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);

    const targetMethod = method ? method.toUpperCase() : current.method.toUpperCase();
    const targetPath = api_path ? api_path.trim() : current.api_path.trim();

    const existing = await this.permissionModel.findOne({
      _id: { $ne: id },
      api_path: targetPath,
      method: targetMethod,
    });
    if (existing) {
      throw new ConflictException(`Quyền cho endpoint [${targetMethod} ${targetPath}] đã tồn tại ở quyền hạn khác`);
    }

    const updated = await this.permissionModel.findByIdAndUpdate(
      id,
      {
        $set: {
          name,
          api_path: targetPath,
          method: targetMethod,
          module: module ? module.toUpperCase() : undefined,
          description,
        },
      },
      { new: true },
    );
    return updated;
  }

  @ValidateObjectId()
  async deletePermission(id: string) {
    const deleted = await this.permissionModel.deleteOne({ _id: id });
    if (deleted.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy quyền cho ID: ${id}`);
    }
    await this.roleModel.updateMany(
      { permissions: id },
      { $pull: { permissions: id } },
    );
    return { message: 'Đã xóa vĩnh viễn quyền thành công' };
  }

  async createRole(dto: CreateRoleDto) {
    const { name, description, is_active, permissions } = dto;
    const cleanName = name.toUpperCase();

    const existing = await this.roleModel.findOne({ name: cleanName });
    if (existing) {
      throw new ConflictException(`Vai trò (Role) [${name}] đã tồn tại`);
    }

    const permIds = Array.isArray(permissions)
      ? permissions.map((p) => new mongoose.Types.ObjectId(typeof p === 'string' ? p : (p as any)._id))
      : [];

    return this.roleModel.create({
      name: cleanName,
      description,
      is_active: is_active !== undefined ? is_active : true,
      permissions: permIds,
    });
  }

  async getAllRoles(queryString: string | Record<string, unknown> = '') {
    await this.roleModel.updateMany(
      { created_at: { $exists: false } },
      { $set: { created_at: new Date(), updated_at: new Date() } },
    );

    return paginateWithAqp(this.roleModel, queryString, {
      defaultLimit: 10,
      populate: 'permissions',
      defaultSort: { created_at: -1 },
    });
  }

  @ValidateObjectId()
  async getRoleById(id: string) {
    const role = await this.roleModel.findById(id).populate('permissions').exec();
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);
    return role;
  }

  @ValidateObjectId()
  async updateRole(id: string, dto: UpdateRoleDto) {
    const { name, description, is_active, permissions } = dto;
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    const oldName = role.name;
    if (name) role.name = name.toUpperCase();
    if (description !== undefined) role.description = description;
    if (is_active !== undefined) role.is_active = is_active;
    if (permissions !== undefined && Array.isArray(permissions)) {
      role.permissions = permissions.map(
        (p) => new mongoose.Types.ObjectId(typeof p === 'string' ? p : (p as any)._id),
      ) as any;
    }

    await role.save();

    await Promise.all([
      this.redisService.del(`role:permissions:${role._id}`),
      this.redisService.del(`role:permissions:${role.name}`),
      oldName && oldName !== role.name ? this.redisService.del(`role:permissions:${oldName}`) : Promise.resolve(),
    ]);

    return {
      message: 'Cập nhật vai trò & phân quyền thành công (Cache Redis đã được làm mới)',
      role,
    };
  }

  @ValidateObjectId()
  async deleteRole(id: string) {
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    await this.roleModel.deleteOne({ _id: id });
    await Promise.all([
      this.redisService.del(`role:permissions:${role._id}`),
      this.redisService.del(`role:permissions:${role.name}`),
    ]);

    return { message: 'Đã xóa vĩnh viễn vai trò thành công', role_id: id };
  }

  async getRolePermissions(roleIdOrName: string) {
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName).populate('permissions').exec();
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() }).populate('permissions').exec();
    }

    if (!role || !role.permissions) {
      return [];
    }

    return (role.permissions as any[]).map((p: any) => ({
      _id: p._id,
      method: (p.method || 'GET').toUpperCase(),
      api_path: p.api_path || '',
      module: p.module || '',
      name: p.name || '',
    }));
  }

  async assignUserRole(userId: string, roleIdOrName: string) {
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName);
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() });
    }

    if (!role) {
      throw new NotFoundException(`Không tìm thấy Role [${roleIdOrName}]`);
    }

    const account = await this.authAccountModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { role: role.name, role_id: String(role._id) } },
      { new: true },
    );
    if (!account) {
      throw new NotFoundException(`Không tìm thấy tài khoản người dùng [${userId}]`);
    }

    return {
      message: `Đã gán vai trò [${role.name}] cho người dùng thành công`,
      user_id: userId,
      role: account.role,
      role_id: account.role_id,
    };
  }
}
