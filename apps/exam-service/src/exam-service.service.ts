/**
 * @file exam-service.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ exam-service
 */

import { CreateToeicExamDto } from '@apps/exam-service/src/dto/exam/create-toeic-exam.dto';
import { UpdateToeicExamDto } from '@apps/exam-service/src/dto/exam/update-toeic-exam.dto';
import { AddQuestionsToExamDto } from '@apps/exam-service/src/dto/exam/add-questions-to-exam.dto';
import { StartExamAttemptDto } from '@apps/exam-service/src/dto/attempt/start-exam-attempt.dto';
import { SubmitExamAttemptDto } from '@apps/exam-service/src/dto/attempt/submit-exam-attempt.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/part/create-toeic-part.dto';
import { CreateToeicPassageDto } from '@apps/exam-service/src/dto/passage/create-toeic-passage.dto';
import { CreateToeicQuestionDto } from '@apps/exam-service/src/dto/question/create-toeic-question.dto';
import { ExamAnswer, ExamAnswerModel } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { AttemptStatus, AttemptType, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import {
  ToeicLearningProfile,
  ToeicLearningProfileModel,
  ToeicProfilePart,
  ToeicProfilePartModel,
} from '@apps/exam-service/src/schemas/toeic-learning-profile.schema';
import { ToeicPartAnalysis, ToeicPartAnalysisModel } from '@apps/exam-service/src/schemas/toeic-part-analysis.schema';
import { ToeicPart, ToeicPartModel } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicPassage, ToeicPassageModel } from '@apps/exam-service/src/schemas/toeic-passage.schema';
import { ToeicQuestion, ToeicQuestionDocument, ToeicQuestionModel, ToeicQuestionOption } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { ToeicScoringUtil } from '@apps/exam-service/src/utils/toeic-scoring.util';
import { OutboxService, RabbitMQService, RedisService, ValidateObjectId } from '@libs/common/src';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Injectable()
export class ExamServiceService {
  private readonly logger = new Logger(ExamServiceService.name);

  constructor(
    @InjectModel(ToeicExam.name) private readonly examModel: ToeicExamModel,
    @InjectModel(ToeicPart.name) private readonly partModel: ToeicPartModel,
    @InjectModel(ToeicPassage.name) private readonly passageModel: ToeicPassageModel,
    @InjectModel(ToeicQuestion.name) private readonly questionModel: ToeicQuestionModel,
    @InjectModel(ToeicExamQuestion.name) private readonly examQuestionModel: ToeicExamQuestionModel,
    @InjectModel(ExamAttempt.name) private readonly attemptModel: ExamAttemptModel,
    @InjectModel(ExamAnswer.name) private readonly answerModel: ExamAnswerModel,
    @InjectModel(ToeicPartAnalysis.name) private readonly partAnalysisModel: ToeicPartAnalysisModel,
    @InjectModel(ToeicLearningProfile.name) private readonly profileModel: ToeicLearningProfileModel,
    @InjectModel(ToeicProfilePart.name) private readonly profilePartModel: ToeicProfilePartModel,
    private readonly redisService: RedisService,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
  ) {}

  async createExam(dto: CreateToeicExamDto) {
    const { title, code, description, exam_type, skills_enabled, release_year, exam_series, is_official, listening_duration_minutes, reading_duration_minutes, duration_minutes, total_questions, target_score, thumbnail_url } = dto;
    const existing = await this.examModel.findOne({ code });
    if (existing) {
      throw new ConflictException(`Mã đề thi "${code}" đã tồn tại.`);
    }

    return this.examModel.create({
      title,
      code,
      description,
      exam_type,
      skills_enabled,
      release_year,
      exam_series,
      is_official,
      listening_duration_minutes,
      reading_duration_minutes,
      duration_minutes,
      total_questions,
      target_score,
      thumbnail_url,
      is_published: true,
    });
  }

  async getAllExams(category?: string, examType?: string, releaseYear?: number, isOfficial?: boolean) {
    const filter: Record<string, unknown> = { is_published: true };
    if (category) filter.category = category;
    if (examType) filter.exam_type = examType;
    if (releaseYear) filter.release_year = Number(releaseYear);
    if (isOfficial !== undefined) filter.is_official = String(isOfficial) === 'true';

    return this.examModel.find(filter).sort({ release_year: -1, code: 1 }).exec();
  }

