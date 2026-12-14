import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { IpaAdminQueryDto, IPA_PRACTICE_TYPES, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { PronunciationExercise, PronunciationExerciseModel } from '../schemas/pronunciation-exercise.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { SaveIpaExerciseDto } from '../dto/ipa-admin.dto';

@Injectable()
export class IpaAdminService {
  constructor(@InjectModel(PronunciationExercise.name) private readonly model: PronunciationExerciseModel, private readonly contexts: ContextService, private readonly discovery: DiscoveryClientService) {}

  async list(dto: IpaAdminQueryDto) {
    const fields = { title: 'text', title_vi: 'text', exercise_type: 'enum', target_phonemes: 'text', target_words: 'text', target_ipa: 'text', context_id: 'enum', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', audio_id: 'media', created_at: 'date', updated_at: 'date' } as const;
    const { query, filter, sort } = ipaListQuery(dto, fields, ['title', 'title_vi', 'target_words', 'target_phonemes', 'prompt_text']);
    // List and count use exactly the same descendant scope.
    for (const clause of filter.$and || []) {
      if ('context_id' in clause) {
        const ids = (clause.context_id as { $in: string[] }).$in;
        ids.forEach(id => this.checkId(id));
        const descendants = await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)));
        clause.context_id = { $in: [...new Set(descendants.flat())] };
      }
    }
    const where = { ...filter, exercise_type: { $in: IPA_PRACTICE_TYPES }, isDeleted: query.trash === 'true' };
    const [items, total] = await Promise.all([
      this.model.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).lean().exec(),
      this.model.countDocuments(where).exec(),
    ]);
    return { items: items.map(item => ({ ...item, revision: item.revision || 0 })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }

  async detail(id: string, trash = false) {
    this.checkId(id);
    const item = await this.model.findOne({ _id: id, isDeleted: trash, exercise_type: { $in: IPA_PRACTICE_TYPES } }).lean().exec();
    if (!item) throw new NotFoundException('Không tìm thấy bài tập IPA');
    return { ...item, revision: item.revision || 0 };
  }

  async save(id: string | null, input: SaveIpaExerciseDto, creatorId?: string) {
    const dto = validatedInput(SaveIpaExerciseDto, input);
    if (id) this.checkId(id);
    if (!dto.title.trim()) throw new BadRequestException('Tiêu đề không được trống');
    const { expected_revision, ...data } = dto;
    data.title = data.title.trim();
    data.audio_id = ipaMediaKey(data.audio_id || '');
    data.target_words = (data.target_words || []).map(s => s.trim()).filter(Boolean);
    data.target_phonemes = (data.target_phonemes || []).map(s => s.trim()).filter(Boolean);
    data.options = (data.options || []).map(s => s.trim()).filter(Boolean);
    data.correct_answer = (data.correct_answer || '').trim();
    if (data.context_id) {
      this.checkId(data.context_id);
      if (!await this.contexts.getContextById(data.context_id)) throw new BadRequestException('Chủ đề không tồn tại');
    }
    if (data.exercise_type === 'MINIMAL_PAIR_LISTEN' && data.minimal_pair) {
      data.minimal_pair = { word_a: data.minimal_pair.word_a?.trim() || '', word_b: data.minimal_pair.word_b?.trim() || '', ipa_a: data.minimal_pair.ipa_a?.trim() || '', ipa_b: data.minimal_pair.ipa_b?.trim() || '', phoneme_contrast: data.minimal_pair.phoneme_contrast?.trim() || '', audio_a: ipaMediaKey(data.minimal_pair.audio_a || ''), audio_b: ipaMediaKey(data.minimal_pair.audio_b || '') };
    } else data.minimal_pair = null;
    if (data.status === 'PUBLISHED') {
      const choices = data.minimal_pair ? [data.minimal_pair.word_a, data.minimal_pair.word_b] : data.options;
      const normalized = choices.map(s => s.trim().toLowerCase());
      if (choices.length < 2 || normalized.some(s => !s) || new Set(normalized).size !== choices.length || !normalized.includes(data.correct_answer.toLowerCase())) throw new BadRequestException('Cần ít nhất 2 lựa chọn khác nhau và đáp án nằm trong lựa chọn');
      if (!data.target_words.length || !data.target_phonemes.length) throw new BadRequestException('Cần từ và âm mục tiêu');
      if (data.exercise_type === 'MINIMAL_PAIR_LISTEN' && (!data.minimal_pair?.ipa_a.trim() || !data.minimal_pair?.ipa_b.trim())) throw new BadRequestException('Cần cặp từ và phiên âm đầy đủ');
      if (data.exercise_type !== 'MINIMAL_PAIR_LISTEN' && !data.target_ipa?.trim()) throw new BadRequestException('Cần phiên âm mục tiêu');
      // The learner accepts either correct_answer or target_ipa. Do not publish two valid choices.
      if (data.target_ipa && normalized.includes(data.target_ipa.trim().toLowerCase()) && data.target_ipa.trim().toLowerCase() !== data.correct_answer.toLowerCase()) throw new BadRequestException('Phiên âm mục tiêu và đáp án không nhất quán');
    }
    await confirmContentMedia(this.discovery, data, id || undefined);
    if (!id) return this.model.create({ ...data, domain: 'PRONUNCIATION', creator_id: creatorId, revision: 0 });
    if (expected_revision === undefined) throw new BadRequestException('Thiếu phiên bản bài tập');
    const item = await this.model.findOneAndUpdate({ _id: id, isDeleted: false, exercise_type: { $in: IPA_PRACTICE_TYPES }, ...revisionFilter(expected_revision) }, { $set: data, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean().exec();
    if (!item) { await this.detail(id); throw new ConflictException('Bài tập đã thay đổi. Hãy tải lại trước khi lưu.'); }
    return item;
  }

  async removeOrRestore(id: string, revision: number, restore: boolean) {
    this.checkId(id);
    const item = await this.model.findOneAndUpdate({ _id: id, isDeleted: restore, exercise_type: { $in: IPA_PRACTICE_TYPES }, ...revisionFilter(revision) }, { $set: { isDeleted: !restore, deletedAt: restore ? null : new Date(), ...(restore ? { status: 'DRAFT' } : {}) }, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean().exec();
    if (!item) { await this.detail(id, restore); throw new ConflictException('Bài tập đã thay đổi. Hãy tải lại.'); }
    return item;
  }

  private checkId(id: string) { if (!Types.ObjectId.isValid(id)) throw new BadRequestException('ID không hợp lệ'); }
}
