import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { RedisService } from '@libs/common/src';
import { IpaAdminQueryDto, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { ReadingPassage, ReadingPassageModel } from '../schemas/reading-passage.schema';
import { PracticeItem, PracticeItemModel } from '../schemas/practice-item.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { READING_ADMIN_TYPES, SaveReadingAdminDto } from '../dto/reading-admin.dto';

type Row = Record<string, any>;
const passageFields = ['title', 'title_vi', 'reading_type', 'content', 'content_summary', 'source', 'source_url', 'author', 'published_date', 'context_id', 'status', 'cefr_level', 'difficulty_level', 'tags', 'media_id', 'media_type', 'passage_metadata'];
@Injectable()
export class ReadingAdminService {
  constructor(@InjectConnection() private readonly connection: Connection, @InjectModel(ReadingPassage.name) private readonly passages: ReadingPassageModel, @InjectModel(PracticeItem.name) private readonly items: PracticeItemModel, private readonly contexts: ContextService, private readonly discovery: DiscoveryClientService, private readonly redisService: RedisService) {}
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID không hợp lệ'); return new Types.ObjectId(id); }
  private children(id: string) { return { domain: 'READING', passage_id: { $in: [id, this.id(id)] } }; }
  async grammarOptions() { return (await this.contexts.getAllGrammarKnowledge()).map(row => ({ _id: String(row._id), code: row.code, name_en: row.name_en, name_vi: row.name_vi })); }
  async list(input: IpaAdminQueryDto) {
    const { query, filter, sort } = ipaListQuery(input, { title: 'text', title_vi: 'text', reading_type: 'enum', context_id: 'enum', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', word_count: 'number', question_count: 'number', media_id: 'media', created_at: 'date', updated_at: 'date' }, ['title', 'title_vi', 'content', 'content_summary', 'source', 'passage_metadata.scenario_description', 'passage_metadata.info_paragraphs.text']);
    for (const clause of filter.$and || []) if ('context_id' in clause) {
      const ids = (clause.context_id as { $in: string[] }).$in; ids.forEach(id => this.id(id));
      clause.context_id = { $in: [...new Set((await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)))).flat())] };
    }
    const { $and: clauses = [], ...otherFilters } = filter;
    const countFilters = clauses.filter(clause => 'question_count' in clause);
    const passageFilters = clauses.filter(clause => !('question_count' in clause));
    const needsAllCounts = query.sort === 'question_count' || countFilters.length > 0;
    // Match indexed passage IDs rather than evaluating a correlated $expr $in
    // against every question for every passage. Support both legacy string IDs
    // and ObjectId references.
    const questionCounts = [
      { $addFields: { _passageIds: ['$_id', { $toString: '$_id' }] } },
      { $lookup: { from: this.items.collection.collectionName, localField: '_passageIds', foreignField: 'passage_id', pipeline: [{ $match: { domain: 'READING', isDeleted: { $ne: true } } }, { $count: 'count' }], as: '_questionCount' } },
      { $addFields: { question_count: { $ifNull: [{ $arrayElemAt: ['$_questionCount.count', 0] }, 0] } } },
      { $project: { _questionCount: 0, _passageIds: 0 } },
    ];
    const [result] = await this.passages.collection.aggregate([
      { $match: { isDeleted: query.trash === 'true' } },
      { $addFields: { reading_type: { $ifNull: ['$reading_type', 'PART_7'] }, revision: { $ifNull: ['$revision', 0] }, word_count: { $ifNull: ['$word_count', 0] } } },
      { $match: { reading_type: { $in: READING_ADMIN_TYPES } } },
      { $match: { ...otherFilters, ...(passageFilters.length ? { $and: passageFilters } : {}) } },
      ...(needsAllCounts ? [...questionCounts, ...(countFilters.length ? [{ $match: { $and: countFilters } }] : [])] : []),
      { $facet: { items: [{ $sort: sort }, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit }, ...(!needsAllCounts ? questionCounts : [])], total: [{ $count: 'count' }] } },
    ]).toArray();
    const total = result?.total[0]?.count || 0;
    return { items: result?.items || [], pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }
  async detail(id: string, trash = false, session?: ClientSession): Promise<Row> {
    const row = await this.passages.collection.findOne({ _id: this.id(id), isDeleted: trash }, { session });
    if (!row || !READING_ADMIN_TYPES.includes((row.reading_type || 'PART_7') as any)) throw new NotFoundException('Không tìm thấy bài Reading');
    const questions = await this.items.collection.find({ ...this.children(id), isDeleted: { $ne: true } }, { session }).sort({ question_number: 1, _id: 1 }).toArray();
    return { ...row, reading_type: row.reading_type || 'PART_7', revision: row.revision || 0, questions, question_count: questions.length };
  }
  private async atomic<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession(); let result: T;
    try { await session.withTransaction(async () => { result = await work(session); }); return result!; }
    catch (error: any) { if (error?.code === 20 || /Transaction numbers are only allowed/.test(error?.message || '')) throw new ServiceUnavailableException('Lưu Reading cần MongoDB replica set/Atlas để lưu đoạn đọc và câu hỏi nhất quán. Chưa có dữ liệu nào được ghi.'); throw error; }
    finally { await session.endSession(); }
  }
  private async validate(input: SaveReadingAdminDto) {
    const dto = validatedInput(SaveReadingAdminDto, input);
    for (const key of Object.keys(dto)) if (dto[key] === null) throw new BadRequestException(`${key} không được null`);
    if (!dto.title.trim()) throw new BadRequestException('Tiêu đề không được trống');
    if (dto.context_id) { this.id(dto.context_id); if (!await this.contexts.getContextById(dto.context_id)) throw new BadRequestException('Chủ đề không tồn tại'); }
    if (Boolean(dto.media_id) !== Boolean(dto.media_type)) throw new BadRequestException('Media cần tệp và loại tương ứng');
    if (dto.media_id) {
      this.id(dto.media_id);
      const file = await this.discovery.callService<Row>('media', `/media/files/${dto.media_id}`, { timeout: 10000 });
      if (!file) throw new ServiceUnavailableException('Không kiểm tra được media; hãy thử lại');
      if (file.isDeleted || file.is_active === false || file.is_marked_for_deletion || file.content_type !== dto.media_type || !file.mime_type?.startsWith(dto.media_type === 'IMAGE' ? 'image/' : 'video/') || !file.storage_key) throw new BadRequestException('Media không hợp lệ hoặc sai loại');
      ipaMediaKey(file.storage_key);
    }
    const published = dto.status === 'PUBLISHED';
    const metadata = dto.passage_metadata;
    for (const [name, rows, key] of [['yêu cầu', metadata.requirements, 'id'], ['thẻ dữ liệu', metadata.data_cards, 'id'], ['đoạn thông tin', metadata.info_paragraphs, 'key']] as const) {
      const seen = new Set<string>();
      for (const row of rows) { if (key === 'id' && !row[key]) row[key] = new Types.ObjectId().toString(); if (!row[key]?.trim() || seen.has(row[key])) throw new BadRequestException(`Mã ${name} bị trùng hoặc trống`); seen.add(row[key]); }
    }
    for (const card of metadata.data_cards) {
      if (Object.keys(card.details).length > 40 || Object.entries(card.details).some(([key, value]) => !key.trim() || key.length > 100 || /[.$]/.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key) || typeof value !== 'string' || value.length > 5000)) throw new BadRequestException('Chi tiết thẻ cần các cặp tên/giá trị văn bản hợp lệ');
      if (published && (!card.title.trim() || !Object.keys(card.details).length || Object.values(card.details).some(value => !value.trim()))) throw new BadRequestException('Mỗi thẻ dữ liệu cần tiêu đề và thông tin');
    }
    if (published) {
      if (!dto.context_id || !dto.questions.length) throw new BadRequestException('Xuất bản cần chủ đề và ít nhất một câu hỏi');
      if (['PART_6', 'PART_7'].includes(dto.reading_type) && !dto.content.trim()) throw new BadRequestException('Cần nội dung bài đọc');
      if (dto.reading_type === 'REAL_WORLD_TASK' && (!(metadata.scenario_description || dto.content).trim() || !metadata.requirements.length || !metadata.data_cards.length || metadata.requirements.some(row => !row.label.trim()))) throw new BadRequestException('Nhiệm vụ cần bối cảnh, yêu cầu và thẻ dữ liệu');
      if (dto.reading_type === 'INFO_MATCHING' && (metadata.info_paragraphs.length < 2 || metadata.info_paragraphs.some(row => !/^[A-Z]$/.test(row.key) || !row.text.trim()))) throw new BadRequestException('Information Matching cần ít nhất hai đoạn A/B/... có nội dung');
      if (dto.reading_type === 'PART_6') {
        const markers = [...dto.content.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
        if (markers.length !== dto.questions.length || new Set(markers).size !== markers.length || markers.some((marker, index, all) => marker < 1 || marker > dto.questions.length || !all.includes(index + 1))) throw new BadRequestException('Part 6 cần đúng một marker [1]...[n] cho từng câu hỏi');
      }
    }
    const questionIds = new Set<string>();
    const grammarIds = dto.questions.map(row => row.grammar_knowledge_id).filter(Boolean);
    const grammarOptions = grammarIds.length ? await this.contexts.getAllGrammarKnowledge() : [];
    for (const [index, question] of dto.questions.entries()) {
      if (question._id) { this.id(question._id); if (questionIds.has(question._id)) throw new BadRequestException('ID câu hỏi bị trùng'); questionIds.add(question._id); }
      if (question.question_number !== index + 1) throw new BadRequestException('Thứ tự câu hỏi phải liên tục từ 1');
      if (question.line_start != null && question.line_end != null && question.line_start > question.line_end) throw new BadRequestException('Dòng bắt đầu phải nhỏ hơn hoặc bằng dòng kết thúc');
      if (!question.exercise_type.trim()) throw new BadRequestException('Câu hỏi cần nhãn kỹ năng');
      for (const id of question.vocabulary_ids) this.id(id);
      if (question.grammar_knowledge_id && !grammarOptions.some(row => String(row._id) === question.grammar_knowledge_id)) throw new BadRequestException('Kiến thức ngữ pháp không tồn tại hoặc không hoạt động');
      const data = question.question_data;
      const keys = data.options.map(option => option.key);
      if (new Set(keys).size !== keys.length || keys.some(key => !/^[A-Z][A-Z0-9_]{0,9}$/.test(key))) throw new BadRequestException('Mã lựa chọn phải duy nhất và hợp lệ');
      if (data.correct_answer && !keys.includes(data.correct_answer)) throw new BadRequestException('Đáp án đúng không thuộc các lựa chọn');
      // A selected option key is the single source of truth; flags can never disagree with grading.
      data.options = data.options.map(option => ({ ...option, is_correct: option.key === data.correct_answer }));
      if (data.alternative_answers.some(answer => answer !== data.correct_answer)) throw new BadRequestException('Câu trắc nghiệm chỉ có một đáp án đúng');
      if (published && (!question.question_text_en.trim() || data.options.length < 2 || data.options.some(option => !option.text.trim()) || !data.correct_answer)) throw new BadRequestException(`Câu ${index + 1} cần đề bài, ít nhất 2 lựa chọn và đúng 1 đáp án`);
      if (published && dto.reading_type === 'INFO_MATCHING' && (keys.length !== metadata.info_paragraphs.length || keys.some(key => !metadata.info_paragraphs.some(row => row.key === key)))) throw new BadRequestException('Lựa chọn Matching phải khớp các đoạn A/B/...');
    }
    return dto;
  }
  private grading(row: Row) {
    const meta = row.passage_metadata || {};
    return JSON.stringify([row.reading_type || 'PART_7', row.content || '', row.cefr_level || 'B1', row.media_id || '', row.media_type || '', meta.scenario_title || '', meta.scenario_description || '', (meta.requirements || []).map(item => [item.label || '']), (meta.data_cards || []).map(item => [item.title || '', item.subtitle || '', Object.entries(item.details || {}).sort()]), (meta.info_paragraphs || []).map(item => [item.key, item.title || '', item.text]), (row.questions || []).map(question => [String(question._id || ''), question.question_number, question.question_type || 'MULTIPLE_CHOICE', question.exercise_type, question.question_text_en || '', question.question_text_vi || '', question.instruction_en || '', question.instruction_vi || '', (question.question_data?.options || []).map(option => [option.key, option.text]), question.question_data?.correct_answer || '', question.question_data?.alternative_answers || []])]);
  }
  async save(id: string | null, input: SaveReadingAdminDto, creatorId?: string) {
    const dto = await this.validate(input);
    if (id && !Number.isInteger(dto.expected_revision)) throw new BadRequestException('Thiếu phiên bản bài Reading');
    await confirmContentMedia(this.discovery, dto, id || undefined);
    return this.atomic(async session => {
      const previous = id ? await this.detail(id, false, session) : null;
      if (previous && previous.revision !== dto.expected_revision) throw new ConflictException('Bài Reading đã đổi. Hãy tải lại.');
      if (previous && previous.reading_type !== dto.reading_type) throw new BadRequestException('Không đổi dạng bài đã lưu; hãy tạo bài mới');
      const parentId = id ? this.id(id) : new Types.ObjectId(); const parentString = String(parentId);
      for (const question of dto.questions) if (question._id && !previous?.questions.some(row => String(row._id) === question._id)) throw new BadRequestException('Câu hỏi không thuộc bài này hoặc đã bị xóa');
      if (previous) {
        const ids = previous.questions.map(row => row._id);
        const used = previous.total_attempts > 0 || previous.questions.some(row => row.total_attempts > 0) || await this.connection.collection('reading_attempts').findOne({ passage_id: { $in: [parentId, id] } }, { session }) || await this.connection.collection('practice_attempts').findOne({ question_id: { $in: [...ids, ...ids.map(String)] } }, { session });
        if (used && this.grading(previous) !== this.grading(dto)) throw new ConflictException('Bài đã có lịch sử làm; giữ nội dung/câu hỏi/đáp án, tạo bài mới nếu cần thay đổi.');
      }
      const { questions, expected_revision, ...data } = dto;
      const meta = data.passage_metadata;
      const visibleText = data.reading_type === 'INFO_MATCHING' ? meta.info_paragraphs.map(row => `${row.title} ${row.text}`).join(' ') : data.reading_type === 'REAL_WORLD_TASK' ? [meta.scenario_description || data.content, ...meta.requirements.map(row => row.label), ...meta.data_cards.map(row => `${row.title} ${row.subtitle} ${Object.values(row.details).join(' ')}`)].join(' ') : data.content.replace(/\[\d+\]/g, ' ');
      const word_count = visibleText.trim() ? visibleText.trim().split(/\s+/).length : 0;
      const stored = { ...data, title: data.title.trim(), published_date: data.published_date ? new Date(data.published_date) : null, word_count, estimated_reading_time_minutes: word_count ? Math.max(1, Math.ceil(word_count / 200)) : 0, passage_metadata: { ...(previous?.passage_metadata || {}), ...data.passage_metadata }, updated_at: new Date() };
      if (id) {
        const result = await this.passages.collection.updateOne({ _id: parentId, isDeleted: false, ...revisionFilter(expected_revision) }, { $set: stored, $inc: { revision: 1 } }, { session });
        if (!result.modifiedCount) throw new ConflictException('Bài Reading đã đổi hoặc bị xóa. Hãy tải lại.');
      } else await this.passages.collection.insertOne({ _id: parentId, ...stored, revision: 0, creator_id: creatorId, created_at: new Date(), total_attempts: 0, avg_score: 0, isDeleted: false, deletedAt: null } as any, { session });
      const kept = [];
      for (const question of questions) {
        const _id = question._id ? this.id(question._id) : new Types.ObjectId(); kept.push(_id);
        const { _id: ignored, ...fields } = question;
        const old = previous?.questions.find(row => String(row._id) === String(_id));
        await this.items.collection.updateOne({ _id }, { $set: { ...fields, question_data: { ...(old?.question_data || {}), ...fields.question_data }, domain: 'READING', passage_id: parentString, context_id: dto.context_id, cefr_level: dto.cefr_level, difficulty_level: dto.difficulty_level, status: dto.status, isDeleted: false, deletedAt: null, updated_at: new Date() }, $setOnInsert: { created_at: new Date(), creator_id: creatorId, total_attempts: 0, correct_count: 0, avg_time_seconds: 0 } }, { session, upsert: true });
      }
      await this.items.collection.updateMany({ ...this.children(parentString), isDeleted: { $ne: true }, _id: { $nin: kept } }, { $set: { isDeleted: true, deletedAt: new Date(), status: 'ARCHIVED', updated_at: new Date() } }, { session });
      return this.detail(parentString, false, session);
    }).then(async res => {
      await this.redisService.delByPattern('practice:cache:reading:*');
      return res;
    });
  }
  async removeOrRestore(id: string, revision: number, restore: boolean) {
    if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Thiếu phiên bản bài Reading');
    return this.atomic(async session => {
      const previous = await this.detail(id, restore, session);
      if (previous.revision !== revision) throw new ConflictException('Bài Reading đã đổi. Hãy tải lại.');
      const status = restore ? 'DRAFT' : 'ARCHIVED';
      const result = await this.passages.collection.updateOne({ _id: this.id(id), isDeleted: restore, ...revisionFilter(revision) }, { $set: { isDeleted: !restore, deletedAt: restore ? null : new Date(), status, updated_at: new Date() }, $inc: { revision: 1 } }, { session });
      if (!result.modifiedCount) throw new ConflictException('Bài Reading đã đổi. Hãy tải lại.');
      // Parent gates access. Removed questions retain their own deletion state across parent restoration.
      await this.items.collection.updateMany({ ...this.children(id), isDeleted: { $ne: true } }, { $set: { status, updated_at: new Date() } }, { session });
      return this.detail(id, !restore, session);
    }).then(async res => {
      await this.redisService.delByPattern('practice:cache:reading:*');
      return res;
    });
  }
  async addLegacyQuestion(input: Row, creatorId?: string) {
    const row = await this.detail(input.passage_id);
    const body = Object.fromEntries(passageFields.filter(field => row[field] != null).map(field => [field, row[field]]));
    if (body.published_date instanceof Date) body.published_date = body.published_date.toISOString();
    const oldQuestions = row.questions.map(question => Object.fromEntries(['_id', 'question_type', 'exercise_type', 'question_number', 'question_text_en', 'question_text_vi', 'instruction_en', 'instruction_vi', 'grammar_knowledge_id', 'vocabulary_ids', 'line_start', 'line_end', 'paragraph_index', 'question_data'].filter(key => question[key] !== undefined).map(key => [key, key === '_id' ? String(question[key]) : question[key]])));
    const { passage_id, creator_id, context_id, cefr_level, difficulty_level, options, correct_answer, explanation, explanation_vi, alternative_answers, ...question } = input;
    return this.save(input.passage_id, { ...body, status: 'DRAFT', expected_revision: row.revision, questions: [...oldQuestions, { ...question, question_number: oldQuestions.length + 1, question_data: { options: options || [], correct_answer: correct_answer || '', explanation: explanation || '', explanation_vi: explanation_vi || '', alternative_answers: alternative_answers || [] } }] } as SaveReadingAdminDto, creatorId);
  }
}