  @ValidateObjectId()
  async getExamById(id: string) {
    const isObjectId = Types.ObjectId.isValid(id);
    const filter = isObjectId ? { $or: [{ _id: id }, { code: id }] } : { code: id };
    let exam = await this.examModel.findOne(filter);

    if (!exam && (id === 'exam_placement_2skills_lr' || id === 'exam_placement_4skills_full' || id.includes('placement'))) {
      const is4Skills = id.includes('4skills') || id.includes('4_skills');
      exam = await this.examModel.findOneAndUpdate(
        { code: id },
        {
          $setOnInsert: {
            title: is4Skills
              ? 'Bài Test Năng Lực Đầu Vào Toàn Hệ Thống (TOEIC 4 Kỹ Năng)'
              : 'Bài Test Năng Lực Đầu Vào Toàn Hệ Thống (TOEIC 2 Kỹ Năng LR)',
            code: id,
            description: is4Skills
              ? 'Đánh giá toàn diện 4 kỹ năng Listening, Reading, Speaking và Writing chuẩn quốc tế'
              : 'Đánh giá trình độ Listening & Reading từ 10 - 990 điểm chuẩn cấu trúc ETS mới nhất',
            exam_type: 'DIAGNOSTIC_TEST',
            skills_enabled: is4Skills ? 'ALL' : 'LR',
            is_system_placement: true,
            is_official: true,
            is_published: true,
            total_questions: is4Skills ? 120 : 100,
            duration_minutes: is4Skills ? 90 : 60,
            target_score: 750,
            release_year: 2024,
            exam_series: 'SYSTEM_PLACEMENT',
          },
        },
        { upsert: true, new: true },
      );
    }

    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi cho ID: ${id}`);
    }

    const examIdStr = String(exam._id);
    const totalQuestionsLinked = await this.examQuestionModel.countDocuments({
      $or: [{ exam_id: examIdStr }, { exam_id: id }],
    });

    return {
      ...exam.toObject(),
      total_questions_linked: totalQuestionsLinked,
    };
  }

  @ValidateObjectId()
  async updateExam(id: string, dto: UpdateToeicExamDto) {
    const { title, description, exam_type, target_score, is_published, thumbnail_url } = dto;
    const updated = await this.examModel.findByIdAndUpdate(
      id,
      {
        $set: {
          title,
          description,
          exam_type,
          target_score,
          is_published,
          thumbnail_url,
        },
      },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy đề thi cho ID: ${id}`);
    }
    await this.redisService.del(`exam:structure:${id}`);
    return updated;
  }

  @ValidateObjectId()
  async deleteExam(id: string) {
    const deleted = await this.examModel.softDelete({ _id: id });
    await this.redisService.del(`exam:structure:${id}`);
    return { message: 'Đã xóa mềm đề thi thành công', result: deleted };
  }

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
      display_order: display_order,
      is_active: true,
    });
  }

  async getAllParts() {
    return this.partModel.find({ is_active: true }).sort({ display_order: 1, part_number: 1 }).exec();
  }

  async createPassage(dto: CreateToeicPassageDto) {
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
    const { part_id, part_number, question_type, question_text_en, question_text_vi, instruction_en, options, correct_option, explanation_en, explanation_vi, difficulty_level, skill_type, topic_id, grammar_point_id, lexical_item_ids, audio_media_id, image_media_id, passage_id } = dto;
    return this.questionModel.create({
      part_id,
      part_number,
      question_type,
      question_text_en,
      question_text_vi,
      instruction_en,
      options,
      correct_option: correct_option.trim().toUpperCase(),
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
    });
  }

  @ValidateObjectId()
  async addQuestionsToExam(examId: string, dto: AddQuestionsToExamDto) {
    const { items } = dto;
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const createdList = [];
    for (const item of items) {
      const doc = await this.examQuestionModel.findOneAndUpdate(
        { exam_id: examId, question_number: item.question_number },
        {
          $set: {
            question_id: item.question_id,
            part_number: item.part_number,
            order_index: item.order_index,
            group_index: item.group_index,
          },
        },
        { upsert: true, new: true },
      );
      createdList.push(doc);
    }

    await this.redisService.del(`exam:structure:${examId}`);

    return {
      message: `Đã liên kết ${createdList.length} câu hỏi vào đề thi ${exam.code}`,
      items: createdList,
    };
  }

  @ValidateObjectId()
  async getExamStructure(examId: string) {
    const cacheKey = `exam:structure:${examId}`;
    const cached = await this.redisService.get<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const isObjectId = Types.ObjectId.isValid(examId);
    const filter = isObjectId ? { $or: [{ _id: examId }, { code: examId }] } : { code: examId };
    const exam = await this.examModel.findOne(filter);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const realExamId = String(exam._id);
    const examQuestions = await this.examQuestionModel
      .find({ $or: [{ exam_id: realExamId }, { exam_id: examId }] })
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

  @ValidateObjectId()
  async startExamAttempt(examId: string, userId: string, dto?: StartExamAttemptDto) {
    const { attempt_type, target_part, target_parts } = dto || {};
    const isObjectId = Types.ObjectId.isValid(examId);
    const filter = isObjectId ? { $or: [{ _id: examId }, { code: examId }] } : { code: examId };
    const exam = await this.examModel.findOne(filter);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const realExamId = String(exam._id);
    const attempt = await this.attemptModel.create({
      exam_id: realExamId,
      user_id: userId,
      status: AttemptStatus.IN_PROGRESS,
      started_at: new Date(),
      attempt_type,
      target_part,
      target_parts: target_parts,
    });

    const structure = await this.getExamStructure(realExamId);

    return {
      attempt_id: attempt._id,
      exam,
      structure,
      started_at: attempt.started_at,
    };
  }

  @ValidateObjectId()
  async submitExamAttempt(attemptId: string, userId: string, dto: SubmitExamAttemptDto) {
    const { answers, time_spent_seconds } = dto;
    const attempt = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy bài thi cho ID: ${attemptId}`);
    }

    if (attempt.status === AttemptStatus.SUBMITTED) {
      throw new BadRequestException('Bài thi này đã được nộp trước đó.');
    }

    const examQuestions = await this.examQuestionModel
      .find({ exam_id: attempt.exam_id })
      .populate('question_id')
      .exec();

    const userAnswersMap = new Map<string, string>();
    answers.forEach((ans) => {
      if (ans.selected_option) {
        userAnswersMap.set(ans.question_id, ans.selected_option.trim().toUpperCase());
      }
    });

    let correctCount = 0;
    let listeningRawScore = 0;
    let readingRawScore = 0;
    let skippedCount = 0;

    const partStats: Record<number, { total: number; correct: number; skipped: number; section: string }> = {};
    const savedAnswers = [];

    for (const eq of examQuestions) {
      const q = eq.question_id as unknown as ToeicQuestionDocument;
      if (!q) continue;

      const partNum = eq.part_number;
      if (!partStats[partNum]) {
        partStats[partNum] = {
          total: 0,
          correct: 0,
          skipped: 0,
          section: partNum <= 4 ? 'LISTENING' : 'READING',
        };
      }
      partStats[partNum].total += 1;

      const selected = userAnswersMap.get(q._id.toString());
      const isSkipped = !selected;
      const isCorrect = !isSkipped && selected === q.correct_option.toUpperCase();

      if (isSkipped) {
        skippedCount += 1;
        partStats[partNum].skipped += 1;
      } else if (isCorrect) {
        correctCount += 1;
        partStats[partNum].correct += 1;
        if (partNum <= 4) {
          listeningRawScore += 1;
        } else {
          readingRawScore += 1;
        }
      }

      savedAnswers.push({
        attempt_id: attemptId,
        question_id: q._id.toString(),
        exam_question_id: eq._id.toString(),
        part_number: partNum,
        question_number: eq.question_number,
        selected_option: selected,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        is_skipped: isSkipped,
        confidence_level: 3,
      });
    }

    if (savedAnswers.length > 0) {
      await this.answerModel.insertMany(savedAnswers);
    }

    const scaledScores = ToeicScoringUtil.calculateTotalScore(listeningRawScore, readingRawScore);

    attempt.status = AttemptStatus.SUBMITTED;
    attempt.submitted_at = new Date();
    attempt.total_time_seconds = time_spent_seconds;
    attempt.answered_questions = answers.length;
    attempt.skipped_questions = skippedCount;
    attempt.correct_questions = correctCount;
    attempt.incorrect_questions = examQuestions.length - correctCount - skippedCount;
    attempt.listening_raw_score = listeningRawScore;
    attempt.reading_raw_score = readingRawScore;
    attempt.listening_scaled_score = scaledScores.listening_scaled;
    attempt.reading_scaled_score = scaledScores.reading_scaled;
    attempt.total_scaled_score = scaledScores.total_scaled;
    await attempt.save();

    const partAnalysisList = [];
    for (const [partNumStr, stats] of Object.entries(partStats)) {
      const partNum = Number(partNumStr);
      const accPercent = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
      const partAnalysis = await this.partAnalysisModel.create({
        attempt_id: attemptId,
        user_id: userId,
        part_number: partNum,
        section: stats.section,
        total_questions: stats.total,
        correct_count: stats.correct,
        incorrect_count: stats.total - stats.correct - stats.skipped,
        skipped_count: stats.skipped,
        raw_score: stats.correct,
        accuracy_percent: accPercent,
      });
      partAnalysisList.push(partAnalysis);
    }

    await this.updateUserLearningProfile(userId, scaledScores.total_scaled, scaledScores.listening_scaled, scaledScores.reading_scaled);

    const eventPayload = {
      event: 'TOEIC_ATTEMPT_SUBMITTED',
      user_id: userId,
      attempt_id: attemptId,
      exam_id: attempt.exam_id.toString(),
      total_scaled_score: scaledScores.total_scaled,
      listening_scaled_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      correct_questions: correctCount,
      total_questions: examQuestions.length,
      xp_earned: Math.max(50, Math.round(scaledScores.total_scaled / 5)),
      duration_seconds: attempt.total_time_seconds,
      timestamp: new Date().toISOString(),
    };

    await this.outboxService.createEvent('user_queue', 'TOEIC_ATTEMPT_SUBMITTED', eventPayload);

    return {
      attempt_id: attemptId,
      total_scaled_score: scaledScores.total_scaled,
      listening_scaled_score: scaledScores.listening_scaled,
      reading_scaled_score: scaledScores.reading_scaled,
      listening_raw_score: listeningRawScore,
      reading_raw_score: readingRawScore,
      correct_questions: correctCount,
      total_questions: examQuestions.length,
      skipped_questions: skippedCount,
      part_analysis: partAnalysisList,
    };
  }

  @ValidateObjectId()
  async getAttemptResult(attemptId: string, userId: string) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId, user_id: userId });
    if (!attempt) {
      throw new NotFoundException(`Không tìm thấy kết quả cho ID: ${attemptId}`);
    }

    const answers = await this.answerModel
      .find({ attempt_id: attemptId })
      .populate('question_id')
      .sort({ question_number: 1 })
      .exec();

    const partAnalysis = await this.partAnalysisModel
      .find({ attempt_id: attemptId })
      .sort({ part_number: 1 })
      .exec();

    return {
      attempt,
      part_analysis: partAnalysis,
      answers,
    };
  }

  async getMyLearningProfile(userId: string) {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_tests_taken: 0,
        best_score: 0,
        best_listening_score: 0,
        best_reading_score: 0,
        latest_score: 0,
        average_score: 0,
        target_score: 750,
      });
    }

    const parts = await this.profilePartModel.find({ user_id: userId }).sort({ part_number: 1 }).exec();
    const history = await this.attemptModel
      .find({ user_id: userId, status: AttemptStatus.SUBMITTED })
      .populate('exam_id')
      .sort({ submitted_at: -1 })
      .limit(10)
      .exec();

    return {
      profile,
      part_statistics: parts,
      recent_attempts: history,
    };
  }

  private async updateUserLearningProfile(
    userId: string,
    totalScore: number,
    listeningScore: number,
    readingScore: number,
  ) {
    const profile = await this.getMyLearningProfile(userId);
    const p = profile.profile;

    const newTotalTests = p.total_tests_taken + 1;
    const newBestScore = Math.max(p.best_score, totalScore);
    const newBestListening = Math.max(p.best_listening_score, listeningScore);
    const newBestReading = Math.max(p.best_reading_score, readingScore);
    const newAvgScore = Math.round(((p.avg_score) * p.total_tests_taken + totalScore) / newTotalTests);

    await this.profileModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          total_tests_taken: newTotalTests,
          best_score: newBestScore,
          best_listening_score: newBestListening,
          best_reading_score: newBestReading,
          latest_score: totalScore,
          latest_listening_score: listeningScore,
          latest_reading_score: readingScore,
          avg_score: newAvgScore,
          last_test_date: new Date(),
        },
      },
      { upsert: true },
    );
  }
}
