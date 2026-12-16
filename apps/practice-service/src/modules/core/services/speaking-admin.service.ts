import { SpeakingTargetQueryDto } from '../dto/speaking-target-query.dto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { RedisService } from '@libs/common/src';
import { IpaAdminQueryDto, ipaListQuery, ipaMediaKey, revisionFilter, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SPEAKING_TTS_VOICES, speakingTtsHash, speakingTtsKey, speakingTtsText } from '@libs/common/src/utils/speaking-tts.util';
import { SpeakingTtsDto } from '@libs/common/src/dto/speaking-tts.dto';
import { SpeakingExercise, SpeakingExerciseModel } from '../schemas/speaking-exercise.schema';
import { ContextService } from '../../taxonomy/services/context.service';
import { SaveSpeakingAdminDto, SPEAKING_ADMIN_TYPES } from '../dto/speaking-admin.dto';

type Row = Record<string, any>;
/** Request-scoped only; never reuse across users or subsequent requests. */
export type SpeakingTargetLookupContext = {
  defaultPhonetics?: Promise<Row[]>;
  knownPhonetics?: Map<string, Promise<unknown>>;
};
@Injectable()
export class SpeakingAdminService {
  constructor(@InjectModel(SpeakingExercise.name) private readonly model: SpeakingExerciseModel, private readonly contexts: ContextService, private readonly discovery: DiscoveryClientService, private readonly redisService: RedisService) {}
  private id(id: string) { if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('ID không hợp lệ'); return new Types.ObjectId(id); }
  private targetCollection(kind: string) {
    if (!['lexical', 'phonetics', 'grammar'].includes(kind)) throw new BadRequestException('Loại mục tiêu không hợp lệ');
    return kind === 'lexical' ? null : this.model.db.collection(kind === 'grammar' ? 'grammar_knowledge' : 'phonetics_knowledge');
  }
  private async lexicalTarget(id: string) {
    this.id(id);
    const row = await this.discovery.callService<Row>('vocabulary', `/vocabulary/lexical-items/${id}`, { timeout: 10000 });
    if (!row || row.isDeleted || row.is_active === false || row.a === false || !row.word) return null;
    return row;
  }
  async targetOptions(kind: string, input: SpeakingTargetQueryDto, context?: SpeakingTargetLookupContext) {
    const collection = this.targetCollection(kind), dto = validatedInput(SpeakingTargetQueryDto, input);
    const ids = [...new Set((dto.ids || '').split(',').filter(Boolean))];
    if (ids.length > 100) throw new BadRequestException('Tối đa 100 mục tiêu');
    ids.forEach(id => { if (/^[a-f\d]{24}$/i.test(id)) this.id(id); });
    const search = dto.search?.trim() || '';
    if (!collection) {
      const found = search.length >= 2 ? await this.discovery.callService<Row>('vocabulary', `/vocabulary/lookup?q=${encodeURIComponent(search)}&limit=30`, { timeout: 10000 }) : { results: [] };
      if (!found || !Array.isArray(found.results)) throw new ServiceUnavailableException('Chưa tải được mục tiêu từ vựng');
      const selected = await Promise.all(ids.map(async id => { const row = await this.lexicalTarget(id); return row ? { value: id, label_en: row.word, label_vi: row.word, unavailable: false } : { value: id, unavailable: true }; }));
      return { items: [...new Map([...found.results.map(row => ({ value: row.id, label_en: row.word, label_vi: row.word, unavailable: false })), ...selected].map(row => [row.value, row])).values()] };
    }
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const active = { isDeleted: { $ne: true }, status: 'ACTIVE' };
    const readMatches = () => collection.find({ ...active, ...(search ? { $or: ['code', 'name_en', 'name_vi'].map(field => ({ [field]: { $regex: escaped, $options: 'i' } })) } : {}) }, { projection: { name_en: 1, name_vi: 1, code: 1, ipa_symbol: 1 } }).sort({ name_en: 1, _id: 1 }).limit(30).toArray();
    // This context is created by the list request and is never shared between requests.
    const matches = context && kind === 'phonetics' && !search
      ? await (context.defaultPhonetics ??= readMatches())
      : await readMatches();
    const validHexIds = ids.filter(id => /^[a-f\d]{24}$/i.test(id)).map(id => this.id(id));
    const selected = ids.length ? await collection.find({ ...active, $or: [{ _id: { $in: validHexIds } }, { ipa_symbol: { $in: ids } }, { code: { $in: ids } }] }, { projection: { name_en: 1, name_vi: 1, code: 1, ipa_symbol: 1 } }).toArray() : [];
    for (const id of ids.filter(value => !/^[a-f\d]{24}$/i.test(value))) {
      if (selected.some(row => row.code === id || row.ipa_symbol === id)) continue;
      const field = kind === 'grammar' ? 'target_grammar_knowledge_ids' : 'target_phonetics_knowledge_ids';
      let exists: unknown;
      if (context && kind === 'phonetics') {
        context.knownPhonetics ??= new Map();
        if (!context.knownPhonetics.has(id)) context.knownPhonetics.set(id, this.model.exists({ [field]: id }).exec());
        exists = await context.knownPhonetics.get(id);
      } else {
        exists = await this.model.exists({ [field]: id });
      }
      if (!exists) throw new BadRequestException('Mục tiêu không hợp lệ');
    }
    const options = new Map<string, any>();
    for (const row of [...matches, ...selected]) {
      const opt = { value: String(row._id), label_en: row.name_en || row.code || row.ipa_symbol, label_vi: row.name_vi || row.name_en || row.code || row.ipa_symbol, unavailable: false };
      options.set(String(row._id), opt);
      if (row.code) options.set(row.code, { ...opt, value: row.code });
      if (row.ipa_symbol) options.set(row.ipa_symbol, { ...opt, value: row.ipa_symbol });
    }
    return { items: [...options.values(), ...ids.filter(id => !options.has(id)).map(value => ({ value, unavailable: true }))] };
  }
  private async validateTargets(dto: SaveSpeakingAdminDto, previous: Row | null) {
    for (const [kind, field] of [['lexical', 'target_lexical_item_ids'], ['phonetics', 'target_phonetics_knowledge_ids'], ['grammar', 'target_grammar_knowledge_ids']]) {
      const values = dto[field] as string[];
      if (!Array.isArray(values)) throw new BadRequestException('Mục tiêu phải là danh sách');
      values.forEach(id => { if (/^[a-f\d]{24}$/i.test(id)) this.id(id); });
      if (new Set(values).size !== values.length) throw new BadRequestException('Mục tiêu bị trùng');
      const added = values.filter(id => !previous?.[field]?.includes(id));
      if (!added.length) continue;
      const options = await this.targetOptions(kind, { ids: added.join(',') });
      if (added.some(id => !options.items.some(row => row.value === id && !row.unavailable))) throw new BadRequestException('Mục tiêu mới không tồn tại hoặc đã ngừng sử dụng');
    }
  }
  async list(input: IpaAdminQueryDto) {
    const { query, filter, sort } = ipaListQuery(input, { title: 'text', title_vi: 'text', exercise_type: 'enum', context_id: 'enum', prompt_media_id: 'media', reference_media_id: 'media', cefr_level: 'enum', difficulty_level: 'enum', status: 'enum', preparation_time_seconds: 'number', response_time_seconds: 'number', estimated_minutes: 'number', created_at: 'date', updated_at: 'date' }, ['title', 'title_vi', 'prompt_text_en', 'prompt_text_vi', 'source_text', 'dialogue_scenario.setting']);
    for (const clause of filter.$and || []) if ('context_id' in clause) {
      const ids = (clause.context_id as { $in: string[] }).$in; ids.forEach(id => this.id(id));
      clause.context_id = { $in: [...new Set((await Promise.all(ids.map(id => this.contexts.getContextDescendantIds(id)))).flat())] };
    }
    const where = { ...filter, isDeleted: query.trash === 'true', exercise_type: { $in: SPEAKING_ADMIN_TYPES } };
    const [items, total] = await Promise.all([this.model.collection.find(where).sort(sort).skip((query.page - 1) * query.limit).limit(query.limit).toArray(), this.model.collection.countDocuments(where)]);
    return { items: items.map(row => ({ ...row, revision: row.revision || 0 })), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  }
  async detail(id: string, trash = false): Promise<Row> {
    const row = await this.model.collection.findOne({ _id: this.id(id), isDeleted: trash, exercise_type: { $in: SPEAKING_ADMIN_TYPES } });
    if (!row) throw new NotFoundException('Không tìm thấy bài Speaking');
    return { ...row, revision: row.revision || 0 };
  }
  async tts(input: SpeakingTtsDto) {
    const dto = validatedInput(SpeakingTtsDto, input);
    if (!speakingTtsText(dto.text)) throw new BadRequestException('Lời thoại AI không được trống');
    const result = await this.discovery.callService<Row>('media', '/media/practice/speaking/dialogue-tts', { method: 'POST', body: dto, timeout: 65000 });
    if (!result || !result.media_id || result.storage_key !== speakingTtsKey(dto.text, dto.voice) || result.tts_text_hash !== speakingTtsHash(dto.text, dto.voice)) throw new ServiceUnavailableException('Chưa tạo/lưu được audio TTS; hãy thử lại');
    this.id(result.media_id);
    return { media_id: result.media_id, storage_key: ipaMediaKey(result.storage_key), tts_text_hash: result.tts_text_hash, voice: dto.voice, duration_seconds: result.duration_seconds, cached: Boolean(result.cached) };
  }
  private async media(reference: string, kind: 'AUDIO' | 'IMAGE', tts?: { text: string; voice: string }) {
    this.id(reference);
    const file = await this.discovery.callService<Row>('media', `/media/files/${reference}`, { timeout: 10000 });
    if (!file) throw new ServiceUnavailableException('Không kiểm tra được media. Hãy thử lại trước khi xuất bản.');
    if (file.isDeleted || file.is_active === false || file.is_marked_for_deletion || file.content_type !== kind || !file.mime_type?.startsWith(kind === 'AUDIO' ? 'audio/' : 'image/') || !file.storage_key) throw new BadRequestException(`Media ${kind === 'AUDIO' ? 'audio' : 'ảnh'} không hợp lệ`);
    ipaMediaKey(file.storage_key);
    if (kind === 'IMAGE' && (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mime_type) || file.file_size_bytes > 5 * 1024 * 1024)) throw new BadRequestException('Ảnh Speaking cần là PNG/JPEG/WebP, tối đa 5MB để chấm bài');
    if (tts && (file.source !== 'SPEAKING_DIALOGUE_TTS' || file.status !== 'CONFIRMED' || file.media_owner_type !== 'SYSTEM' || file.tts_text_hash !== speakingTtsHash(tts.text, tts.voice) || file.tts_voice !== tts.voice || file.storage_key !== speakingTtsKey(tts.text, tts.voice))) throw new BadRequestException('Audio AI không khớp lời thoại/giọng hiện tại. Hãy tạo lại TTS.');
    return file;
  }
  async save(id: string | null, input: SaveSpeakingAdminDto, creatorId?: string) {
    const dto = validatedInput(SaveSpeakingAdminDto, input);
    if (!dto.title.trim()) throw new BadRequestException('Tiêu đề không được trống');
    const previous = id ? await this.detail(id) : null;
    if (previous && (!Number.isInteger(dto.expected_revision) || dto.expected_revision < 0)) throw new BadRequestException('Thiếu phiên bản bài Speaking');
    if (previous && dto.expected_revision !== previous.revision) throw new ConflictException('Bài Speaking đã đổi. Hãy tải lại.');
    if (previous && previous.exercise_type !== dto.exercise_type) throw new BadRequestException('Không đổi dạng bài của bản đã lưu; hãy tạo bài mới');
    await this.validateTargets(dto, previous);
    let contextPath: string[] = [];
    if (dto.context_id) { this.id(dto.context_id); const context = await this.contexts.getContextById(dto.context_id); if (!context) throw new BadRequestException('Chủ đề không tồn tại'); contextPath = context.path || []; }
    // Existing learner contracts name these *_id and resolve real media IDs.
    for (const field of ['prompt_media_id', 'reference_media_id']) if (dto[field]) this.id(dto[field]);
    const published = dto.status === 'PUBLISHED';
    const rubricSum = Object.values(dto.rubric).reduce((sum, value) => sum + value, 0);
    if (rubricSum !== 0 && Math.abs(rubricSum - 100) > 0.0001) throw new BadRequestException('Tổng trọng số rubric phải bằng 100 (hoặc để trống toàn bộ)');
    if (['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(dto.exercise_type) && rubricSum > 0 && dto.rubric.pronunciation + dto.rubric.fluency + dto.rubric.coherence + dto.rubric.content === 0) throw new BadRequestException('Rubric luyện theo văn bản cần trọng số phát âm, lưu loát, mạch lạc hoặc hoàn thành văn bản');
    if (dto.exercise_type !== 'SHORT_DIALOGUE') dto.dialogue_scenario = null;
    if (dto.dialogue_scenario) {
      const seen = new Set<string>();
      for (const [index, turn] of dto.dialogue_scenario.turns.entries()) {
        if (turn.turn_number !== index + 1) throw new BadRequestException('Thứ tự lượt thoại phải liên tục từ 1');
        if (turn.turn_id) { this.id(turn.turn_id); if (seen.has(turn.turn_id) || (previous && !previous.dialogue_scenario?.turns.some(row => row.turn_id === turn.turn_id))) throw new BadRequestException('ID lượt thoại không thuộc bài này hoặc bị trùng'); seen.add(turn.turn_id); }
        else turn.turn_id = new Types.ObjectId().toString();
        if (turn.speaker === 'USER') { turn.prompt_audio_id = ''; turn.tts_text_hash = ''; }
        else if (turn.prompt_audio_id) {
          this.id(turn.prompt_audio_id);
          // Verify provenance even in drafts; the client cannot claim that arbitrary audio matches the text.
          const file = await this.media(turn.prompt_audio_id, 'AUDIO', { text: turn.text_en, voice: turn.tts_voice });
          turn.tts_text_hash = file.tts_text_hash;
        } else turn.tts_text_hash = '';
      }
    }
    if (published) {
      if (!dto.context_id) throw new BadRequestException('Chọn chủ đề trước khi xuất bản');
      if (['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(dto.exercise_type) && !dto.source_text.trim()) throw new BadRequestException('Bài luyện theo văn bản cần văn bản nguồn');
      if (['REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(dto.exercise_type) && !dto.reference_media_id) throw new BadRequestException('Bài nghe nhắc lại và nói đuổi cần audio mẫu trước khi xuất bản');
      if (dto.exercise_type !== 'READ_ALOUD' && !dto.prompt_text_en.trim()) throw new BadRequestException('Cần đề bài tiếng Anh');
      if (dto.exercise_type === 'DESCRIBE_PICTURE' && !dto.prompt_media_id) throw new BadRequestException('Bài mô tả tranh cần ảnh');
      if (dto.prompt_media_id) await this.media(dto.prompt_media_id, 'IMAGE');
      if (dto.reference_media_id) await this.media(dto.reference_media_id, 'AUDIO');
      if (dto.exercise_type === 'SHORT_DIALOGUE') {
        const scenario = dto.dialogue_scenario;
        if (!scenario?.setting.trim() || !scenario.user_role.trim() || !scenario.ai_role.trim() || scenario.turns.length < 2 || !scenario.turns.some(turn => turn.speaker === 'USER') || !scenario.turns.some(turn => turn.speaker === 'AI')) throw new BadRequestException('Hội thoại cần bối cảnh, hai vai và lượt AI/USER');
        for (const turn of scenario.turns) {
          if (!turn.text_en.trim() || !turn.speaker_name.trim()) throw new BadRequestException('Mỗi lượt cần tên người nói và lời thoại/câu mẫu');
          if (turn.speaker === 'AI' && !turn.prompt_audio_id) throw new BadRequestException(`Lượt AI ${turn.turn_number} chưa có audio TTS`);
          if (turn.speaker === 'USER' && !(turn.user_guidance?.turn_goal_vi || turn.user_guidance?.goal_vi)?.trim()) throw new BadRequestException('Lượt USER cần mục tiêu phản hồi');
        }
        if (scenario.turns[0].speaker !== 'AI' || scenario.turns.some((turn, index) => index > 0 && turn.speaker === scenario.turns[index - 1].speaker)) throw new BadRequestException('Hội thoại bắt đầu bằng AI và xen kẽ lượt AI/USER');
      }
    }
    if (previous) {
      const used = previous.total_attempts > 0 || await this.model.db.collection('speaking_attempts').findOne({ exercise_id: { $in: [this.id(id), id] } });
      const fingerprint = (row: Row) => JSON.stringify([
        ['target_lexical_item_ids', 'target_phonetics_knowledge_ids', 'target_grammar_knowledge_ids'].map(field => [...(row[field] || [])].sort()),
        row.exercise_type, row.prompt_text_en || '', row.source_text || '', row.prompt_media_id || '', row.expected_keywords || [], row.expected_structure || [], row.preparation_time_seconds ?? 30, row.response_time_seconds ?? 45,
        ['easy', 'medium', 'hard'].map(level => { const tier = row.tiered_time_limits?.[level]; return tier ? [tier.preparation_time_seconds ?? 0, tier.response_time_seconds ?? 45, tier.show_hints ?? true, tier.max_record_attempts ?? 3] : null; }),
        row.dialogue_scenario ? [row.dialogue_scenario.setting || '', row.dialogue_scenario.setting_vi || '', row.dialogue_scenario.ai_role || '', row.dialogue_scenario.user_role || '', row.dialogue_scenario.overall_goals_vi || [], row.dialogue_scenario.turns.map((turn: Row) => [turn.turn_number, turn.speaker, turn.speaker_name || '', turn.text_en || '', turn.text_vi || '', turn.prompt_audio_id || '', turn.tts_voice || SPEAKING_TTS_VOICES[0], turn.user_guidance ? [turn.user_guidance.goal_vi || '', turn.user_guidance.turn_goal_vi || '', turn.user_guidance.suggested_phrases || [], turn.user_guidance.expected_keywords || []] : null])] : null,
        ['pronunciation', 'fluency', 'vocabulary', 'grammar', 'coherence', 'content'].map(field => row.rubric?.[field] ?? 0), row.max_score ?? 5,
      ]);
      if (used && fingerprint(previous) !== fingerprint(dto)) throw new ConflictException('Bài đã có lịch sử làm. Giữ phần nội dung/chấm điểm; tạo bài mới nếu cần thay đổi.');
    }
    const { expected_revision, ...data } = dto;
    data.title = data.title.trim();
    await confirmContentMedia(this.discovery, data, id || undefined);
    if (!id) {
      const created = await this.model.create({ ...data, context_path: contextPath, creator_id: creatorId, domain: 'SPEAKING', revision: 0 });
      await this.redisService.delByPattern('practice:cache:speaking:*');
      return created;
    }
    const row = await this.model.findOneAndUpdate({ _id: this.id(id), isDeleted: false, ...revisionFilter(expected_revision) }, { $set: { ...data, context_path: contextPath }, $inc: { revision: 1 } }, { new: true, runValidators: true }).lean().exec();
    if (!row) throw new ConflictException('Bài Speaking đã đổi hoặc bị xóa. Hãy tải lại.');
    await this.redisService.delByPattern('practice:cache:speaking:*');
    return row;
  }
  async removeOrRestore(id: string, revision: number, restore: boolean) {
    await this.detail(id, restore);
    if (!Number.isInteger(revision) || revision < 0) throw new BadRequestException('Thiếu phiên bản bài Speaking');
    const result = await this.model.collection.updateOne({ _id: this.id(id), isDeleted: restore, ...revisionFilter(revision) }, { $set: { isDeleted: !restore, deletedAt: restore ? null : new Date(), status: restore ? 'DRAFT' : 'ARCHIVED', updated_at: new Date() }, $inc: { revision: 1 } });
    if (!result.modifiedCount) throw new ConflictException('Bài Speaking đã đổi. Hãy tải lại.');
    await this.redisService.delByPattern('practice:cache:speaking:*');
    return this.detail(id, !restore);
  }
}
