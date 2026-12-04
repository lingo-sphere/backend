// Service quản lý vai trò, quyền hạn RBAC và đồng bộ cache Redis.

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import mongoose, { Model } from 'mongoose';
import {
  CreatePermissionDto,
  UpdatePermissionDto,
} from '@apps/auth-service/src/dto/permission.dto';
import {
  CreateRoleDto,
  UpdateRoleDto,
} from '@apps/auth-service/src/dto/role.dto';
import {
  AuthAccount,
  AuthAccountDocument,
  UserRole,
} from '@apps/auth-service/src/schemas/auth-account.schema';
import {
  Permission,
  PermissionModel,
} from '@apps/auth-service/src/schemas/permission.schema';
import {
  Role,
  RoleDocument,
  RoleModel,
} from '@apps/auth-service/src/schemas/role.schema';
import {
  RedisService,
  ValidateObjectId,
  paginateWithAqp,
} from '@libs/common/src';

interface PopulatedPermissionDoc {
  _id: mongoose.Types.ObjectId | string;
  method?: string;
  api_path?: string;
  module?: string;
  name?: string;
  is_active?: boolean;
  isDeleted?: boolean;
}

const SYSTEM_ROLE_NAMES = new Set<string>(Object.values(UserRole));

@Injectable()
export class RbacService {
  constructor(
    @InjectModel(Role.name) private roleModel: RoleModel,
    @InjectModel(Permission.name) private permissionModel: PermissionModel,
    @InjectModel(AuthAccount.name)
    private authAccountModel: Model<AuthAccountDocument>,
    private redisService: RedisService,
  ) {}

  private async normalizePermissionObjectIds(
    permissions: unknown,
  ): Promise<mongoose.Types.ObjectId[]> {
    if (permissions === undefined) {
      return [];
    }
    if (!Array.isArray(permissions)) {
      throw new BadRequestException('Danh sách quyền phải là một mảng ID');
    }
    const uniqueIds = new Set<string>();
    for (const item of permissions) {
      const rawId =
        typeof item === 'string'
          ? item
          : item && typeof item === 'object' && '_id' in item
          ? String((item as { _id: unknown })._id)
          : '';
      if (!rawId || !mongoose.Types.ObjectId.isValid(rawId)) {
        throw new BadRequestException('Danh sách quyền chứa ID không hợp lệ');
      }
      uniqueIds.add(rawId.toLowerCase());
    }
    const ids = Array.from(uniqueIds).map(
      (pid) => new mongoose.Types.ObjectId(pid),
    );
    if (ids.length > 0) {
      const existingCount = await this.permissionModel.countDocuments({
        _id: { $in: ids },
        isDeleted: { $ne: true },
      });
      if (existingCount !== ids.length) {
        throw new BadRequestException(
          'Danh sách quyền chứa quyền không tồn tại hoặc đã bị xóa',
        );
      }
    }
    return ids;
  }

  private async invalidateAllRolePermissionCaches(): Promise<void> {
    const roles = await this.roleModel
      .find({}, { _id: 1, name: 1 })
      .lean()
      .exec();
    const keys: string[] = [];
    for (const role of roles) {
      if (role._id) keys.push(`role:permissions:${String(role._id)}`);
      if (role.name)
        keys.push(`role:permissions:${String(role.name).toUpperCase()}`);
    }
    if (keys.length > 0) {
      await Promise.all(keys.map((key) => this.redisService.del(key)));
    }
  }

  async createPermission(dto: CreatePermissionDto) {
    const { name, api_path, method, module, description, is_active } = dto;
    const cleanMethod = method.toUpperCase();
    const cleanModule = module.toUpperCase();

    const existing = await this.permissionModel.findOne({
      api_path,
      method: cleanMethod,
    });
    if (existing) {
      throw new ConflictException(
        `Quyền cho endpoint [${cleanMethod} ${api_path}] đã tồn tại`,
      );
    }

    return this.permissionModel.create({
      name,
      api_path,
      method: cleanMethod,
      module: cleanModule,
      description,
      is_active: is_active !== false,
    });
  }

