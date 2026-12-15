/**
 * @file exam-content.service.ts
 * @description Service quản lý các thành phần nội dung đề thi bao gồm phần thi, đoạn văn đọc hiểu và câu hỏi trắc nghiệm
 */

import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ToeicPart, ToeicPartModel } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicPassage, ToeicPassageModel } from '@apps/exam-service/src/schemas/toeic-passage.schema';
import { ToeicQuestion, ToeicQuestionModel } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/part/create-toeic-part.dto';
import { CreateToeicPassageDto } from '@apps/exam-service/src/dto/passage/create-toeic-passage.dto';
import { CreateToeicQuestionDto } from '@apps/exam-service/src/dto/question/create-toeic-question.dto';
import { AddQuestionsToExamDto } from '@apps/exam-service/src/dto/exam/add-questions-to-exam.dto';
import { ExamService } from '@apps/exam-service/src/services/exam.service';
import { RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { confirmContentMedia } from '@libs/common/src/utils/managed-media.util';

@Injectable()
export class ExamContentService {
  constructor(
    private readonly discovery: DiscoveryClientService,
    @InjectModel(ToeicPart.name) private readonly partModel: ToeicPartModel,
    @InjectModel(ToeicPassage.name) private readonly passageModel: ToeicPassageModel,
    @InjectModel(ToeicQuestion.name) private readonly questionModel: ToeicQuestionModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    private readonly examService: ExamService,
    private readonly redisService: RedisService,
  ) {}

  async createPart(dto: CreateToeicPartDto) {
    const { part_number, section, name_en, name_vi, description_en, description_vi, question_type, standard_question_count, has_audio, has_image, has_passage, display_order } = dto;
    const existing = await this.partModel.findOne({ part_number });
    if (existing) {
      throw new ConflictException(`Part số ${part_number} đã tồn tại.`);
    }

    return this.partModel.create({
      part_number,
      section,
      name_en,
      name_vi,
      description_en,
      description_vi,
      question_type,
      standard_question_count,
      has_audio,
      has_image,
      has_passage,
      display_order,
      is_active: true,
    });
  }

  async getAllParts() {
    return this.partModel.find({ is_active: true }).sort({ display_order: 1, part_number: 1 }).exec();
  }

  async createPassage(dto: CreateToeicPassageDto) {
    await confirmContentMedia(this.discovery, dto);
    const { part_id, passage_type, title, content_en, content_vi, transcript_en, transcript_vi, audio_media_id, image_media_id, question_count } = dto;
    return this.passageModel.create({
      part_id,
      passage_type,
      title,
      content_en,
      content_vi,
      transcript_en,
      transcript_vi,
      audio_media_id,
      image_media_id,
      question_count,
    });
  }

  async createQuestion(dto: CreateToeicQuestionDto) {
    await confirmContentMedia(this.discovery, dto);
    const {
      part_id,
      part_number,
      question_type,
      question_text_en,
      question_text_vi,
      instruction_en,
      options,
      correct_option,
      explanation_en,
      explanation_vi,
      difficulty_level,
      skill_type,
      topic_id,
      grammar_point_id,
      lexical_item_ids,
      audio_media_id,
      image_media_id,
      passage_id,
    } = dto;

    return this.questionModel.create({
      part_id,
      part_number,
      question_type: question_type || 'MULTIPLE_CHOICE',
      question_text_en,
      question_text_vi,
      instruction_en,
      options,
      correct_option: (correct_option ?? '').trim().toUpperCase(),
      explanation_en,
      explanation_vi,
      difficulty_level: difficulty_level || 'MEDIUM',
      skill_type,
      topic_id,
      grammar_point_id,
      lexical_item_ids: lexical_item_ids || [],
      audio_media_id,
      image_media_id,
      passage_id: (passage_id && Types.ObjectId.isValid(passage_id)) ? passage_id : undefined,
    });
  }

  async addQuestionsToExam(examId: string, dto: AddQuestionsToExamDto, editorId?: string) {
    const { items } = dto;
    const exam = await this.examService.resolveExamByIdOrPlacementSlug(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const realExamId = String(exam._id);
    await this.examService.assertExamEditable(realExamId, editorId);
    const createdList = [];
    for (const item of items) {
      const doc = await this.examQuestionModel.findOneAndUpdate(
        { exam_id: realExamId, question_number: item.question_number },
        {
          $set: {
            exam_id: realExamId,
            question_id: item.question_id,
            question_number: item.question_number,
            part_number: item.part_number,
            order_index: item.order_index ?? item.question_number,
            group_index: item.group_index,
          },
        },
        { upsert: true, new: true },
      );
      createdList.push(doc);
    }

    await this.redisService.del(`exam:structure:${examId}`);
    await this.redisService.del(`exam:structure:${realExamId}`);

    return {
      message: `Đã liên kết ${createdList.length} câu hỏi vào đề thi ${exam.code}`,
      items: createdList,
    };
  }
}
