/**
 * @file context.service.ts
 * @description Service quản lý taxonomy: Context, Grammar, Phonetics
 */

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { RedisService } from '@libs/common/src';
import { PracticeContext, PracticeContextDocument, PracticeContextModel } from '../schemas/practice-context.schema';
import { GrammarKnowledge, GrammarKnowledgeDocument, GrammarKnowledgeModel } from '../schemas/grammar-knowledge.schema';
import { PhoneticsKnowledge, PhoneticsKnowledgeDocument, PhoneticsKnowledgeModel } from '../schemas/phonetics-knowledge.schema';

// Both draft and published resources retain their taxonomy links.
const CONTEXT_RESOURCES = [
  'speaking_exercises', 'listening_exercises', 'listening_dictations',
  'listening_question_responses', 'listening_conversations', 'listening_talks',
  'reading_passages', 'writing_exercises', 'practice_items', 'pronunciation_exercises',
] as const;

const POPULAR_7D_TTL_SECONDS = 7 * 24 * 60 * 60;
const CONTEXT_LIST_CACHE_TTL_SECONDS = 60;
const CONTEXT_CACHE_VER_KEY = 'practice:contexts:list_ver';

@Injectable()
export class ContextService {
  private readonly logger = new Logger(ContextService.name);
  private readonly popular7dInFlight = new Map<string, Promise<Record<string, number>>>();
  private readonly contextsInFlight = new Map<string, Promise<any[]>>();

  private async getContextCacheVersion(): Promise<string> {
    try {
      const ver = await this.redisService.get<string | number>(CONTEXT_CACHE_VER_KEY);
      return ver !== null && ver !== undefined ? String(ver) : '1';
    } catch {
      return '1';
    }
  }

  private async invalidateContextsCache(): Promise<void> {
    try {
      await this.redisService.set(CONTEXT_CACHE_VER_KEY, String(Date.now()), 7 * 24 * 60 * 60);
    } catch {
      // Fail-open if Redis is temporarily unavailable
    }
  }

  constructor(
    @InjectModel(PracticeContext.name) private readonly contextModel: PracticeContextModel,
    @InjectModel(GrammarKnowledge.name) private readonly grammarModel: GrammarKnowledgeModel,
    @InjectModel(PhoneticsKnowledge.name) private readonly phoneticsModel: PhoneticsKnowledgeModel,
    private readonly redisService: RedisService,
  ) { }

  // ============================================================================
  // CONTEXT METHODS
  // ============================================================================

