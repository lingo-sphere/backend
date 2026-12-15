// Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ exam-service.

import { Body, Controller, Delete, Get, Headers, Param, Post, Put, Query } from '@nestjs/common';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { CreateToeicExamDto } from '@apps/exam-service/src/dto/exam/create-toeic-exam.dto';
import { UpdateToeicExamDto } from '@apps/exam-service/src/dto/exam/update-toeic-exam.dto';
import { AddQuestionsToExamDto } from '@apps/exam-service/src/dto/exam/add-questions-to-exam.dto';
import { StartExamAttemptDto } from '@apps/exam-service/src/dto/attempt/start-exam-attempt.dto';
import { SubmitExamAttemptDto } from '@apps/exam-service/src/dto/attempt/submit-exam-attempt.dto';
import { SyncExamAnswersDto } from '@apps/exam-service/src/dto/attempt/sync-exam-answers.dto';
import { UpdateAttemptScoreDto } from '@apps/exam-service/src/dto/attempt/update-attempt-score.dto';
import { CreateToeicPartDto } from '@apps/exam-service/src/dto/part/create-toeic-part.dto';
import { CreateToeicPassageDto } from '@apps/exam-service/src/dto/passage/create-toeic-passage.dto';
import { CreateToeicQuestionDto } from '@apps/exam-service/src/dto/question/create-toeic-question.dto';

@Controller('exams')
export class ExamServiceController {
  constructor(private readonly examServiceService: ExamServiceService) {}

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
    @Query('isSystemPlacement') isSystemPlacement?: boolean,
    @Query('skillsEnabled') skillsEnabled?: string,
    @Query('isPublished') isPublished?: string,
  ) {
    return this.examServiceService.getAllExams(category, examType, releaseYear, isOfficial, isSystemPlacement, skillsEnabled, isPublished);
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
  async addQuestionsToExam(
    @Param('id') id: string,
    @Body() dto: AddQuestionsToExamDto,
    @Headers('x-user-id') editorId?: string,
  ) {
    return this.examServiceService.addQuestionsToExam(id, dto, editorId);
  }

  @Get(':id/lock-status')
  async getExamLockStatus(@Param('id') id: string) {
    return this.examServiceService.getExamLockStatus(id);
  }

  @Post(':id/edit-lock')
  async acquireExamEditLock(
    @Param('id') id: string,
    @Headers('x-user-id') editorId?: string,
    @Headers('x-user-name') editorName?: string,
    @Headers('x-user-email') editorEmail?: string,
  ) {
    let decodedName = editorName;
    if (decodedName) {
      try {
        decodedName = decodeURIComponent(decodedName);
      } catch {
        // Giữ nguyên nếu không phải chuỗi encoded
      }
    }
    return this.examServiceService.acquireEditLock(id, {
      editor_id: editorId || 'admin',
      editor_name: decodedName,
      editor_email: editorEmail,
    });
  }

  @Delete(':id/edit-lock')
  async releaseExamEditLock(
    @Param('id') id: string,
    @Headers('x-user-id') editorId?: string,
  ) {
    return this.examServiceService.releaseEditLock(id, editorId);
  }

  @Get('analytics/overview')
  async getAnalyticsOverview() {
    return this.examServiceService.getAnalyticsOverview();
  }

  @Get(':id')
  async getExamById(@Param('id') id: string) {
    return this.examServiceService.getExamById(id);
  }

  @Put(':id')
  async updateExam(
    @Param('id') id: string,
    @Body() dto: UpdateToeicExamDto,
    @Headers('x-user-id') editorId?: string,
  ) {
    return this.examServiceService.updateExam(id, dto, editorId);
  }

  @Delete(':id')
  async deleteExam(@Param('id') id: string, @Headers('x-user-id') editorId?: string) {
    return this.examServiceService.deleteExam(id, editorId);
  }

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

  @Put('attempts/:attemptId/sync-answers/:userId')
  async syncExamAnswers(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
    @Body() dto: SyncExamAnswersDto,
  ) {
    return this.examServiceService.syncExamAnswers(attemptId, userId, dto);
  }

  @Get(':id/active/:userId')
  async getActiveExamAttempt(
    @Param('id') id: string,
    @Param('userId') userId: string,
  ) {
    return this.examServiceService.getActiveExamAttempt(id, userId);
  }

  @Get('attempts/:attemptId/result/:userId')
  async getAttemptResult(
    @Param('attemptId') attemptId: string,
    @Param('userId') userId: string,
  ) {
    return this.examServiceService.getAttemptResult(attemptId, userId);
  }

  @Get('profile/my/:userId')
  async getMyLearningProfile(@Param('userId') userId: string) {
    return this.examServiceService.getMyLearningProfile(userId);
  }

  @Get('attempts/history/:userId')
  async getUserExamHistory(@Param('userId') userId: string) {
    return this.examServiceService.getUserExamHistory(userId);
  }

  @Get('admin/placement-attempts')
  async getAdminPlacementAttempts(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('minScore') minScore?: number,
    @Query('maxScore') maxScore?: number,
    @Query('scoreBrackets') scoreBrackets?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.examServiceService.getAdminPlacementAttempts({
      page,
      limit,
      search,
      minScore,
      maxScore,
      scoreBrackets,
      fromDate,
      toDate,
      sortBy,
      sortOrder,
    });
  }

  @Get('admin/toeic-attempts')
  async getAdminToeicAttempts(
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('examId') examId?: string,
    @Query('skills') skills?: string,
    @Query('minScore') minScore?: number,
    @Query('maxScore') maxScore?: number,
    @Query('scoreBrackets') scoreBrackets?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.examServiceService.getAdminToeicAttempts({
      page,
      limit,
      search,
      examId,
      skills,
      minScore,
      maxScore,
      scoreBrackets,
      fromDate,
      toDate,
      sortBy,
      sortOrder,
    });
  }

  @Get('admin/attempts/:attemptId/result')
  async getAdminAttemptResult(@Param('attemptId') attemptId: string) {
    return this.examServiceService.getAdminAttemptResult(attemptId);
  }

  @Get('admin/users/:userId/attempts')
  async getAdminUserAttempts(@Param('userId') userId: string) {
    return this.examServiceService.getAdminUserAttempts(userId);
  }

  @Put('admin/attempts/:attemptId/score')
  async updateAdminAttemptScore(
    @Param('attemptId') attemptId: string,
    @Body() dto: UpdateAttemptScoreDto,
    @Headers('x-user-id') adminId?: string,
    @Headers('x-user-email') adminEmail?: string,
    @Headers('x-user-name') adminName?: string,
  ) {
    return this.examServiceService.updateAdminAttemptScore(attemptId, dto, {
      user_id: adminId,
      email: adminEmail,
      full_name: adminName,
    });
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.examServiceService.resetUserData(userId);
  }
}
