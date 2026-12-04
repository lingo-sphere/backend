// Service xử lý kiểm tra, đồng bộ quyền hạn RBAC mới và nạp dữ liệu mẫu ban đầu cho hệ thống.

import { Injectable, OnApplicationBootstrap, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcrypt';
import { RedisService } from '@libs/common/src';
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
      } else {
        await this.syncMissingPermissions(authConn);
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

  private async syncMissingPermissions(authConn: mongoose.Connection): Promise<void> {
    const existingPerms = await authConn
      .collection('permissions')
      .find({}, { projection: { _id: 1, method: 1, api_path: 1 } })
      .toArray();

    const existingEndpoints = new Set<string>();
    const existingIds = new Set<string>();

    for (const perm of existingPerms) {
      if (perm._id) {
        existingIds.add(String(perm._id));
      }
      if (perm.method && perm.api_path) {
        existingEndpoints.add(`${String(perm.method).toUpperCase()}:${String(perm.api_path).trim()}`);
      }
    }

    const toInsert: Array<Record<string, unknown>> = [];
    const now = new Date();

    for (const seedPerm of INIT_PERMISSIONS) {
      const endpointKey = `${seedPerm.method.toUpperCase()}:${seedPerm.api_path.trim()}`;
      if (existingEndpoints.has(endpointKey)) {
        continue;
      }

      const desiredId = existingIds.has(seedPerm._id)
        ? new mongoose.Types.ObjectId()
        : new mongoose.Types.ObjectId(seedPerm._id);

      existingIds.add(String(desiredId));
      existingEndpoints.add(endpointKey);

      toInsert.push({
        ...seedPerm,
        _id: desiredId,
        method: seedPerm.method.toUpperCase(),
        module: seedPerm.module.toUpperCase(),
        created_at: now,
        updated_at: now,
      });
    }

    if (toInsert.length > 0) {
      await authConn.collection('permissions').insertMany(toInsert, { ordered: false });
      this.logger.log(`📦 [DatabaseSeeder] Đã đồng bộ bổ sung ${toInsert.length} quyền hạn RBAC mới (giữ nguyên cấu hình phân quyền hiện có).`);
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

      if (this.redisService) {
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

      this.logger.log('✅ [DatabaseSeeder] Đã nạp và cập nhật ma trận Roles & Permissions thành công!');

      return {
        message: 'Khởi tạo vai trò và quyền hạn mặc định thành công',
        total_permissions: INIT_PERMISSIONS.length,
        total_roles: INIT_ROLES.length,
      };
    } finally {
      await authConn.close();
    }
  }
}
