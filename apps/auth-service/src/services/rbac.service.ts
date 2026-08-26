import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreatePermissionDto, UpdatePermissionDto } from '@apps/auth-service/src/dto/permission.dto';
import { CreateRoleDto, UpdateRoleDto } from '@apps/auth-service/src/dto/role.dto';
import { AuthAccount, AuthAccountDocument } from '@apps/auth-service/src/schemas/auth-account.schema';
import { Permission, PermissionModel } from '@apps/auth-service/src/schemas/permission.schema';
import { Role, RoleModel } from '@apps/auth-service/src/schemas/role.schema';
import { RedisService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class RbacService {
  constructor(
    @InjectModel(Role.name) private roleModel: RoleModel,
    @InjectModel(Permission.name) private permissionModel: PermissionModel,
    @InjectModel(AuthAccount.name) private authAccountModel: Model<AuthAccountDocument>,
    private redisService: RedisService,
  ) {}

  async createPermission(dto: CreatePermissionDto) {
    const existing = await this.permissionModel.findOne({
      api_path: dto.api_path,
      method: dto.method.toUpperCase(),
    });
    if (existing) {
      throw new ConflictException(`Quyền cho endpoint [${dto.method} ${dto.api_path}] đã tồn tại`);
    }

    return this.permissionModel.create({
      ...dto,
      method: dto.method.toUpperCase(),
      module: dto.module.toUpperCase(),
    });
  }

  async getAllPermissions(module?: string) {
    const filter: Record<string, unknown> = {};
    if (module) filter.module = module.toUpperCase();
    return this.permissionModel.find(filter).sort({ module: 1, api_path: 1 }).exec();
  }

  @ValidateObjectId()
  async getPermissionById(id: string) {
    const permission = await this.permissionModel.findById(id).exec();
    if (!permission) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return permission;
  }

  @ValidateObjectId()
  async updatePermission(id: string, dto: UpdatePermissionDto) {
    const updated = await this.permissionModel.findByIdAndUpdate(
      id,
      {
        $set: {
          ...dto,
          method: dto.method ? dto.method.toUpperCase() : undefined,
          module: dto.module ? dto.module.toUpperCase() : undefined,
        },
      },
      { new: true },
    );
    if (!updated) throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    return updated;
  }

  @ValidateObjectId()
  async deletePermission(id: string) {
    const deleted = await this.permissionModel.softDelete({ _id: id });
    return { message: 'Đã xóa quyền thành công', result: deleted };
  }

  async createRole(dto: CreateRoleDto) {
    const existing = await this.roleModel.findOne({ name: dto.name.toUpperCase() });
    if (existing) {
      throw new ConflictException(`Vai trò (Role) [${dto.name}] đã tồn tại`);
    }

    return this.roleModel.create({
      ...dto,
      name: dto.name.toUpperCase(),
      is_active: dto.is_active !== undefined ? dto.is_active : true,
    });
  }

  async getAllRoles() {
    return this.roleModel.find().populate('permissions').sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getRoleById(id: string) {
    const role = await this.roleModel.findById(id).populate('permissions').exec();
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);
    return role;
  }

  @ValidateObjectId()
  async updateRole(id: string, dto: UpdateRoleDto) {
    const role = await this.roleModel.findById(id);
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    const oldName = role.name;
    if (dto.name) role.name = dto.name.toUpperCase();
    if (dto.description !== undefined) role.description = dto.description;
    if (dto.is_active !== undefined) role.is_active = dto.is_active;
    if (dto.permissions) role.permissions = dto.permissions as any;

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

    await this.roleModel.softDelete({ _id: id });
    await Promise.all([
      this.redisService.del(`role:permissions:${role._id}`),
      this.redisService.del(`role:permissions:${role.name}`),
    ]);

    return { message: 'Đã xóa vai trò thành công', role_id: id };
  }

  async getRolePermissions(roleIdOrName: string) {
    let role = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel.findById(roleIdOrName).populate('permissions').exec();
    }
    if (!role) {
      role = await this.roleModel.findOne({ name: roleIdOrName.toUpperCase() }).populate('permissions').exec();
    }

    if (!role) {
      return [];
    }

    return role.permissions || [];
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
