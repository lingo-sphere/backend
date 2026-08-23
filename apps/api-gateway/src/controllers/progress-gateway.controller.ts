import { Body, Controller, Get, Headers, Post } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('progress')
export class ProgressGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('enroll')
  async enrollCourse(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', '/progress/enroll', body, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete')
  async completeLesson(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', '/progress/lessons/complete', body, headers);
  }

  @ResponseMessage('Lấy tiến độ học tập thành công')
  @Get('courses')
  async getMyProgress(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy nhật ký XP thành công')
  @Get('xp-logs')
  async getMyXpLogs(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/xp-logs/${user.user_id}`, undefined, headers);
  }
}
