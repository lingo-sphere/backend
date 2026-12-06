// Service xử lý kiểm tra, đồng bộ quyền hạn RBAC mới và nạp dữ liệu mẫu ban đầu cho hệ thống.

import { Injectable, OnApplicationBootstrap, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcrypt';
import {
  RedisService,
  type SyncPermissionsResult,
  type UnmatchedPermissionSummary,
} from '@libs/common/src';
import { GatewayRouteRegistryService } from '@apps/api-gateway/src/services/gateway-route-registry.service';
import {
  INIT_PERMISSIONS,
  INIT_ROLES,
  INIT_ACCOUNTS,
  INIT_USER_PROFILES,
  INIT_GAMIFICATIONS,
} from 'db/sample';
import { seedIpaSymbols } from 'db/seeds/ipa.seed';
import { seedVocabularyTopics } from 'db/seeds/vocabulary-topics.seed';

@Injectable()
export class DatabaseSeederService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DatabaseSeeder');

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly redisService?: RedisService,
    @Optional() private readonly routeRegistryService?: GatewayRouteRegistryService,
  ) {}

  async onApplicationBootstrap() {
    try {
      await this.verifyAndSeedDatabases();
      await this.seedIpaSymbols();
      await this.seedVocabularyTopics();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.error(`❌ Lỗi trong quá trình Seed Database: ${message}`);
    }
  }

  async verifyAndSeedDatabases() {
    const authUri = this.configService.getOrThrow<string>('mongo.authUri');
    const userUri = this.configService.getOrThrow<string>('mongo.userUri');

    this.logger.log('🔍 [DatabaseSeeder] Đang kiểm tra tính toàn vẹn dữ liệu Tài khoản & Phân quyền...');

    let authConn: mongoose.Connection | null = null;
    let userConn: mongoose.Connection | null = null;

    try {
      authConn = await mongoose.createConnection(authUri).asPromise();
      userConn = await mongoose.createConnection(userUri).asPromise();

      const [accountCount, permCount, roleCount, profileCount, gamifyCount] =
        await Promise.all([
          authConn.collection('auth_accounts').countDocuments(),
          authConn.collection('permissions').countDocuments(),
          authConn.collection('roles').countDocuments(),
          userConn.collection('user_profiles').countDocuments(),
          userConn.collection('gamifications').countDocuments(),
        ]);

      if (permCount === 0) {
        this.logger.log('📦 Nạp Permissions...');
        await authConn.collection('permissions').insertMany(
          INIT_PERMISSIONS.map((p) => ({
            ...p,
            _id: new mongoose.Types.ObjectId(p._id),
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      if (roleCount === 0) {
        this.logger.log('📦 Nạp Roles...');
        await authConn.collection('roles').insertMany(
          INIT_ROLES.map((r) => ({
            ...r,
            _id: new mongoose.Types.ObjectId(r._id),
            permissions: r.permissions.map((pid) => new mongoose.Types.ObjectId(pid)),
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      await this.syncMissingPermissions(authConn);

      const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
      if (accountCount === 0) {
        if (isProduction) {
          this.logger.warn('⚠️ [DatabaseSeeder] Bỏ qua nạp Auth Accounts mẫu do đang chạy trên môi trường PRODUCTION.');
        } else {
          this.logger.log('📦 Nạp Auth Accounts...');
          for (const acc of INIT_ACCOUNTS) {
            const hash = await bcrypt.hash(acc.password_plain, 10);
            await authConn.collection('auth_accounts').insertOne({
              user_id: acc.user_id,
              email: acc.email.toLowerCase(),
              password_hash: hash,
              role: acc.role,
              full_name: acc.full_name,
              phone_number: acc.phone_number,
              provider: 'LOCAL',
              status: 'ACTIVE',
              is_verified: acc.is_verified,
              created_at: new Date(),
              updated_at: new Date(),
            });
          }
        }
      }

      if (profileCount === 0 && !isProduction) {
        this.logger.log('📦 Nạp User Profiles...');
        await userConn.collection('user_profiles').insertMany(INIT_USER_PROFILES);
      }

      if (gamifyCount === 0 && !isProduction) {
        this.logger.log('📦 Nạp Gamifications...');
        await userConn.collection('gamifications').insertMany(INIT_GAMIFICATIONS);
      }

      this.logger.log('✅ [DatabaseSeeder] Hoàn thành kiểm tra và nạp tài khoản / quyền hạn thành công.');
    } finally {
      const closeTasks: Promise<void>[] = [];
      if (authConn) closeTasks.push(authConn.close());
      if (userConn) closeTasks.push(userConn.close());
      if (closeTasks.length > 0) {
        await Promise.all(closeTasks);
      }
    }
  }

  private async clearRolePermissionCaches(authConn: mongoose.Connection): Promise<void> {
    if (!this.redisService) return;
    try {
      const allRoles = await authConn
        .collection('roles')
        .find({}, { projection: { _id: 1, name: 1 } })
        .toArray();
      const cacheKeys = new Set<string>([
        'role:permissions:ADMIN',
        'role:permissions:INSTRUCTOR',
        'role:permissions:STUDENT',
      ]);
      for (const role of allRoles) {
        if (role._id) cacheKeys.add(`role:permissions:${String(role._id)}`);
        if (role.name) cacheKeys.add(`role:permissions:${String(role.name).toUpperCase()}`);
      }
      await Promise.all(Array.from(cacheKeys).map((key) => this.redisService!.del(key)));
    } catch {}
  }

  private async syncMissingPermissions(
    authConn: mongoose.Connection,
  ): Promise<SyncPermissionsResult> {
    const existingPerms = await authConn
      .collection('permissions')
      .find(
        { isDeleted: { $ne: true } },
        { projection: { _id: 1, method: 1, api_path: 1, name: 1, module: 1, is_active: 1 } },
      )
      .toArray();

    const existingEndpoints = new Map<string, { _id: mongoose.Types.ObjectId; name: string; module: string; is_active: boolean }>();
    const existingIds = new Set<string>();

    for (const perm of existingPerms) {
      if (perm._id) {
        existingIds.add(String(perm._id));
      }
      if (perm.method && perm.api_path) {
        const key = `${String(perm.method).toUpperCase()}:${String(perm.api_path).trim()}`;
        existingEndpoints.set(key, {
          _id: new mongoose.Types.ObjectId(String(perm._id)),
          name: String(perm.name || ''),
          module: String(perm.module || '').toUpperCase(),
          is_active: perm.is_active !== false,
        });
      }
    }

    const seedByKey = new Map<string, (typeof INIT_PERMISSIONS)[number]>();
    for (const seedPerm of INIT_PERMISSIONS) {
      const key = `${seedPerm.method.toUpperCase()}:${seedPerm.api_path.trim()}`;
      seedByKey.set(key, seedPerm);
    }

    const discoveredRoutes = this.routeRegistryService
      ? this.routeRegistryService.getRegisteredRoutes()
      : [];
    const liveRouteKeys = new Set<string>(
      discoveredRoutes.map((r) => `${r.method.toUpperCase()}:${r.api_path.trim()}`),
    );
    const liveNonPublicRoutes = discoveredRoutes.filter((r) => !r.is_public);
    const genericNamePattern = /^(Xem\/Truy vấn|Tạo\/Thực thi|Cập nhật|Cập nhật một phần|Xóa) \//;

    const toInsert: Array<Record<string, unknown>> = [];
    const liveActiveAdminIds: mongoose.Types.ObjectId[] = [];
    const metadataUpdates: Array<{ _id: mongoose.Types.ObjectId; name?: string; module?: string }> = [];
    const now = new Date();

    if (liveNonPublicRoutes.length > 0) {
      for (const route of liveNonPublicRoutes) {
        const endpointKey = `${route.method.toUpperCase()}:${route.api_path.trim()}`;
        const seedMatch = seedByKey.get(endpointKey);
        const existing = existingEndpoints.get(endpointKey);
        if (existing) {
          if (existing.is_active) {
            liveActiveAdminIds.push(existing._id);
          }
          const targetModule = (seedMatch ? seedMatch.module : route.module).toUpperCase();
          const preferredName = seedMatch ? seedMatch.name : route.default_name;
          const patch: { _id: mongoose.Types.ObjectId; name?: string; module?: string } = { _id: existing._id };
          const isAutoNamed = genericNamePattern.test(existing.name);
          if (isAutoNamed && !genericNamePattern.test(preferredName)) {
            patch.name = preferredName;
          }
          if ((existing.module === 'GENERAL' || isAutoNamed) && existing.module !== targetModule) {
            patch.module = targetModule;
          }
          if (patch.name !== undefined || patch.module !== undefined) {
            metadataUpdates.push(patch);
          }
          continue;
        }

        const desiredId =
          seedMatch && !existingIds.has(seedMatch._id)
            ? new mongoose.Types.ObjectId(seedMatch._id)
            : new mongoose.Types.ObjectId();

        existingIds.add(String(desiredId));
        existingEndpoints.set(endpointKey, {
          _id: desiredId,
          name: seedMatch ? seedMatch.name : route.default_name,
          module: (seedMatch ? seedMatch.module : route.module).toUpperCase(),
          is_active: true,
        });
        liveActiveAdminIds.push(desiredId);

        toInsert.push({
          _id: desiredId,
          name: seedMatch ? seedMatch.name : route.default_name,
          api_path: route.api_path.trim(),
          method: route.method.toUpperCase(),
          module: (seedMatch ? seedMatch.module : route.module).toUpperCase(),
          description: seedMatch ? seedMatch.description : route.default_description,
          is_active: true,
          created_at: now,
          updated_at: now,
        });
      }
    } else {
      for (const seedPerm of INIT_PERMISSIONS) {
        const endpointKey = `${seedPerm.method.toUpperCase()}:${seedPerm.api_path.trim()}`;
        const existing = existingEndpoints.get(endpointKey);
        if (existing) {
          if (existing.is_active) {
            liveActiveAdminIds.push(existing._id);
          }
          continue;
        }

        const desiredId = existingIds.has(seedPerm._id)
          ? new mongoose.Types.ObjectId()
          : new mongoose.Types.ObjectId(seedPerm._id);

        existingIds.add(String(desiredId));
        existingEndpoints.set(endpointKey, {
          _id: desiredId,
          name: seedPerm.name,
          module: seedPerm.module.toUpperCase(),
          is_active: seedPerm.is_active !== false,
        });
        liveActiveAdminIds.push(desiredId);

        toInsert.push({
          ...seedPerm,
          _id: desiredId,
          method: seedPerm.method.toUpperCase(),
          module: seedPerm.module.toUpperCase(),
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (toInsert.length > 0) {
      await authConn.collection('permissions').insertMany(toInsert, { ordered: false });
    }

    if (metadataUpdates.length > 0) {
      await authConn.collection('permissions').bulkWrite(
        metadataUpdates.map((item) => ({
          updateOne: {
            filter: { _id: item._id },
            update: {
              $set: {
                ...(item.name !== undefined ? { name: item.name } : {}),
                ...(item.module !== undefined ? { module: item.module } : {}),
                updated_at: now,
              },
            },
          },
        })),
      );
    }

    let adminUpdated = false;
    if (liveActiveAdminIds.length > 0) {
      const adminUpdateRes = await authConn.collection('roles').updateOne(
        { name: 'ADMIN' },
        {
          $addToSet: { permissions: { $each: liveActiveAdminIds } },
          $set: { updated_at: now },
        },
      );
      adminUpdated = adminUpdateRes.modifiedCount > 0;
    }

    if (toInsert.length > 0 || metadataUpdates.length > 0 || adminUpdated) {
      await this.clearRolePermissionCaches(authConn);
      this.logger.log(
        `📦 [DatabaseSeeder] Đã đồng bộ ${toInsert.length} quyền mới và chuẩn hóa ${metadataUpdates.length} quyền hiện có từ Backend (giữ nguyên cấu hình Role hiện có).`,
      );
    }

    const unmatchedPermissions: UnmatchedPermissionSummary[] = [];
    if (liveRouteKeys.size > 0) {
      for (const perm of existingPerms) {
        const method = String(perm.method || '').toUpperCase();
        const apiPath = String(perm.api_path || '').trim();
        const key = `${method}:${apiPath}`;
        if (method && apiPath && !liveRouteKeys.has(key)) {
          unmatchedPermissions.push({
            _id: String(perm._id),
            method,
            api_path: apiPath,
            name: String(perm.name || ''),
          });
        }
      }
    }

    const totalPermissions = existingPerms.length + toInsert.length;
    return {
      message:
        toInsert.length > 0
          ? `Đã đồng bộ bổ sung ${toInsert.length} quyền hạn mới từ Controller Backend`
          : 'Danh mục quyền hạn đã đồng bộ đầy đủ với Controller Backend',
      added_count: toInsert.length,
      existing_count: existingPerms.length,
      total_permissions: totalPermissions,
      discovered_routes_count: discoveredRoutes.length,
      unmatched_permissions_count: unmatchedPermissions.length,
      unmatched_permissions: unmatchedPermissions,
    };
  }

  async syncPermissionsFromBackend(): Promise<SyncPermissionsResult> {
    const authUri = this.configService.getOrThrow<string>('mongo.authUri');
    const authConn = await mongoose.createConnection(authUri).asPromise();
    try {
      return await this.syncMissingPermissions(authConn);
    } finally {
      await authConn.close();
    }
  }

  private async seedIpaSymbols() {
    const vocabUri = this.configService.get<string>('MONGODB_URI_VOCABULARY');
    if (!vocabUri) {
      this.logger.warn('⏭️ MONGODB_URI_VOCABULARY not set, bỏ qua IPA seeding.');
      return;
    }
    await seedIpaSymbols(vocabUri, this.logger);
  }

  private async seedVocabularyTopics() {
    const vocabUri = this.configService.get<string>('MONGODB_URI_VOCABULARY');
    if (!vocabUri) {
      this.logger.warn('⏭️ MONGODB_URI_VOCABULARY not set, bỏ qua Topics seeding.');
      return;
    }
    await seedVocabularyTopics(vocabUri, this.logger);
  }

  async seedDefaultRolesAndPermissions() {
    const authUri = this.configService.getOrThrow<string>('mongo.authUri');
    const authConn = await mongoose.createConnection(authUri).asPromise();

    try {
      this.logger.log('🔄 [DatabaseSeeder] Khởi tạo RBAC Roles & Permissions...');

      for (const p of INIT_PERMISSIONS) {
        const permId = new mongoose.Types.ObjectId(p._id);
        await authConn.collection('permissions').deleteOne({
          _id: { $ne: permId },
          api_path: p.api_path,
          method: p.method,
        });

        await authConn.collection('permissions').updateOne(
          { _id: permId },
          {
            $set: {
              name: p.name,
              api_path: p.api_path,
              method: p.method,
              module: p.module,
              description: p.description,
              is_active: p.is_active,
              updated_at: new Date(),
            },
            $setOnInsert: {
              created_at: new Date(),
            },
          },
          { upsert: true },
        );
      }

      for (const r of INIT_ROLES) {
        const permIds = r.permissions.map((pid) => new mongoose.Types.ObjectId(pid));
        await authConn.collection('roles').updateOne(
          { name: r.name },
          {
            $set: {
              description: r.description,
              is_active: r.is_active,
              permissions: permIds,
              updated_at: new Date(),
            },
            $setOnInsert: {
              _id: new mongoose.Types.ObjectId(r._id),
              created_at: new Date(),
            },
          },
          { upsert: true },
        );
      }

      await authConn.collection('roles').updateMany(
        { created_at: { $exists: false } },
        { $set: { created_at: new Date(), updated_at: new Date() } },
      );

      const syncResult = await this.syncMissingPermissions(authConn);
      await this.clearRolePermissionCaches(authConn);

      this.logger.log('✅ [DatabaseSeeder] Đã nạp và cập nhật ma trận Roles & Permissions thành công!');

      return {
        message: 'Khởi tạo vai trò và quyền hạn mặc định thành công',
        total_permissions: syncResult.total_permissions,
        total_roles: INIT_ROLES.length,
      };
    } finally {
      await authConn.close();
    }
  }
}
