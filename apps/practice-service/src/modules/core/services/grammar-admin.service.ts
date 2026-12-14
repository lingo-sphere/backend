import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { IpaAdminQueryDto, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { grammarAnswer, grammarOrder } from '@libs/common/src/utils/grammar-answer.util';
import { GrammarKnowledge, GrammarKnowledgeModel } from '../../taxonomy/schemas/grammar-knowledge.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { GRAMMAR_ADMIN_TYPES, SaveGrammarQuestionDto, SaveGrammarTopicDto } from '../dto/grammar-admin.dto';
type Row = Record<string, any>;
@Injectable()
export class GrammarAdminService {
  constructor(@InjectConnection() private readonly connection: Connection, @InjectModel(GrammarKnowledge.name) private readonly topics: GrammarKnowledgeModel, @InjectModel(PracticeItem.name) private readonly questions: PracticeItemModel, private readonly contexts: ContextService, private readonly discovery: DiscoveryClientService) {}
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID không hợp lệ'); return new Types.ObjectId(id); }
  private scope() { return { domain: { $in: ['GRAMMAR', 'VOCABULARY'] }, question_type: { $in: GRAMMAR_ADMIN_TYPES }, $nor: [{ domain: 'VOCABULARY', grammar_knowledge_id: { $in: ['', null] } }] }; }
  private async rows(session?: ClientSession): Promise<Row[]> {
    const rows = await this.topics.collection.find({ isDeleted: { $ne: true } }, { session }).toArray();
    return rows.map(row => ({ ...row, parent_id: row.parent_id || (row.parent_code ? String(rows.find(parent => parent.code === row.parent_code)?._id || '') : ''), revision: row.revision || 0 }));
  }
  async tree() { return (await this.rows()).map(({ _id, code, name_en, name_vi, parent_id, category, cefr_level, status, revision }) => ({ _id, code, name_en, name_vi, parent_id, category, cefr_level, status, revision })); }
  private descendants(rows: Row[], id: string) { this.id(id); const found = new Set<string>([id]); let changed = true; while (changed) { changed = false; for (const row of rows) if (found.has(String(row.parent_id)) && !found.has(String(row._id))) { found.add(String(row._id)); changed = true; } } return [...found]; }
  async listTopics(input: IpaAdminQueryDto) {
    const { query, filter, sort } = ipaListQuery(input, { code: 'text', name_en: 'text', name_vi: 'text', category: 'enum', parent_id: 'enum', cefr_level: 'enum', status: 'enum', level: 'number', usage_count: 'number', created_at: 'date', updated_at: 'date' }, ['code', 'name_en', 'name_vi', 'description', 'description_vi', 'structure_pattern']);
    const [result] = await this.topics.collection.aggregate([
      { $match: { isDeleted: query.trash === 'true' ? true : { $ne: true } } },
      { $addFields: { revision: { $ifNull: ['$revision', 0] }, parent_id: { $ifNull: ['$parent_id', ''] } } },
      { $lookup: { from: this.questions.collection.collectionName, let: { ids: ['$_id', { $toString: '$_id' }] }, pipeline: [{ $match: { $expr: { $in: ['$grammar_knowledge_id', '$$ids'] }, isDeleted: { $ne: true } } }, { $count: 'count' }], as: '_usage' } },
      { $addFields: { usage_count: { $ifNull: [{ $arrayElemAt: ['$_usage.count', 0] }, 0] } } }, { $match: filter },
      { $facet: { items: [{ $sort: sort }, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit }, { $project: { _usage: 0 } }], total: [{ $count: 'count' }] } },
    ]).toArray(); const total = result?.total[0]?.count || 0;
    return { items: (result?.items || []).map(row => ({ ...row, status: row.status || 'ACTIVE' })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }
  async listQuestions(input: IpaAdminQueryDto) {
    const { query, filter, sort } = ipaListQuery(input, { question_text_en: 'text', question_text_vi: 'text', grammar_knowledge_id: 'enum', context_id: 'enum', question_type: 'enum', domain: 'enum', exercise_type: 'text', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', media_id: 'media', created_at: 'date', updated_at: 'date' }, ['question_text_en', 'question_text_vi', 'instruction_en', 'instruction_vi', 'exercise_type', 'question_data.explanation_vi']);
    for (const clause of filter.$and || []) {
      if ('grammar_knowledge_id' in clause) { const rows = await this.rows(); clause.grammar_knowledge_id = { $in: [...new Set((clause.grammar_knowledge_id as { $in: string[] }).$in.flatMap(id => this.descendants(rows, id)))] }; }
      if ('context_id' in clause) { const ids = (clause.context_id as { $in: string[] }).$in; ids.forEach(id => this.id(id)); clause.context_id = { $in: [...new Set((await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)))).flat())] }; }
    }
    const where = { ...filter, ...this.scope(), isDeleted: query.trash === 'true' ? true : { $ne: true } };
    const [items, total] = await Promise.all([this.questions.collection.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).toArray(), this.questions.collection.countDocuments(where)]);
    return { items: items.map(row => ({ ...row, revision: row.revision || 0, status: row.status || 'PUBLISHED' })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }
  async detail(kind: 'topics' | 'questions', id: string, trash = false, session?: ClientSession): Promise<Row> {
    const row = await (kind === 'topics' ? this.topics.collection : this.questions.collection).findOne({ _id: this.id(id), isDeleted: trash ? true : { $ne: true }, ...(kind === 'questions' ? this.scope() : {}) }, { session });
    if (!row) throw new NotFoundException('Không tìm thấy dữ liệu Grammar');
    if (kind === 'topics' && !row.parent_id && row.parent_code) { const parent = await this.topics.collection.findOne({ code: row.parent_code, isDeleted: { $ne: true } }, { session }); row.parent_id = parent ? String(parent._id) : ''; }
    return { ...row, revision: row.revision || 0, status: row.status || (kind === 'topics' ? 'ACTIVE' : 'PUBLISHED') };
  }
  private async atomic<T>(work: (session: ClientSession) => Promise<T>) {
    const locks = this.connection.collection('practice_admin_locks');
    try { await locks.updateOne({ _id: 'grammar-taxonomy' } as any, { $setOnInsert: { version: 0 } }, { upsert: true }); } catch (error: any) { if (error?.code !== 11000) throw error; }
    const session = await this.connection.startSession(); let result: T;
    try { await session.withTransaction(async () => { await locks.updateOne({ _id: 'grammar-taxonomy' } as any, { $inc: { version: 1 } }, { session }); result = await work(session); }); return result!; }
    catch (error: any) { if (error?.code === 20 || /Transaction numbers are only allowed/.test(error?.message || '')) throw new ServiceUnavailableException('Quản lý Grammar cần MongoDB replica set/Atlas để giữ cây và liên kết nhất quán. Chưa có dữ liệu học liệu nào được ghi.'); if (error?.code === 11000) throw new ConflictException('Mã chủ điểm đã tồn tại, kể cả trong thùng rác'); throw error; }
    finally { await session.endSession(); }
  }
  private async references(id: string, session: ClientSession, publishedOnly = false) {
    const refs = [id, this.id(id)]; const state = publishedOnly ? { status: 'PUBLISHED', isDeleted: { $ne: true } } : {};
    for (const [collection, filter] of [
      ['practice_items', { grammar_knowledge_id: { $in: refs } }], ['writing_exercises', { grammar_knowledge_id: { $in: refs } }],
      ['speaking_exercises', { $or: [{ grammar_knowledge_id: { $in: refs } }, { target_grammar_knowledge_ids: { $in: refs } }] }],
      ...(!publishedOnly ? [['practice_sessions', { grammar_knowledge_id: { $in: refs } }], ['user_mistakes', { 'classification_snapshot.grammar_knowledge_id': { $in: refs } }]] : []),
    ] as [string, Row][]) if (await this.connection.collection(collection).findOne({ ...filter, ...state }, { session })) return true;
    return false;
  }
  private async rebuild(session: ClientSession) {
    const rows = await this.rows(session); const byId = new Map(rows.map(row => [String(row._id), row])); const done = new Set<string>(); const visiting = new Set<string>();
    const build = (id: string): Row => {
      if (visiting.has(id)) throw new BadRequestException('Cây chủ điểm có vòng lặp'); const row = byId.get(id); if (done.has(id)) return row;
      visiting.add(id); const parent = row.parent_id ? byId.get(String(row.parent_id)) : null;
      if (row.parent_id && !parent) throw new BadRequestException('Chủ điểm cha không tồn tại hoặc đang trong thùng rác');
      if (parent) build(String(parent._id));
      const path = [...(parent?.path || []), row.name_en]; const changed = JSON.stringify(row.path || []) !== JSON.stringify(path) || row.parent_code !== (parent?.code || '') || row.path_string !== path.join(' > ') || row.level !== path.length - 1;
      Object.assign(row, { path, path_string: path.join(' > '), parent_code: parent?.code || '', level: path.length - 1, _changed: changed }); visiting.delete(id); done.add(id); return row;
    };
    for (const id of byId.keys()) build(id);
    for (const row of rows) if (row._changed) await this.topics.collection.updateOne({ _id: row._id }, { $set: { parent_id: row.parent_id || '', parent_code: row.parent_code, path: row.path, path_string: row.path_string, level: row.level, updated_at: new Date() }, $inc: { revision: 1 } }, { session });
  }
  async saveTopic(id: string | null, input: SaveGrammarTopicDto) {
    const dto = validatedInput(SaveGrammarTopicDto, input); if (!dto.name_en.trim()) throw new BadRequestException('Tên chủ điểm không được trống');
    if (dto.example_sentences.some(row => !row.en.trim()) || dto.common_mistakes.some(row => !row.wrong.trim() || !row.correct.trim())) throw new BadRequestException('Ví dụ/lỗi thường gặp cần nội dung đầy đủ');
    if (id && !Number.isInteger(dto.expected_revision)) throw new BadRequestException('Thiếu phiên bản chủ điểm');
    return this.atomic(async session => {
      const previous = id ? await this.detail('topics', id, false, session) : null;
      if (previous && (!Number.isInteger(dto.expected_revision) || dto.expected_revision !== previous.revision)) throw new ConflictException('Chủ điểm đã đổi hoặc thiếu phiên bản. Hãy tải lại.');
      const rows = await this.rows(session); const parent = dto.parent_id ? rows.find(row => String(row._id) === String(this.id(dto.parent_id))) : null;
      if (dto.parent_id && !parent) throw new BadRequestException('Chủ điểm cha không tồn tại');
      if (id && dto.parent_id && this.descendants(rows, id).includes(dto.parent_id)) throw new BadRequestException('Không chọn chính nó hoặc chủ điểm con làm cha');
      if (dto.status === 'ACTIVE' && parent?.status !== undefined && parent.status !== 'ACTIVE') throw new BadRequestException('Cần kích hoạt chủ điểm cha trước');
      if (previous?.status === 'ACTIVE' && dto.status === 'INACTIVE' && (rows.some(row => String(row._id) !== id && this.descendants(rows, id).includes(String(row._id)) && row.status === 'ACTIVE') || await this.references(id, session, true))) throw new ConflictException('Còn chủ điểm con hoạt động hoặc bài đã xuất bản; hãy xử lý các liên kết trước khi ngừng sử dụng');
      const { expected_revision, ...data } = dto; const _id = id ? this.id(id) : new Types.ObjectId(); const path = [...(parent?.path || []), dto.name_en.trim()];
      const stored = { ...data, name_en: data.name_en.trim(), parent_code: parent?.code || '', path, path_string: path.join(' > '), level: path.length - 1, updated_at: new Date() };
      if (id) { const result = await this.topics.collection.updateOne({ _id, isDeleted: false, ...revisionFilter(expected_revision) }, { $set: stored, $inc: { revision: 1 } }, { session }); if (!result.modifiedCount) throw new ConflictException('Chủ điểm đã đổi'); }
      else await this.topics.collection.insertOne({ _id, ...stored, revision: 0, created_at: new Date(), usage_count: 0, isDeleted: false, deletedAt: null } as any, { session });
      await this.rebuild(session); return this.detail('topics', String(_id), false, session);
    });
  }
  private async media(id: string) {
    this.id(id); const file = await this.discovery.callService<Row>('media', `/media/files/${id}`, { timeout: 10000 });
    if (!file) throw new ServiceUnavailableException('Không kiểm tra được media; hãy thử lại');
    if (file.isDeleted || file.is_active === false || file.is_marked_for_deletion || !['IMAGE', 'AUDIO', 'VIDEO'].includes(file.content_type) || !file.mime_type?.startsWith(file.content_type.toLowerCase() + '/') || !file.storage_key) throw new BadRequestException('Media không hợp lệ'); ipaMediaKey(file.storage_key);
  }
  private grading(row: Row) { const data = row.question_data || {}; return JSON.stringify([row.question_type, row.exercise_type || '', row.question_text_en || '', row.question_text_vi || '', row.instruction_en || '', row.instruction_vi || '', row.grammar_knowledge_id || '', row.cefr_level || 'B1', row.media_id || '', (data.options || []).map(option => [option.key, option.text]), grammarAnswer(row.question_type === 'MULTIPLE_CHOICE' ? (data.options || []).find(option => option.is_correct)?.key || data.correct_answer || '' : data.correct_answer || ''), (data.alternative_answers || []).map(grammarAnswer), data.ordering_items || []]); }
  async saveQuestion(id: string | null, input: SaveGrammarQuestionDto, creatorId?: string) {
    const dto = validatedInput(SaveGrammarQuestionDto, input); const data = dto.question_data; const published = dto.status === 'PUBLISHED';
    if (dto.context_id) { this.id(dto.context_id); if (!await this.contexts.getContextById(dto.context_id)) throw new BadRequestException('Chủ đề không tồn tại'); }
    if (dto.media_id) await this.media(dto.media_id);
    data.correct_answer = data.correct_answer.trim().replace(/\s+/g, ' '); data.alternative_answers = [...new Map(data.alternative_answers.filter(answer => answer.trim()).map(answer => [grammarAnswer(answer), answer.trim().replace(/\s+/g, ' ')])).values()];
    if (dto.question_type === 'MULTIPLE_CHOICE') {
      if (!data.correct_answer) data.correct_answer = data.options.find(option => option.is_correct)?.key || '';
      const keys = data.options.map(option => option.key);
      if (new Set(keys).size !== keys.length || keys.some(key => !/^[A-Z][A-Z0-9_]{0,9}$/.test(key)) || (data.correct_answer && !keys.includes(data.correct_answer))) throw new BadRequestException('Mã lựa chọn/đáp án đúng không hợp lệ');
      data.options = data.options.map(option => ({ ...option, is_correct: option.key === data.correct_answer })); data.ordering_items = []; data.correct_order = []; data.alternative_answers = [];
      if (published && (keys.length < 2 || !data.correct_answer || data.options.some(option => !option.text.trim()))) throw new BadRequestException('Trắc nghiệm cần ít nhất 2 lựa chọn và 1 đáp án đúng');
    } else {
      data.options = [];
      if (published && !data.correct_answer.trim()) throw new BadRequestException('Cần đáp án đúng trước khi xuất bản');
      if (dto.question_type === 'FILL_BLANK') { data.ordering_items = []; data.correct_order = []; }
      else {
        if (data.ordering_items.some(token => !token.trim())) throw new BadRequestException('Mỗi mục sắp xếp không được để trống');
        let order = grammarOrder(data.ordering_items, data.correct_answer);
        if (published && (data.ordering_items.length < 2 || !order)) throw new BadRequestException('Đáp án sắp xếp phải dùng mỗi từ đúng một lần, kể cả từ lặp');
        if (data.correct_order.length) {
          const candidate = data.correct_order;
          if (candidate.length !== data.ordering_items.length || new Set(candidate).size !== candidate.length || candidate.some(index => index < 0 || index >= data.ordering_items.length) || grammarAnswer(candidate.map(index => data.ordering_items[index]).join(' ')) !== grammarAnswer(data.correct_answer)) throw new BadRequestException('Thứ tự chuẩn không khớp chuỗi đáp án');
          order = candidate;
        }
        data.correct_order = order || []; data.alternative_answers = [];
        if (order) data.correct_answer = order.map(index => data.ordering_items[index]).join(' ');
      }
    }
    if (published && (!dto.question_text_en.trim() || !dto.context_id || !dto.grammar_knowledge_id)) throw new BadRequestException('Xuất bản cần câu hỏi, chủ điểm ngữ pháp và chủ đề');
    if (id && !Number.isInteger(dto.expected_revision)) throw new BadRequestException('Thiếu phiên bản câu hỏi');
    await confirmContentMedia(this.discovery, dto, id || undefined);
    return this.atomic(async session => {
      const previous = id ? await this.detail('questions', id, false, session) : null;
      if (previous && (!Number.isInteger(dto.expected_revision) || dto.expected_revision !== previous.revision)) throw new ConflictException('Câu hỏi đã đổi hoặc thiếu phiên bản. Hãy tải lại.');
      if (previous && previous.question_type !== dto.question_type) throw new BadRequestException('Không đổi dạng câu đã lưu; hãy tạo câu mới');
      const rows = await this.rows(session); const topic = dto.grammar_knowledge_id ? rows.find(row => String(row._id) === String(this.id(dto.grammar_knowledge_id))) : null;
      if (dto.grammar_knowledge_id && !topic) throw new BadRequestException('Chủ điểm ngữ pháp không tồn tại');
      if (published && topic?.status !== 'ACTIVE') throw new BadRequestException('Cần kích hoạt chủ điểm ngữ pháp trước khi xuất bản');
      dto.exercise_type = dto.exercise_type || topic?.category || 'GRAMMAR';
      if (previous) {
        const refs = [id, this.id(id)]; const used = previous.total_attempts > 0 || await this.connection.collection('practice_attempts').findOne({ question_id: { $in: refs } }, { session }) || await this.connection.collection('practice_sessions').findOne({ question_ids: { $in: refs } }, { session }) || await this.connection.collection('user_mistakes').findOne({ question_id: { $in: refs } }, { session });
        if (used && this.grading(previous) !== this.grading(dto)) throw new ConflictException('Câu đã có phiên học/lịch sử. Giữ nội dung và đáp án; tạo câu mới nếu cần thay đổi.');
      }
      const { expected_revision, ...fields } = dto; const _id = id ? this.id(id) : new Types.ObjectId();
      if (previous?.domain === 'VOCABULARY' && !dto.grammar_knowledge_id) throw new BadRequestException('Câu từ vựng dùng chung cần giữ chủ điểm ngữ pháp khi quản lý tại đây');
      const stored = { ...fields, domain: previous?.domain || 'GRAMMAR', updated_at: new Date() };
      if (id) { const result = await this.questions.collection.updateOne({ _id, ...this.scope(), isDeleted: false, ...revisionFilter(expected_revision) }, { $set: { ...stored, question_data: { ...(previous.question_data || {}), ...stored.question_data } }, $inc: { revision: 1 } }, { session }); if (!result.modifiedCount) throw new ConflictException('Câu hỏi đã đổi'); }
      else await this.questions.collection.insertOne({ _id, ...stored, revision: 0, creator_id: creatorId, created_at: new Date(), total_attempts: 0, correct_count: 0, avg_time_seconds: 0, vocabulary_ids: [], target_vocabularies: [], isDeleted: false, deletedAt: null } as any, { session });
      return this.detail('questions', String(_id), false, session);
    });
  }
  async removeOrRestore(kind: 'topics' | 'questions', id: string, revision: number, restore: boolean) {
    if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Thiếu phiên bản Grammar');
    return this.atomic(async session => {
      const previous = await this.detail(kind, id, restore, session); if (previous.revision !== revision) throw new ConflictException('Dữ liệu đã đổi. Hãy tải lại.');
      if (kind === 'topics') {
        if (!restore && (await this.topics.collection.findOne({ parent_id: { $in: [id, this.id(id)] }, isDeleted: { $ne: true } }, { session }) || await this.topics.collection.findOne({ parent_code: previous.code, isDeleted: { $ne: true } }, { session }) || await this.references(id, session))) throw new ConflictException('Chủ điểm còn con/liên kết/lịch sử; xử lý liên kết hoặc chuyển sang ngừng sử dụng');
        if (restore && previous.parent_id && !await this.topics.collection.findOne({ _id: this.id(previous.parent_id), isDeleted: { $ne: true } }, { session })) throw new ConflictException('Khôi phục chủ điểm cha trước');
      }
      const model = kind === 'topics' ? this.topics.collection : this.questions.collection;
      await model.updateOne({ _id: this.id(id), isDeleted: restore, ...revisionFilter(revision) }, { $set: { isDeleted: !restore, deletedAt: restore ? null : new Date(), status: kind === 'topics' ? 'INACTIVE' : restore ? 'DRAFT' : 'ARCHIVED', updated_at: new Date() }, $inc: { revision: 1 } }, { session });
      if (kind === 'topics' && restore) await this.rebuild(session);
      return this.detail(kind, id, !restore, session);
    });
  }
}
