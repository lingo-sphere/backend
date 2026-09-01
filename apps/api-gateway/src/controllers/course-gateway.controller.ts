/**
 * @file course-gateway.controller.ts
 * @description Controller tiếp nhận và xử lý các tuyến API HTTP cho dịch vụ course-gateway
 */

import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { Public, ResponseMessage, User, IUser } from '@libs/common/src';

@Controller('courses')
export class CourseGatewayController {
  constructor(private readonly apiGatewayService: ApiGatewayService) {}

  @ResponseMessage('Tạo khóa học thành công')
  @Post()
  async createCourse(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const userPayload = user as unknown as Record<string, unknown>;
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses', {
      ...body,
      author_id: user?.user_id || body.author_id,
      author_name: body.author_name || userPayload?.name || userPayload?.full_name || user?.email,
      author_email: user?.email || body.author_email,
      author_avatar: userPayload?.avatar || body.author_avatar,
      author_title: body.author_title || (user?.role === 'INSTRUCTOR' ? 'Giảng viên chuyên môn' : 'Quản trị viên học thuật'),
      author_bio: body.author_bio || userPayload?.bio,
    }, headers);
  }

  @ResponseMessage('Lấy danh sách khóa học của giáo viên thành công')
  @Get('teacher/my-courses')
  async getTeacherCourses(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/teacher/my-courses/${user.user_id}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật trạng thái phê duyệt khóa học thành công')
  @Patch(':id/approval-status')
  async updateCourseApprovalStatus(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'PATCH', `/courses/${id}/approval-status`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học thành công')
  @Get()
  async getAllCourses(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học đề xuất thành công')
  @Get('recommendations')
  async getRecommendedCourses(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/recommendations${queryString ? '?' + queryString : ''}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get(':id')
  async getCourseById(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy toàn bộ cây chương trình học thành công')
  @Get(':id/curriculum')
  async getCourseCurriculum(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}/curriculum`, undefined, headers);
  }

  @ResponseMessage('Cập nhật khóa học thành công')
  @Put(':id')
  async updateCourse(@Param('id') id: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/${id}`, body, headers);
  }

  @ResponseMessage('Xóa khóa học thành công')
  @Delete(':id')
  async deleteCourse(@Param('id') id: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/${id}`, undefined, headers);
  }

  @ResponseMessage('Tạo chương học mới thành công')
  @Post(':courseId/modules')
  async createModule(@Param('courseId') courseId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/modules`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách chương học thành công')
  @Get(':courseId/modules')
  async getCourseModules(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/modules`, undefined, headers);
  }

  @ResponseMessage('Xóa chương học thành công')
  @Delete('modules/:moduleId')
  async deleteModule(@Param('moduleId') moduleId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/modules/${moduleId}`, undefined, headers);
  }

  @ResponseMessage('Tạo bài học/video bài giảng mới thành công')
  @Post(':courseId/modules/:moduleId/lessons')
  async createLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Body() body: Record<string, unknown>,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/modules/${moduleId}/lessons`, body, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách bài học/video của chương thành công')
  @Get('modules/:moduleId/lessons')
  async getModuleLessons(@Param('moduleId') moduleId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/modules/${moduleId}/lessons`, undefined, headers);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết bài học/video thành công')
  @Get('lessons/:lessonId')
  async getLessonById(@Param('lessonId') lessonId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @ResponseMessage('Cập nhật bài học/video thành công')
  @Put('lessons/:lessonId')
  async updateLesson(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/lessons/${lessonId}`, body, headers);
  }

  @ResponseMessage('Xóa bài học thành công')
  @Delete('lessons/:lessonId')
  async deleteLesson(@Param('lessonId') lessonId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @ResponseMessage('Tạo câu hỏi bài học thành công')
  @Post('lessons/:lessonId/questions')
  async createLessonQuestion(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/questions`, body, headers);
  }

  @ResponseMessage('Lấy danh sách câu hỏi bài học thành công')
  @Get('lessons/:lessonId/questions')
  async getLessonQuestions(@Param('lessonId') lessonId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}/questions`, undefined, headers);
  }

  @ResponseMessage('Cập nhật câu hỏi bài học thành công')
  @Put('questions/:questionId')
  async updateLessonQuestion(@Param('questionId') questionId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/questions/${questionId}`, body, headers);
  }

  @ResponseMessage('Xóa câu hỏi bài học thành công')
  @Delete('questions/:questionId')
  async deleteLessonQuestion(@Param('questionId') questionId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/questions/${questionId}`, undefined, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/:lessonId/complete')
  async completeCourseLesson(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/complete`, body, headers);
  }

  @ResponseMessage('Nộp bài trắc nghiệm bài học thành công')
  @Post('lessons/:lessonId/quiz/submit')
  async submitCourseLessonQuiz(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/quiz/submit`, body, headers);
  }

  @ResponseMessage('Lấy giỏ hàng thành công')
  @Get('cart')
  async getCart(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/cart', undefined, headers);
  }

  @ResponseMessage('Thêm khóa học vào giỏ hàng thành công')
  @Post('cart/items')
  async addToCart(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses/cart/items', body, headers);
  }

  @ResponseMessage('Xóa khóa học khỏi giỏ hàng thành công')
  @Delete('cart/items/:courseId')
  async removeFromCart(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/cart/items/${courseId}`, undefined, headers);
  }

  @ResponseMessage('Xóa toàn bộ giỏ hàng thành công')
  @Delete('cart/clear')
  async clearCart(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', '/courses/cart/clear', undefined, headers);
  }

  @ResponseMessage('Lấy danh sách yêu thích thành công')
  @Get('wishlist')
  async getWishlist(@Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/wishlist', undefined, headers);
  }

  @ResponseMessage('Thêm khóa học vào danh sách yêu thích thành công')
  @Post('wishlist/items')
  async addToWishlist(@Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses/wishlist/items', body, headers);
  }

  @ResponseMessage('Xóa khóa học khỏi danh sách yêu thích thành công')
  @Delete('wishlist/items/:courseId')
  async removeFromWishlist(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/wishlist/items/${courseId}`, undefined, headers);
  }

  @ResponseMessage('Chuyển đổi trạng thái yêu thích thành công')
  @Post('wishlist/toggle/:courseId')
  async toggleWishlist(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/wishlist/toggle/${courseId}`, undefined, headers);
  }

  // ==================== 1. REVIEWS (ĐÁNH GIÁ) ====================
  @ResponseMessage('Gửi đánh giá khóa học thành công')
  @Post(':courseId/reviews')
  async createCourseReview(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userPayload = user as unknown as Record<string, unknown>;
    const payload = {
      ...body,
      user_id: user?.user_id || body.user_id,
      user_name: userPayload?.name || userPayload?.full_name || body.user_name || 'Học viên',
      user_avatar: userPayload?.avatar || body.user_avatar,
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/reviews`, payload, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách đánh giá khóa học thành công')
  @Get(':courseId/reviews')
  async getCourseReviews(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/reviews`, undefined, headers);
  }

  // ==================== 2. NOTES (GHI CHÚ) ====================
  @ResponseMessage('Lưu ghi chú bài học thành công')
  @Post(':courseId/notes')
  async createCourseNote(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const payload = { ...body, user_id: user?.user_id || body.user_id };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/notes`, payload, headers);
  }

  @ResponseMessage('Lấy danh sách ghi chú thành công')
  @Get(':courseId/notes')
  async getCourseNotes(
    @Param('courseId') courseId: string,
    @Query('lesson_id') lessonId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = lessonId ? `?lesson_id=${lessonId}` : '';
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/notes${qs}`, undefined, headers);
  }

  @ResponseMessage('Xóa ghi chú thành công')
  @Delete('notes/:noteId')
  async deleteCourseNote(@Param('noteId') noteId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/notes/${noteId}`, undefined, headers);
  }

  // ==================== 3. Q&A (HỎI & ĐÁP) ====================
  @ResponseMessage('Tạo câu hỏi Hỏi & Đáp thành công')
  @Post(':courseId/qna')
  async createCourseQnA(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userPayload = user as unknown as Record<string, unknown>;
    const payload = {
      ...body,
      user_id: user?.user_id || body.user_id,
      author_name: userPayload?.name || userPayload?.full_name || body.author_name || 'Học viên',
      author_avatar: userPayload?.avatar || body.author_avatar,
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/qna`, payload, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách câu hỏi Q&A thành công')
  @Get(':courseId/qna')
  async getCourseQnA(
    @Param('courseId') courseId: string,
    @Query('lesson_id') lessonId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = lessonId ? `?lesson_id=${lessonId}` : '';
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/qna${qs}`, undefined, headers);
  }

  @ResponseMessage('Thêm câu trả lời Q&A thành công')
  @Post('qna/:qnaId/answers')
  async addQnAAnswer(
    @Param('qnaId') qnaId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userPayload = user as unknown as Record<string, unknown>;
    const payload = {
      ...body,
      user_id: user?.user_id || body.user_id,
      author: userPayload?.name || userPayload?.full_name || body.author || 'Thành viên',
      author_avatar: userPayload?.avatar || body.author_avatar,
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/qna/${qnaId}/answers`, payload, headers);
  }

  @ResponseMessage('Vote câu hỏi Q&A thành công')
  @Post('qna/:qnaId/upvote')
  async toggleQnAUpvote(@Param('qnaId') qnaId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/qna/${qnaId}/upvote`, undefined, headers);
  }
}
