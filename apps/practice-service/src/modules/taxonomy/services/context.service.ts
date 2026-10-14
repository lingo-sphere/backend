/**
 * @file context.service.ts
 * @description Service quản lý taxonomy: Context, Grammar, Phonetics
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { PracticeContext, PracticeContextDocument, PracticeContextModel } from '../schemas/practice-context.schema';
import { GrammarKnowledge, GrammarKnowledgeDocument, GrammarKnowledgeModel } from '../schemas/grammar-knowledge.schema';
import { PhoneticsKnowledge, PhoneticsKnowledgeDocument, PhoneticsKnowledgeModel } from '../schemas/phonetics-knowledge.schema';

@Injectable()
export class ContextService {
  private readonly logger = new Logger(ContextService.name);

  constructor(
    @InjectModel(PracticeContext.name) private readonly contextModel: PracticeContextModel,
    @InjectModel(GrammarKnowledge.name) private readonly grammarModel: GrammarKnowledgeModel,
    @InjectModel(PhoneticsKnowledge.name) private readonly phoneticsModel: PhoneticsKnowledgeModel,
  ) { }

  // ============================================================================
  // CONTEXT METHODS
  // ============================================================================

  async createContext(data: {
    code: string; name_en: string; name_vi?: string; description?: string; parent_id?: string;
    level?: number; path?: string[]; path_string?: string; is_selectable?: boolean; sort_order?: number;
  }) {
    const { code, name_en, name_vi, description, parent_id, level = 0, path = [], path_string = '', is_selectable = true, sort_order = 0 } = data;
    return this.contextModel.create({ code, name_en, name_vi, description, parent_id, level, path, path_string, is_selectable, sort_order, status: 'ACTIVE' });
  }

  async getAllContexts(options?: { parent_id?: string; level?: number; is_selectable?: boolean; include_disabled?: boolean }) {
    const { parent_id, level, is_selectable, include_disabled = false } = options || {};
    const filter: Record<string, unknown> = {};
    if (!include_disabled) filter.status = 'ACTIVE';
    if (parent_id) filter.parent_id = parent_id;
    if (level !== undefined) filter.level = level;
    if (is_selectable !== undefined) filter.is_selectable = is_selectable;

    const contexts = await this.contextModel.find(filter).sort({ level: 1, sort_order: 1 }).lean().exec();

    try {
      const db = this.contextModel.db;
      const countsRaw = await db.collection('practice_items').aggregate([
        { $match: { domain: 'LISTENING', status: 'PUBLISHED' } },
        { $group: { _id: '$context_id', count: { $sum: 1 } } },
      ]).toArray();

      const countMap = new Map<string, number>();
      for (const item of countsRaw) {
        if (item._id) {
          countMap.set(item._id.toString(), item.count);
        }
      }

      return contexts.map(ctx => {
        const idStr = (ctx as any)._id.toString();
        const directCount = (countMap.get(idStr) || 0) + (ctx.code ? (countMap.get(ctx.code) || 0) : 0);
        return {
          ...ctx,
          total_questions: directCount,
          total_exercises: directCount,
        };
      });
    } catch (e: unknown) {
      this.logger.warn(`[ContextService] Failed to aggregate item counts: ${(e as Error).message}`);
      return contexts;
    }
  }

  async getContextTree() {
    const contexts = await this.contextModel.find({ status: 'ACTIVE' }).sort({ level: 1, sort_order: 1 }).exec();
    return this.buildTree(contexts);
  }

  async getContextByCode(code: string) {
    const context = await this.contextModel.findOne({ code, status: 'ACTIVE' }).exec();
    if (!context) throw new NotFoundException(`Không tìm thấy context ${code}`);
    return context;
  }

  async getContextChildren(parentId: string) {
    return this.contextModel.find({ parent_id: parentId, status: 'ACTIVE' }).sort({ sort_order: 1 }).exec();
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
    return this.contextModel.find({ status: 'ACTIVE', is_selectable: true }).sort({ level: 1, sort_order: 1 }).exec();
  }

  /**
   * Get all context IDs including the context itself and all active descendants across any depth
   */
  async getContextDescendantIds(contextId: string): Promise<string[]> {
    // Resolve root context to get both its _id and code if available
    const rootFilter: any = { status: 'ACTIVE' };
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

    // Canonical root ID string and code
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
      $or: [
        { name_en: searchRegex },
        { name_vi: searchRegex },
        { code: searchRegex },
        { description: searchRegex },
        { description_vi: searchRegex },
      ],
    };

    // Filter by domain if provided
    if (domain) {
      filter.domains = { $in: [domain] };
    }

    const results = await this.contextModel.find(filter).sort({ level: 1, sort_order: 1 }).limit(limit).exec();

    // Get breadcrumb for each result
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
    // Get all contexts with LISTENING domain
    const contexts = await this.contextModel
      .find({ status: 'ACTIVE', domains: 'LISTENING' })
      .sort({ level: 1, sort_order: 1 })
      .lean()
      .exec();

    // Get practice item counts by context
    // Group by level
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