  /**
   * Helper: Tạo mã code từ tên tiếng Anh nếu không cung cấp
   */
  private generateCodeFromName(name: string): string {
    return name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  /**
   * Tạo mới một PracticeContext với quy tắc giới hạn tối đa 3 cấp (Level 0, 1, 2)
   */
  async createContext(data: Partial<PracticeContext> & { name_en: string }) {
    let {
      code,
      name_en,
      name_vi,
      description,
      description_vi,
      parent_id,
      domains = ['SPEAKING', 'LISTENING', 'READING', 'WRITING', 'GRAMMAR'],
      cefr_level,
      target_level,
      tags = [],
      icon,
      is_selectable = true,
      sort_order = 0,
      status = 'ACTIVE',
    } = data;

    if (!name_en?.trim()) {
      throw new BadRequestException('Tên ngữ cảnh tiếng Anh (name_en) không được để trống');
    }

    if (!code?.trim()) {
      code = this.generateCodeFromName(name_en);
    } else {
      code = code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    }

    // Kiểm tra trùng code
    const existingCode = await this.contextModel.findOne({ code, isDeleted: { $ne: true } }).exec();
    if (existingCode) {
      code = `${code}_${Date.now().toString().slice(-4)}`;
    }

    let level = 0;
    let path: string[] = [name_en.trim()];
    let path_string = name_en.trim();

    if (parent_id) {
      const parent = await this.contextModel.findById(parent_id).exec();
      if (!parent || parent.isDeleted) {
        throw new NotFoundException(`Không tìm thấy ngữ cảnh cha với ID ${parent_id}`);
      }

      // GIỚI HẠN TỐI ĐA 3 CẤP ĐỘ: Level 0, Level 1, Level 2
      if (parent.level >= 2) {
        throw new BadRequestException(
          'Hệ thống giới hạn tối đa 3 cấp ngữ cảnh (Level 0: Chủ đề lớn, Level 1: Nhóm chủ điểm, Level 2: Tình huống cụ thể). Không thể tạo cấp con cho Level 2.'
        );
      }

      level = parent.level + 1;
      const parentPath = Array.isArray(parent.path) && parent.path.length > 0 ? parent.path : [parent.name_en];
      path = [...parentPath, name_en.trim()];
      path_string = parent.path_string ? `${parent.path_string} > ${name_en.trim()}` : path.join(' > ');
    }

    const created = await this.contextModel.create({
      code,
      name_en: name_en.trim(),
      name_vi: name_vi?.trim(),
      description: description?.trim(),
      description_vi: description_vi?.trim(),
      parent_id: parent_id || undefined,
      level,
      path,
      path_string,
      domains,
      cefr_level,
      target_level,
      tags,
      icon,
      is_selectable,
      sort_order,
      status: status || 'ACTIVE',
    });
    await this.invalidateContextsCache();
    return created;
  }

  /**
   * Cập nhật ngữ cảnh và đồng bộ cấp bậc/đường dẫn phân cấp cho các con nếu có thay đổi
   */
  async updateContext(id: string, data: Partial<PracticeContext>) {
    const context = await this.contextModel.findById(id).exec();
    if (!context || context.isDeleted) {
      throw new NotFoundException(`Không tìm thấy ngữ cảnh với ID ${id}`);
    }

    // Legacy exercises may reference this business key instead of the Mongo ID.
    if (data.code !== undefined && data.code !== context.code) {
      throw new BadRequestException('Mã ngữ cảnh không được đổi sau khi tạo vì có thể đang được bài tập tham chiếu');
    }
    if (data.name_en !== undefined && !data.name_en?.trim()) {
      throw new BadRequestException('Tên ngữ cảnh tiếng Anh không được để trống');
    }

    if (!context.name_en) {
      context.name_en = (context as any).name || context.code || 'Context';
    }
    if (!context.path_string) {
      context.path = Array.isArray(context.path) && context.path.length ? context.path : [context.name_en];
      context.path_string = context.path.join(' > ');
    }

    const {
      name_en,
      name_vi,
      description,
      description_vi,
      parent_id,
      domains,
      cefr_level,
      target_level,
      tags,
      icon,
      is_selectable,
      sort_order,
      status,
    } = data;

    const isParentChanged = parent_id !== undefined && parent_id !== (context.parent_id || null);
    const isNameChanged = name_en !== undefined && name_en.trim() !== context.name_en;

    if (name_vi !== undefined) context.name_vi = name_vi?.trim();
    if (description !== undefined) context.description = description?.trim();
    if (description_vi !== undefined) context.description_vi = description_vi?.trim();
    if (domains !== undefined) context.domains = domains;
    if (cefr_level !== undefined) context.cefr_level = cefr_level;
    if (target_level !== undefined) context.target_level = target_level;
    if (tags !== undefined) context.tags = tags;
    if (icon !== undefined) context.icon = icon;
    if (is_selectable !== undefined) context.is_selectable = is_selectable;
    if (sort_order !== undefined) context.sort_order = sort_order;
    if (status !== undefined) context.status = status;

    if (isNameChanged) {
      context.name_en = name_en!.trim();
    }

    if (isParentChanged) {
      if (parent_id) {
        if (parent_id === id) {
          throw new BadRequestException('Không thể chọn chính mình làm ngữ cảnh cha');
        }

        const newParent = await this.contextModel.findById(parent_id).exec();
        if (!newParent || newParent.isDeleted) {
          throw new NotFoundException(`Không tìm thấy ngữ cảnh cha mới với ID ${parent_id}`);
        }

        // Kiểm tra không được chọn con cháu làm cha (chống cycle)
        const descendantIds = await this.getContextDescendantIds(id);
        if (descendantIds.includes(parent_id) || descendantIds.includes(newParent.code)) {
          throw new BadRequestException('Không thể chuyển ngữ cảnh vào bên trong nhánh con của chính nó');
        }

        // Kiểm tra giới hạn 3 cấp độ:
        const maxSubtreeDepth = await this.getMaxDescendantDepth(id);
        const newLevel = newParent.level + 1;
        if (newLevel + maxSubtreeDepth > 2) {
          throw new BadRequestException(
            `Vi phạm giới hạn tối đa 3 cấp độ (Level 0, 1, 2). Di chuyển này sẽ làm các cấp con vượt quá giới hạn (cấp sâu nhất sẽ thành Level ${newLevel + maxSubtreeDepth}).`
          );
        }

        context.parent_id = parent_id;
        context.level = newLevel;
        const parentPath = Array.isArray(newParent.path) && newParent.path.length > 0 ? newParent.path : [newParent.name_en];
        context.path = [...parentPath, context.name_en];
        context.path_string = `${newParent.path_string || parentPath.join(' > ')} > ${context.name_en}`;
      } else {
        // Trở thành root (Level 0)
        context.parent_id = undefined;
        context.level = 0;
        context.path = [context.name_en];
        context.path_string = context.name_en;
      }
    } else if (isNameChanged) {
      // Chỉ đổi tên, tính lại path của chính nó
      if (context.parent_id) {
        const parent = await this.contextModel.findById(context.parent_id).exec();
        const parentPath = parent && Array.isArray(parent.path) && parent.path.length > 0 ? parent.path : (parent ? [parent.name_en] : []);
        context.path = [...parentPath, context.name_en];
        context.path_string = parent?.path_string ? `${parent.path_string} > ${context.name_en}` : context.path.join(' > ');
      } else {
        context.path = [context.name_en];
        context.path_string = context.name_en;
      }
    }

    await context.save();

    // Nếu thay đổi parent hoặc name, cascade cập nhật tất cả con cháu
    if (isParentChanged || isNameChanged) {
      await this.cascadeUpdateChildren(id, context.level, context.path, context.path_string);
    }

    await this.invalidateContextsCache();
    return context;
  }

  /**
   * Tính độ sâu tương đối lớn nhất của các node con (0 nếu không có con)
   */
  private async getMaxDescendantDepth(contextId: string): Promise<number> {
    const directChildren = await this.contextModel.find({ parent_id: contextId, isDeleted: { $ne: true } }).exec();
    if (directChildren.length === 0) return 0;

    let maxDepth = 1;
    for (const child of directChildren) {
      const childId = (child as any)._id.toString();
      const grandchildDepth = await this.getMaxDescendantDepth(childId);
      maxDepth = Math.max(maxDepth, 1 + grandchildDepth);
    }
    return maxDepth;
  }

  /**
   * Đệ quy cập nhật level, path, path_string cho các cấp con
   */
  private async cascadeUpdateChildren(parentId: string, parentLevel: number, parentPath: string[], parentPathString: string) {
    const children = await this.contextModel.find({ parent_id: parentId, isDeleted: { $ne: true } }).exec();
    for (const child of children) {
      const childLevel = parentLevel + 1;
      const childPath = [...parentPath, child.name_en];
      const childPathString = `${parentPathString} > ${child.name_en}`;
      child.level = childLevel;
      child.path = childPath;
      child.path_string = childPathString;
      await child.save();

      const childId = (child as any)._id.toString();
      await this.cascadeUpdateChildren(childId, childLevel, childPath, childPathString);
    }
  }

  /**
   * Xóa ngữ cảnh (Kiểm tra ràng buộc con và bài tập liên kết)
   */
  async deleteContext(id: string) {
    const context = await this.contextModel.findById(id).exec();
    if (!context || context.isDeleted) {
      throw new NotFoundException(`Không tìm thấy ngữ cảnh với ID ${id}`);
    }

    // 1. Kiểm tra ngữ cảnh con
    const childrenCount = await this.contextModel.countDocuments({ parent_id: id, isDeleted: { $ne: true } }).exec();
    if (childrenCount > 0) {
      throw new BadRequestException(
        `Không thể xóa vì ngữ cảnh này đang có ${childrenCount} ngữ cảnh con. Hãy chuyển hoặc xóa các ngữ cảnh con trước.`
      );
    }

    // 2. Kiểm tra các bảng bài tập có sử dụng ngữ cảnh này không
    const db = this.contextModel.db;
    const references = [id, new Types.ObjectId(id), ...(context.code ? [context.code] : [])];
    // Fail closed if the DB cannot verify references; do not create orphan links.
    const checks = await Promise.all(CONTEXT_RESOURCES.map(collection =>
      db.collection(collection).countDocuments({ context_id: { $in: references }, isDeleted: { $ne: true } }),
    ));
    const totalLinkedExercises = checks.reduce((sum, count) => sum + count, 0);

    if (totalLinkedExercises > 0) {
      throw new BadRequestException(
        `Ngữ cảnh này đang được sử dụng bởi ${totalLinkedExercises} bài tập/học liệu. Vui lòng chuyển trạng thái sang "Tạm ẩn (INACTIVE)" thay vì xóa.`
      );
    }

    // Thực hiện xóa mềm
    context.status = 'INACTIVE';
    context.isDeleted = true;
    context.deletedAt = new Date();
    await context.save();
    await this.invalidateContextsCache();

    return { message: 'Đã xóa ngữ cảnh thành công', id };
  }

  /**
   * Sắp xếp thứ tự các context (reorder)
   */
  async reorderContexts(items: { id: string; sort_order: number }[]) {
    if (!Array.isArray(items) || items.length === 0) return { success: true };
    const bulkOps = items.map(item => ({
      updateOne: {
        filter: { _id: new Types.ObjectId(item.id) },
        update: { $set: { sort_order: item.sort_order } },
      },
    }));
    await this.contextModel.bulkWrite(bulkOps as any);
    await this.invalidateContextsCache();
    return { success: true, count: items.length };
  }

  private async getRecentLearners7dMap(db: any, domain?: string): Promise<Record<string, number>> {
    const normalizedDomain = domain?.toUpperCase() || 'ALL';
    const cacheKey = `practice:contexts:popular_7d:${normalizedDomain}`;

    const cached = await this.redisService.get<Record<string, number>>(cacheKey);
    if (cached && typeof cached === 'object') {
      return cached;
    }

    const existingJob = this.popular7dInFlight.get(cacheKey);
    if (existingJob) {
      return existingJob;
    }

    const computeJob = (async () => {
      const since = new Date(Date.now() - POPULAR_7D_TTL_SECONDS * 1000);
      const learnersByContext = new Map<string, Set<string>>();
      const addRows = (rows: Array<{ _id: unknown; users?: unknown[] }>) => {
        for (const row of rows) {
          if (!row?._id || !Array.isArray(row.users)) continue;
          const key = String(row._id);
          let set = learnersByContext.get(key);
          if (!set) {
            set = new Set<string>();
            learnersByContext.set(key, set);
          }
          for (const u of row.users) {
            if (u) set.add(String(u));
          }
        }
      };

      const jobs: Array<Promise<Array<{ _id: unknown; users?: unknown[] }>>> = [];

      if (normalizedDomain === 'ALL' || normalizedDomain === 'READING') {
        jobs.push(
          db.collection('reading_attempts').aggregate([
            {
              $match: {
                status: 'COMPLETED',
                completed_at: { $gte: since },
                isDeleted: { $ne: true },
                'classification_snapshot.context_id': { $nin: [null, ''] },
              },
            },
            { $group: { _id: '$classification_snapshot.context_id', users: { $addToSet: '$user_id' } } },
          ]).toArray(),
        );
      }

      if (normalizedDomain === 'ALL' || normalizedDomain === 'WRITING') {
        jobs.push(
          db.collection('writing_submissions').aggregate([
            {
              $match: {
                status: 'COMPLETED',
                created_at: { $gte: since },
                isDeleted: { $ne: true },
                context_id: { $nin: [null, ''] },
              },
            },
            { $group: { _id: '$context_id', users: { $addToSet: '$user_id' } } },
          ]).toArray(),
        );
      }

      if (normalizedDomain === 'ALL' || normalizedDomain === 'SPEAKING') {
        jobs.push(
          db.collection('speaking_attempts').aggregate([
            {
              $match: {
                created_at: { $gte: since },
                isDeleted: { $ne: true },
                context_id: { $nin: [null, ''] },
              },
            },
            { $group: { _id: '$context_id', users: { $addToSet: '$user_id' } } },
          ]).toArray(),
        );
      }

      if (normalizedDomain === 'ALL' || normalizedDomain === 'GRAMMAR') {
        jobs.push(
          db.collection('practice_attempts').aggregate([
            {
              $match: {
                created_at: { $gte: since },
                isDeleted: { $ne: true },
                'classification_snapshot.context_id': { $nin: [null, ''] },
              },
            },
            { $group: { _id: '$classification_snapshot.context_id', users: { $addToSet: '$user_id' } } },
          ]).toArray(),
        );
      }

      const results = await Promise.all(jobs.map((p) => p.catch(() => [])));
      results.forEach(addRows);

      const countsRecord: Record<string, number> = {};
      learnersByContext.forEach((users, key) => {
        countsRecord[key] = users.size;
      });
      await this.redisService.set(cacheKey, countsRecord, POPULAR_7D_TTL_SECONDS);
      return countsRecord;
    })();

    this.popular7dInFlight.set(cacheKey, computeJob);
    try {
      return await computeJob;
    } finally {
      this.popular7dInFlight.delete(cacheKey);
    }
  }

  async getAllContexts(options?: { parent_id?: string; level?: number; is_selectable?: boolean; include_disabled?: boolean; status?: string; sort?: string; domain?: string; reading_type?: string }) {
    const { parent_id, level, is_selectable, include_disabled = false, status, sort, domain, reading_type } = options || {};
    const cacheVer = await this.getContextCacheVersion();
    const cacheKey = `practice:contexts:list:v${cacheVer}:${JSON.stringify({
      parent_id: parent_id || '',
      level: level ?? '',
      is_selectable: is_selectable ?? '',
      include_disabled,
      status: status || '',
      sort: sort || '',
      domain: domain?.toUpperCase() || '',
      reading_type: reading_type || '',
    })}`;
    try {
      const cached = await this.redisService.get<any[]>(cacheKey);
      if (Array.isArray(cached)) return cached;
    } catch {
      // Fail-open to DB query if Redis read fails
    }
    const existing = this.contextsInFlight.get(cacheKey);
    if (existing) return existing;

    const job = (async () => {
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (status) {
      filter.status = status;
    } else if (!include_disabled) {
      filter.status = 'ACTIVE';
    }
    if (parent_id) filter.parent_id = parent_id;
    if (level !== undefined) filter.level = level;
    if (is_selectable !== undefined) filter.is_selectable = is_selectable;

    const contexts = await this.contextModel.find(filter).sort({ level: 1, sort_order: 1 }).lean().exec();

    try {
      const db = this.contextModel.db;
      const upperDomain = domain?.toUpperCase();
      const isReadingDomain = upperDomain === 'READING';
      const isGrammarDomain = upperDomain === 'GRAMMAR';
      const DOMAIN_COLLECTIONS: Record<string, readonly string[]> = {
        READING: ['reading_passages'],
        LISTENING: [
          'listening_exercises',
          'listening_dictations',
          'listening_question_responses',
          'listening_conversations',
          'listening_talks',
        ],
        SPEAKING: ['speaking_exercises'],
        WRITING: ['writing_exercises'],
        GRAMMAR: ['practice_items'],
        PRONUNCIATION: ['pronunciation_exercises'],
      };
      const targetCollections = (upperDomain && DOMAIN_COLLECTIONS[upperDomain]) || CONTEXT_RESOURCES;
      const requirePublished = Boolean(upperDomain && DOMAIN_COLLECTIONS[upperDomain]);
      const [allHierarchy, counts, recentLearnersMap] = await Promise.all([
        this.contextModel
          .find({ status: 'ACTIVE', isDeleted: { $ne: true } })
          .select('_id parent_id code')
          .lean()
          .exec(),
        Promise.all(targetCollections.map(collection =>
          db.collection(collection).aggregate([
            {
              $match: {
                isDeleted: { $ne: true },
                ...(requirePublished ? { status: 'PUBLISHED' } : {}),
                ...(isReadingDomain && reading_type ? { reading_type } : {}),
                ...(isGrammarDomain ? { domain: { $in: ['GRAMMAR', 'VOCABULARY'] }, grammar_knowledge_id: { $nin: [null, ''] } } : {}),
              },
            },
            { $group: { _id: '$context_id', count: { $sum: 1 } } },
          ]).toArray(),
        )),
        sort === 'popular_7d' ? this.getRecentLearners7dMap(db, domain) : Promise.resolve(null),
      ]);

      const countMap = new Map<string, number>();
      const addCounts = (list: any[]) => {
        for (const item of list) {
          if (item._id) {
            const key = item._id.toString();
            countMap.set(key, (countMap.get(key) || 0) + item.count);
          }
        }
      };
      counts.forEach(addCounts);

      const childrenByParent = new Map<string, string[]>();
      const codeById = new Map<string, string>();
      for (const node of allHierarchy as any[]) {
        const nid = node._id.toString();
        if (node.code) codeById.set(nid, node.code);
        if (node.parent_id) {
          const pid = node.parent_id.toString();
          const list = childrenByParent.get(pid) || [];
          list.push(nid);
          childrenByParent.set(pid, list);
        }
      }

      const getSubtreeIds = (rootId: string): string[] => {
        const visited = new Set<string>([rootId]);
        const queue = [rootId];
        while (queue.length > 0) {
          const curr = queue.shift()!;
          for (const childId of childrenByParent.get(curr) || []) {
            if (!visited.has(childId)) {
              visited.add(childId);
              queue.push(childId);
            }
          }
        }
        return Array.from(visited);
      };

      const enriched = contexts.map(ctx => {
        const idStr = (ctx as any)._id.toString();
        const subtreeIds = getSubtreeIds(idStr);
        let directCount = 0;
        let recentLearners7d = 0;
        for (const sid of subtreeIds) {
          const scode = codeById.get(sid);
          directCount += (countMap.get(sid) || 0) + (scode && scode !== sid ? (countMap.get(scode) || 0) : 0);
          if (recentLearnersMap) {
            recentLearners7d +=
              (recentLearnersMap[sid] || 0) +
              (scode && scode !== sid ? (recentLearnersMap[scode] || 0) : 0);
          }
        }
        return {
          ...ctx,
          name: ctx.name_en || (ctx as any).name || ctx.code,
          total_questions: directCount,
          total_exercises: directCount,
          ...(recentLearnersMap ? { recent_learners_7d: recentLearners7d } : {}),
        };
      });

      if (sort === 'popular_7d') {
        enriched.sort((a: any, b: any) => {
          const exercisesDiff = (b.total_exercises || 0) - (a.total_exercises || 0);
          if (exercisesDiff !== 0) return exercisesDiff;
          const learnersDiff = (b.recent_learners_7d || 0) - (a.recent_learners_7d || 0);
          if (learnersDiff !== 0) return learnersDiff;
          return (a.sort_order || 0) - (b.sort_order || 0);
        });
      }

      try {
        await this.redisService.set(cacheKey, enriched, CONTEXT_LIST_CACHE_TTL_SECONDS);
      } catch {
        // Fail-open on cache write error
      }
      return enriched;
    } catch (e: unknown) {
      this.logger.warn(`[ContextService] Failed to aggregate item counts: ${(e as Error).message}`);
      return contexts;
    }
    })();

    this.contextsInFlight.set(cacheKey, job);
    try {
      return await job;
    } finally {
      this.contextsInFlight.delete(cacheKey);
    }
  }

  async getContextTree() {
    const contexts = await this.contextModel.find({ status: 'ACTIVE', isDeleted: { $ne: true } }).sort({ level: 1, sort_order: 1 }).exec();
    return this.buildTree(contexts);
  }

  async getContextByCode(code: string) {
    const context = await this.contextModel.findOne({ code, status: 'ACTIVE', isDeleted: { $ne: true } }).exec();
    if (!context) throw new NotFoundException(`Không tìm thấy context ${code}`);
    return context;
  }

  async getContextChildren(parentId: string) {
    return this.contextModel.find({ parent_id: parentId, status: 'ACTIVE', isDeleted: { $ne: true } }).sort({ sort_order: 1 }).exec();
  }

  async getContextById(contextId: string) {
    if (!contextId) return null;
    const filter: any = { isDeleted: { $ne: true } };
    if (Types.ObjectId.isValid(contextId)) {
      filter.$or = [
        { _id: new Types.ObjectId(contextId) },
        { _id: contextId },
        { code: contextId },
      ];
    } else {
      filter.code = contextId;
    }
    return this.contextModel.findOne(filter).exec();
  }

  async getContextBreadcrumb(contextId: string) {
    const context = await this.contextModel.findById(contextId).exec();
    if (!context) throw new NotFoundException(`Không tìm thấy context ${contextId}`);
    const breadcrumb = [];
    let current: PracticeContextDocument | null = context;
    while (current) {
      breadcrumb.unshift({ id: (current as any)._id, code: current.code, name_en: current.name_en, name_vi: current.name_vi });
      if (current.parent_id) { current = await this.contextModel.findById(current.parent_id).exec(); }
      else { break; }
    }
    return breadcrumb;
  }

  async getSelectableContexts() {
    return this.contextModel.find({ status: 'ACTIVE', is_selectable: true, isDeleted: { $ne: true } }).sort({ level: 1, sort_order: 1 }).exec();
  }

  /**
   * Get all context IDs including the context itself and all active descendants across any depth
   */
  async getContextDescendantIds(contextId: string): Promise<string[]> {
    const rootFilter: any = { status: 'ACTIVE', isDeleted: { $ne: true } };
    if (Types.ObjectId.isValid(contextId)) {
      rootFilter.$or = [
        { _id: new Types.ObjectId(contextId) },
        { _id: contextId },
        { code: contextId },
      ];
    } else {
      rootFilter.code = contextId;
    }

    const rootContext = await this.contextModel.findOne(rootFilter).lean().exec();

    const canonicalRootId = rootContext ? (rootContext as any)._id.toString() : contextId;
    const rootCode = rootContext ? rootContext.code : undefined;

    const visited = new Set<string>();
    visited.add(canonicalRootId);
    if (rootCode) {
      visited.add(rootCode);
    }
    visited.add(contextId);

    let currentParents: string[] = Array.from(visited);
    const allDescendantIds = new Set<string>();
    allDescendantIds.add(canonicalRootId);

    let depth = 0;
    const MAX_DEPTH = 10;

    while (currentParents.length > 0 && depth < MAX_DEPTH) {
      depth++;

      const parentObjectIds: Types.ObjectId[] = [];
      const parentStrings: string[] = [];

      currentParents.forEach(p => {
        parentStrings.push(p);
        if (Types.ObjectId.isValid(p)) {
          parentObjectIds.push(new Types.ObjectId(p));
        }
      });

      const children = await this.contextModel.find({
        status: 'ACTIVE',
        isDeleted: { $ne: true },
        $or: [
          { parent_id: { $in: parentStrings } },
          { parent_id: { $in: parentObjectIds } },
        ],
      }).lean().exec();

      if (children.length === 0) break;

      const nextParents: string[] = [];

      for (const child of children) {
        const childIdStr = (child as any)._id.toString();
        allDescendantIds.add(childIdStr);

        if (!visited.has(childIdStr)) {
          visited.add(childIdStr);
          nextParents.push(childIdStr);
        }
        if (child.code && !visited.has(child.code)) {
          visited.add(child.code);
          nextParents.push(child.code);
        }
      }

      currentParents = nextParents;
    }

    return Array.from(allDescendantIds);
  }

  /**
   * Search contexts across all 3 levels (name_en, name_vi, code, description)
   */
  async searchContexts(query: string, options?: { limit?: number; domain?: string }) {
    const { limit = 20, domain } = options || {};
    const searchRegex = { $regex: query, $options: 'i' };

    const filter: Record<string, unknown> = {
      status: 'ACTIVE',
      isDeleted: { $ne: true },
      $or: [
        { name_en: searchRegex },
        { name_vi: searchRegex },
        { code: searchRegex },
        { description: searchRegex },
        { description_vi: searchRegex },
      ],
    };

    if (domain) {
      filter.domains = { $in: [domain] };
    }

    const results = await this.contextModel.find(filter).sort({ level: 1, sort_order: 1 }).limit(limit).exec();

    const resultsWithBreadcrumb = await Promise.all(
      results.map(async (ctx) => {
        const breadcrumb = await this.getContextBreadcrumb(String(ctx._id));
        return {
          ...ctx.toObject(),
          breadcrumb,
        };
      })
    );

    return resultsWithBreadcrumb;
  }

  /**
   * Get contexts grouped by domain with counts
   */
  async getListeningContextStats() {
    const contexts = await this.contextModel
      .find({ status: 'ACTIVE', domains: 'LISTENING', isDeleted: { $ne: true } })
      .sort({ level: 1, sort_order: 1 })
      .lean()
      .exec();

    const byLevel = {
      level0: contexts.filter(c => c.level === 0),
      level1: contexts.filter(c => c.level === 1),
      level2: contexts.filter(c => c.level === 2),
    };

    return byLevel;
  }

  // ============================================================================
  // GRAMMAR KNOWLEDGE METHODS
  // ============================================================================

  async createGrammarKnowledge(data: {
    code: string; name_en: string; name_vi?: string; category: string; parent_id?: string; parent_code?: string;
    level?: number; path?: string[]; path_string?: string; description?: string; description_vi?: string;
    structure_pattern?: string; example_sentences?: Array<{ en: string; vi?: string; is_correct: boolean }>;
    common_mistakes?: Array<{ wrong: string; correct: string; explanation: string }>; cefr_level?: string;
  }) {
    const { code, name_en, name_vi, category, parent_id, parent_code, level = 0, path = [], path_string = '',
      description, description_vi, structure_pattern, example_sentences = [], common_mistakes = [], cefr_level } = data;
    return this.grammarModel.create({
      code, name_en, name_vi, category, parent_id, parent_code, level, path, path_string,
      description, description_vi, structure_pattern, example_sentences, common_mistakes, cefr_level, status: 'ACTIVE',
    });
  }

  async getAllGrammarKnowledge(options?: { category?: string; parent_id?: string; cefr_level?: string; level?: number }) {
    const { category, parent_id, cefr_level, level } = options || {};
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (category) filter.category = category;
    if (parent_id) filter.parent_id = parent_id;
    if (cefr_level) filter.cefr_level = cefr_level;
    if (level !== undefined) filter.level = level;
    return this.grammarModel.find(filter).sort({ category: 1, level: 1 }).exec();
  }

  async getGrammarByCode(code: string) {
    const grammar = await this.grammarModel.findOne({ code, status: 'ACTIVE' }).exec();
    if (!grammar) throw new NotFoundException(`Không tìm thấy grammar ${code}`);
    return grammar;
  }

  async getGrammarByCategory(category: string) {
    return this.grammarModel.find({ category, status: 'ACTIVE' }).sort({ level: 1 }).exec();
  }

  async getGrammarChildren(parentId: string) {
    return this.grammarModel.find({ parent_id: parentId, status: 'ACTIVE' }).exec();
  }

  async getGrammarTree() {
    const items = await this.grammarModel.find({ status: 'ACTIVE' }).sort({ category: 1, level: 1 }).exec();
    const tree: Record<string, unknown[]> = {};
    for (const item of items) {
      if (!tree[item.category]) tree[item.category] = [];
      tree[item.category].push(this.buildTreeFromList(items, item));
    }
    return tree;
  }

  async searchGrammar(query: string) {
    return this.grammarModel.find({
      status: 'ACTIVE',
      $or: [{ name_en: { $regex: query, $options: 'i' } }, { name_vi: { $regex: query, $options: 'i' } }, { code: { $regex: query, $options: 'i' } }],
    }).limit(20).exec();
  }

  // ============================================================================
  // PHONETICS KNOWLEDGE METHODS
  // ============================================================================

  async createPhoneticsKnowledge(data: {
    code: string; name_en: string; name_vi?: string; category: string; sub_category?: string; parent_id?: string;
    parent_code?: string; level?: number; path?: string[]; path_string?: string; description?: string; description_vi?: string;
    ipa_symbol?: string; ipa_symbol_uk?: string; examples?: Array<{ word: string; ipa: string; meaning_vi?: string }>;
    minimal_pairs?: Array<{ word_a: string; word_b: string; ipa_a: string; ipa_b: string; contrast_with: string }>;
    common_mistakes?: Array<{ wrong: string; correct: string; explanation: string; learner_nationality?: string }>;
    spelling_patterns?: string[]; stress_type?: string; stress_example?: string; cefr_level?: string;
  }) {
    const { code, name_en, name_vi, category, sub_category, parent_id, parent_code, level = 0, path = [], path_string = '',
      description, description_vi, ipa_symbol, ipa_symbol_uk, examples = [], minimal_pairs = [], common_mistakes = [],
      spelling_patterns = [], stress_type, stress_example, cefr_level } = data;
    return this.phoneticsModel.create({
      code, name_en, name_vi, category, sub_category, parent_id, parent_code, level, path, path_string,
      description, description_vi, ipa_symbol, ipa_symbol_uk, examples, minimal_pairs, common_mistakes,
      spelling_patterns, stress_type, stress_example, cefr_level, status: 'ACTIVE',
    });
  }

  async getAllPhoneticsKnowledge(options?: { category?: string; sub_category?: string; parent_id?: string; cefr_level?: string }) {
    const { category, sub_category, parent_id, cefr_level } = options || {};
    const filter: Record<string, unknown> = { status: 'ACTIVE' };
    if (category) filter.category = category;
    if (sub_category) filter.sub_category = sub_category;
    if (parent_id) filter.parent_id = parent_id;
    if (cefr_level) filter.cefr_level = cefr_level;
    return this.phoneticsModel.find(filter).sort({ category: 1, level: 1 }).exec();
  }

  async getPhoneticsByCode(code: string) {
    const phonetics = await this.phoneticsModel.findOne({ code, status: 'ACTIVE' }).exec();
    if (!phonetics) throw new NotFoundException(`Không tìm thấy phonetics ${code}`);
    return phonetics;
  }

  async getPhoneticsByCategory(category: string) {
    return this.phoneticsModel.find({ category, status: 'ACTIVE' }).sort({ level: 1 }).exec();
  }

  async getPhoneticsByIpa(ipaSymbol: string) {
    return this.phoneticsModel.findOne({ status: 'ACTIVE', $or: [{ ipa_symbol: ipaSymbol }, { ipa_symbol_uk: ipaSymbol }] }).exec();
  }

  async getMinimalPairs(phoneticsId: string) {
    const phonetics = await this.phoneticsModel.findById(phoneticsId).exec();
    if (!phonetics) throw new NotFoundException(`Không tìm thấy phonetics ${phoneticsId}`);
    return phonetics.minimal_pairs || [];
  }

  async getPhoneticsTree() {
    const items = await this.phoneticsModel.find({ status: 'ACTIVE' }).sort({ category: 1, level: 1 }).exec();
    const tree: Record<string, Record<string, unknown[]>> = {};
    for (const item of items) {
      if (!tree[item.category]) tree[item.category] = {};
      if (!tree[item.category][item.sub_category || 'default']) tree[item.category][item.sub_category || 'default'] = [];
      tree[item.category][item.sub_category || 'default'].push(item);
    }
    return tree;
  }

  // ============================================================================
  // HELPER METHODS
  // ============================================================================

  private buildTree(contexts: PracticeContextDocument[]) {
    const map = new Map<string, { children: unknown[] }>();
    const roots: unknown[] = [];
    for (const ctx of contexts) {
      const obj = ctx.toObject();
      map.set(String(obj._id), { ...obj, children: [] } as { children: unknown[] });
    }
    for (const ctx of contexts) {
      const obj = ctx.toObject();
      const node = map.get(String(obj._id));
      if (ctx.parent_id) {
        const parent = map.get(String(ctx.parent_id));
        if (parent && node) parent.children.push(node);
      } else if (node) { roots.push(node); }
    }
    return roots;
  }

  private buildTreeFromList(items: GrammarKnowledgeDocument[], item: GrammarKnowledgeDocument): unknown {
    const children = items.filter(i => i.parent_id === String((item as any)._id));
    const obj = item.toObject();
    return {
      ...obj,
      children: children.map(c => this.buildTreeFromList(items, c)),
    };
  }
}
