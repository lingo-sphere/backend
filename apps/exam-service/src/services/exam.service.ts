import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
// Service quản lý danh mục đề thi TOEIC, cấu trúc đề thi và phân giải mã đề thi kiểm tra đầu vào

import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ExamType, ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ToeicPart, ToeicPartModel } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { AttemptStatus, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { CreateToeicExamDto } from '@apps/exam-service/src/dto/exam/create-toeic-exam.dto';
import { UpdateToeicExamDto } from '@apps/exam-service/src/dto/exam/update-toeic-exam.dto';
import {
  acquireExamEditLock,
  buildActiveLearnersBlockMessage,
  buildOtherEditorBlockMessage,
  getExamEditLock,
  getExamEditLocksMap,
  normalizeQuestionsArray,
  normalizeToRelativePath,
  RedisService,
  releaseExamEditLock,
  type AssessmentEditorInfo,
} from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

@Injectable()
export class ExamService {
  private readonly logger = new Logger(ExamService.name);

  constructor(
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicPart.name) private readonly partModel: ToeicPartModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    @InjectModel(ExamAttempt.name) private readonly attemptModel: ExamAttemptModel,
    private readonly redisService: RedisService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  async createExam(dto: CreateToeicExamDto) {
    const mediaContentId = new Types.ObjectId();
    await confirmContentMedia(this.discoveryClientService, dto, String(mediaContentId));
    const code = dto.code || `exam_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const existing = await this.examModel.findOne({ code });
    if (existing) {
      throw new ConflictException(`Mã đề thi "${code}" đã tồn tại.`);
    }

    const isPublished = dto.is_published !== undefined ? dto.is_published : true;
    if (dto.is_system_placement && isPublished) {
      const skills = dto.skills_enabled === 'ALL' || dto.placement_type === '4SKILLS' ? 'ALL' : 'LR';
      const existingActive = await this.examModel.findOne({
        is_system_placement: true,
        skills_enabled: skills,
        is_published: true,
        isDeleted: false,
      });
      if (existingActive) {
        throw new BadRequestException(
          `Hệ thống chỉ cho phép duy nhất 1 bài thi Public cho loại ${skills === 'ALL' ? '4 Kỹ Năng' : '2 Kỹ Năng'}. Vui lòng tạo bài thi mới ở chế độ Private (Bản nháp) hoặc chuyển bài thi hiện tại về Private trước.`
        );
      }
    }

    const totalQuestions = dto.questions && Array.isArray(dto.questions) && dto.questions.length > 0
      ? dto.questions.length
      : (dto.total_questions || 30);

    const examType =
      dto.exam_type ||
      dto.type ||
      (dto.is_system_placement ? ExamType.DIAGNOSTIC_TEST : ExamType.FULL_TEST);

    const sanitizedQuestions = Array.isArray(dto.questions)
      ? normalizeQuestionsArray(dto.questions as Array<Record<string, unknown>>)
      : undefined;

    return this.examModel.create({
      ...dto,
      _id: mediaContentId,
      thumbnail_url: dto.thumbnail_url ? normalizeToRelativePath(dto.thumbnail_url) : undefined,
      audio_url: dto.audio_url ? normalizeToRelativePath(dto.audio_url) : undefined,
      exam_type: examType,
      code,
      total_questions: totalQuestions,
      is_published: isPublished,
      ...(sanitizedQuestions ? { questions: sanitizedQuestions } : {}),
    });
  }

  private activeAttemptWindowFilter() {
    const now = new Date();
    const fallbackSince = new Date(now.getTime() - 4 * 60 * 60 * 1000);
    return {
      status: AttemptStatus.IN_PROGRESS,
      isDeleted: { $ne: true },
      $or: [
        { expires_at: { $gt: now } },
        { expires_at: null, started_at: { $gt: fallbackSince } },
        { expires_at: { $exists: false }, started_at: { $gt: fallbackSince } },
      ],
    };
  }

  async countActiveLearnersForExam(examId: string): Promise<number> {
    const examObjectId = Types.ObjectId.isValid(examId) ? new Types.ObjectId(examId) : null;
    const examIdMatch = examObjectId ? { $in: [examObjectId, examId] } : examId;
    return this.attemptModel.countDocuments({
      exam_id: examIdMatch,
      ...this.activeAttemptWindowFilter(),
    });
  }

  async aggregateActiveLearnerCounts(examIds?: Array<unknown>): Promise<Map<string, number>> {
    const rows = await this.attemptModel.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          ...this.activeAttemptWindowFilter(),
          ...(examIds && examIds.length > 0 ? { exam_id: { $in: examIds } } : {}),
        },
      },
      {
        $group: {
          _id: { $toString: '$exam_id' },
          count: { $sum: 1 },
        },
      },
    ]);
    const map = new Map<string, number>();
    rows.forEach((row) => map.set(String(row._id), row.count || 0));
    return map;
  }

  async assertExamEditable(examId: string, editorId?: string): Promise<void> {
    const activeCount = await this.countActiveLearnersForExam(examId);
    if (activeCount > 0) {
      throw new ConflictException({
        code: 'EXAM_HAS_ACTIVE_LEARNERS',
        message: buildActiveLearnersBlockMessage(activeCount, 'bài kiểm tra này'),
        active_learner_count: activeCount,
      });
    }
    const existingLock = await getExamEditLock(this.redisService, examId);
    if (existingLock && editorId && existingLock.editor_id !== editorId) {
      throw new ConflictException({
        code: 'EXAM_BEING_EDITED_BY_OTHER',
        message: buildOtherEditorBlockMessage(existingLock.editor_name || existingLock.editor_email),
        edit_lock: existingLock,
      });
    }
  }

  async getExamLockStatus(id: string) {
    const exam = await this.resolveExamByIdOrPlacementSlug(id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }
    const realExamId = String(exam._id);
    const [activeLearnerCount, editLock] = await Promise.all([
      this.countActiveLearnersForExam(realExamId),
      getExamEditLock(this.redisService, realExamId),
    ]);
    return {
      exam_id: realExamId,
      is_being_edited: Boolean(editLock),
      edit_lock: editLock,
      active_learner_count: activeLearnerCount,
      can_edit: activeLearnerCount === 0,
      can_start: !editLock,
    };
  }

  async acquireEditLock(id: string, editor: AssessmentEditorInfo) {
    const exam = await this.resolveExamByIdOrPlacementSlug(id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }
    const realExamId = String(exam._id);
    const activeLearnerCount = await this.countActiveLearnersForExam(realExamId);
    if (activeLearnerCount > 0) {
      throw new ConflictException({
        code: 'EXAM_HAS_ACTIVE_LEARNERS',
        message: buildActiveLearnersBlockMessage(activeLearnerCount, 'bài kiểm tra này'),
        active_learner_count: activeLearnerCount,
      });
    }
    const lock = await acquireExamEditLock(this.redisService, realExamId, editor);
    return {
      exam_id: realExamId,
      locked: true,
      edit_lock: lock,
      active_learner_count: 0,
    };
  }

  async releaseEditLock(id: string, editorId?: string) {
    const exam = await this.resolveExamByIdOrPlacementSlug(id);
    if (!exam) {
      return { released: true };
    }
    return releaseExamEditLock(this.redisService, String(exam._id), editorId);
  }

  async aggregateExamAttemptStats(examIds?: Array<unknown>) {
    const stats = await this.attemptModel.aggregate<{
      _id: string;
      total_attempts: number;
      total_participants: number;
      avg_score: number;
    }>([
      {
        $match: {
          status: { $in: [AttemptStatus.SUBMITTED, AttemptStatus.EXPIRED] },
          isDeleted: { $ne: true },
          ...(examIds && examIds.length > 0 ? { exam_id: { $in: examIds } } : {}),
        },
      },
      {
        $group: {
          _id: { $toString: '$exam_id' },
          total_attempts: { $sum: 1 },
          unique_users: { $addToSet: '$user_id' },
          avg_score: { $avg: '$total_scaled_score' },
        },
      },
      {
        $project: {
          total_attempts: 1,
          total_participants: {
            $size: {
              $filter: {
                input: '$unique_users',
                as: 'uid',
                cond: { $and: [{ $ne: ['$$uid', null] }, { $ne: ['$$uid', ''] }] },
              },
            },
          },
          avg_score: 1,
        },
      },
    ]);

    const statsMap = new Map<string, { total_attempts: number; total_participants: number; avg_score: number }>();
    stats.forEach((st) => {
      const eid = String(st._id);
      statsMap.set(eid, {
        total_attempts: st.total_attempts || 0,
        total_participants: st.total_participants || 0,
        avg_score: Math.round(st.avg_score || 0),
      });
    });
    return statsMap;
  }

  async getAllExams(
    category?: string,
    examType?: string,
    releaseYear?: number,
    isOfficial?: boolean,
    isSystemPlacement?: boolean,
    skillsEnabled?: string,
    isPublished?: string,
  ) {
    const filter: Record<string, unknown> = {};
    if (category) filter.category = category;
    if (examType) filter.exam_type = examType;
    if (releaseYear) filter.release_year = Number(releaseYear);
    if (isOfficial !== undefined) filter.is_official = String(isOfficial) === 'true';
    if (isSystemPlacement !== undefined) {
      if (String(isSystemPlacement) === 'true') {
        filter.$or = [
          { is_system_placement: true },
          { exam_type: ExamType.DIAGNOSTIC_TEST },
          { placement_type: { $in: ['2SKILLS', '4SKILLS'] } },
          { code: { $regex: 'placement', $options: 'i' } },
        ];
      } else {
        filter.is_system_placement = { $ne: true };
        filter.exam_type = { $ne: ExamType.DIAGNOSTIC_TEST };
        filter.code = { $not: { $regex: 'placement', $options: 'i' } };
        filter.title = { $not: { $regex: 'đầu vào', $options: 'i' } };
      }
    }
    if (skillsEnabled) filter.skills_enabled = skillsEnabled;
    if (isPublished === 'true') {
      filter.is_published = { $ne: false };
    } else if (isPublished === 'false') {
      filter.is_published = false;
    }

    const exams = await this.examModel.find(filter).sort({ is_system_placement: -1, release_year: -1, code: 1, created_at: -1 }).lean().exec();

    if (!exams.length) return [];
    const examIds = exams.length <= 5000 ? exams.flatMap((exam) => [exam._id, String(exam._id)]) : undefined;
    const stringExamIds = exams.map((exam) => String(exam._id));
    const [statsMap, activeLearnersMap, editLocksMap] = await Promise.all([
      this.aggregateExamAttemptStats(examIds),
      this.aggregateActiveLearnerCounts(examIds),
      getExamEditLocksMap(this.redisService, stringExamIds),
    ]);

    return exams.map((e) => {
      const eid = String(e._id);
      const st = statsMap.get(eid);
      const editLock = editLocksMap.get(eid) || null;
      const activeCount = activeLearnersMap.get(eid) || 0;
      return {
        ...e,
        total_attempts: st ? st.total_attempts : 0,
        total_participants: st ? st.total_participants : 0,
        avg_score: st ? st.avg_score : 0,
        active_learner_count: activeCount,
        is_being_edited: Boolean(editLock),
        edit_lock: editLock,
      };
    });
  }

  async resolveExamByIdOrPlacementSlug(id: string) {
    const isPlacementSlug =
      id.includes('placement_2skills') ||
      id.includes('placement_4skills') ||
      id.includes('placement_test') ||
      id.includes('exam_placement');

    if (isPlacementSlug) {
      const is4Skills = id.includes('4skills') || id.includes('full');
      const is2Skills = id.includes('2skills') || id.includes('lr');

      const filter: Record<string, unknown> = {
        is_system_placement: true,
        is_published: true,
      };

      if (is4Skills) {
        filter.$or = [{ skills_enabled: 'ALL' }, { placement_type: '4SKILLS' }];
      } else if (is2Skills) {
        filter.$or = [{ skills_enabled: 'LR' }, { placement_type: '2SKILLS' }];
      }

      const exam = await this.examModel
        .findOne({
          ...filter,
          'questions.0': { $exists: true },
        })
        .sort({ updated_at: -1, created_at: -1 });

      return exam;
    }

    if (Types.ObjectId.isValid(id)) {
      return this.examModel.findById(id);
    }
    return this.examModel.findOne({ code: id });
  }

  async getExamById(id: string) {
    const exam = await this.resolveExamByIdOrPlacementSlug(id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }
    const rawExam = typeof (exam as { toObject?: () => Record<string, unknown> }).toObject === 'function'
      ? (exam as { toObject: () => Record<string, unknown> }).toObject()
      : { ...exam };

    if (Array.isArray(rawExam.questions)) {
      rawExam.questions = rawExam.questions.map((rawQ: unknown) => {
        const q = (rawQ && typeof (rawQ as { toObject?: () => Record<string, unknown> }).toObject === 'function')
          ? (rawQ as { toObject: () => Record<string, unknown> }).toObject()
          : (rawQ as Record<string, unknown>);
        const { correct_option, correct_answer, explanation, explanation_en, explanation_vi, ...safeQ } = q || {};
        return safeQ;
      });
    }
    const realExamId = String(exam._id);
    const [statsMap, activeCount, editLock] = await Promise.all([
      this.aggregateExamAttemptStats([exam._id, realExamId]),
      this.countActiveLearnersForExam(realExamId),
      getExamEditLock(this.redisService, realExamId),
    ]);
    const liveStats = statsMap.get(realExamId);
    const examRecord = rawExam as Record<string, unknown>;
    examRecord.total_attempts = liveStats ? liveStats.total_attempts : 0;
    examRecord.total_participants = liveStats ? liveStats.total_participants : 0;
    examRecord.avg_score = liveStats ? liveStats.avg_score : 0;
    examRecord.active_learner_count = activeCount;
    examRecord.is_being_edited = Boolean(editLock);
    examRecord.edit_lock = editLock;

    return examRecord;
  }

  async updateExam(id: string, dto: UpdateToeicExamDto, editorId?: string) {
    const current = await this.resolveExamByIdOrPlacementSlug(id);
    if (!current) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }
    await this.assertExamEditable(String(current._id), editorId);
    await confirmContentMedia(this.discoveryClientService, dto, id);

    const updatePayload: Record<string, unknown> = { ...dto };
    if (dto.thumbnail_url !== undefined) {
      updatePayload.thumbnail_url = normalizeToRelativePath(dto.thumbnail_url) || undefined;
    }
    if (dto.audio_url !== undefined) {
      updatePayload.audio_url = normalizeToRelativePath(dto.audio_url) || undefined;
    }
    if (dto.questions && Array.isArray(dto.questions)) {
      updatePayload.total_questions = dto.questions.length;
      updatePayload.questions = normalizeQuestionsArray(dto.questions as Array<Record<string, unknown>>);
    }

    if (dto.is_published === true) {
      const isSystemPlacement = dto.is_system_placement !== undefined ? dto.is_system_placement : current.is_system_placement;
      if (current && isSystemPlacement) {
        const skills = dto.skills_enabled || current.skills_enabled || 'LR';
        const existingActive = await this.examModel.findOne({
          _id: { $ne: current._id },
          is_system_placement: true,
          skills_enabled: skills,
          is_published: true,
          isDeleted: false,
        });
        if (existingActive) {
          throw new BadRequestException(
            `Hệ thống chỉ cho phép duy nhất 1 bài thi Public cho loại ${skills === 'ALL' ? '4 Kỹ Năng' : '2 Kỹ Năng'}. Vui lòng tắt Public ở đề thi hiện tại trước.`
          );
        }
      }
    }

    const updated = await this.examModel.findByIdAndUpdate(current._id, updatePayload, { new: true });
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }

    await this.redisService.del(`exam:structure:sanitized:${id}`);
    await this.redisService.del(`exam:structure:full:${id}`);
    await this.redisService.del(`exam:structure:sanitized:${String(current._id)}`);
    await this.redisService.del(`exam:structure:full:${String(current._id)}`);

    return updated;
  }

  async deleteExam(id: string, editorId?: string) {
    const current = await this.resolveExamByIdOrPlacementSlug(id);
    if (!current) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }

    const realExamId = String(current._id);
    await this.assertExamEditable(realExamId, editorId);
    const mediaUrls = new Set<string>();

    if (current.audio_url) {
      mediaUrls.add(current.audio_url);
    }
    if (current.thumbnail_url) {
      mediaUrls.add(current.thumbnail_url);
    }

    if (Array.isArray(current.questions)) {
      for (const q of current.questions) {
        if (q && typeof q === 'object') {
          const rawQ = q as Record<string, unknown>;
          if (typeof rawQ.media_url === 'string') mediaUrls.add(rawQ.media_url);
          if (typeof rawQ.audio_url === 'string') mediaUrls.add(rawQ.audio_url);
          if (typeof rawQ.image_url === 'string') mediaUrls.add(rawQ.image_url);
        }
      }
    }

    const linkedExamQuestions = await this.examQuestionModel
      .find({ $or: [{ exam_id: realExamId }, { exam_id: id }] })
      .populate('question_id')
      .exec();

    for (const eq of linkedExamQuestions) {
      const populated = (eq as { question_id?: unknown }).question_id;
      if (populated && typeof populated === 'object') {
        const q = populated as Record<string, unknown>;
        if (typeof q.audio_url === 'string') mediaUrls.add(q.audio_url);
        if (typeof q.media_url === 'string') mediaUrls.add(q.media_url);
        if (typeof q.image_url === 'string') mediaUrls.add(q.image_url);
        if (typeof q.audio_media_id === 'string') mediaUrls.add(q.audio_media_id);
        if (typeof q.image_media_id === 'string') mediaUrls.add(q.image_media_id);
      }
    }

    const cleanUrls = Array.from(mediaUrls).filter((u): u is string => Boolean(u && typeof u === 'string'));
    if (cleanUrls.length > 0) {
      try {
        await this.discoveryClientService.callService('media', '/media/cleanup-temp', {
          method: 'POST',
          body: { file_urls: cleanUrls },
        });
        this.logger.log(`[Exam Delete] Đã yêu cầu media-service xóa ${cleanUrls.length} file media R2 cho đề thi ID: ${realExamId}`);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.warn(`[Exam Delete] Không thể xóa file media Cloudflare R2 cho đề thi ${id}: ${msg}`);
      }
    }

    await this.examQuestionModel.deleteMany({ $or: [{ exam_id: realExamId }, { exam_id: id }] });
    await this.examModel.findByIdAndDelete(current._id);

    await this.redisService.del(`exam:structure:sanitized:${id}`);
    await this.redisService.del(`exam:structure:full:${id}`);
    await this.redisService.del(`exam:structure:sanitized:${String(current._id)}`);
    await this.redisService.del(`exam:structure:full:${String(current._id)}`);

    return { message: 'Đã xóa đề thi thành công' };
  }

  async getExamStructure(examId: string, sanitize = true) {
    const cacheKey = `exam:structure:${sanitize ? 'sanitized:' : 'full:'}${examId}`;
    const cached = await this.redisService.get<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const exam = await this.resolveExamByIdOrPlacementSlug(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const realExamId = String(exam._id);
    const isExamIdObjectId = Types.ObjectId.isValid(examId);
    const examQuestionsFilter = isExamIdObjectId
      ? { $or: [{ exam_id: realExamId }, { exam_id: examId }] }
      : { exam_id: realExamId };

    const examQuestions = await this.examQuestionModel
      .find(examQuestionsFilter)
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const parts = await this.partModel.find({ is_active: true }).sort({ part_number: 1 }).exec();

    const structuredParts = parts.map((part) => {
      const questionsInPart = examQuestions.filter((eq) => eq.part_number === part.part_number);
      return {
        part_number: part.part_number,
        name_en: part.name_en,
        name_vi: part.name_vi,
        section: part.section,
        total_questions: questionsInPart.length,
        questions: questionsInPart.map((eq) => {
          let questionData: unknown = eq.question_id;
          if (sanitize && eq.question_id) {
            const rawQ = eq.question_id as unknown as { toObject?: () => Record<string, unknown> };
            const qObj = rawQ && typeof rawQ.toObject === 'function' ? rawQ.toObject() : (rawQ as unknown as Record<string, unknown>);
            const { correct_option, correct_answer, explanation, explanation_en, explanation_vi, ...safeQuestion } = qObj || {};
            questionData = safeQuestion;
          }
          return {
            exam_question_id: eq._id,
            question_number: eq.question_number,
            order_index: eq.order_index,
            group_index: eq.group_index,
            question: questionData,
          };
        }),
      };
    });

    const rawExamObj = exam ? (typeof (exam as { toObject?: () => Record<string, unknown> }).toObject === 'function' ? (exam as { toObject: () => Record<string, unknown> }).toObject() : exam) : null;
    const sanitizedExam = rawExamObj ? { ...rawExamObj } : null;
    if (sanitizedExam && sanitize && Array.isArray(sanitizedExam.questions)) {
      sanitizedExam.questions = sanitizedExam.questions.map((rawQ: unknown) => {
        const q = (rawQ && typeof (rawQ as { toObject?: () => Record<string, unknown> }).toObject === 'function')
          ? (rawQ as { toObject: () => Record<string, unknown> }).toObject()
          : (rawQ as Record<string, unknown>);
        const { correct_option, correct_answer, explanation, explanation_en, explanation_vi, ...safeQ } = q || {};
        return safeQ;
      });
    }

    const result = {
      exam: sanitizedExam,
      total_questions: examQuestions.length,
      parts: structuredParts,
    };

    await this.redisService.set(cacheKey, result, 3600);
    return result;
  }
}
