import { Body, Controller, Delete, Get, Headers, Param, Post, Put } from '@nestjs/common';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, Roles, UserRole } from '@libs/common/src';

@Controller('courses')
export class CourseGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo khóa học thành công')
  @Post()
  async createCourse(@Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses', body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học thành công')
  @Get()
  async getAllCourses(@Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses', undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get(':id')
  async getCourseById(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy toàn bộ cây chương trình học thành công')
  @Get(':id/curriculum')
  async getCourseCurriculum(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}/curriculum`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật khóa học thành công')
  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/${id}`, body, headers);
  }

  @Roles(UserRole.ADMIN)
  @ResponseMessage('Xóa khóa học thành công')
  @Delete(':id')
  async deleteCourse(@Param('id') id: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/${id}`, undefined, headers);
  }

  // ==================== MODULES ====================
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo chương học mới thành công')
  @Post(':courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/modules`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chương học thành công')
  @Get(':courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/modules`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa chương học thành công')
  @Delete('modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/modules/${moduleId}`, undefined, headers);
  }

  // ==================== LESSONS ====================
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo bài học/video bài giảng mới thành công')
  @Post(':courseId/modules/:moduleId/lessons')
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
  @Get('modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/modules/${moduleId}/lessons`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài học/video thành công')
  @Get('lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật bài học/video thành công')
  @Put('lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/lessons/${lessonId}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa bài học thành công')
  @Delete('lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  // ==================== LESSON QUESTIONS & QUIZ ====================
  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo câu hỏi bài học thành công')
  @Post('lessons/:lessonId/questions')
  async createLessonQuestion(@Param('lessonId') lessonId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/questions`, body, headers);
  }

  @ResponseMessage('Lấy danh sách câu hỏi bài học thành công')
  @Get('lessons/:lessonId/questions')
  async getLessonQuestions(@Param('lessonId') lessonId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}/questions`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật câu hỏi bài học thành công')
  @Put('questions/:questionId')
  async updateLessonQuestion(@Param('questionId') questionId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/questions/${questionId}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa câu hỏi bài học thành công')
  @Delete('questions/:questionId')
  async deleteLessonQuestion(@Param('questionId') questionId: string, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/questions/${questionId}`, undefined, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/:lessonId/complete')
  async completeCourseLesson(@Param('lessonId') lessonId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/complete`, body, headers);
  }

  @ResponseMessage('Nộp bài trắc nghiệm bài học thành công')
  @Post('lessons/:lessonId/quiz/submit')
  async submitCourseLessonQuiz(@Param('lessonId') lessonId: string, @Body() body: any, @Headers() headers: any) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/quiz/submit`, body, headers);
  }
}
