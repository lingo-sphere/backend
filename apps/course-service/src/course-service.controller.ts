// Controller tiếp nhận các yêu cầu HTTP API quản lý khóa học, bài học, giỏ hàng, đánh giá, ghi chú và Q&A.

import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UnauthorizedException } from '@nestjs/common';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { CreateCourseDto } from '@apps/course-service/src/dto/course/create-course.dto';
import { UpdateCourseDto } from '@apps/course-service/src/dto/course/update-course.dto';
import { CreateModuleDto } from '@apps/course-service/src/dto/module/create-module.dto';
import { CreateLessonDto } from '@apps/course-service/src/dto/lesson/create-lesson.dto';
import { UpdateLessonDto } from '@apps/course-service/src/dto/lesson/update-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson/complete-lesson.dto';
import { User, IUser } from '@libs/common/src';

@Controller('courses')
export class CourseServiceController {
  constructor(private readonly courseServiceService: CourseServiceService) {}

  @Post()
  async createCourse(@Body() dto: CreateCourseDto, @User() user: IUser) {
    return this.courseServiceService.createCourse(dto, user?.user_id || dto.author_id);
  }

  @Get()
  async getAllCourses(@Query() query: Record<string, unknown>) {
    return this.courseServiceService.getAllCourses(query);
  }

  @Get('teacher/my-courses/:teacherId')
  async getTeacherCourses(@Param('teacherId') teacherId: string) {
    return this.courseServiceService.getTeacherCourses(teacherId);
  }

  @Get('test-lock-status/batch')
  async getBatchCourseTestLockStatus(@Query('courseIds') courseIds?: string) {
    const parsedIds = typeof courseIds === 'string'
      ? courseIds.split(',').map((id) => id.trim()).filter(Boolean)
      : [];
    return this.courseServiceService.getBatchCourseTestLockStatus(parsedIds);
  }

  @Get(':courseId/test-lock-status')
  async getCourseTestLockStatus(
    @Param('courseId') courseId: string,
    @Query('scope') scope?: string,
  ) {
    return this.courseServiceService.getCourseTestLockStatus(courseId, scope);
  }

  @Post(':courseId/test-edit-lock')
  async acquireCourseTestLock(
    @Param('courseId') courseId: string,
    @Body() body: { scope?: string },
    @User() user?: IUser,
  ) {
    return this.courseServiceService.acquireCourseTestLock(courseId, body?.scope || 'all', {
      editor_id: user?.user_id || 'admin',
      editor_name: user?.email,
      editor_email: user?.email,
    });
  }

  @Delete(':courseId/test-edit-lock')
  async releaseCourseTestLock(
    @Param('courseId') courseId: string,
    @Query('scope') scope?: string,
    @User() user?: IUser,
  ) {
    return this.courseServiceService.releaseCourseTestLock(courseId, scope || 'all', user?.user_id);
  }

  @Get('modules/batch')
  async getCoursesModulesBatch(@Query('courseIds') courseIds?: string) {
    const parsedIds = typeof courseIds === 'string'
      ? courseIds.split(',').map((id) => id.trim()).filter(Boolean)
      : [];
    return this.courseServiceService.getCoursesModulesBatch(parsedIds);
  }

  @Patch(':id/approval-status')
  async updateCourseApprovalStatus(
    @Param('id') id: string,
    @Body() dto: { approval_status: string; rejection_reason?: string },
  ) {
    return this.courseServiceService.updateCourseApprovalStatus(id, dto.approval_status, dto.rejection_reason);
  }

  @Get('recommendations')
  async getRecommendedCourses(
    @User() user: IUser,
    @Query('user_id') userIdQuery?: string,
    @Query('total_score') totalScore?: number,
    @Query('listening_score') listeningScore?: number,
    @Query('reading_score') readingScore?: number,
    @Query('speaking_score') speakingScore?: number,
    @Query('weak_skills') weakSkills?: string,
    @Query('category') category?: string,
    @Query('current_course_id') currentCourseId?: string,
  ) {
    const parsedWeakSkills = weakSkills ? weakSkills.split(',') : [];
    return this.courseServiceService.getRecommendedCourses({
      user_id: user?.user_id || userIdQuery,
      total_score: totalScore ? Number(totalScore) : undefined,
      listening_score: listeningScore ? Number(listeningScore) : undefined,
      reading_score: readingScore ? Number(readingScore) : undefined,
      speaking_score: speakingScore ? Number(speakingScore) : undefined,
      weak_skills: parsedWeakSkills,
      category,
      current_course_id: currentCourseId,
    });
  }

