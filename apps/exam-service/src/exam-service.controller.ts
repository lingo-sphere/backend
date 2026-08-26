import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { CreateToeicExamDto, StartExamAttemptDto, SubmitExamAttemptDto, UpdateToeicExamDto } from '@apps/exam-service/src/dto/toeic-exam.dto';
import { AddQuestionsToExamDto, CreateToeicPassageDto, CreateToeicQuestionDto } from '@apps/exam-service/src/dto/toeic-question.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/toeic-part.dto';

@Controller('exams')
export class ExamServiceController {
  constructor(private readonly examServiceService: ExamServiceService) {}

  // =========================================================================
  // 1. EXAM MANAGEMENT
  // =========================================================================

  @Post()
  async createExam(@Body() dto: CreateToeicExamDto) {
    return this.examServiceService.createExam(dto);
  }

  @Get()
  async getAllExams(
    @Query('category') category?: string,
    @Query('examType') examType?: string,
    @Query('releaseYear') releaseYear?: number,
    @Query('isOfficial') isOfficial?: boolean,
  ) {
    return this.examServiceService.getAllExams(category, examType, releaseYear, isOfficial);
  }

  @Get('parts')
  async getAllParts() {
    return this.examServiceService.getAllParts();
  }

  @Post('parts')
  async createPart(@Body() dto: CreateToeicPartDto) {
    return this.examServiceService.createPart(dto);
  }

  @Post('passages')
  async createPassage(@Body() dto: CreateToeicPassageDto) {
    return this.examServiceService.createPassage(dto);
  }

  @Post('questions')
  async createQuestion(@Body() dto: CreateToeicQuestionDto) {
    return this.examServiceService.createQuestion(dto);
  }

  @Post(':id/questions')
  async addQuestionsToExam(@Param('id') id: string, @Body() dto: AddQuestionsToExamDto) {
    return this.examServiceService.addQuestionsToExam(id, dto);
  }

  @Get(':id')
  async getExamById(@Param('id') id: string) {
    return this.examServiceService.getExamById(id);
  }

  @Put(':id')
  async updateExam(@Param('id') id: string, @Body() dto: UpdateToeicExamDto) {
    return this.examServiceService.updateExam(id, dto);
  }

  @Delete(':id')
  async deleteExam(@Param('id') id: string) {
    return this.examServiceService.deleteExam(id);
  }

  // =========================================================================
  // 2. EXAM ATTEMPTS & TAKING
  // =========================================================================

  @Post(':id/start/:userId')
  async startExamAttempt(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @Body() dto?: StartExamAttemptDto,
  ) {
    return this.examServiceService.startExamAttempt(id, userId, dto);
  }

  @Post('attempts/:attemptId/submit/:userId')
  async submitExamAttempt(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitExamAttemptDto,
  ) {
    return this.examServiceService.submitExamAttempt(attemptId, userId, dto);
  }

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

  @Get('profile/my/:userId')
  async getMyLearningProfile(@Param('userId') userId: string) {
    return this.examServiceService.getMyLearningProfile(userId);
  }
}
