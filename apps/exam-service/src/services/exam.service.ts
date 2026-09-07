/**
 * @file exam.service.ts
 * @description Service quản lý danh mục đề thi TOEIC, cấu trúc đề thi và phân giải mã đề thi kiểm tra đầu vào
 */

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ToeicPart, ToeicPartModel } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { CreateToeicExamDto } from '@apps/exam-service/src/dto/exam/create-toeic-exam.dto';
import { UpdateToeicExamDto } from '@apps/exam-service/src/dto/exam/update-toeic-exam.dto';
import { RedisService } from '@libs/common/src';

@Injectable()
export class ExamService {
  constructor(
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicPart.name) private readonly partModel: ToeicPartModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    private readonly redisService: RedisService,
  ) {}

  async createExam(dto: CreateToeicExamDto) {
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

    return this.examModel.create({
      ...dto,
      code,
      total_questions: totalQuestions,
      is_published: isPublished,
    });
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
    if (isSystemPlacement !== undefined) filter.is_system_placement = String(isSystemPlacement) === 'true';
    if (skillsEnabled) filter.skills_enabled = skillsEnabled;
    if (isPublished === 'true') {
      filter.is_published = true;
    } else if (isPublished === 'false') {
      filter.is_published = false;
    }

    return this.examModel.find(filter).sort({ is_system_placement: -1, release_year: -1, code: 1, created_at: -1 }).exec();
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

      let exam = await this.examModel
        .findOne({
          ...filter,
          'questions.0': { $exists: true },
        })
        .sort({ updated_at: -1, created_at: -1 });

      if (!exam) {
        exam = await this.examModel
          .findOne({
            is_system_placement: true,
            'questions.0': { $exists: true },
          })
          .sort({ updated_at: -1, created_at: -1 });
      }

      if (exam) return exam;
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
    return exam;
  }

  async updateExam(id: string, dto: UpdateToeicExamDto) {
    const current = await this.resolveExamByIdOrPlacementSlug(id);
    if (!current) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }

    const updatePayload: Record<string, unknown> = { ...dto };
    if (dto.questions && Array.isArray(dto.questions)) {
      updatePayload.total_questions = dto.questions.length;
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

    await this.redisService.del(`exam:structure:${id}`);
    await this.redisService.del(`exam:structure:${String(current._id)}`);

    return updated;
  }

  async deleteExam(id: string) {
    const current = await this.resolveExamByIdOrPlacementSlug(id);
    if (!current) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${id}`);
    }
    await this.examModel.findByIdAndDelete(current._id);
    await this.redisService.del(`exam:structure:${id}`);
    await this.redisService.del(`exam:structure:${String(current._id)}`);
    return { message: 'Đã xóa đề thi thành công' };
  }

  async getExamStructure(examId: string) {
    const cacheKey = `exam:structure:${examId}`;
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
        questions: questionsInPart.map((eq) => ({
          exam_question_id: eq._id,
          question_number: eq.question_number,
          order_index: eq.order_index,
          group_index: eq.group_index,
          question: eq.question_id,
        })),
      };
    });

    const result = {
      exam,
      total_questions: examQuestions.length,
      parts: structuredParts,
    };

    await this.redisService.set(cacheKey, result, 3600);
    return result;
  }
}
