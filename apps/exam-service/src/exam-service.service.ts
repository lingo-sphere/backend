import { CreateToeicExamDto, StartExamAttemptDto, SubmitExamAttemptDto, UpdateToeicExamDto } from '@apps/exam-service/src/dto/toeic-exam.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/toeic-part.dto';
import { AddQuestionsToExamDto, CreateToeicPassageDto, CreateToeicQuestionDto } from '@apps/exam-service/src/dto/toeic-question.dto';
import { ExamAnswer, ExamAnswerModel } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { AttemptStatus, ExamAttempt, ExamAttemptModel } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ToeicExamQuestion, ToeicExamQuestionModel } from '@apps/exam-service/src/schemas/toeic-exam-question.schema';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import {
  ToeicLearningProfile,
  ToeicLearningProfileModel,
  ToeicProfilePart,
  ToeicProfilePartModel
} from '@apps/exam-service/src/schemas/toeic-learning-profile.schema';
import { ToeicPartAnalysis, ToeicPartAnalysisModel } from '@apps/exam-service/src/schemas/toeic-part-analysis.schema';
import { ToeicPart, ToeicPartModel } from '@apps/exam-service/src/schemas/toeic-part.schema';
import { ToeicPassage, ToeicPassageModel } from '@apps/exam-service/src/schemas/toeic-passage.schema';
import { ToeicQuestion, ToeicQuestionDocument, ToeicQuestionModel, ToeicQuestionOption } from '@apps/exam-service/src/schemas/toeic-question.schema';
import { ToeicScoringUtil } from '@apps/exam-service/src/utils/toeic-scoring.util';
import { RabbitMQService, RedisService, ValidateObjectId } from '@libs/common/src';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';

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
  ) {}

  // =========================================================================
  // 1. TOEIC EXAMS CRUD & STRUCTURE
  // =========================================================================

  async createExam(dto: CreateToeicExamDto) {
    const existing = await this.examModel.findOne({ code: dto.code });
    if (existing) {
      throw new ConflictException(`Mã đề thi "${dto.code}" đã tồn tại.`);
    }

    return this.examModel.create({
      ...dto,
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
    const exam = await this.examModel.findById(id);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi cho ID: ${id}`);
    }

    // Đếm tổng số câu hỏi đã được gắn vào đề
    const totalQuestionsLinked = await this.examQuestionModel.countDocuments({ exam_id: id });

    return {
      ...exam.toObject(),
      total_questions_linked: totalQuestionsLinked,
    };
  }

  @ValidateObjectId()
  async updateExam(id: string, dto: UpdateToeicExamDto) {
    const updated = await this.examModel.findByIdAndUpdate(id, { $set: dto }, { new: true });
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

  // =========================================================================
  // 2. TOEIC PARTS, PASSAGES & QUESTION BANK
  // =========================================================================

  async createPart(dto: CreateToeicPartDto) {
    const existing = await this.partModel.findOne({ part_number: dto.part_number });
    if (existing) {
      throw new ConflictException(`Part số ${dto.part_number} đã tồn tại.`);
    }
    return this.partModel.create(dto);
  }

  async getAllParts() {
    return this.partModel.find({ is_active: true }).sort({ display_order: 1, part_number: 1 }).exec();
  }

  async createPassage(dto: CreateToeicPassageDto) {
    return this.passageModel.create(dto);
  }

  async createQuestion(dto: CreateToeicQuestionDto) {
    return this.questionModel.create({
      ...dto,
      correct_option: dto.correct_option.trim().toUpperCase(),
    });
  }

  @ValidateObjectId()
  async addQuestionsToExam(examId: string, dto: AddQuestionsToExamDto) {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    const createdList = [];
    for (const item of dto.items) {
      const doc = await this.examQuestionModel.findOneAndUpdate(
        { exam_id: examId, question_number: item.question_number },
        {
          $set: {
            question_id: item.question_id,
            part_number: item.part_number,
            order_index: item.order_index || item.question_number,
            group_index: item.group_index,
          },
        },
        { upsert: true, new: true },
      );
      createdList.push(doc);
    }

    // Cập nhật tổng số câu trong đề
    const totalCount = await this.examQuestionModel.countDocuments({ exam_id: examId });
    exam.total_questions = totalCount;
    await exam.save();

    await this.redisService.del(`exam:structure:${examId}`);

    return {
      message: `Đã gắn ${createdList.length} câu hỏi vào đề thi thành công`,
      total_questions: totalCount,
    };
  }

  // =========================================================================
  // 3. EXAM TAKING (BẮT ĐẦU LÀM BÀI & NỘP BÀI)
  // =========================================================================

  @ValidateObjectId()
  async startExamAttempt(examId: string, userId: string, dto?: StartExamAttemptDto) {
    const exam = await this.examModel.findById(examId);
    if (!exam) {
      throw new NotFoundException(`Không tìm thấy đề thi: ${examId}`);
    }

    // 1. Lọc danh sách câu hỏi trong đề
    const filter: Record<string, unknown> = { exam_id: examId };
    if (dto?.target_part) {
      filter.part_number = dto.target_part;
    } else if (dto?.target_parts && dto.target_parts.length > 0) {
      filter.part_number = { $in: dto.target_parts };
    }

    const examQuestions = await this.examQuestionModel
      .find(filter)
      .sort({ question_number: 1 })
      .populate<{ question_id: ToeicQuestionDocument }>('question_id')
      .exec();

    if (!examQuestions || examQuestions.length === 0) {
      throw new BadRequestException('Đề thi này chưa có câu hỏi nào để làm bài.');
    }

    // 2. Tạo phiên thi Attempt
    const attempt = await this.attemptModel.create({
      user_id: userId,
      exam_id: examId,
      attempt_type: dto?.attempt_type || (dto?.target_part ? 'PART_PRACTICE' : 'FULL_TEST'),
      target_part: dto?.target_part,
      target_parts: dto?.target_parts || [],
      total_questions: examQuestions.length,
      status: AttemptStatus.IN_PROGRESS,
      started_at: new Date(),
    });

    exam.total_attempts += 1;
    await exam.save();

    // 3. Chuẩn bị danh sách câu hỏi (ẩn đáp án đúng khi đang làm bài)
    const questionsPayload = examQuestions.map((eq) => {
      const q = eq.question_id as unknown as ToeicQuestionDocument;
      if (!q) return null;

      const questionOptions = (q.options || []) as ToeicQuestionOption[];

      return {
        exam_question_id: eq._id,
        question_id: q._id,
        question_number: eq.question_number,
        part_number: eq.part_number,
        group_index: eq.group_index,
        question_type: q.question_type,
        question_text_en: q.question_text_en,
        question_text_vi: q.question_text_vi,
        instruction_en: q.instruction_en,
        audio_media_id: q.audio_media_id,
        image_media_id: q.image_media_id,
        passage_id: q.passage_id,
        options: questionOptions.map((opt) => ({
          key: opt.key,
          text_en: opt.text_en,
          text_vi: opt.text_vi,
        })),
      };
    }).filter(Boolean);


    return {
      attempt_id: attempt._id,
      exam: {
        _id: exam._id,
        title: exam.title,
        code: exam.code,
        duration_minutes: exam.duration_minutes,
        total_questions: questionsPayload.length,
      },
      questions: questionsPayload,
    };
  }

  @ValidateObjectId()
  async submitExamAttempt(attemptId: string, userId: string, dto: SubmitExamAttemptDto) {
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
    dto.answers.forEach((ans) => {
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

      const selected = userAnswersMap.get(q._id.toString()) || '';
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
        selected_option: selected || null,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        is_skipped: isSkipped,
        confidence_level: 3,
      });
    }

    // Lưu từng câu trả lời của học viên
    if (savedAnswers.length > 0) {
      await this.answerModel.insertMany(savedAnswers);
    }

    // Tính điểm thang ETS 2024 (5 - 495 mỗi kỹ năng, Tổng 10 - 990)
    const scaledScores = ToeicScoringUtil.calculateTotalScore(listeningRawScore, readingRawScore);

    // Cập nhật Attempt
    attempt.status = AttemptStatus.SUBMITTED;
    attempt.submitted_at = new Date();
    attempt.total_time_seconds = dto.time_spent_seconds || 0;
    attempt.answered_questions = dto.answers.length;
    attempt.skipped_questions = skippedCount;
    attempt.correct_questions = correctCount;
    attempt.incorrect_questions = examQuestions.length - correctCount - skippedCount;
    attempt.listening_raw_score = listeningRawScore;
    attempt.reading_raw_score = readingRawScore;
    attempt.listening_scaled_score = scaledScores.listening_scaled;
    attempt.reading_scaled_score = scaledScores.reading_scaled;
    attempt.total_scaled_score = scaledScores.total_scaled;
    await attempt.save();

    // Phân tích từng Part (ToeicPartAnalysis)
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

    // Cập nhật Profile TOEIC của user
    await this.updateUserLearningProfile(userId, scaledScores.total_scaled, scaledScores.listening_scaled, scaledScores.reading_scaled);

    // Phát sự kiện RabbitMQ để User Service & Notification Service tiêu thụ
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
      timestamp: Date.now(),
    };

    try {
      await this.rabbitMQService.publish('lingosphere_exchange', 'exam.attempt.completed', eventPayload);
      this.logger.log(`Đã phát sự kiện RabbitMQ [exam.attempt.completed] cho user ${userId} - score ${scaledScores.total_scaled}`);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`Lỗi phát sự kiện RabbitMQ: ${msg}`);
    }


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

  // =========================================================================
  // 4. LEARNING PROFILE & HISTORY
  // =========================================================================

  async getMyLearningProfile(userId: string) {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_tests_taken: 0,
        best_score: 0,
        best_listening_score: 0,
        best_reading_score: 0,
        avg_score: 0,
        recent_trend: 'STABLE',
      });
    }

    const recentAttempts = await this.attemptModel
      .find({ user_id: userId, status: AttemptStatus.SUBMITTED })
      .sort({ submitted_at: -1 })
      .limit(5)
      .exec();

    return {
      profile,
      recent_attempts: recentAttempts,
    };
  }

  private async updateUserLearningProfile(userId: string, totalScore: number, listeningScore: number, readingScore: number) {
    let profile = await this.profileModel.findOne({ user_id: userId });
    if (!profile) {
      profile = await this.profileModel.create({
        user_id: userId,
        total_tests_taken: 1,
        best_score: totalScore,
        best_listening_score: listeningScore,
        best_reading_score: readingScore,
        avg_score: totalScore,
        avg_listening_score: listeningScore,
        avg_reading_score: readingScore,
        last_test_date: new Date(),
        recent_trend: 'IMPROVING',
      });
    } else {
      profile.total_tests_taken += 1;
      profile.best_score = Math.max(profile.best_score, totalScore);
      profile.best_listening_score = Math.max(profile.best_listening_score, listeningScore);
      profile.best_reading_score = Math.max(profile.best_reading_score, readingScore);
      profile.avg_score = Math.round((profile.avg_score * (profile.total_tests_taken - 1) + totalScore) / profile.total_tests_taken);
      profile.last_test_date = new Date();
      await profile.save();
    }
  }
}
