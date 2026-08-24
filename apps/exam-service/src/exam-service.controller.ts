import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { CreateToeicExamDto, StartExamAttemptDto, SubmitExamAttemptDto, UpdateToeicExamDto } from '@apps/exam-service/src/dto/toeic-exam.dto';
import { AddQuestionsToExamDto, CreateToeicPassageDto, CreateToeicQuestionDto } from '@apps/exam-service/src/dto/toeic-question.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/toeic-part.dto';
import { ResponseMessage } from '@libs/common/src';

@Controller('exams')
export class ExamServiceController {
  constructor(private readonly examServiceService: ExamServiceService) {}

  // =========================================================================
  // 1. EXAM MANAGEMENT
  // =========================================================================

  @ResponseMessage('Tạo đề thi mới thành công')
  @Post()
  async createExam(@Body() dto: CreateToeicExamDto) {
    return this.examServiceService.createExam(dto);
  }

  @ResponseMessage('Lấy danh sách đề thi thành công')
  @Get()
  async getAllExams(
    @Query('category') category?: string,
    @Query('examType') examType?: string,
    @Query('releaseYear') releaseYear?: number,
    @Query('isOfficial') isOfficial?: boolean,
  ) {
    return this.examServiceService.getAllExams(category, examType, releaseYear, isOfficial);
  }

  @ResponseMessage('Lấy danh sách TOEIC Parts thành công')
  @Get('parts')
  async getAllParts() {
    return this.examServiceService.getAllParts();
  }

  @ResponseMessage('Tạo TOEIC Part mới thành công')
  @Post('parts')
  async createPart(@Body() dto: CreateToeicPartDto) {
    return this.examServiceService.createPart(dto);
  }

  @ResponseMessage('Tạo đoạn văn/bài đọc TOEIC thành công')
  @Post('passages')
  async createPassage(@Body() dto: CreateToeicPassageDto) {
    return this.examServiceService.createPassage(dto);
  }

  @ResponseMessage('Tạo câu hỏi TOEIC mới vào Ngân hàng câu hỏi thành công')
  @Post('questions')
  async createQuestion(@Body() dto: CreateToeicQuestionDto) {
    return this.examServiceService.createQuestion(dto);
  }

  @ResponseMessage('Gắn câu hỏi vào đề thi thành công')
  @Post(':id/questions')
  async addQuestionsToExam(@Param('id') id: string, @Body() dto: AddQuestionsToExamDto) {
    return this.examServiceService.addQuestionsToExam(id, dto);
  }

  @ResponseMessage('Lấy chi tiết đề thi thành công')
  @Get(':id')
  async getExamById(@Param('id') id: string) {
    return this.examServiceService.getExamById(id);
  }

  @ResponseMessage('Cập nhật đề thi thành công')
  @Put(':id')
  async updateExam(@Param('id') id: string, @Body() dto: UpdateToeicExamDto) {
    return this.examServiceService.updateExam(id, dto);
  }

  @ResponseMessage('Xóa đề thi thành công')
  @Delete(':id')
  async deleteExam(@Param('id') id: string) {
    return this.examServiceService.deleteExam(id);
  }

  // =========================================================================
  // 2. EXAM ATTEMPTS & TAKING
  // =========================================================================

  @ResponseMessage('Bắt đầu làm bài thi thành công')
  @Post(':id/start/:userId')
  async startExamAttempt(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() dto?: StartExamAttemptDto,
  ) {
    return this.examServiceService.startExamAttempt(id, userId, dto);
  }

  @ResponseMessage('Nộp bài thi & chấm điểm ETS 2024 thành công')
  @Post('attempts/:attemptId/submit/:userId')
  async submitExamAttempt(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitExamAttemptDto,
  ) {
    return this.examServiceService.submitExamAttempt(attemptId, userId, dto);
  }

  @ResponseMessage('Lấy chi tiết kết quả bài thi thành công')
  @Get('attempts/:attemptId/result/:userId')
  async getAttemptResult(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
  ) {
    return this.examServiceService.getAttemptResult(attemptId, userId);
  }

  // =========================================================================
  // 3. LEARNING PROFILE
  // =========================================================================

  @ResponseMessage('Lấy hồ sơ năng lực TOEIC thành công')
  @Get('profile/my/:userId')
  async getMyLearningProfile(@Param('userId') userId: string) {
    return this.examServiceService.getMyLearningProfile(userId);
  }
}
