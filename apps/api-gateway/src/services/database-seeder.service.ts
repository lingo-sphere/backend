/**
 * @file database-seeder.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ database-seeder
 */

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
  INIT_GRAMMAR_POINTS,
  INIT_LISTENING_EXERCISES,
  INIT_SPEAKING_EXERCISES,
  INIT_WRITING_EXERCISES,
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
    const practiceUri = this.configService.getOrThrow<string>('mongo.practiceUri');

    this.logger.log('🔍 [DatabaseSeeder] Đang kiểm tra tính toàn vẹn dữ liệu trên toàn bộ Microservices...');

    const [authConn, userConn, courseConn, vocabConn, examConn, practiceConn] = await Promise.all([
      mongoose.createConnection(authUri).asPromise(),
      mongoose.createConnection(userUri).asPromise(),
      mongoose.createConnection(courseUri).asPromise(),
      mongoose.createConnection(vocabUri).asPromise(),
      mongoose.createConnection(examUri).asPromise(),
      mongoose.createConnection(practiceUri).asPromise(),
    ]);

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
        grammarCount,
        deckCount,
        examCount,
        listeningCount,
        speakingCount,
        writingCount,
      ] = await Promise.all([
        authConn.collection('auth_accounts').countDocuments(),
        authConn.collection('permissions').countDocuments(),
        authConn.collection('roles').countDocuments(),
        userConn.collection('user_profiles').countDocuments(),
        userConn.collection('gamifications').countDocuments(),
        courseConn.collection('courses').countDocuments(),
        vocabConn.collection('lexical_items').countDocuments(),
        vocabConn.collection('topics').countDocuments(),
        vocabConn.collection('ipa_symbols').countDocuments(),
        vocabConn.collection('grammar_points').countDocuments(),
        vocabConn.collection('flashcard_decks').countDocuments(),
        examConn.collection('toeic_exams').countDocuments(),
        practiceConn.collection('listening_exercises').countDocuments(),
        practiceConn.collection('speaking_exercises').countDocuments(),
        practiceConn.collection('writing_exercises').countDocuments(),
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

      if (accountCount === 0) {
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

      if (profileCount === 0) {
        this.logger.log('📦 Nạp User Profiles...');
        await userConn.collection('user_profiles').insertMany(INIT_USER_PROFILES);
      }

      if (gamifyCount === 0) {
        this.logger.log('📦 Nạp Gamifications...');
        await userConn.collection('gamifications').insertMany(INIT_GAMIFICATIONS);
      }

      if (courseCount === 0) {
        this.logger.log('📦 Nạp Courses...');
        await courseConn.collection('courses').insertMany(
          INIT_COURSES.map((c) => ({
            ...c,
            _id: new mongoose.Types.ObjectId(c._id),
          })),
        );
      }

      if (topicCount === 0 || !(await vocabConn.collection('topics').findOne({ status: 'ACTIVE' }))) {
        this.logger.log('📦 Nạp Topics...');
        await vocabConn.collection('topics').deleteMany({});
        await vocabConn.collection('topics').insertMany(
          INIT_TOPICS.map((t) => ({
            ...t,
            _id: new mongoose.Types.ObjectId(t._id),
          })),
        );
      }

      if (lexicalCount === 0) {
        this.logger.log('📦 Nạp Lexical Items...');
        await vocabConn.collection('lexical_items').insertMany(
          INIT_LEXICAL_ITEMS.map((l) => ({
            ...l,
            _id: new mongoose.Types.ObjectId(l._id),
          })),
        );
      }

      if (ipaCount === 0) {
        this.logger.log('📦 Nạp IPA Symbols...');
        await vocabConn.collection('ipa_symbols').insertMany(
          INIT_IPA_SOUNDS.map((s) => ({
            ...s,
            created_at: new Date(),
          })),
        );
      }

      if (grammarCount === 0 || !(await vocabConn.collection('grammar_points').findOne({ status: 'ACTIVE' }))) {
        this.logger.log('📦 Nạp Grammar Points...');
        await vocabConn.collection('grammar_points').deleteMany({});
        await vocabConn.collection('grammar_points').insertMany(
          INIT_GRAMMAR_POINTS.map((g) => ({
            ...g,
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      if (deckCount === 0 || !(await vocabConn.collection('flashcard_decks').findOne({ visibility: 'PUBLIC' }))) {
        this.logger.log('📦 Nạp Flashcard Decks...');
        await vocabConn.collection('flashcard_decks').deleteMany({});
        await vocabConn.collection('flashcard_decks').insertMany(
          INIT_FLASHCARD_DECKS.map((d) => ({
            ...d,
            _id: new mongoose.Types.ObjectId(d._id),
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      if (examCount === 0) {
        this.logger.log('📦 Nạp TOEIC Exams...');
        await examConn.collection('toeic_exams').insertMany(
          INIT_TOEIC_EXAMS.map((e) => ({
            ...e,
            _id: new mongoose.Types.ObjectId(e._id),
          })),
        );
      }

      if (listeningCount === 0) {
        this.logger.log('📦 Nạp Listening Exercises...');
        await practiceConn.collection('listening_exercises').insertMany(
          INIT_LISTENING_EXERCISES.map((l) => ({
            ...l,
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      if (speakingCount === 0) {
        this.logger.log('📦 Nạp Speaking Exercises...');
        await practiceConn.collection('speaking_exercises').insertMany(
          INIT_SPEAKING_EXERCISES.map((s) => ({
            ...s,
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      if (writingCount === 0) {
        this.logger.log('📦 Nạp Writing Exercises...');
        await practiceConn.collection('writing_exercises').insertMany(
          INIT_WRITING_EXERCISES.map((w) => ({
            ...w,
            created_at: new Date(),
            updated_at: new Date(),
          })),
        );
      }

      this.logger.log('✅ [DatabaseSeeder] Hoàn thành kiểm tra và đồng bộ dữ liệu Microservices.');
    } finally {
      await Promise.all([
        authConn.close(),
        userConn.close(),
        courseConn.close(),
        vocabConn.close(),
        examConn.close(),
        practiceConn.close(),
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
