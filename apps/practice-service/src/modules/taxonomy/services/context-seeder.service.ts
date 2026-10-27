/**
 * @file context-seeder.service.ts
 * Seeder service để nạp practice contexts từ seed data
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import * as path from 'path';

function getContextTaxonomy(): any[] {
  try {
    const seedPath = path.resolve(process.cwd(), 'db/seeds/practice-contexts.seed');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const seedModule = require(seedPath);
    return seedModule.CONTEXT_TAXONOMY || [];
  } catch {
    return [];
  }
}

interface ContextSeed {
  name: string;
  name_en: string;
  name_vi: string;
  code: string;
  description?: string;
  description_vi?: string;
  level: number;
  sort_order: number;
  is_selectable: boolean;
  status: string;
  domains?: string[];
  parent_id?: string;
  path?: string[];
  path_string?: string;
}

const ALL_PRACTICE_DOMAINS = ['READING', 'LISTENING', 'SPEAKING', 'WRITING', 'GRAMMAR'];

@Injectable()
export class ContextSeederService implements OnModuleInit {
  private readonly logger = new Logger(ContextSeederService.name);

  constructor(@InjectConnection() private readonly connection: Connection) { }

  async onModuleInit() {
    await this.seedContexts();
  }

  async seedContexts(): Promise<void> {
    this.logger.log('🌱 [ContextSeeder] Bắt đầu seed practice contexts...');

    const collection = this.connection.collection('practice_contexts');

    const level2Count = await collection.countDocuments({ level: 2 });
    if (level2Count > 0) {
      this.logger.log(`⏭️ [ContextSeeder] Đã có ${level2Count} contexts cấp 2, bỏ qua seed.`);
      return;
    }

    const level0Count = await collection.countDocuments({ level: 0 });
    if (level0Count > 0) {
      this.logger.log(`⚠️ [ContextSeeder] Có ${level0Count} contexts cấp 0 nhưng chưa có Level 2, đang seed thêm...`);
    } else {
      this.logger.log('📝 [ContextSeeder] Chưa có contexts, bắt đầu tạo mới...');
    }

    const existingContexts = await collection.find({}).toArray();
    const codeToId = new Map<string, string>();
    const codeToPath = new Map<string, string[]>();
    const existingCodes = new Set<string>();

    for (const ctx of existingContexts) {
      codeToId.set(ctx.code, ctx._id.toString());
      existingCodes.add(ctx.code);
      const name = ctx.name_en || ctx.name || ctx.code;
      codeToPath.set(ctx.code, Array.isArray(ctx.path) && ctx.path.length ? ctx.path : [name]);
    }

    const allLevel0: ContextSeed[] = [];
    const allLevel1: ContextSeed[] = [];
    const allLevel2: ContextSeed[] = [];

    for (const level0 of getContextTaxonomy()) {
      const p0 = [level0.name];
      allLevel0.push({
        name: level0.name,
        name_en: level0.name,
        name_vi: level0.name_vi,
        code: level0.code,
        description: level0.description,
        description_vi: level0.description_vi,
        level: 0,
        sort_order: allLevel0.length + 1,
        is_selectable: false,
        status: 'ACTIVE',
        domains: ALL_PRACTICE_DOMAINS,
        path: p0,
        path_string: p0.join(' > '),
      });
      codeToPath.set(level0.code, p0);

      for (const level1 of level0.children) {
        const p1 = [...p0, level1.name];
        allLevel1.push({
          name: level1.name,
          name_en: level1.name,
          name_vi: level1.name_vi,
          code: level1.code,
          level: 1,
          sort_order: allLevel1.length + 1,
          is_selectable: true,
          status: 'ACTIVE',
          domains: ALL_PRACTICE_DOMAINS,
          path: p1,
          path_string: p1.join(' > '),
        });
        codeToPath.set(level1.code, p1);

        for (const level2 of level1.children) {
          const p2 = [...p1, level2.name];
          allLevel2.push({
            name: level2.name,
            name_en: level2.name,
            name_vi: level2.name_vi,
            code: level2.code,
            level: 2,
            sort_order: allLevel2.length + 1,
            is_selectable: true,
            status: 'ACTIVE',
            domains: ALL_PRACTICE_DOMAINS,
            path: p2,
            path_string: p2.join(' > '),
          });
        }
      }
    }

    const missingLevel0 = allLevel0.filter(c => !existingCodes.has(c.code));
    if (missingLevel0.length > 0) {
      const result = await collection.insertMany(missingLevel0);
      for (let i = 0; i < missingLevel0.length; i++) {
        codeToId.set(missingLevel0[i].code, Object.values(result.insertedIds)[i].toString());
      }
      this.logger.log(`   + Inserted ${missingLevel0.length} Level 0`);
    }

    const missingLevel1 = allLevel1.filter(c => !existingCodes.has(c.code));
    for (const ctx of missingLevel1) {
      const parentCode = this.findParentCode(ctx.code);
      if (parentCode) {
        ctx.parent_id = codeToId.get(parentCode);
      }
    }
    if (missingLevel1.length > 0) {
      const result = await collection.insertMany(missingLevel1);
      for (let i = 0; i < missingLevel1.length; i++) {
        codeToId.set(missingLevel1[i].code, Object.values(result.insertedIds)[i].toString());
      }
      this.logger.log(`   + Inserted ${missingLevel1.length} Level 1`);
    }

    const missingLevel2 = allLevel2.filter(c => !existingCodes.has(c.code));
    for (const ctx of missingLevel2) {
      const parentCode = this.findParentCode(ctx.code);
      if (parentCode) {
        ctx.parent_id = codeToId.get(parentCode);
      }
    }
    if (missingLevel2.length > 0) {
      await collection.insertMany(missingLevel2);
      this.logger.log(`   + Inserted ${missingLevel2.length} Level 2`);
    }

    const totalCount = await collection.countDocuments({});
    this.logger.log(`✅ [ContextSeeder] Hoàn thành! Tổng: ${totalCount} contexts`);
  }

  /**
   * Tìm parent code từ taxonomy
   */
  private findParentCode(childCode: string): string | undefined {
    for (const level0 of getContextTaxonomy()) {
      for (const level1 of level0.children) {
        for (const level2 of level1.children) {
          if (level2.code === childCode) {
            return level1.code;
          }
        }
        if (level1.code === childCode) {
          return level0.code;
        }
      }
    }
    return undefined;
  }
}
