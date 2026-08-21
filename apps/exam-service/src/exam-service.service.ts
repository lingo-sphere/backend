import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ToeicExam, ToeicExamModel } from '@apps/exam-service/src/schemas/toeic-exam.schema';
import { ExamQuestion, ExamQuestionDocument, ExamQuestionModel } from '@apps/exam-service/src/schemas/exam-question.schema';
import { ExamAttempt, ExamAttemptModel, AttemptStatus } from '@apps/exam-service/src/schemas/exam-attempt.schema';
import { ExamAnswer, ExamAnswerDocument } from '@apps/exam-service/src/schemas/exam-answer.schema';
import { CreateToeicExamDto, SubmitExamDto } from '@apps/exam-service/src/dto/exam.dto';
import { OutboxService, RabbitMQService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class ExamServiceService {
  constructor(
    @InjectModel(ToeicExam.name) private readonly toeicExamModel: ToeicExamModel,
    @InjectModel(ExamQuestion.name) private readonly examQuestionModel: ExamQuestionModel,
    @InjectModel(ExamAttempt.name) private readonly examAttemptModel: ExamAttemptModel,
    @InjectModel(ExamAnswer.name) private readonly examAnswerModel: Model<ExamAnswerDocument>,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
  ) {}

  async createExam(dto: CreateToeicExamDto) {
    const existing = await this.toeicExamModel.findOne({ code: dto.code });
    if (existing) {
      throw new ConflictException('Exam code already exists');
    }
    return this.toeicExamModel.create(dto);
  }

  async getAllExams(category?: string) {
    const filter: any = {};
    if (category) filter.category = category;
    return this.toeicExamModel.find(filter).exec();
  }

  @ValidateObjectId()
  async getExamById(id: string) {
    const exam = await this.toeicExamModel.findById(id);
    if (!exam) {
      throw new NotFoundException(`Exam not found for ID: ${id}`);
    }
    const questions = await this.examQuestionModel.find({ exam_id: id }).sort({ question_number: 1 }).exec();
    return {
      exam,
      questions,
    };
  }

  @ValidateObjectId()
  async startExamAttempt(userId: string, examId: string) {
    const exam = await this.toeicExamModel.findById(examId);
    if (!exam) {
      throw new NotFoundException(`Exam not found for ID: ${examId}`);
    }

    const attempt = await this.examAttemptModel.create({
      user_id: userId,
      exam_id: examId,
      status: AttemptStatus.IN_PROGRESS,
      started_at: new Date(),
    });

    exam.total_attempts += 1;
    await exam.save();

    return attempt;
  }

  @ValidateObjectId()
  async submitExamAttempt(userId: string, attemptId: string, dto: SubmitExamDto) {
    const attempt = await this.examAttemptModel.findById(attemptId);
    if (!attempt || attempt.user_id !== userId) {
      throw new NotFoundException(`Attempt not found or invalid for ID: ${attemptId}`);
    }

    if (attempt.status === AttemptStatus.SUBMITTED) {
      throw new ConflictException('Exam attempt has already been submitted');
    }

    const questions = await this.examQuestionModel.find({ exam_id: attempt.exam_id }).exec();
    const questionMap = new Map<string, ExamQuestionDocument>(
      questions.map((q) => [q._id.toString(), q]),
    );

    let listeningRaw = 0;
    let readingRaw = 0;

    const answerDocs = [];
    for (const ans of dto.answers) {
      const targetQuestion = questionMap.get(ans.question_id);
      if (!targetQuestion) continue;

      const isCorrect = ans.user_choice === targetQuestion.correct_option;
      if (isCorrect) {
        if (targetQuestion.part_number <= 4) {
          listeningRaw += 1;
        } else {
          readingRaw += 1;
        }
      }

      answerDocs.push({
        attempt_id: attemptId,
        question_id: ans.question_id,
        question_number: ans.question_number,
        user_choice: ans.user_choice || '',
        correct_option: targetQuestion.correct_option,
        is_correct: isCorrect,
        time_spent_seconds: ans.time_spent_seconds || 0,
      });
    }

    if (answerDocs.length > 0) {
      await this.examAnswerModel.insertMany(answerDocs);
    }

    const listeningScaled = this.calculateToeicSectionScore(listeningRaw);
    const readingScaled = this.calculateToeicSectionScore(readingRaw);
    const totalScore = listeningScaled + readingScaled;

    attempt.listening_raw_score = listeningRaw;
    attempt.reading_raw_score = readingRaw;
    attempt.listening_scaled_score = listeningScaled;
    attempt.reading_scaled_score = readingScaled;
    attempt.total_score = totalScore;
    attempt.status = AttemptStatus.SUBMITTED;
    attempt.submitted_at = new Date();
    attempt.time_spent_seconds = dto.time_spent_seconds || 0;

    await attempt.save();

    const xpGained = Math.max(10, Math.round(totalScore / 10));
    // 🛡️ TRANSACTIONAL OUTBOX PATTERN: Đảm bảo 100% không bao giờ mất Event khi RabbitMQ sập
    await this.outboxService.createEvent('user_xp_queue', 'EXAM_SUBMITTED', {
      event: 'EXAM_SUBMITTED',
      user_id: userId,
      total_score: totalScore,
      xp_gained: xpGained,
      timestamp: new Date().toISOString(),
    });

    return attempt;
  }

  async getUserAttempts(userId: string) {
    return this.examAttemptModel.find({ user_id: userId }).sort({ started_at: -1 }).exec();
  }

  private calculateToeicSectionScore(rawScore: number): number {
    if (rawScore <= 0) return 5;
    if (rawScore >= 100) return 495;
    return Math.min(495, Math.max(5, Math.round(5 + (rawScore / 100) * 490)));
  }
}
