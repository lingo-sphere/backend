// Service quản lý bài luyện nghe TOEIC và chính tả dành cho admin.
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { ClientSession, Connection, Model, Types } from 'mongoose';
import { IpaAdminQueryDto, IpaFilterKind, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { DiscoveryClientService } from '@libs/config/src';
import { RedisService } from '@libs/common/src';
import { ContextService } from '../../taxonomy/services/context.service';
import { ListeningExercise } from '../schemas/listening-exercise.schema';
import { ListeningQuestionResponse } from '../schemas/listening-question-response.schema';
import { ListeningConversation } from '../schemas/listening-conversation.schema';
import { ListeningTalk } from '../schemas/listening-talk.schema';
import { DEFAULT_DICTATION_DIFFICULTY, ListeningDictation } from '../schemas/dictation.schema';
import { DictationSegment } from '../schemas/dictation-segment.schema';
import { PracticeItem } from '../schemas/practice-item.schema';
import { LISTENING_ADMIN_TYPES, ListeningAdminType, ListeningSegmentDto, SaveListeningAdminDto } from '../dto/listening-admin.dto';
import { Part3QuestionType, Part4QuestionType } from '../enums/listening.enums';

const exerciseTypes = { part1: 'PICTURE_DESCRIPTION', part2: 'QUESTION_RESPONSE', part3: 'SHORT_CONVERSATION', part4: 'SHORT_TALK', dictation: 'DICTATION' };
const defaults = { part1: { picture_type: 'SCENE' }, part2: { question_type: 'WH' }, part3: { conversation_type: 'GENERAL', speaker_1: 'MALE', speaker_2: 'FEMALE' }, part4: { talk_type: 'ANNOUNCEMENT', speaker_gender: 'MALE' }, dictation: {} };
type Row = Record<string, any>;

@Injectable()
export class ListeningAdminService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(ListeningExercise.name) private readonly part1: Model<any>,
    @InjectModel(ListeningQuestionResponse.name) private readonly part2: Model<any>,
    @InjectModel(ListeningConversation.name) private readonly part3: Model<any>,
    @InjectModel(ListeningTalk.name) private readonly part4: Model<any>,
    @InjectModel(ListeningDictation.name) private readonly dictation: Model<any>,
    @InjectModel(DictationSegment.name) private readonly segments: Model<any>,
    @InjectModel(PracticeItem.name) private readonly items: Model<any>,
    private readonly contexts: ContextService,
    private readonly discovery: DiscoveryClientService,
    private readonly redisService: RedisService,
  ) {}

  private model(type: string): Model<any> {
    if (!LISTENING_ADMIN_TYPES.includes(type as ListeningAdminType)) throw new BadRequestException('Dạng Listening không được hỗ trợ');
    return this[type as ListeningAdminType];
  }
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID không hợp lệ'); return new Types.ObjectId(id); }
  private scope(type: string) { return type === 'part1' ? { exercise_type: 'PICTURE_DESCRIPTION' } : {}; }

  async list(type: string, input: IpaAdminQueryDto) {
    const model = this.model(type);
    const fields: Record<string, IpaFilterKind> = { title: 'text', title_vi: 'text', transcript: 'text', context_id: 'enum', audio_url: 'media', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', duration_seconds: 'number', created_at: 'date', updated_at: 'date' };
    if (type !== 'dictation' && type !== 'part2') fields.image_url = 'media';
    if (type === 'part1') fields.picture_type = 'enum';
    if (type === 'part2') { fields.question_type = 'enum'; delete fields.duration_seconds; fields.audio_duration_seconds = 'number'; }
    if (type === 'part3') fields.conversation_type = 'enum';
    if (type === 'part4') fields.talk_type = 'enum';
    if (type === 'dictation') { fields.total_segments = 'number'; fields.total_words = 'number'; fields.total_blanks = 'number'; }
    const { query, filter, sort } = ipaListQuery(input, fields, ['title', 'title_vi', 'transcript', 'description']);
    for (const clause of filter.$and || []) if ('context_id' in clause) {
      const ids = (clause.context_id as { $in: string[] }).$in;
      ids.forEach(id => this.id(id));
      clause.context_id = { $in: [...new Set((await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)))).flat())] };
    }
    const where = { ...filter, ...this.scope(type), isDeleted: query.trash === 'true' ? true : { $ne: true } };
    if (type === 'dictation') {
      // Compute over persisted child rows before applying blank filters/sort/pagination.
      // Legacy rows need no migration; removed segments never contribute to the total.
      const pipeline: any[] = [
        { $match: { isDeleted: query.trash === 'true' ? true : { $ne: true } } },
        { $lookup: { from: this.segments.collection.name, let: { parentId: '$_id' }, pipeline: [
          { $match: { $expr: { $in: ['$dictation_id', ['$$parentId', { $toString: '$$parentId' }]] }, isDeleted: { $ne: true } } },
          { $group: { _id: null, total: { $sum: { $size: { $ifNull: ['$blanks', []] } } } } },
        ], as: '_blank_counts' } },
        { $addFields: { total_blanks: { $ifNull: [{ $arrayElemAt: ['$_blank_counts.total', 0] }, 0] } } },
        { $match: filter },
        { $facet: {
          items: [{ $sort: sort }, { $skip: (query.page - 1) * query.limit }, { $limit: query.limit }, { $project: { _blank_counts: 0 } }],
          count: [{ $count: 'total' }],
        } },
      ];
      const [result] = await model.collection.aggregate(pipeline).toArray();
      const total = result?.count[0]?.total || 0;
      return { items: (result?.items || []).map(row => ({ ...row, revision: row.revision || 0 })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
    }
    // Native collection reads deliberately include trash; the soft-delete plugin hides it in normal model queries.
    const [records, total] = await Promise.all([
      model.collection.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).toArray(),
      model.collection.countDocuments(where),
    ]);
    const items = records.map(row => ({ ...row, revision: row.revision || 0 }));
    return { items, pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }

  async detail(type: string, id: string, trash = false, session?: ClientSession) {
    const item = await this.model(type).collection.findOne({ _id: this.id(id), ...this.scope(type), isDeleted: trash ? true : { $ne: true } }, { session });
    if (!item) throw new NotFoundException('Không tìm thấy bài nghe');
    if (type === 'dictation') item.segments = await this.segments.collection.find({ dictation_id: { $in: [this.id(id), id] }, isDeleted: { $ne: true } }, { session }).sort({ segment_index: 1 }).toArray();
    return { ...item, revision: item.revision || 0 } as Row;
  }

  private async atomic<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession();
    let result: T;
    try {
      await session.withTransaction(async () => { result = await work(session); });
      return result!;
    } catch (error: any) {
      if (error?.code === 20 || /Transaction numbers are only allowed/.test(error?.message || '')) throw new ServiceUnavailableException('Lưu Listening cần MongoDB replica set/Atlas để lưu bài và câu hỏi nhất quán. Chưa có dữ liệu nào được ghi.');
      throw error;
    } finally { await session.endSession(); }
  }

  async save(type: string, id: string | null, input: SaveListeningAdminDto, creatorId?: string) {
    const model = this.model(type);
    const dto = validatedInput(SaveListeningAdminDto, input);
    // IsOptional permits null; defaults must never become null enums/collections.
    for (const key of Object.keys(dto)) if (dto[key] === null) throw new BadRequestException(`${key} không được null`);
    if (!dto.title.trim()) throw new BadRequestException('Tiêu đề không được trống');
    if (id && dto.expected_revision === undefined) throw new BadRequestException('Thiếu phiên bản bài nghe');
    let contextPath: string[] = [];
    if (dto.context_id) {
      this.id(dto.context_id);
      const context = await this.contexts.getContextById(dto.context_id);
      if (!context) throw new BadRequestException('Chủ đề không tồn tại');
      contextPath = context.path || [];
    }
    const sanitizeMedia = (val: string) => {
      const trimmed = (val || '').trim();
      if (!trimmed) return '';
      return ipaMediaKey(trimmed);
    };
    dto.audio_url = sanitizeMedia(dto.audio_url);
    dto.image_url = sanitizeMedia(dto.image_url);
    for (const field of ['media_id', 'audio_media_id', 'image_media_id']) if (dto[field]) this.id(dto[field]);
    dto.options = dto.options.map(option => ({ ...option, audio_url: sanitizeMedia(option.audio_url || ''), is_correct: option.key === dto.correct_answer }));
    dto.questions = dto.questions.map((question, index) => {
      if (question.question_index !== index) throw new BadRequestException('Thứ tự câu hỏi phải liên tục từ 0');
      if (!(type === 'part3' ? Object.values(Part3QuestionType) : Object.values(Part4QuestionType)).includes(question.question_type as never)) throw new BadRequestException('Loại câu hỏi không phù hợp với Part');
      return { ...question, options: question.options.map(option => ({ ...option, audio_url: sanitizeMedia(option.audio_url || ''), is_correct: option.key === question.correct_answer })) };
    });
    if (!dto.duration_seconds && dto.audio_duration_seconds) {
      dto.duration_seconds = dto.audio_duration_seconds;
    }
    if (!dto.transcript?.trim()) {
      if (dto.options?.length && dto.options.some(option => option.text?.trim())) {
        dto.transcript = dto.options.filter(option => option.text?.trim()).map(option => `(${option.key}) ${option.text.trim()}`).join('\n');
      } else if (dto.segments?.length && dto.segments.some(segment => segment.text?.trim())) {
        dto.transcript = dto.segments.map(segment => segment.text?.trim()).filter(Boolean).join('\n');
      }
    }
    const published = dto.status === 'PUBLISHED';
    if (published) {
      if (!dto.audio_url && !(type === 'part1' ? dto.media_id : type === 'dictation' ? dto.audio_media_id : '')) throw new BadRequestException('Cần audio trước khi xuất bản');
      if (!dto.context_id || dto.duration_seconds <= 0 || !dto.transcript.trim()) throw new BadRequestException('Cần chủ đề, thời lượng dương và transcript');
      if (type === 'part1' && !dto.image_url && !dto.image_media_id) throw new BadRequestException('Part 1 cần ảnh');
      if (type === 'part1' || type === 'part2') this.validateOptions(dto.options, dto.correct_answer, type === 'part2' ? 3 : 4);
      if (type === 'part3' || type === 'part4') {
        if (dto.questions.length !== 3) throw new BadRequestException('Part 3/4 cần đúng 3 câu hỏi');
        dto.questions.forEach(question => { if (!question.question_text.trim()) throw new BadRequestException('Nội dung câu hỏi không được trống'); this.validateOptions(question.options, question.correct_answer, 4); });
      }
      if (type === 'dictation' && (!dto.segments.length || !dto.segments.some(segment => segment.blanks.length))) throw new BadRequestException('Dictation cần đoạn nghe và chỗ trống');
    }
    const normalizedSegments = this.normalizeSegments(dto.segments, dto.duration_seconds, published, type === 'dictation');
    if (dto.settings.playback_speeds && (dto.settings.playback_speeds.some(speed => speed < 0.25 || speed > 2) || !dto.settings.playback_speeds.includes(dto.settings.default_playback_speed ?? 1))) throw new BadRequestException('Tốc độ phát không hợp lệ');
    await confirmContentMedia(this.discovery, { ...dto, segments: normalizedSegments }, id || undefined);
    return this.atomic(async session => {
      const previous = id ? await this.detail(type, id, false, session) : null;
      if (previous && previous.revision !== dto.expected_revision) throw new ConflictException('Bài nghe đã thay đổi. Hãy tải lại trước khi lưu.');
      if (previous) await this.protectHistory(type, previous, dto, session);
      const data: Row = {};
      // Keep schema-owned statistics and unsupported legacy metadata intact on updates.
      for (const [key, value] of Object.entries(dto)) if (model.schema.path(key) && !['segments', 'expected_revision'].includes(key)) data[key] = value;
      data.title = dto.title.trim(); data.domain = 'LISTENING'; data.exercise_type = exerciseTypes[type];
      data.context_path = contextPath;
      data.settings = { ...(type === 'dictation' ? {} : { allow_replay: type !== 'part2', replay_limit: 1, time_per_question: type === 'part2' ? 10 : 8, show_image_before: true, show_questions_before_audio: true }), ...(previous?.settings || {}), ...dto.settings };
      Object.entries(defaults[type]).forEach(([key, value]) => { data[key] = dto[key] || previous?.[key] || value; });
      data.revision = (previous?.revision ?? -1) + 1;
      data.updated_at = new Date();
      if (type === 'part2') data.audio_duration_seconds = dto.duration_seconds;
      if (type === 'part3') data.segments = normalizedSegments;
      if (type === 'dictation') {
        data.total_segments = normalizedSegments.length;
        data.total_words = normalizedSegments.reduce((sum, segment) => sum + segment.word_count, 0);
        data.difficulty_settings = dto.difficulty_settings || previous?.difficulty_settings || DEFAULT_DICTATION_DIFFICULTY;
        data.settings = { show_transcript_after: true, show_answers_immediately: true, enable_hints: true, max_hints_per_segment: 3, playback_speeds: [0.5, 0.75, 1, 1.25, 1.5], default_playback_speed: 1, ...data.settings };
      }
      const objectId = id ? this.id(id) : new Types.ObjectId();
      if (!id) {
        // Apply schema defaults, then write only our allowlisted/validated aggregate.
        const document = new model({ ...data, _id: objectId, creator_id: creatorId, isDeleted: false, created_at: new Date() });
        await document.save({ session, validateBeforeSave: false });
      } else {
        const updated = await model.collection.updateOne({ _id: objectId, isDeleted: { $ne: true }, ...revisionFilter(dto.expected_revision) }, { $set: data }, { session });
        if (updated.modifiedCount !== 1) throw new ConflictException('Bài nghe đã thay đổi');
      }
      if (type === 'dictation') await this.syncSegments(objectId, normalizedSegments, data.status, data.difficulty_settings, session);
      else await this.syncItems(type, objectId.toString(), { ...previous, ...data }, session);
      return this.detail(type, objectId.toString(), false, session);
    }).then(async res => {
      await this.redisService.delByPattern('practice:cache:dictation:*');
      return res;
    });
  }

  private validateOptions(options: Row[], answer: string, count: number) {
    const keys = 'ABCD'.slice(0, count).split('');
    if (options.length !== count || options.some((option, index) => option.key !== keys[index] || !option.text.trim()) || new Set(options.map(option => option.text.trim().toLowerCase())).size !== count || !keys.includes(answer)) throw new BadRequestException(`Cần ${count} đáp án khác nhau theo A–${keys.at(-1)} và chọn một đáp án đúng`);
  }

  private normalizeSegments(segments: ListeningSegmentDto[], duration: number, published: boolean, dictation: boolean): Row[] {
    let global = 0;
    let end = 0;
    return segments.map((segment, index) => {
      if (segment.segment_index !== undefined && segment.segment_index !== index) throw new BadRequestException('Thứ tự đoạn nghe phải liên tục từ 0');
      if (segment.end_time <= segment.start_time || segment.start_time < end || (duration > 0 && segment.end_time > duration) || (published && !segment.text.trim())) throw new BadRequestException('Thời gian/nội dung đoạn nghe không hợp lệ hoặc chồng nhau');
      end = segment.end_time;
      const words = [...segment.text.matchAll(/\S+/g)];
      let blankEnd = 0;
      const blanks = segment.blanks.map((blank, blankIndex) => {
        if (blank.end_char <= blank.start_char || blank.end_char > segment.text.length || blank.start_char < blankEnd || segment.text.slice(blank.start_char, blank.end_char) !== blank.correct_answer || !blank.correct_answer.trim()) throw new BadRequestException('Chỗ trống phải khớp đúng vị trí trong transcript và không chồng nhau');
        const first = words.findIndex(word => word.index === blank.start_char);
        const last = words.findIndex(word => word.index! + word[0].length === blank.end_char);
        if (first < 0 || last < first) throw new BadRequestException('Chỗ trống phải gồm từ hoàn chỉnh');
        blankEnd = blank.end_char;
        return { ...blank, alternative_answers: blank.alternative_answers.map(answer => answer.trim()).filter(Boolean), blank_index: blankIndex, global_index: global++, start_word: first, end_word: last };
      });
      return { ...(segment._id ? { _id: this.id(segment._id) } : {}), segment_index: index, start_time: segment.start_time, end_time: segment.end_time, duration_seconds: segment.end_time - segment.start_time, text: segment.text, text_vi: segment.text_vi || '', speaker: segment.speaker || 'MALE', word_count: words.length, total_blanks: blanks.length, blanks: dictation ? blanks : [], audio_segment_url: ipaMediaKey(segment.audio_segment_url || '') };
    });
  }

  private childScope(type: string, id: string) {
    const legacy = { part1: 'listening_exercise_id', part2: 'listening_question_response_id', part3: 'listening_conversation_id', part4: 'listening_talk_id' }[type];
    const nested = type === 'part3' ? 'conversation_id' : type === 'part4' ? 'talk_id' : '';
    return { domain: 'LISTENING', exercise_type: exerciseTypes[type], $or: [{ listening_exercise_id: id }, { [legacy]: id }, ...(nested ? [{ [`question_data.${nested}`]: id }] : [])] };
  }

  private async syncItems(type: string, id: string, data: Row, session: ClientSession) {
    const scope = this.childScope(type, id);
    const old = await this.items.collection.find(scope, { session }).toArray();
    const questions: Row[] = type === 'part1' || type === 'part2' ? [{ question_text: data.transcript, question_text_vi: data.transcript_vi, options: data.options, correct_answer: data.correct_answer, explanation: data.explanation, explanation_vi: data.explanation_vi, question_index: 0 }] : data.questions;
    const kept: Types.ObjectId[] = [];
    for (let index = 0; index < questions.length; index++) {
      const question = questions[index];
      const existing = old.find(item => item.question_number === index || item.question_data?.question_index === index || (questions.length === 1 && !item.isDeleted));
      const _id = existing?._id || new Types.ObjectId(); kept.push(_id);
      await this.items.collection.updateOne({ _id }, { $set: {
        domain: 'LISTENING', exercise_type: exerciseTypes[type], question_type: 'MULTIPLE_CHOICE', listening_exercise_id: id, question_number: index,
        question_text_en: question.question_text || '', question_text_vi: question.question_text_vi || '',
        question_data: { options: question.options, correct_answer: question.correct_answer, explanation: question.explanation || '', explanation_vi: question.explanation_vi || '', question_index: index, ...(type === 'part3' ? { conversation_id: id } : type === 'part4' ? { talk_id: id } : {}) },
        context_id: data.context_id, cefr_level: data.cefr_level, difficulty_level: data.difficulty_level, grammar_knowledge_id: question.grammar_knowledge_id || '', status: data.status, isDeleted: false, deletedAt: null, updated_at: new Date(),
      }, $setOnInsert: { created_at: new Date(), total_attempts: 0, correct_count: 0 } }, { upsert: true, session });
    }
    await this.items.collection.updateMany({ ...scope, _id: { $nin: kept } }, { $set: { isDeleted: true, status: 'ARCHIVED', deletedAt: new Date() } }, { session });
  }

  private async syncSegments(id: Types.ObjectId, segments: Row[], status: string, difficulty: Row, session: ClientSession) {
    const old = await this.segments.collection.find({ dictation_id: { $in: [id, String(id)] } }, { session }).toArray();
    // Move indexes temporarily inside the transaction to allow reorder with the unique compound index.
    await this.segments.collection.updateMany({ dictation_id: { $in: [id, String(id)] } }, { $inc: { segment_index: -1000000 } }, { session });
    const kept: Types.ObjectId[] = [];
    for (const segment of segments) {
      const existing = segment._id ? old.find(row => row._id.equals(segment._id)) : null;
      if (segment._id && !existing) throw new BadRequestException('Đoạn nghe không thuộc bài này');
      const _id = existing?._id || new Types.ObjectId(); kept.push(_id);
      const difficulty_preview: Row = {};
      for (const level of ['easy', 'medium', 'hard']) {
        const config = difficulty[level];
        const hidden = [...segment.blanks].filter(blank => config.blank_types.includes(blank.blank_type || 'WORD')).sort((a, b) => b.difficulty_weight - a.difficulty_weight).slice(0, Math.ceil(segment.blanks.filter(blank => config.blank_types.includes(blank.blank_type || 'WORD')).length * config.hide_ratio)).map(blank => blank.blank_index);
        let preview = segment.text;
        for (const blank of [...segment.blanks].reverse()) if (hidden.includes(blank.blank_index)) preview = preview.slice(0, blank.start_char) + `[${'_'.repeat(blank.correct_answer.length)}]` + preview.slice(blank.end_char);
        difficulty_preview[level] = { blanks_to_hide: hidden, show_first_letter: config.show_first_letter, show_length: config.show_length, preview_text: preview, preview_text_with_hints: preview };
      }
      const { _id: ignored, ...fields } = segment;
      await this.segments.collection.updateOne({ _id }, { $set: { ...fields, dictation_id: id, status, difficulty_preview, isDeleted: false, deletedAt: null, updated_at: new Date() }, $setOnInsert: { created_at: new Date() } }, { session, upsert: true });
    }
    await this.segments.collection.updateMany({ dictation_id: { $in: [id, String(id)] }, _id: { $nin: kept } }, { $set: { isDeleted: true, status: 'ARCHIVED', deletedAt: new Date() } }, { session });
  }

  private async protectHistory(type: string, previous: Row, dto: SaveListeningAdminDto, session: ClientSession) {
    const id = previous._id.toString();
    const collections = type === 'dictation' ? ['dictation_attempts'] : ['practice_attempts', 'listening_attempts', 'listening_part_attempts', 'practice_sessions'];
    const children = type === 'dictation' ? [] : await this.items.collection.find(this.childScope(type, id), { session }).project({ _id: 1 }).toArray();
    const childIds = children.map(row => row._id);
    let used = previous.total_attempts > 0;
    for (const name of collections) if (!used) used = Boolean(await this.connection.collection(name).findOne({ $or: [{ exercise_id: id }, { listening_exercise_id: id }, { dictation_id: id }, { dictation_id: previous._id }, { exercise_ids: id }, { 'answers.item_id': id }, { question_id: { $in: [...childIds, ...childIds.map(String)] } }, { question_ids: { $in: [...childIds, ...childIds.map(String)] } }] }, { session }));
    if (!used) return;
    if (type === 'dictation' && dto.difficulty_settings && JSON.stringify(dto.difficulty_settings) !== JSON.stringify(previous.difficulty_settings)) throw new ConflictException('Bài đã có lịch sử làm; giữ thiết lập chấm điểm Dictation.');
    const grading = (data: Row) => JSON.stringify({ transcript: data.transcript || '', options: (data.options || []).map(option => [option.key, option.text]), correct_answer: data.correct_answer || '', questions: (data.questions || []).map(question => [question.question_index, question.question_text, question.correct_answer, question.options.map(option => [option.key, option.text])]), segments: type === 'dictation' ? (data.segments || []).map(segment => [String(segment._id || ''), segment.text, segment.start_time, segment.end_time, segment.blanks.map(blank => [blank.start_char, blank.end_char, blank.correct_answer, blank.alternative_answers || []])]) : [] });
    if (grading(previous) !== grading(dto)) throw new ConflictException('Bài đã có lịch sử làm. Giữ nội dung/đáp án/đoạn nghe; tạo bài mới nếu cần thay đổi phần chấm điểm.');
  }

  async removeOrRestore(type: string, id: string, revision: number, restore: boolean) {
    const model = this.model(type);
    if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Thiếu phiên bản bài nghe');
    return this.atomic(async session => {
      const previous = await this.detail(type, id, restore, session);
      if (previous.revision !== revision) throw new ConflictException('Bài nghe đã thay đổi. Hãy tải lại.');
      const values = { isDeleted: !restore, deletedAt: restore ? null : new Date(), status: restore ? 'DRAFT' : 'ARCHIVED', updated_at: new Date() };
      await model.collection.updateOne({ _id: this.id(id), ...revisionFilter(revision) }, { $set: values, $inc: { revision: 1 } }, { session });
      if (type === 'dictation') {
        // Children retain deletion state; parent gates access. Removed segments must never be resurrected.
        await this.segments.collection.updateMany({ dictation_id: { $in: [this.id(id), id] }, isDeleted: { $ne: true } }, { $set: { status: restore ? 'DRAFT' : 'ARCHIVED' } }, { session });
      } else if (restore) await this.syncItems(type, id, { ...previous, status: 'DRAFT' }, session);
      else await this.items.collection.updateMany(this.childScope(type, id), { $set: values }, { session });
      return this.detail(type, id, !restore, session);
    }).then(async res => {
      await this.redisService.delByPattern('practice:cache:dictation:*');
      return res;
    });
  }
}
