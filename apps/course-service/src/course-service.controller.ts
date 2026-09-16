// Controller tiếp nhận các yêu cầu HTTP API quản lý khóa học, bài học, giỏ hàng, đánh giá, ghi chú và Q&A.

import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CourseServiceService } from '@apps/course-service/src/course-service.service';
import { CreateCourseDto } from '@apps/course-service/src/dto/course/create-course.dto';
import { UpdateCourseDto } from '@apps/course-service/src/dto/course/update-course.dto';
import { CreateModuleDto } from '@apps/course-service/src/dto/module/create-module.dto';
import { CreateLessonDto } from '@apps/course-service/src/dto/lesson/create-lesson.dto';
import { UpdateLessonDto } from '@apps/course-service/src/dto/lesson/update-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson/complete-lesson.dto';
import { CreateLessonQuestionDto } from '@apps/course-service/src/dto/question/create-lesson-question.dto';
import { UpdateLessonQuestionDto } from '@apps/course-service/src/dto/question/update-lesson-question.dto';
import { SubmitLessonQuizDto } from '@apps/course-service/src/dto/question/submit-lesson-quiz.dto';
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

  @Patch(':id/approval-status')
  async updateCourseApprovalStatus(
    @Param('id') id: string,
    @Body() dto: { approval_status: string; rejection_reason?: string },
  ) {
    return this.courseServiceService.updateCourseApprovalStatus(id, dto.approval_status, dto.rejection_reason);
  }

  @Get('recommendations')
  async getRecommendedCourses(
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
      total_score: totalScore ? Number(totalScore) : undefined,
      listening_score: listeningScore ? Number(listeningScore) : undefined,
      reading_score: readingScore ? Number(readingScore) : undefined,
      speaking_score: speakingScore ? Number(speakingScore) : undefined,
      weak_skills: parsedWeakSkills,
      category,
      current_course_id: currentCourseId,
    });
  }

  @Get('roadmaps/recommendation')
  async getRecommendedRoadmap(
    @Query('total_score') totalScore?: number,
    @Query('listening_score') listeningScore?: number,
    @Query('reading_score') readingScore?: number,
    @Query('speaking_score') speakingScore?: number,
    @Query('writing_score') writingScore?: number,
    @Query('skills_type') skillsType?: string,
  ) {
    return this.courseServiceService.getRecommendedRoadmap({
      total_score: totalScore ? Number(totalScore) : undefined,
      listening_score: listeningScore ? Number(listeningScore) : undefined,
      reading_score: readingScore ? Number(readingScore) : undefined,
      speaking_score: speakingScore ? Number(speakingScore) : undefined,
      writing_score: writingScore ? Number(writingScore) : undefined,
      skills_type: skillsType,
    });
  }

  @Get('roadmaps')
  async getAllRoadmaps(
    @Query('skills_focus') skillsFocus?: string,
    @Query('target_score') targetScore?: number,
  ) {
    return this.courseServiceService.getAllRoadmaps({
      skills_focus: skillsFocus,
      target_score: targetScore,
    });
  }

  @Get('roadmaps/:id')
  async getRoadmapById(@Param('id') id: string) {
    return this.courseServiceService.getRoadmapById(id);
  }

  @Post('roadmaps')
  async createRoadmap(@Body() dto: any) {
    return this.courseServiceService.createRoadmap(dto);
  }

  @Put('roadmaps/:id')
  async updateRoadmap(@Param('id') id: string, @Body() dto: any) {
    return this.courseServiceService.updateRoadmap(id, dto);
  }

  @Delete('roadmaps/:id')
  async deleteRoadmap(@Param('id') id: string) {
    return this.courseServiceService.deleteRoadmap(id);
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
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.createCourseReview(courseId, userId, body, user?.role as string);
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
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.createCourseNote(courseId, userId, body, user?.role as string);
  }

  @Get(':courseId/notes')
  async getCourseNotes(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Query('lesson_id') lessonId?: string,
  ) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.getCourseNotes(courseId, userId, lessonId, user?.role as string);
  }

  @Delete('notes/:noteId')
  async deleteCourseNote(@Param('noteId') noteId: string, @User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.deleteCourseNote(noteId, userId);
  }

  @Post(':courseId/qna')
  async createCourseQnA(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Body() body: { lesson_id?: string; lesson_title?: string; title: string; body?: string; author_name?: string; author_avatar?: string; is_anonymous?: boolean },
  ) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.createCourseQnA(courseId, userId, body, user?.role as string);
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
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.addQnAAnswer(qnaId, userId, body, user?.role as string);
  }

  @Post('qna/:qnaId/upvote')
  async toggleQnAUpvote(@Param('qnaId') qnaId: string, @User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.toggleQnAUpvote(qnaId, userId, user?.role as string);
  }

  @Post(':courseId/enroll')
  async enrollCourse(@Param('courseId') courseId: string, @User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.enrollCourse(userId, courseId);
  }

  @Delete(':courseId/enroll')
  async unenrollCourse(@Param('courseId') courseId: string, @User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.unenrollCourse(userId, courseId);
  }

  @Get('my/enrolled')
  async getMyEnrolledCourses(@User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.getMyEnrolledCourses(userId);
  }

  @Get(':courseId/enrollment-status')
  async getEnrollmentStatus(@Param('courseId') courseId: string, @User() user: IUser) {
    const userId = user?.user_id || 'guest_user';
    return this.courseServiceService.getEnrollmentStatus(userId, courseId, user?.role as string);
  }

  @Get(':id')
  async getCourseById(@Param('id') id: string, @Query('sanitize') sanitizeQuery?: string) {
    const sanitize = sanitizeQuery !== 'false';
    return this.courseServiceService.getCourseById(id, sanitize);
  }

  @Get(':id/students')
  async getCourseStudents(@Param('id') id: string) {
    return this.courseServiceService.getCourseEnrollments(id);
  }

  @Get(':id/curriculum')
  async getCourseCurriculum(@Param('id') id: string, @Query('sanitize') sanitizeQuery?: string) {
    const sanitize = sanitizeQuery !== 'false';
    return this.courseServiceService.getCourseCurriculum(id, sanitize);
  }

  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() dto: UpdateCourseDto) {
    return this.courseServiceService.updateCourse(id, dto);
  }

  @Delete(':id')
  async deleteCourse(@Param('id') id: string) {
    return this.courseServiceService.deleteCourse(id);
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
  async deleteModule(@Param('moduleId') moduleId: string) {
    return this.courseServiceService.deleteModule(moduleId);
  }

  @Put('modules/:moduleId')
  async updateModule(
    @Param('moduleId') moduleId: string,
    @Body() dto: Record<string, unknown>,
  ) {
    return this.courseServiceService.updateModule(moduleId, dto);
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

  @Post('lessons/:lessonId/questions')
  async createQuestion(@Param('lessonId') lessonId: string, @Body() dto: CreateLessonQuestionDto) {
    return this.courseServiceService.createQuestion(lessonId, dto);
  }

  @Get('lessons/:lessonId/questions')
  async getLessonQuestions(@Param('lessonId') lessonId: string) {
    return this.courseServiceService.getLessonQuestions(lessonId);
  }

  @Put('questions/:questionId')
  async updateQuestion(@Param('questionId') questionId: string, @Body() dto: UpdateLessonQuestionDto) {
    return this.courseServiceService.updateQuestion(questionId, dto);
  }

  @Delete('questions/:questionId')
  async deleteQuestion(@Param('questionId') questionId: string) {
    return this.courseServiceService.deleteQuestion(questionId);
  }

  @Post('lessons/:lessonId/complete')
  async completeLesson(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Body() dto?: CompleteLessonDto,
  ) {
    return this.courseServiceService.completeLesson(lessonId, user?.user_id, dto);
  }

  @Post('lessons/:lessonId/quiz/submit')
  async submitLessonQuiz(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Body() dto: SubmitLessonQuizDto,
  ) {
    return this.courseServiceService.submitLessonQuiz(lessonId, user?.user_id, dto);
  }

  @Post('admin/users/:userId/reset')
  async resetUserData(@Param('userId') userId: string) {
    return this.courseServiceService.resetUserData(userId);
  }
}
