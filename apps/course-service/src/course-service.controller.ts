import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { CreateCourseDto, UpdateCourseDto } from '@apps/course-service/src/dto/create-course.dto';
import { CreateLessonDto, CreateModuleDto, UpdateLessonDto } from '@apps/course-service/src/dto/module-lesson.dto';
import {
  CompleteLessonDto,
  CreateLessonQuestionDto,
  SubmitLessonQuizDto,
  UpdateLessonQuestionDto,
} from '@apps/course-service/src/dto/lesson-question.dto';
import { ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('courses')
export class CourseServiceController {
  constructor(private readonly courseServiceService: CourseServiceService) {}

  // =========================================================================
  // COURSE ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo khóa học thành công')
  @Post()
  async createCourse(@Body() dto: CreateCourseDto, @User() user: IUser) {
    return this.courseServiceService.createCourse(dto, user?.user_id);
  }

  @ResponseMessage('Lấy danh sách khóa học thành công')
  @Get()
  async getAllCourses(
    @Query('category') category?: string,
    @Query('targetScore') targetScore?: number,
    @Query('approval_status') approvalStatus?: string,
  ) {
    return this.courseServiceService.getAllCourses(category, targetScore, approvalStatus);
  }

  @ResponseMessage('Lấy danh sách khóa học do giáo viên phụ trách thành công')
  @Get('teacher/my-courses/:teacherId')
  async getTeacherCourses(@Param('teacherId') teacherId: string) {
    return this.courseServiceService.getTeacherCourses(teacherId);
  }

  @ResponseMessage('Cập nhật trạng thái phê duyệt khóa học thành công')
  @Patch(':id/approval-status')
  async updateCourseApprovalStatus(
    @Param('id') id: string,
    @Body() dto: { approval_status: string; rejection_reason?: string },
  ) {
    return this.courseServiceService.updateCourseApprovalStatus(id, dto.approval_status, dto.rejection_reason);
  }

  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get(':id')
  async getCourseById(@Param('id') id: string) {
    return this.courseServiceService.getCourseById(id);
  }

  @ResponseMessage('Lấy cấu trúc chương trình học của khóa học thành công')
  @Get(':id/curriculum')
  async getCourseCurriculum(@Param('id') id: string) {
    return this.courseServiceService.getCourseCurriculum(id);
  }

  @ResponseMessage('Cập nhật khóa học thành công')
  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.courseServiceService.updateCourse(id, dto);
  }

  @ResponseMessage('Xóa khóa học thành công')
  @Delete(':id')
  async deleteCourse(@Param('id') id: string) {
    return this.courseServiceService.deleteCourse(id);
  }

  // =========================================================================
  // MODULE (CHƯƠNG HỌC) ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo chương học thành công')
  @Post(':courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() dto: CreateModuleDto) {
    return this.courseServiceService.createModule(courseId, dto);
  }

  @ResponseMessage('Lấy danh sách chương học thành công')
  @Get(':courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string) {
    return this.courseServiceService.getCourseModules(courseId);
  }

  @ResponseMessage('Xóa chương học thành công')
  @Delete('modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.deleteModule(moduleId);
  }

  // =========================================================================
  // LESSON & VIDEO (BÀI HỌC & VIDEO BÀI GIẢNG) ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo bài học/video thành công')
  @Post(':courseId/modules/:moduleId/lessons')
  async createLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: CreateLessonDto,
  ) {
    return this.courseServiceService.createLesson(courseId, moduleId, dto);
  }

  @ResponseMessage('Lấy danh sách bài học của chương thành công')
  @Get('modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.getModuleLessons(moduleId);
  }

  @ResponseMessage('Lấy chi tiết bài học thành công')
  @Get('lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.getLessonById(lessonId);
  }

  @ResponseMessage('Cập nhật bài học/video thành công')
  @Put('lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() dto: UpdateLessonDto) {
    return this.courseServiceService.updateLesson(lessonId, dto);
  }

  @ResponseMessage('Xóa bài học thành công')
  @Delete('lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.deleteLesson(lessonId);
  }

  // =========================================================================
  // LESSON QUESTIONS (CÂU HỎI BÀI HỌC) ENDPOINTS
  // =========================================================================

  @ResponseMessage('Tạo câu hỏi cho bài học thành công')
  @Post('lessons/:lessonId/questions')
  async createQuestion(@Param('lessonId') lessonId: string, @Body() dto: CreateLessonQuestionDto) {
    return this.courseServiceService.createQuestion(lessonId, dto);
  }

  @ResponseMessage('Lấy danh sách câu hỏi của bài học thành công')
  @Get('lessons/:lessonId/questions')
  async getLessonQuestions(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.getLessonQuestions(lessonId);
  }

  @ResponseMessage('Cập nhật câu hỏi bài học thành công')
  @Put('questions/:questionId')
  async updateQuestion(@Param('questionId') questionId: string, @Body() dto: UpdateLessonQuestionDto) {
    return this.courseServiceService.updateQuestion(questionId, dto);
  }

  @ResponseMessage('Xóa câu hỏi bài học thành công')
  @Delete('questions/:questionId')
  async deleteQuestion(@Param('questionId') questionId: string) {
    return this.courseServiceService.deleteQuestion(questionId);
  }

  // =========================================================================
  // LESSON COMPLETION & QUIZ SUBMISSION (HOÀN THÀNH & NỘP BÀI QUIZ)
  // =========================================================================

  @ResponseMessage('Xác nhận hoàn thành bài học thành công')
  @Post('lessons/:lessonId/complete')
  async completeLesson(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Body() dto?: CompleteLessonDto,
  ) {
    return this.courseServiceService.completeLesson(lessonId, user?.user_id, dto);
  }

  @ResponseMessage('Nộp bài trắc nghiệm bài học thành công')
  @Post('lessons/:lessonId/quiz/submit')
  async submitLessonQuiz(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Body() dto: SubmitLessonQuizDto,
  ) {
    return this.courseServiceService.submitLessonQuiz(lessonId, user?.user_id, dto);
  }
}
