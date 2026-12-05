// Service quản lý vai trò, quyền hạn RBAC và đồng bộ cache Redis.

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import mongoose, { Model } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { UpdatePermissionDto } from '@apps/auth-service/src/dto/permission.dto';
import {
  CreateRoleDto,
  UpdateRoleDto,
} from '@apps/auth-service/src/dto/role.dto';
import {
  AccountStatus,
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
import { TokenService } from '@apps/auth-service/src/services/token.service';
import {
  ESSENTIAL_ADMIN_API_KEYS,
  OutboxService,
  RabbitMQService,
  RedisService,
  SYSTEM_ROLE_NAMES,
  ValidateObjectId,
  isAdminOnlyApi,
  isEssentialAdminApi,
  isStaffRole,
  paginateWithAqp,
} from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

interface PopulatedPermissionDoc {
  _id: mongoose.Types.ObjectId | string;
  method?: string;
  api_path?: string;
  module?: string;
  name?: string;
  is_active?: boolean;
  isDeleted?: boolean;
}

function isPopulatedPermissionDoc(item: unknown): item is PopulatedPermissionDoc {
  return (
    typeof item === 'object' &&
    item !== null &&
    '_id' in item &&
    'api_path' in item
  );
}

@Injectable()
export class RbacService {
  constructor(
    @InjectModel(Role.name) private roleModel: RoleModel,
    @InjectModel(Permission.name) private permissionModel: PermissionModel,
    @InjectModel(AuthAccount.name)
    private authAccountModel: Model<AuthAccountDocument>,
    private redisService: RedisService,
    @Optional() private tokenService?: TokenService,
    @Optional() private outboxService?: OutboxService,
    @Optional() private rabbitMQService?: RabbitMQService,
    @Optional() private discoveryClientService?: DiscoveryClientService,
  ) {}

  private async normalizePermissionObjectIds(
    permissions: unknown,
    targetRoleName: string,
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
    if (ids.length === 0) {
      if (targetRoleName === UserRole.ADMIN) {
        throw new BadRequestException(
          'Không thể thu hồi các quyền quản trị thiết yếu khỏi vai trò ADMIN',
        );
      }
      return [];
    }

    const foundPerms = await this.permissionModel
      .find(
        {
          _id: { $in: ids },
          isDeleted: { $ne: true },
        },
        { _id: 1, method: 1, api_path: 1, name: 1 },
      )
      .lean()
      .exec();

    if (foundPerms.length !== ids.length) {
      throw new BadRequestException(
        'Danh sách quyền chứa quyền không tồn tại hoặc đã bị xóa',
      );
    }

    if (targetRoleName !== UserRole.ADMIN) {
      const forbiddenPerms = foundPerms.filter((p) =>
        isAdminOnlyApi(p.method, p.api_path),
      );
      if (forbiddenPerms.length > 0) {
        const preview = forbiddenPerms
          .slice(0, 3)
          .map((p) => `${p.method} ${p.api_path}`)
          .join(', ');
        throw new BadRequestException(
          `Không thể gán quyền chỉ dành riêng cho ADMIN vào vai trò [${targetRoleName}]: ${preview}`,
        );
      }
    } else {
      const presentKeys = new Set(
        foundPerms.map(
          (p) => `${String(p.method || '').toUpperCase()}:${String(p.api_path || '').trim()}`,
        ),
      );
      const missingEssential = Array.from(ESSENTIAL_ADMIN_API_KEYS).filter(
        (k) => !presentKeys.has(k),
      );
      if (missingEssential.length > 0) {
        const existingEssentialCount = await this.permissionModel.countDocuments({
          isDeleted: { $ne: true },
          $or: missingEssential.map((k) => {
            const sep = k.indexOf(':');
            return { method: k.slice(0, sep), api_path: k.slice(sep + 1) };
          }),
        });
        if (existingEssentialCount > 0) {
          throw new BadRequestException(
            'Không thể thu hồi các quyền quản trị RBAC thiết yếu khỏi vai trò ADMIN',
          );
        }
      }
    }

    return ids;
  }

  private async countUsersForRoles(
    roles: Array<{ _id: unknown; name: string }>,
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (roles.length === 0) return counts;

    const accounts = await this.authAccountModel
      .find({}, { role: 1, role_id: 1 })
      .lean()
      .exec();

    const idToKey = new Map<string, string>();
    const nameToKey = new Map<string, string>();
    for (const role of roles) {
      const roleId = String(role._id);
      const roleName = String(role.name || '').toUpperCase();
      counts.set(roleId, 0);
      idToKey.set(roleId, roleId);
      if (roleName) nameToKey.set(roleName, roleId);
    }

    for (const acc of accounts) {
      const matchedById = acc.role_id ? idToKey.get(String(acc.role_id)) : undefined;
      const matchedByName = acc.role
        ? nameToKey.get(String(acc.role).toUpperCase())
        : undefined;
      const bucket = matchedById || matchedByName;
      if (bucket) {
        counts.set(bucket, (counts.get(bucket) || 0) + 1);
      }
    }

    return counts;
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

  private async syncUserRoleToProfileService(account: {
    user_id: string;
    email: string;
    full_name?: string;
    role: string;
    status: string;
  }): Promise<void> {
    const payload = {
      user_id: account.user_id,
      email: account.email,
      full_name: account.full_name || account.email,
      role: account.role,
      status: account.status,
    };

    let syncedDirectly = false;
    if (this.discoveryClientService) {
      try {
        const res = await this.discoveryClientService.callService(
          'user-service',
          `/users/profile/${encodeURIComponent(account.user_id)}`,
          { method: 'POST', body: payload, timeout: 3000 },
        );
        syncedDirectly = Boolean(res);
      } catch {
        syncedDirectly = false;
      }
    }

    if (!syncedDirectly && this.outboxService) {
      await this.outboxService
        .createEvent('user_profile_queue', 'USER_ROLE_UPDATED', {
          event: 'USER_ROLE_UPDATED',
          event_id: `role_sync:${account.user_id}:${account.role}:${uuidv4()}`,
          ...payload,
          timestamp: new Date().toISOString(),
        })
        .catch(() => null);
    }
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
    const { name, module, description, is_active } = dto;
    const current = await this.permissionModel.findById(id);
    if (!current) {
      throw new NotFoundException(`Không tìm thấy Permission [${id}]`);
    }

    const rawDto = dto as Record<string, unknown>;
    if (
      (typeof rawDto.api_path === 'string' &&
        rawDto.api_path.trim() !== current.api_path.trim()) ||
      (typeof rawDto.method === 'string' &&
        rawDto.method.trim().toUpperCase() !== current.method.toUpperCase())
    ) {
      throw new BadRequestException(
        'Không thể chỉnh sửa Method hoặc Đường dẫn API (api_path) vì đây là contract gắn với Controller Backend. Vui lòng sử dụng chức năng Đồng bộ quyền từ Backend.',
      );
    }

    if (
      is_active === false &&
      isEssentialAdminApi(current.method, current.api_path)
    ) {
      throw new BadRequestException(
        `Không thể tắt quyền quản trị RBAC thiết yếu [${current.method} ${current.api_path}] của hệ thống`,
      );
    }

    const updateFields: Record<string, unknown> = {};
    if (name !== undefined) {
      const cleanName = name.trim();
      if (!cleanName) {
        throw new BadRequestException('Tên quyền hạn không được để trống');
      }
      updateFields.name = cleanName;
    }
    if (module !== undefined) {
      const cleanModule = module.trim().toUpperCase();
      if (!cleanModule) {
        throw new BadRequestException('Phân hệ (module) không được để trống');
      }
      updateFields.module = cleanModule;
    }
    if (description !== undefined) {
      updateFields.description = description.trim();
    }
    if (is_active !== undefined) {
      updateFields.is_active = is_active;
    }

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
    const permission = await this.permissionModel.findById(id).lean().exec();
    if (!permission) {
      throw new NotFoundException(`Không tìm thấy quyền cho ID: ${id}`);
    }

    if (isEssentialAdminApi(permission.method, permission.api_path)) {
      throw new BadRequestException(
        `Không thể xóa quyền quản trị RBAC thiết yếu [${permission.method} ${permission.api_path}] của hệ thống`,
      );
    }

    const permObjId = new mongoose.Types.ObjectId(id);
    const assignedRoles = await this.roleModel
      .find(
        {
          isDeleted: { $ne: true },
          permissions: { $in: [id, permObjId] },
        },
        { name: 1 },
      )
      .lean()
      .exec();

    if (assignedRoles.length > 0) {
      const roleNames = assignedRoles.map((r) => r.name).join(', ');
      throw new ConflictException(
        `Không thể xóa quyền đang được sử dụng bởi vai trò [${roleNames}]. Vui lòng gỡ quyền khỏi các vai trò trước khi xóa.`,
      );
    }

    await this.permissionModel.deleteOne({ _id: id });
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

    const permIds = await this.normalizePermissionObjectIds(
      permissions,
      cleanName,
    );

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

    const paginated = await paginateWithAqp(this.roleModel, queryString, {
      defaultLimit: 10,
      maxLimit: 200,
      populate: 'permissions',
      defaultSort: { created_at: -1 },
    });

    const roleDocs = paginated.result as Array<
      RoleDocument & { toObject?: () => Record<string, unknown> }
    >;
    const counts = await this.countUsersForRoles(
      roleDocs.map((r) => ({ _id: r._id, name: r.name })),
    );

    const enriched = roleDocs.map((roleDoc) => {
      const plain =
        typeof roleDoc.toObject === 'function' ? roleDoc.toObject() : roleDoc;
      return {
        ...plain,
        is_system: SYSTEM_ROLE_NAMES.has(String(roleDoc.name || '').toUpperCase()),
        user_count: counts.get(String(roleDoc._id)) || 0,
      };
    });

    return {
      ...paginated,
      result: enriched,
    };
  }

  @ValidateObjectId()
  async getRoleById(id: string) {
    const role = await this.roleModel
      .findById(id)
      .populate('permissions')
      .exec();
    if (!role) throw new NotFoundException(`Không tìm thấy Role [${id}]`);

    const counts = await this.countUsersForRoles([
      { _id: role._id, name: role.name },
    ]);
    return {
      ...role.toObject(),
      is_system: SYSTEM_ROLE_NAMES.has(String(role.name || '').toUpperCase()),
      user_count: counts.get(String(role._id)) || 0,
    };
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

    const updateSet: Record<string, unknown> = {
      name: nextName,
      updated_at: new Date(),
    };
    if (description !== undefined) updateSet.description = description;
    if (is_active !== undefined) updateSet.is_active = is_active;
    if (permissions !== undefined) {
      updateSet.permissions = await this.normalizePermissionObjectIds(
        permissions,
        nextName,
      );
    }

    const updatedRole = await this.roleModel
      .findByIdAndUpdate(id, { $set: updateSet }, { new: true })
      .populate('permissions')
      .exec();

    await Promise.all([
      this.redisService.del(`role:permissions:${id}`),
      this.redisService.del(`role:permissions:${nextName}`),
      oldName && oldName !== nextName
        ? this.redisService.del(`role:permissions:${oldName}`)
        : Promise.resolve(),
    ]);

    return {
      message:
        'Cập nhật vai trò & phân quyền thành công (Cache Redis đã được làm mới)',
      role: updatedRole,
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
    let role: RoleDocument | null = null;
    if (roleIdOrName.match(/^[0-9a-fA-F]{24}$/)) {
      role = await this.roleModel
        .findById(roleIdOrName)
        .populate('permissions')
        .exec();
    }
    if (!role) {
      role = await this.roleModel
        .findOne({ name: roleIdOrName.toUpperCase() })
        .populate('permissions')
        .exec();
    }

    if (
      !role ||
      role.is_active === false ||
      role.isDeleted === true ||
      !Array.isArray(role.permissions)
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
      if (
        !isPopulatedPermissionDoc(p) ||
        !p.api_path ||
        p.is_active === false ||
        p.isDeleted === true
      ) {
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
      role = await this.roleModel.findOne({ name: roleIdOrName.trim().toUpperCase() });
    }

    if (!role) {
      throw new NotFoundException(`Không tìm thấy Role [${roleIdOrName}]`);
    }
    if (!role.is_active || role.isDeleted) {
      throw new BadRequestException(
        'Không thể gán vai trò đã bị vô hiệu hóa hoặc xóa',
      );
    }

    const currentAccount = await this.authAccountModel.findOne({ user_id: userId });
    if (!currentAccount) {
      throw new NotFoundException(
        `Không tìm thấy tài khoản người dùng [${userId}]`,
      );
    }

    const previousRole = String(currentAccount.role || '').toUpperCase();
    if (previousRole === UserRole.ADMIN && role.name !== UserRole.ADMIN) {
      const otherActiveAdmins = await this.authAccountModel.countDocuments({
        user_id: { $ne: userId },
        role: UserRole.ADMIN,
        status: AccountStatus.ACTIVE,
      });
      if (otherActiveAdmins === 0) {
        throw new BadRequestException(
          'Không thể hạ quyền tài khoản Quản trị viên (ADMIN) hoạt động duy nhất của hệ thống',
        );
      }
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

    const roleChanged = previousRole !== role.name;
    const lostStaffAccess = isStaffRole(previousRole) && !isStaffRole(role.name);

    await Promise.all([
      this.syncUserRoleToProfileService({
        user_id: account.user_id,
        email: account.email,
        full_name: account.full_name,
        role: account.role,
        status: account.status,
      }),
      roleChanged && this.tokenService
        ? this.tokenService.revokeAccountTokens(String(account._id)).catch(() => null)
        : Promise.resolve(),
      lostStaffAccess
        ? Promise.all([
            this.redisService.del(`active_session:${userId}:admin`),
            this.redisService.del(`active_session:${userId}`),
            this.rabbitMQService
              ? this.rabbitMQService
                  .publish('auth_session_queue', {
                    event: 'SESSION_TERMINATED',
                    user_id: userId,
                    new_session_id: `role_revoked_${Date.now()}`,
                    role: previousRole,
                  })
                  .catch(() => null)
              : Promise.resolve(),
          ])
        : Promise.resolve(),
    ]);

    return {
      message: `Đã gán vai trò [${role.name}] cho người dùng thành công`,
      user_id: userId,
      role: account.role,
      role_id: account.role_id,
    };
  }
}
