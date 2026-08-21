import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ProgressServiceService } from '@apps/progress-service/src/progress-service.service';
import { CompleteLessonDto, EnrollCourseDto } from '@apps/progress-service/src/dto/progress.dto';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('progress')
export class ProgressServiceController {
  constructor(private readonly progressServiceService: ProgressServiceService) {}

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('enroll')
  async enrollCourse(@Body() dto: EnrollCourseDto, @User() user: IUser) {
    return this.progressServiceService.enrollCourse(user?.user_id, dto);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/complete')
  async completeLesson(@Body() dto: CompleteLessonDto, @User() user: IUser) {
    return this.progressServiceService.completeLesson(user?.user_id, dto);
  }

  @ResponseMessage('Lấy tiến độ học tập thành công')
  @Get('courses/:userId')
  async getUserProgress(@Param('userId') userId: string) {
    return this.progressServiceService.getUserProgress(userId);
  }

  @ResponseMessage('Lấy nhật ký XP thành công')
  @Get('xp-logs/:userId')
  async getUserXpLogs(@Param('userId') userId: string) {
    return this.progressServiceService.getUserXpLogs(userId);
  }
}
