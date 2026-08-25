import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { CompleteLessonDto, EnrollCourseDto, EstablishBaselineDto, SubmitChallengeDto, SubmitFinalTestDto, SubmitPostMiniDto } from '@apps/progress-service/src/dto/progress.dto';
import { ExplainTestMistakesDto } from '@apps/progress-service/src/dto/explain-mistakes.dto';
import { ResponseMessage } from '@libs/common/src';


@Controller('progress')
export class ProgressServiceController {
  constructor(private readonly progressServiceService: ProgressServiceService) {}

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('enroll/:userId')
  async enrollCourse(@Param('userId') userId: string, @Body() dto: EnrollCourseDto) {
    return this.progressServiceService.enrollCourse(userId, dto);
  }

  @ResponseMessage('Thiết lập mốc năng lực ban đầu (Baseline) thành công')
  @Post('courses/:courseId/baseline/:userId')
  async establishBaseline(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: EstablishBaselineDto,
  ) {
    return this.progressServiceService.establishBaseline(userId, courseId, dto);
  }

  @ResponseMessage('Lấy chi tiết tiến độ khóa học & các chương thành công')
  @Get('courses/:courseId/detail/:userId')
  async getCourseProgressDetail(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.getCourseProgressDetail(userId, courseId);
  }

  @ResponseMessage('Lấy biểu đồ tăng trưởng năng lực thành công')
  @Get('courses/:courseId/growth-chart/:userId')
  async getGrowthChart(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
  ) {
    return this.progressServiceService.getGrowthChart(userId, courseId);
  }

  @ResponseMessage('Nộp bài Challenge Test đầu chương thành công')
  @Post('courses/:courseId/modules/:moduleId/challenge/:userId')
  async submitModuleChallenge(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitChallengeDto,
  ) {
    return this.progressServiceService.submitModuleChallenge(userId, courseId, moduleId, dto);
  }

  @ResponseMessage('Nộp bài Post-mini Test cuối chương thành công')
  @Post('courses/:courseId/modules/:moduleId/post-mini/:userId')
  async submitModulePostMini(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitPostMiniDto,
  ) {
    return this.progressServiceService.submitModulePostMini(userId, courseId, moduleId, dto);
  }

  @ResponseMessage('Nộp bài Final Test tốt nghiệp khóa học thành công')
  @Post('courses/:courseId/final-test/:userId')
  async submitCourseFinalTest(
    @Param('courseId') courseId: string,
    @Param('userId') userId: string,
    @Body() dto: SubmitFinalTestDto,
  ) {
    return this.progressServiceService.submitCourseFinalTest(userId, courseId, dto);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete/:userId')
  async completeLesson(@Param('userId') userId: string, @Body() dto: CompleteLessonDto) {
    return this.progressServiceService.completeLesson(userId, dto);
  }

  @ResponseMessage('Lấy danh sách tiến độ các khóa học thành công')
  @Get('courses/:userId')
  async getUserProgress(@Param('userId') userId: string) {
    return this.progressServiceService.getUserProgress(userId);
  }

  // =========================================================================
  // TEACHER PORTAL & AI ERROR EXPLANATION
  // =========================================================================

  @ResponseMessage('Lấy danh sách tiến độ toàn bộ học viên trong khóa học thành công')
  @Get('teacher/courses/:courseId/students')
  async getCourseStudentsProgress(@Param('courseId') courseId: string) {
    return this.progressServiceService.getCourseStudentsProgress(courseId);
  }

  @ResponseMessage('AI phân tích và giải thích chi tiết câu sai thành công')
  @Post('courses/:courseId/explain-errors/:userId')
  async explainTestMistakes(
    @Param('userId') userId: string,
    @Param('courseId') courseId: string,
    @Body() dto: ExplainTestMistakesDto,
  ) {
    return this.progressServiceService.explainTestMistakes(userId, courseId, dto);
  }
}


