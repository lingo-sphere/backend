/**
 * @file progress-gateway.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ progress-gateway
 */

import { Body, Controller, Get, Headers, Param, Post, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('progress')
export class ProgressGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('enroll')
  async enrollCourse(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/enroll/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Thiết lập mốc năng lực ban đầu (Baseline) thành công')
  @Post('courses/:courseId/baseline')
  async establishBaseline(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/baseline/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy chi tiết tiến độ khóa học & các chương thành công')
  @Get('courses/:courseId/detail')
  async getCourseProgressDetail(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/detail/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy biểu đồ tăng trưởng năng lực thành công')
  @Get('courses/:courseId/growth-chart')
  async getGrowthChart(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${courseId}/growth-chart/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Nộp bài Challenge Test đầu chương thành công')
  @Post('courses/:courseId/modules/:moduleId/challenge')
  async submitModuleChallenge(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/modules/${moduleId}/challenge/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài Post-mini Test cuối chương thành công')
  @Post('courses/:courseId/modules/:moduleId/post-mini')
  async submitModulePostMini(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/modules/${moduleId}/post-mini/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Nộp bài Final Test tốt nghiệp khóa học thành công')
  @Post('courses/:courseId/final-test')
  async submitCourseFinalTest(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/final-test/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete')
  async completeLesson(
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/lessons/complete/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy tiến độ học tập thành công')
  @Get('courses')
  async getMyProgress(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy danh sách tiến độ toàn bộ học viên trong khóa học thành công')
  @Get('teacher/courses/:courseId/students')
  async getCourseStudentsProgress(
    @Param('courseId') courseId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/teacher/courses/${courseId}/students`, undefined, headers);
  }

  @ResponseMessage('AI phân tích và giải thích chi tiết câu sai thành công')
  @Post('courses/:courseId/explain-errors')
  async explainTestMistakes(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', `/progress/courses/${courseId}/explain-errors/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy dữ liệu giám sát hệ thống BetterStack thành công')
  @Get('monitoring/betterstack')
  async getBetterStackMonitoring(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const path = queryString
      ? `/progress/monitoring/betterstack?${queryString}`
      : '/progress/monitoring/betterstack';
    return this.apiGatewayService.forwardRequest('progress', 'GET', path, undefined, headers);
  }

  @ResponseMessage('Lấy dữ liệu phân tích sản phẩm PostHog thành công')
  @Get('analytics/posthog')
  async getPostHogAnalytics(
    @Query() query: Record<string, string>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const path = queryString
      ? `/progress/analytics/posthog?${queryString}`
      : '/progress/analytics/posthog';
    return this.apiGatewayService.forwardRequest('progress', 'GET', path, undefined, headers);
  }
}
