import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';
import { CreateToeicExamDto, SubmitExamDto } from '@apps/exam-service/src/dto/exam.dto';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('exams')
export class ExamServiceController {
  constructor(private readonly examServiceService: ExamServiceService) {}

  @ResponseMessage('Tạo đề thi thành công')
  @Post()
  async createExam(@Body() dto: CreateToeicExamDto) {
    return this.examServiceService.createExam(dto);
  }

  @ResponseMessage('Lấy danh sách đề thi thành công')
  @Get()
  async getAllExams(@Query('category') category?: string) {
    return this.examServiceService.getAllExams(category);
  }

  @ResponseMessage('Lấy chi tiết đề thi thành công')
  @Get(':id')
  async getExamById(@Param('id') id: string) {
    return this.examServiceService.getExamById(id);
  }

  @ResponseMessage('Bắt đầu làm bài thi thành công')
  @Post(':id/start')
  async startExamAttempt(@Param('id') examId: string, @User() user: IUser) {
    return this.examServiceService.startExamAttempt(user?.user_id, examId);
  }

  @ResponseMessage('Nộp bài thi thành công')
  @Post('attempts/:attemptId/submit')
  async submitExamAttempt(
    @Param('attemptId') attemptId: string,
    @Body() dto: SubmitExamDto,
    @User() user: IUser,
  ) {
    return this.examServiceService.submitExamAttempt(user?.user_id, attemptId, dto);
  }

  @ResponseMessage('Lấy lịch sử làm bài thi thành công')
  @Get('attempts/history/:userId')
  async getUserAttempts(@Param('userId') userId: string) {
    return this.examServiceService.getUserAttempts(userId);
  }
}