  @Get('cart')
  async getCart(@User() user: IUser) {
    return this.courseServiceService.getCart(user?.user_id);
  }

  @Post('cart/items')
  async addToCart(@User() user: IUser, @Body() body: { course_id: string }) {
    return this.courseServiceService.addToCart(user?.user_id, body.course_id);
  }

  @Delete('cart/items/:courseId')
  async removeFromCart(@User() user: IUser, @Param('courseId') courseId: string) {
    return this.courseServiceService.removeFromCart(user?.user_id, courseId);
  }

  @Delete('cart/clear')
  async clearCart(@User() user: IUser) {
    return this.courseServiceService.clearCart(user?.user_id);
  }

  @Get('wishlist')
  async getWishlist(@User() user: IUser) {
    return this.courseServiceService.getWishlist(user?.user_id);
  }

  @Post('wishlist/items')
  async addToWishlist(@User() user: IUser, @Body() body: { course_id: string }) {
    return this.courseServiceService.addToWishlist(user?.user_id, body.course_id);
  }

  @Delete('wishlist/items/:courseId')
  async removeFromWishlist(@User() user: IUser, @Param('courseId') courseId: string) {
    return this.courseServiceService.removeFromWishlist(user?.user_id, courseId);
  }

  @Post('wishlist/toggle/:courseId')
  async toggleWishlist(@User() user: IUser, @Param('courseId') courseId: string) {
    return this.courseServiceService.toggleWishlist(user?.user_id, courseId);
  }

