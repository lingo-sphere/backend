import { Injectable, OnApplicationBootstrap, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose from 'mongoose';
import * as bcrypt from 'bcrypt';
import {
  INIT_PERMISSIONS,
  INIT_ROLES,
  INIT_ACCOUNTS,
  INIT_USER_PROFILES,
  INIT_GAMIFICATIONS,
  INIT_COURSES,
  INIT_TOPICS,
  INIT_LEXICAL_ITEMS,
  INIT_FLASHCARD_DECKS,
  INIT_IPA_SOUNDS,
  INIT_TOEIC_EXAMS,
} from 'db/sample';

@Injectable()
export class DatabaseSeederService implements OnApplicationBootstrap {
  private readonly logger = new Logger('DatabaseSeeder');

  constructor(private readonly configService: ConfigService) {}

  async onApplicationBootstrap() {
    try {
      await this.verifyAndSeedDatabases();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.error(`❌ Lỗi trong quá trình Seed Database: ${message}`);
    }
  }

  async verifyAndSeedDatabases() {
    const authUri = this.configService.getOrThrow<string>('mongo.authUri');
    const userUri = this.configService.getOrThrow<string>('mongo.userUri');
    const courseUri = this.configService.getOrThrow<string>('mongo.courseUri');
    const vocabUri = this.configService.getOrThrow<string>('mongo.vocabUri');
    const examUri = this.configService.getOrThrow<string>('mongo.examUri');

    this.logger.log('🔍 [DatabaseSeeder] Đang kiểm tra tính toàn vẹn dữ liệu trên toàn bộ Microservices...');

    const [authConn, userConn, courseConn, vocabConn, examConn] = await Promise.all([
      mongoose.createConnection(authUri).asPromise(),
      mongoose.createConnection(userUri).asPromise(),
      mongoose.createConnection(courseUri).asPromise(),
      mongoose.createConnection(vocabUri).asPromise(),
      mongoose.createConnection(examUri).asPromise(),
    ]);

    let isConsistent = true;
    let missingReason = '';

    try {
      const [
        accountCount,
        permCount,
        roleCount,
        profileCount,
        gamifyCount,
        courseCount,
        lexicalCount,
        topicCount,
        ipaCount,
        examCount,
      ] = await Promise.all([
        authConn.collection('auth_accounts').countDocuments(),
        authConn.collection('permissions').countDocuments(),
        authConn.collection('roles').countDocuments(),
        userConn.collection('user_profiles').countDocuments(),
        userConn.collection('gamifications').countDocuments(),
        courseConn.collection('courses').countDocuments(),
        vocabConn.collection('lexical_items').countDocuments(),
        vocabConn.collection('topics').countDocuments(),
        vocabConn.collection('ipa_sounds').countDocuments(),
        examConn.collection('toeic_exams').countDocuments(),
      ]);

      if (accountCount < INIT_ACCOUNTS.length || permCount === 0 || roleCount === 0) {
        isConsistent = false;
        missingReason = `Auth DB thiếu dữ liệu (Accounts: ${accountCount}/${INIT_ACCOUNTS.length}, Perms: ${permCount}, Roles: ${roleCount})`;
      } else if (profileCount < INIT_USER_PROFILES.length || gamifyCount === 0) {
        isConsistent = false;
        missingReason = `User DB thiếu dữ liệu (Profiles: ${profileCount}/${INIT_USER_PROFILES.length}, Gamification: ${gamifyCount})`;
      } else if (courseCount < INIT_COURSES.length) {
        isConsistent = false;
        missingReason = `Course DB thiếu dữ liệu (Courses: ${courseCount}/${INIT_COURSES.length})`;
      } else if (lexicalCount === 0 || topicCount === 0 || ipaCount < INIT_IPA_SOUNDS.length) {
        isConsistent = false;
        missingReason = `Vocabulary DB thiếu dữ liệu (Vocab: ${lexicalCount}, Topics: ${topicCount}, IPA: ${ipaCount}/${INIT_IPA_SOUNDS.length})`;
      } else if (examCount === 0) {
        isConsistent = false;
        missingReason = `Exam DB thiếu dữ liệu (Exams: ${examCount})`;
      }

      if (isConsistent) {
        this.logger.log('✅ [DatabaseSeeder] Tất cả Database đã có đầy đủ dữ liệu đồng bộ. Không cần nạp lại.');
        return;
      }

      this.logger.warn(`⚠️ [DatabaseSeeder] Phát hiện dữ liệu không đồng nhất: ${missingReason}`);
      this.logger.log('🔄 [DatabaseSeeder] Bắt đầu quy trình: XÓA SẠCH VÀ NẠP ĐỒNG BỘ LẠI TOÀN BỘ TỪ ĐẦU...');

      await Promise.all([
        authConn.collection('auth_accounts').deleteMany({}),
        authConn.collection('permissions').deleteMany({}),
        authConn.collection('roles').deleteMany({}),
        userConn.collection('user_profiles').deleteMany({}),
        userConn.collection('gamifications').deleteMany({}),
        courseConn.collection('courses').deleteMany({}),
        vocabConn.collection('lexical_items').deleteMany({}),
        vocabConn.collection('topics').deleteMany({}),
        vocabConn.collection('flashcard_decks').deleteMany({}),
        vocabConn.collection('ipa_sounds').deleteMany({}),
        examConn.collection('toeic_exams').deleteMany({}),
      ]);

      this.logger.log('📦 [1/5] Nạp Auth DB (Permissions, Roles, Accounts)...');
      await authConn.collection('permissions').insertMany(
        INIT_PERMISSIONS.map((p) => ({
          ...p,
          _id: new mongoose.Types.ObjectId(p._id),
          created_at: new Date(),
          updated_at: new Date(),
        }))
      );
      await authConn.collection('roles').insertMany(
        INIT_ROLES.map((r) => ({
          ...r,
          _id: new mongoose.Types.ObjectId(r._id),
          permissions: r.permissions.map((pid) => new mongoose.Types.ObjectId(pid)),
          created_at: new Date(),
          updated_at: new Date(),
        }))
      );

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

      this.logger.log('📦 [2/5] Nạp User DB (Profiles, Gamifications)...');
      await userConn.collection('user_profiles').insertMany(INIT_USER_PROFILES);
      await userConn.collection('gamifications').insertMany(INIT_GAMIFICATIONS);

      this.logger.log('📦 [3/5] Nạp Course DB (Courses, Modules, Lessons)...');
      await courseConn.collection('courses').insertMany(
        INIT_COURSES.map((c) => ({
          ...c,
          _id: new mongoose.Types.ObjectId(c._id),
        }))
      );

      this.logger.log('📦 [4/5] Nạp Vocabulary DB (Topics, Lexical Items, Flashcards, IPA)...');
      await vocabConn.collection('topics').insertMany(
        INIT_TOPICS.map((t) => ({
          ...t,
          _id: new mongoose.Types.ObjectId(t._id),
        }))
      );
      await vocabConn.collection('lexical_items').insertMany(
        INIT_LEXICAL_ITEMS.map((l) => ({
          ...l,
          _id: new mongoose.Types.ObjectId(l._id),
        }))
      );
      await vocabConn.collection('flashcard_decks').insertMany(
        INIT_FLASHCARD_DECKS.map((d) => ({
          ...d,
          _id: new mongoose.Types.ObjectId(d._id),
        }))
      );
      await vocabConn.collection('ipa_sounds').insertMany(INIT_IPA_SOUNDS);

      this.logger.log('📦 [5/5] Nạp Exam DB (ETS 2024 TOEIC Official Tests)...');
      await examConn.collection('toeic_exams').insertMany(
        INIT_TOEIC_EXAMS.map((e) => ({
          ...e,
          _id: new mongoose.Types.ObjectId(e._id),
        }))
      );

      this.logger.log('🎉 [DatabaseSeeder] ĐÃ NẠP THÀNH CÔNG VÀ ĐỒNG BỘ 100% DỮ LIỆU MẪU TOÀN HỆ THỐNG!');
    } finally {
      await Promise.all([
        authConn.close(),
        userConn.close(),
        courseConn.close(),
        vocabConn.close(),
        examConn.close(),
      ]);
    }
  }

  async seedDefaultRolesAndPermissions() {
    const authUri = this.configService.getOrThrow<string>('mongo.authUri');
    const authConn = await mongoose.createConnection(authUri).asPromise();

    try {
      this.logger.log('🔄 [DatabaseSeeder] Khởi tạo RBAC Roles & Permissions...');

      for (const p of INIT_PERMISSIONS) {
        await authConn.collection('permissions').updateOne(
          { api_path: p.api_path, method: p.method },
          {
            $set: {
              name: p.name,
              module: p.module,
              description: p.description,
              is_active: p.is_active,
              created_at: new Date(),
              updated_at: new Date(),
            },
            $setOnInsert: {
              _id: new mongoose.Types.ObjectId(p._id),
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
              created_at: new Date(),
              updated_at: new Date(),
            },
            $setOnInsert: {
              _id: new mongoose.Types.ObjectId(r._id),
            },
          },
          { upsert: true },
        );
      }

      await authConn.collection('roles').updateMany(
        { created_at: { $exists: false } },
        { $set: { created_at: new Date(), updated_at: new Date() } },
      );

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
