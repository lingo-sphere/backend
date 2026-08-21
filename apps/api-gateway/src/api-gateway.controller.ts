import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, User, UserRole, IUser } from '@libs/common/src';

@Controller()
export class ApiGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Public()
  @Get()
  getLandingPage(@Res() res: Response) {
    return res.render('index', {
      title: 'LingoSphere Platform - Microservices API Gateway',
      totalServices: 13,
    });
  }

  @Public()
  @ResponseMessage('Kiểm tra trạng thái sức khỏe toàn bộ Microservices thành công')
  @Get('health')
  async healthCheck() {
    return this.apiGatewayService.getSystemHealth();
  }

  @Public()
  @ResponseMessage('Đăng ký tài khoản thành công')
  @Post('auth/register')
  async register(
    @Body() body: any,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/register', body, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @ResponseMessage('Đăng nhập thành công')
  @Post('auth/login')
  async login(
    @Body() body: any,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/login', body, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @Public()
  @ResponseMessage('Cấp mới Token thành công')
  @Post('auth/refresh')
  async refreshToken(
    @Req() req: Request,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token;
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/refresh', { refresh_token: refreshToken }, headers);
    if (result && result.refresh_token) {
      res.cookie('refresh_token', result.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    return result;
  }

  @ResponseMessage('Đăng xuất thành công')
  @Post('auth/logout')
  async logout(
    @Req() req: Request,
    @Headers() headers: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token;
    const result = await this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/logout', { refresh_token: refreshToken }, headers);
    res.clearCookie('refresh_token');
    return result;
  }

  @Public()
  @ResponseMessage('Gửi yêu cầu đặt lại mật khẩu thành công')
  @Post('auth/forgot-password')
  async forgotPassword(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/forgot-password', body, headers);
  }

  @Public()
  @ResponseMessage('Đặt lại mật khẩu thành công')
  @Post('auth/reset-password')
  async resetPassword(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', '/auth/reset-password', body, headers);
  }

  @ResponseMessage('Đổi mật khẩu thành công')
  @Post('auth/change-password/:userId')
  async changePassword(@Param('userId') userId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'POST', `/auth/change-password/${userId}`, body, headers);
  }

  @ResponseMessage('Lấy thông tin tài khoản thành công')
  @Get(['auth/me', 'auth/account'])
  async getMe(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('auth', 'GET', `/auth/me/${user.user_id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Test Hello World từ User Service qua Gateway')
  @Get('users/hello')
  async getHelloUser(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', '/users/hello', undefined, headers);
  }

  @ResponseMessage('Lấy thông tin hồ sơ người dùng thành công')
  @Get('users/profile')
  async getMyProfile(@User() user: IUser, @Headers() headers: any) {
    const customHeaders = {
      ...headers,
      'x-user-email': user?.email,
    };
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${user.user_id}`, undefined, customHeaders);
  }

  @ResponseMessage('Lấy thông tin hồ sơ theo ID thành công')
  @Get('users/profile/:userId')
  async getProfileById(@Param('userId') userId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/profile/${userId}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật hồ sơ người dùng thành công')
  @Put('users/profile')
  async updateMyProfile(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/profile/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy cài đặt người dùng thành công')
  @Get('users/settings')
  async getMySettings(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/settings/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật cài đặt người dùng thành công')
  @Put('users/settings')
  async updateMySettings(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'PUT', `/users/settings/${user.user_id}`, body, headers);
  }

  @ResponseMessage('Lấy thông tin Gamification thành công')
  @Get('users/gamification')
  async getMyGamification(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'GET', `/users/gamification/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cộng điểm XP thành công')
  @Post('users/gamification/xp')
  async addXp(@User() user: IUser, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('user', 'POST', `/users/gamification/${user.user_id}/xp`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo khóa học thành công')
  @Post('courses')
  async createCourse(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học thành công')
  @Get('courses')
  async getAllCourses(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get('courses/:id')
  async getCourseById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy toàn bộ cây chương trình học thành công')
  @Get('courses/:id/curriculum')
  async getCourseCurriculum(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}/curriculum`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật khóa học thành công')
  @Put('courses/:id')
  async updateCourse(@Param('id') id: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Xóa khóa học thành công')
  @Delete('courses/:id')
  async deleteCourse(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/${id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chương học mới thành công')
  @Post('courses/:courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/modules`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chương học thành công')
  @Get('courses/:courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/modules`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa chương học thành công')
  @Delete('courses/modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/modules/${moduleId}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài học/video bài giảng mới thành công')
  @Post('courses/:courseId/modules/:moduleId/lessons')
  async createLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() body: any,
    @Headers() headers: any,
  ) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/modules/${moduleId}/lessons`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài học/video của chương thành công')
  @Get('courses/modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/modules/${moduleId}/lessons`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài học/video thành công')
  @Get('courses/lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật bài học/video thành công')
  @Put('courses/lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/lessons/${lessonId}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa bài học thành công')
  @Delete('courses/lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @ResponseMessage('Đăng ký khóa học thành công')
  @Post('progress/enroll')
  async enrollCourse(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', '/progress/enroll', body, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('progress/lessons/complete')
  async completeLesson(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'POST', '/progress/lessons/complete', body, headers);
  }

  @ResponseMessage('Lấy tiến độ học tập thành công')
  @Get('progress/courses')
  async getMyProgress(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/courses/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Lấy nhật ký XP thành công')
  @Get('progress/xp-logs')
  async getMyXpLogs(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('progress', 'GET', `/progress/xp-logs/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo đề thi thành công')
  @Post('exams')
  async createExam(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', '/exams', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách đề thi thành công')
  @Get('exams')
  async getAllExams(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', '/exams', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết đề thi thành công')
  @Get('exams/:id')
  async getExamById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/${id}`, undefined, headers);
  }

  @ResponseMessage('Bắt đầu làm bài thi thành công')
  @Post('exams/:id/start')
  async startExamAttempt(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/${id}/start`, undefined, headers);
  }

  @ResponseMessage('Nộp bài thi thành công')
  @Post('exams/attempts/:attemptId/submit')
  async submitExamAttempt(@Param('attemptId') attemptId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'POST', `/exams/attempts/${attemptId}/submit`, body, headers);
  }

  @ResponseMessage('Lấy lịch sử làm bài thi thành công')
  @Get('exams/attempts/history')
  async getMyExamAttempts(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('exam', 'GET', `/exams/attempts/history/${user.user_id}`, undefined, headers);
  }

  // ==================== MEDIA SERVICE (CLOUDFLARE R2) ====================
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tải lên file media lên Cloudflare R2 thành công')
  @Post('media/upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadMedia(
    @UploadedFile() file: Express.Multer.File,
    @Body() body: any,
    @Headers() headers: any,
  ) {
    return this.apiGatewayService.forwardUpload('media', '/media/upload', file, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo URL tải lên trực tiếp Cloudflare R2 thành công')
  @Post('media/presigned-url')
  async getPresignedUploadUrl(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('media', 'POST', '/media/presigned-url', body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy thông tin dung lượng sử dụng Cloudflare R2 thành công')
  @Get('media/storage-usage')
  async getMediaStorageUsage(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('media', 'GET', '/media/storage-usage', undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa file media thành công')
  @Delete('media/:id')
  async deleteMediaFile(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('media', 'DELETE', `/media/${id}`, undefined, headers);
  }

  // ==================== NOTIFICATION SERVICE ====================
  @ResponseMessage('Lấy danh sách thông báo thành công')
  @Get('notifications/my')
  async getMyNotifications(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'GET', `/notifications/my/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Đánh dấu thông báo đã đọc thành công')
  @Put('notifications/:id/read')
  async markNotificationAsRead(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'PUT', `/notifications/${id}/read`, undefined, headers);
  }

  @ResponseMessage('Đánh dấu tất cả thông báo đã đọc thành công')
  @Put('notifications/my/read-all')
  async markAllNotificationsAsRead(@User() user: IUser, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('notification', 'PUT', `/notifications/my/${user.user_id}/read-all`, undefined, headers);
  }
}