  @Post(':courseId/reviews')
  async createCourseReview(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: { rating: number; content?: string; user_name?: string; user_avatar?: string },
  ) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để đánh giá khóa học');
    }
    return this.courseServiceService.createCourseReview(courseId, user.user_id, body, user?.role as string);
  }

  @Get(':courseId/reviews')
  async getCourseReviews(@Param('courseId') courseId: string) {
    return this.courseServiceService.getCourseReviews(courseId);
  }

  @Post(':courseId/notes')
  async createCourseNote(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: { lesson_id: string; lesson_title?: string; timestamp: number; formatted_time?: string; content: string },
  ) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để tạo ghi chú');
    }
    return this.courseServiceService.createCourseNote(courseId, user.user_id, body, user?.role as string);
  }

  @Get('my/notes')
  async getMyCourseNotes(@User() user: IUser) {
    if (!user?.user_id) {
      return [];
    }
    return this.courseServiceService.getMyCourseNotes(user.user_id);
  }

  @Get(':courseId/notes')
  async getCourseNotes(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Query('lesson_id') lessonId?: string,
  ) {
    if (!user?.user_id) {
      return [];
    }
    return this.courseServiceService.getCourseNotes(courseId, user.user_id, lessonId, user?.role as string);
  }

  @Delete('notes/:noteId')
  async deleteCourseNote(@Param('noteId') noteId: string, @User() user: IUser) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để xóa ghi chú');
    }
    return this.courseServiceService.deleteCourseNote(noteId, user.user_id);
  }

  @Get('admin/qna')
  async getAdminCourseQnA(
    @User() user: IUser,
    @Query('course_id') courseId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để quản lý Hỏi & Đáp khóa học');
    }
    return this.courseServiceService.getAdminCourseQnA(user.user_id, user?.role as string, {
      course_id: courseId,
      status,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Post(':courseId/qna')
  async createCourseQnA(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: { lesson_id?: string; lesson_title?: string; title: string; body?: string; author_name?: string; author_avatar?: string; is_anonymous?: boolean },
  ) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để đặt câu hỏi');
    }
    return this.courseServiceService.createCourseQnA(courseId, user.user_id, body, user?.role as string);
  }

  @Get(':courseId/qna')
  async getCourseQnA(@Param('courseId') courseId: string, @Query('lesson_id') lessonId?: string) {
    return this.courseServiceService.getCourseQnA(courseId, lessonId);
  }

  @Post('qna/:qnaId/answers')
  async addQnAAnswer(
    @Param('qnaId') qnaId: string,
    @User() user: IUser,
    @Body() body: { author: string; author_role?: string; author_avatar?: string; body: string },
  ) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để trả lời câu hỏi');
    }
    return this.courseServiceService.addQnAAnswer(qnaId, user.user_id, body, user?.role as string);
  }

  @Delete('qna/:qnaId')
  async deleteQnA(@Param('qnaId') qnaId: string, @User() user: IUser) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để xóa câu hỏi Q&A');
    }
    return this.courseServiceService.deleteQnA(qnaId, user.user_id, user?.role as string);
  }

  @Post('qna/:qnaId/upvote')
  async toggleQnAUpvote(@Param('qnaId') qnaId: string, @User() user: IUser) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để bình chọn câu hỏi');
    }
    return this.courseServiceService.toggleQnAUpvote(qnaId, user.user_id, user?.role as string);
  }

  @Post(':courseId/enroll')
  async enrollCourse(@Param('courseId') courseId: string, @User() user: IUser) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để tham gia khóa học');
    }
    return this.courseServiceService.enrollCourse(user.user_id, courseId);
  }

  @Delete(':courseId/enroll')
  async unenrollCourse(@Param('courseId') courseId: string, @User() user: IUser) {
    if (!user?.user_id) {
      throw new UnauthorizedException('Vui lòng đăng nhập để hủy tham gia khóa học');
    }
    return this.courseServiceService.unenrollCourse(user.user_id, courseId);
  }

  @Get('my/enrolled')
  async getMyEnrolledCourses(@User() user: IUser) {
    if (!user?.user_id) {
      return [];
    }
    return this.courseServiceService.getMyEnrolledCourses(user.user_id);
  }

  @Get([':courseId/enrollment-status', ':courseId/enrollment-status/:userId'])
  async getEnrollmentStatus(@Param('courseId') courseId: string, @User() user: IUser, @Param('userId') paramUserId?: string) {
    const targetUserId = paramUserId || user?.user_id;
    if (!targetUserId) {
      return { is_enrolled: false };
    }
    return this.courseServiceService.getEnrollmentStatus(targetUserId, courseId, user?.role as string);
  }

  @Get('bestsellers')
  async getBestsellers(@Query('category') category?: string) {
    return this.courseServiceService.getBestsellers(category);
  }

  @Get(':id')
  async getCourseById(
    @Param('id') id: string,
    @Query('sanitize') sanitizeQuery?: string,
    @User() user?: IUser,
  ) {
    return this.courseServiceService.getCourseById(id, sanitizeQuery, user);
  }

  @Get(':id/students')
  async getCourseStudents(@Param('id') id: string) {
    return this.courseServiceService.getCourseEnrollments(id);
  }

  @Get(':id/curriculum')
  async getCourseCurriculum(
    @Param('id') id: string,
    @Query('sanitize') sanitizeQuery?: string,
    @User() user?: IUser,
  ) {
    return this.courseServiceService.getCourseCurriculum(id, sanitizeQuery, user);
  }

  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto, @User() user?: IUser) {
    return this.courseServiceService.updateCourse(id, dto, user);
  }

  @Delete(':id')
  async deleteCourse(@Param('id') id: string, @User() user?: IUser) {
    return this.courseServiceService.deleteCourse(id, user);
  }

  @Post(':courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() dto: CreateModuleDto) {
    return this.courseServiceService.createModule(courseId, dto);
  }

  @Get(':courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string) {
    return this.courseServiceService.getCourseModules(courseId);
  }

  @Delete('modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string, @User() user?: IUser) {
    return this.courseServiceService.deleteModule(moduleId, user?.user_id);
  }

  @Put('modules/:moduleId')
  async updateModule(
    @Param('moduleId') moduleId: string,
    @Body() dto: Record<string, unknown>,
    @User() user?: IUser,
  ) {
    return this.courseServiceService.updateModule(moduleId, dto, user?.user_id);
  }


  @Post(':courseId/modules/:moduleId/lessons')
  async createLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() dto: CreateLessonDto,
  ) {
    return this.courseServiceService.createLesson(courseId, moduleId, dto);
  }

  @Get('modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.getModuleLessons(moduleId);
  }

  @Get('lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string, @User() user: IUser) {
    return this.courseServiceService.getLessonById(lessonId, user?.user_id, user?.role as string);
  }

  @Put('lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() dto: UpdateLessonDto) {
    return this.courseServiceService.updateLesson(lessonId, dto);
  }

  @Delete('lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.deleteLesson(lessonId);
  }

  @Post('lessons/:lessonId/complete')
  async completeLesson(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Body() dto?: CompleteLessonDto,
  ) {
    return this.courseServiceService.completeLesson(lessonId, user?.user_id, dto);
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.courseServiceService.resetUserData(userId);
  }
}