  async getAllPermissions(queryString: string | Record<string, unknown> = '') {
    return paginateWithAqp(this.permissionModel, queryString, {
      defaultLimit: 10,
      maxLimit: 1000,
      defaultSort: { module: 1, api_path: 1 },
    });
  }

  @ValidateObjectId()
  async getPermissionById(id: string) {
    const permission = await this.permissionModel.findById(id).exec();
    if (!permission)
      throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return permission;
  }

  @ValidateObjectId()
  async updatePermission(id: string, dto: UpdatePermissionDto) {
    const { name, api_path, method, module, description, is_active } = dto;
    const current = await this.permissionModel.findById(id);
    if (!current)
      throw new NotFoundException(`Không tìm thấy Permission [${id}]`);

    const targetMethod = method
      ? method.toUpperCase()
      : current.method.toUpperCase();
    const targetPath = api_path ? api_path.trim() : current.api_path.trim();

    const existing = await this.permissionModel.findOne({
      _id: { $ne: id },
      api_path: targetPath,
      method: targetMethod,
    });
    if (existing) {
      throw new ConflictException(
        `Quyền cho endpoint [${targetMethod} ${targetPath}] đã tồn tại ở quyền hạn khác`,
      );
    }

    const updateFields: Record<string, unknown> = {
      api_path: targetPath,
      method: targetMethod,
    };
    if (name !== undefined) updateFields.name = name;
    if (module !== undefined) updateFields.module = module.toUpperCase();
    if (description !== undefined) updateFields.description = description;
    if (is_active !== undefined) updateFields.is_active = is_active;

    const updated = await this.permissionModel.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true },
    );

    await this.invalidateAllRolePermissionCaches();
    return updated;
  }

  @ValidateObjectId()
  async deletePermission(id: string) {
    const deleted = await this.permissionModel.deleteOne({ _id: id });
    if (deleted.deletedCount === 0) {
      throw new NotFoundException(`Không tìm thấy quyền cho ID: ${id}`);
    }
    const permObjId = new mongoose.Types.ObjectId(id);
    await this.roleModel.updateMany(
      { permissions: { $in: [id, permObjId] } },
      { $pull: { permissions: { $in: [id, permObjId] } } },
    );
    await this.invalidateAllRolePermissionCaches();
    return { message: 'Đã xóa vĩnh viễn quyền thành công' };
  }

  async createRole(dto: CreateRoleDto) {
    const { name, description, is_active, permissions } = dto;
    const cleanName = name.trim().toUpperCase();
    if (!cleanName)
      throw new BadRequestException('Tên vai trò không được để trống');

    const existing = await this.roleModel.findOne({ name: cleanName });
    if (existing) {
      throw new ConflictException(`Vai trò (Role) [${name}] đã tồn tại`);
    }

    const permIds = await this.normalizePermissionObjectIds(permissions);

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
      maxLimit: 200,
      populate: 'permissions',
      defaultSort: { created_at: -1 },
    });
  }

  @ValidateObjectId()
  async getRoleById(id: string) {
    const role = await this.roleModel
      .findById(id)
      .populate('permissions')
      .exec();
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);
    return role;
  }

  @ValidateObjectId()
  async updateRole(id: string, dto: UpdateRoleDto) {
    const { name, description, is_active, permissions } = dto;
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    const oldName = role.name;
    const nextName = name === undefined ? oldName : name.trim().toUpperCase();
    if (!nextName)
      throw new BadRequestException('Tên vai trò không được để trống');
    if (nextName !== oldName) {
      if (SYSTEM_ROLE_NAMES.has(oldName)) {
        throw new BadRequestException('Không thể đổi tên vai trò hệ thống');
      }
      if (
        await this.authAccountModel.exists({
          $or: [{ role_id: id }, { role: oldName }],
        })
      ) {
        throw new ConflictException(
          'Không thể đổi tên vai trò đang được tài khoản sử dụng',
        );
      }
      if (await this.roleModel.exists({ _id: { $ne: id }, name: nextName })) {
        throw new ConflictException(`Vai trò [${nextName}] đã tồn tại`);
      }
    }
    if (oldName === UserRole.ADMIN && is_active === false) {
      throw new BadRequestException(
        'Không thể vô hiệu hóa vai trò quản trị hệ thống',
      );
    }
    role.name = nextName;
    if (description !== undefined) role.description = description;
    if (is_active !== undefined) role.is_active = is_active;
    if (permissions !== undefined) {
      const dedupedIds = await this.normalizePermissionObjectIds(permissions);
      role.set('permissions', dedupedIds);
    }

    await role.save();

    await Promise.all([
      this.redisService.del(`role:permissions:${String(role._id)}`),
      this.redisService.del(`role:permissions:${role.name}`),
      oldName && oldName !== role.name
        ? this.redisService.del(`role:permissions:${oldName}`)
        : Promise.resolve(),
    ]);

    return {
      message:
        'Cập nhật vai trò & phân quyền thành công (Cache Redis đã được làm mới)',
      role,
    };
  }

  @ValidateObjectId()
  async deleteRole(id: string) {
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    if (SYSTEM_ROLE_NAMES.has(role.name)) {
      throw new BadRequestException('Không thể xóa vai trò hệ thống');
    }
    if (
      await this.authAccountModel.exists({
        $or: [{ role_id: id }, { role: role.name }],
      })
    ) {
      throw new ConflictException(
        'Không thể xóa vai trò đang được tài khoản sử dụng',
      );
    }

    await this.roleModel.deleteOne({ _id: id });
    await Promise.all([
      this.redisService.del(`role:permissions:${String(role._id)}`),
      this.redisService.del(`role:permissions:${role.name}`),
    ]);

    return { message: 'Đã xóa vĩnh viễn vai trò thành công', role_id: id };
  }

  async getRolePermissions(roleIdOrName: string) {
    let role:
      | (Omit<RoleDocument, 'permissions'> & {
          permissions: PopulatedPermissionDoc[];
        })
      | null = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel
        .findById(roleIdOrName)
        .populate<{ permissions: PopulatedPermissionDoc[] }>('permissions')
        .exec();
    }
    if (!role) {
      role = await this.roleModel
        .findOne({ name: roleIdOrName.toUpperCase() })
        .populate<{ permissions: PopulatedPermissionDoc[] }>('permissions')
        .exec();
    }

    if (
      !role ||
      role.is_active === false ||
      role.isDeleted === true ||
      !role.permissions
    ) {
      return [];
    }

    const seen = new Set<string>();
    const results: Array<{
      _id: mongoose.Types.ObjectId | string;
      method: string;
      api_path: string;
      module: string;
      name: string;
    }> = [];

    for (const p of role.permissions) {
      if (!p || !p.api_path || p.is_active === false || p.isDeleted === true) {
        continue;
      }
      const method = (p.method || 'GET').toUpperCase();
      const key = `${method}:${p.api_path}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      results.push({
        _id: p._id,
        method,
        api_path: p.api_path,
        module: p.module || '',
        name: p.name || '',
      });
    }

    return results;
  }

  async assignUserRole(userId: string, roleIdOrName: string) {
    if (typeof roleIdOrName !== 'string' || !roleIdOrName.trim()) {
      throw new BadRequestException(
        'Role ID hoặc tên role không được để trống',
      );
    }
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
    if (!role.is_active || role.isDeleted) {
      throw new BadRequestException(
        'Không thể gán vai trò đã bị vô hiệu hóa hoặc xóa',
      );
    }

    const account = await this.authAccountModel.findOneAndUpdate(
      { user_id: userId },
      { $set: { role: role.name, role_id: String(role._id) } },
      { new: true },
    );
    if (!account) {
      throw new NotFoundException(
        `Không tìm thấy tài khoản người dùng [${userId}]`,
      );
    }

    return {
      message: `Đã gán vai trò [${role.name}] cho người dùng thành công`,
      user_id: userId,
      role: account.role,
      role_id: account.role_id,
    };
  }
}
