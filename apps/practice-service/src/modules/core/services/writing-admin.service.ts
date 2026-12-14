// Service quản lý bài luyện viết dành cho admin.
import { normalizeWritingRubric } from '@libs/common/src/utils/writing-rubric.util';
import { writingProfile } from '@libs/common/src/utils/writing-grading.util';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { RedisService } from '@libs/common/src';
import { IpaAdminQueryDto, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { WritingExercise, WritingExerciseModel } from '../schemas/writing-exercise.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { SaveWritingAdminDto, WRITING_ADMIN_TYPES } from '../dto/writing-admin.dto';

type Row = Record<string, any>;
@Injectable()
export class WritingAdminService {
  constructor(@InjectModel(WritingExercise.name) private readonly model: WritingExerciseModel, private readonly contexts: ContextService, private readonly discovery: DiscoveryClientService, private readonly redisService: RedisService) {}
  private rubricForRead(row: Row) {
    try { const normalized = normalizeWritingRubric(row.rubric, row.exercise_type); return { rubric: normalized.rubric, rubric_policy: normalized.policy }; }
    catch { return { rubric: row.rubric || {}, rubric_error: 'Rubric chưa hợp lệ; hãy rà soát trước khi xuất bản hoặc chấm bài mới.' }; }
  }
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID không hợp lệ'); return new Types.ObjectId(id); }
  async list(input: IpaAdminQueryDto) {
    const { query, filter, sort } = ipaListQuery(input, { title: 'text', title_vi: 'text', exercise_type: 'enum', grading_standard: 'enum', context_id: 'enum', prompt_image_id: 'media', grammar_knowledge_id: 'enum', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', min_words: 'number', max_words: 'number', created_at: 'date', updated_at: 'date' }, ['title', 'title_vi', 'prompt_text', 'prompt_text_vi', 'source_text', 'reference_answer']);
    for (const clause of filter.$and || []) if ('grading_standard' in clause) { const values = (clause.grading_standard as { $in: (string | null)[] }).$in; if (values.includes('PRACTICAL')) values.push(null); }
    for (const clause of filter.$and || []) if ('context_id' in clause) {
      const ids = (clause.context_id as { $in: string[] }).$in; ids.forEach(id => this.id(id));
      clause.context_id = { $in: [...new Set((await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)))).flat())] };
    }
    const where = { ...filter, isDeleted: query.trash === 'true', exercise_type: { $in: WRITING_ADMIN_TYPES } };
    const [items, total] = await Promise.all([this.model.collection.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).toArray(), this.model.collection.countDocuments(where)]);
    return { items: items.map(row => ({ ...row, ...this.rubricForRead(row), revision: row.revision || 0 })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }
  async detail(id: string, trash = false): Promise<Row> {
    const row = await this.model.collection.findOne({ _id: this.id(id), isDeleted: trash, exercise_type: { $in: WRITING_ADMIN_TYPES } });
    if (!row) throw new NotFoundException('Không tìm thấy bài Writing');
    return { ...row, ...this.rubricForRead(row), revision: row.revision || 0 };
  }
  private async media(reference: string, kind: 'AUDIO' | 'IMAGE') {
    this.id(reference);
    const file = await this.discovery.callService<Row>('media', `/media/files/${reference}`, { timeout: 10000 });
    if (!file) throw new ServiceUnavailableException('Không kiểm tra được media. Hãy thử lại trước khi xuất bản.');
    if (file.isDeleted || file.is_active === false || file.is_marked_for_deletion || file.content_type !== kind || !file.mime_type?.startsWith(kind === 'AUDIO' ? 'audio/' : 'image/') || !file.storage_key) throw new BadRequestException(`Media ${kind === 'AUDIO' ? 'audio' : 'ảnh'} không hợp lệ`);
    ipaMediaKey(file.storage_key);
    return file;
  }
  async grammarOptions() { return (await this.contexts.getAllGrammarKnowledge()).map(row => ({ _id: String(row._id), code: row.code, name_en: row.name_en, name_vi: row.name_vi })); }
  async save(id: string | null, input: SaveWritingAdminDto, creatorId?: string) {
    const dto = validatedInput(SaveWritingAdminDto, input);
    if (!dto.title.trim()) throw new BadRequestException('Tiêu đề không được trống');
    const previous = id ? await this.detail(id) : null;
    const profile = writingProfile(dto);
    if (dto.grading_standard === 'TOEIC' && Object.values(dto.rubric).some(Boolean)) throw new BadRequestException('Rubric TOEIC dùng mức điểm cố định, không dùng trọng số tùy chỉnh');
    if (dto.task_requirements.some(value => !value.trim())) throw new BadRequestException('Yêu cầu bài viết không được trống');
    if (previous && !Number.isInteger(dto.expected_revision)) throw new BadRequestException('Thiếu phiên bản bài Writing');
    if (previous && previous.revision !== dto.expected_revision) throw new ConflictException('Bài Writing đã đổi. Hãy tải lại.');
    if (previous && previous.exercise_type !== dto.exercise_type) throw new BadRequestException('Không đổi dạng bài đã lưu; hãy tạo bài mới');
    if (dto.context_id) { this.id(dto.context_id); if (!await this.contexts.getContextById(dto.context_id)) throw new BadRequestException('Chủ đề không tồn tại'); }
    if (dto.grammar_knowledge_id) { this.id(dto.grammar_knowledge_id); if (!(await this.grammarOptions()).some(row => row._id === dto.grammar_knowledge_id)) throw new BadRequestException('Kiến thức ngữ pháp không tồn tại hoặc không hoạt động'); }
    if (dto.max_words > 0 && dto.min_words > dto.max_words) throw new BadRequestException('Số từ tối thiểu không được lớn hơn tối đa');
    const sum = Object.values(dto.rubric).reduce((total, value) => total + value, 0);
    if (sum !== 0 && Math.abs(sum - 100) > 0.0001) throw new BadRequestException('Tổng trọng số rubric phải bằng 100 hoặc toàn bộ bằng 0');
    if (dto.prompt_image_id) await this.media(dto.prompt_image_id, 'IMAGE');
    if (dto.status === 'PUBLISHED') {
      if (dto.exercise_type === 'DESCRIBE_PICTURE' && !dto.image_description.trim()) throw new BadRequestException('Cần mô tả dữ kiện ảnh đã kiểm tra để chấm nội dung chính xác');
      if (profile.standard === 'TOEIC' && dto.exercise_type === 'DESCRIBE_PICTURE' && dto.keywords.length !== 2) throw new BadRequestException('Bài TOEIC theo ảnh cần đúng hai từ/cụm từ bắt buộc');
      if (profile.standard === 'TOEIC' && dto.exercise_type === 'WRITE_EMAIL' && !dto.task_requirements.length) throw new BadRequestException('Bài TOEIC email cần yêu cầu phản hồi cụ thể');
      if (!dto.context_id) throw new BadRequestException('Chọn chủ đề trước khi xuất bản');
      if (!dto.prompt_text.trim()) throw new BadRequestException('Cần đề bài tiếng Anh trước khi xuất bản');
      if (dto.exercise_type === 'DESCRIBE_PICTURE' && !dto.prompt_image_id) throw new BadRequestException('Bài mô tả tranh cần ảnh');
      if (dto.exercise_type === 'WRITE_EMAIL' && !dto.source_text.trim()) throw new BadRequestException('Bài email cần email nguồn');
      if (dto.exercise_type === 'SENTENCE_COMPLETION' && !dto.reference_answer.trim()) throw new BadRequestException('Bài hoàn thành câu cần đáp án mẫu');
    }
    if (previous) {
      const used = previous.total_attempts > 0 || await this.model.db.collection('writing_submissions').findOne({ exercise_id: { $in: [this.id(id), id] } });
      const fingerprint = (row: Row) => JSON.stringify([
        row.grading_standard || 'PRACTICAL', row.task_requirements || [], row.image_description || '',
        row.cefr_level || 'B1', row.prompt_text || row.title || 'Writing Task',
        ...['exercise_type', 'prompt_text_vi', 'prompt_image_id', 'source_text', 'source_text_vi', 'instruction_en', 'instruction_vi', 'word_pool_instruction', 'reference_answer', 'grammar_knowledge_id'].map(field => row[field] || ''),
        ...['word_pool', 'alternative_answers', 'keywords', 'target_grammar_structures'].map(field => row[field] || []),
        row.min_words ?? 0, row.max_words ?? 0,
        ...['task_achievement', 'vocabulary', 'grammar', 'coherence_cohesion', 'naturalness', 'register'].map(field => row.rubric?.[field] ?? 0),
      ]);
      if (used && fingerprint(previous) !== fingerprint(dto)) throw new ConflictException('Bài đã có lịch sử làm. Giữ nội dung/chấm điểm; tạo bài mới nếu cần thay đổi.');
    }
    const { expected_revision, ...data } = dto;
    data.title = data.title.trim();
    await confirmContentMedia(this.discovery, data, id || undefined);
    const stored = { ...data, rubric: sum === 0 ? {} : data.rubric };
    if (!id) {
      const created = await this.model.create({ ...stored, creator_id: creatorId, domain: 'WRITING', revision: 0 });
      await this.redisService.delByPattern('practice:cache:writing:*');
      return created;
    }
    const row = await this.model.findOneAndUpdate({ _id: this.id(id), isDeleted: false, ...revisionFilter(expected_revision) }, { $set: stored, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean().exec();
    if (!row) throw new ConflictException('Bài Writing đã đổi hoặc bị xóa. Hãy tải lại.');
    await this.redisService.delByPattern('practice:cache:writing:*');
    return row;
  }
  async removeOrRestore(id: string, revision: number, restore: boolean) {
    await this.detail(id, restore);
    if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Thiếu phiên bản bài Writing');
    const result = await this.model.collection.updateOne({ _id: this.id(id), isDeleted: restore, ...revisionFilter(revision) }, { $set: { isDeleted: !restore, deletedAt: restore ? null : new Date(), status: restore ? 'DRAFT' : 'ARCHIVED', updated_at: new Date() }, $inc: { revision: 1 } });
    if (!result.modifiedCount) throw new ConflictException('Bài Writing đã đổi. Hãy tải lại.');
    await this.redisService.delByPattern('practice:cache:writing:*');
    return this.detail(id, !restore);
  }
}
