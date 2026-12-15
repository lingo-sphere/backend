// Controller điều hướng và chuyển tiếp các API liên quan đến khóa học tại API Gateway.

import { Body, Controller, Delete, Get, Headers, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { IncomingHttpHeaders } from 'http';
import { ApiGatewayService } from '@apps/api-gateway/src/api-gateway.service';
import { CourseAuthorEnrichmentService } from '@apps/api-gateway/src/services/course-author-enrichment.service';
import { Public, ResponseMessage, Roles, User, IUser, UserRole } from '@libs/common/src';

@Controller('courses')
export class CourseGatewayController {
  constructor(
    private readonly apiGatewayService: ApiGatewayService,
    private readonly courseAuthorEnrichmentService: CourseAuthorEnrichmentService,
  ) {}

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Tạo khóa học thành công')
  @Post()
  async createCourse(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const profileMap = user?.user_id
      ? await this.courseAuthorEnrichmentService.fetchCreatorProfiles([user.user_id], headers)
      : new Map();
    const creatorProfile = user?.user_id ? profileMap.get(user.user_id) : undefined;
    const bodyName = typeof body.author_name === 'string' ? body.author_name.trim() : '';
    const bodyAvatar = typeof body.author_avatar === 'string' ? body.author_avatar.trim() : '';
    const bodyTitle = typeof body.author_title === 'string' ? body.author_title.trim() : '';
    const bodyBio = typeof body.author_bio === 'string' ? body.author_bio.trim() : '';

    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses', {
      ...body,
      author_id: user?.user_id,
      author_name: creatorProfile?.full_name || bodyName || user?.email || '',
      author_email: creatorProfile?.email || user?.email || '',
      author_avatar: creatorProfile?.avatar_url || bodyAvatar || '',
      author_title:
        bodyTitle ||
        this.courseAuthorEnrichmentService.resolveRoleTitle(creatorProfile?.role || user?.role),
      author_bio: creatorProfile?.bio || bodyBio || '',
    }, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách khóa học của giáo viên thành công')
  @Get('teacher/my-courses')
  async getTeacherCourses(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/teacher/my-courses/${user.user_id}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy danh sách Hỏi & Đáp khóa học thành công')
  @Get('admin/qna')
  async getAdminCourseQnA(
    @Query() query: Record<string, string>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = new URLSearchParams(query).toString();
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest(
      'course',
      'GET',
      `/courses/admin/qna${qs ? `?${qs}` : ''}`,
      undefined,
      customHeaders,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Lấy trạng thái khóa hàng loạt bài kiểm tra khóa học thành công')
  @Get('test-lock-status/batch')
  async getBatchCourseTestLockStatus(
    @Query('courseIds') courseIds: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = courseIds ? `?courseIds=${encodeURIComponent(courseIds)}` : '';
    return this.apiGatewayService.forwardRequest(
      'course',
      'GET',
      `/courses/test-lock-status/batch${qs}`,
      undefined,
      headers,
    );
  }

  @Public()
  @ResponseMessage('Lấy trạng thái khóa bài kiểm tra khóa học thành công')
  @Get(':courseId/test-lock-status')
  async getCourseTestLockStatus(
    @Param('courseId') courseId: string,
    @Query('scope') scope: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = scope ? `?scope=${encodeURIComponent(scope)}` : '';
    return this.apiGatewayService.forwardRequest(
      'course',
      'GET',
      `/courses/${courseId}/test-lock-status${qs}`,
      undefined,
      headers,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Khóa chỉnh sửa bài kiểm tra khóa học thành công')
  @Post(':courseId/test-edit-lock')
  async acquireCourseTestEditLock(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest(
      'course',
      'POST',
      `/courses/${courseId}/test-edit-lock`,
      body || {},
      customHeaders,
    );
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Mở khóa chỉnh sửa bài kiểm tra khóa học thành công')
  @Delete(':courseId/test-edit-lock')
  async releaseCourseTestEditLock(
    @Param('courseId') courseId: string,
    @Query('scope') scope: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = scope ? `?scope=${encodeURIComponent(scope)}` : '';
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest(
      'course',
      'DELETE',
      `/courses/${courseId}/test-edit-lock${qs}`,
      undefined,
      customHeaders,
    );
  }

  @Public()
  @ResponseMessage('Lấy danh sách chương học theo nhiều khóa học thành công')
  @Get('modules/batch')
  async getCoursesModulesBatch(@Query('courseIds') courseIds: string, @Headers() headers: IncomingHttpHeaders) {
    const qs = courseIds ? `?courseIds=${encodeURIComponent(courseIds)}` : '';
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/modules/batch${qs}`, undefined, headers);
  }

  @Roles(UserRole.ADMIN)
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
    const res = await this.apiGatewayService.forwardRequest('course', 'GET', `/courses${queryString ? '?' + queryString : ''}`, undefined, headers);
    return this.courseAuthorEnrichmentService.enrichCourseResponse(res, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học đề xuất thành công')
  @Get('recommendations')
  async getRecommendedCourses(
    @Query() query: Record<string, string>,
    @User() user: IUser | undefined,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const queryString = new URLSearchParams(query).toString();
    const forwardHeaders = user?.user_id
      ? { ...headers, 'x-user-id': user.user_id }
      : headers;
    const res = await this.apiGatewayService.forwardRequest(
      'course',
      'GET',
      `/courses/recommendations${queryString ? '?' + queryString : ''}`,
      undefined,
      forwardHeaders,
    );
    return this.courseAuthorEnrichmentService.enrichCourseResponse(res, headers);
  }

  @Public()
  @ResponseMessage('Lấy danh sách khóa học bán chạy nhất thành công')
  @Get('bestsellers')
  async getBestsellers(@Query() query: Record<string, string>, @Headers() headers: IncomingHttpHeaders) {
    const queryString = new URLSearchParams(query).toString();
    const res = await this.apiGatewayService.forwardRequest('course', 'GET', `/courses/bestsellers${queryString ? '?' + queryString : ''}`, undefined, headers);
    return this.courseAuthorEnrichmentService.enrichCourseResponse(res, headers);
  }

  @ResponseMessage('Lấy giỏ hàng thành công')
  @Get('cart')
  async getCart(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/cart', undefined, customHeaders);
  }

  @ResponseMessage('Thêm khóa học vào giỏ hàng thành công')
  @Post('cart/items')
  async addToCart(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses/cart/items', body, customHeaders);
  }

  @ResponseMessage('Xóa khóa học khỏi giỏ hàng thành công')
  @Delete('cart/items/:courseId')
  async removeFromCart(@Param('courseId') courseId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/cart/items/${courseId}`, undefined, customHeaders);
  }

  @ResponseMessage('Xóa toàn bộ giỏ hàng thành công')
  @Delete('cart/clear')
  async clearCart(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', '/courses/cart/clear', undefined, customHeaders);
  }

  @ResponseMessage('Lấy danh sách yêu thích thành công')
  @Get('wishlist')
  async getWishlist(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/wishlist', undefined, customHeaders);
  }

  @ResponseMessage('Thêm khóa học vào danh sách yêu thích thành công')
  @Post('wishlist/items')
  async addToWishlist(@Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', '/courses/wishlist/items', body, customHeaders);
  }

  @ResponseMessage('Xóa khóa học khỏi danh sách yêu thích thành công')
  @Delete('wishlist/items/:courseId')
  async removeFromWishlist(@Param('courseId') courseId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/wishlist/items/${courseId}`, undefined, customHeaders);
  }

  @ResponseMessage('Chuyển đổi trạng thái yêu thích thành công')
  @Post('wishlist/toggle/:courseId')
  async toggleWishlist(@Param('courseId') courseId: string, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/wishlist/toggle/${courseId}`, undefined, customHeaders);
  }

  @ResponseMessage('Đánh giá khóa học thành công')
  @Post(':courseId/reviews')
  async createCourseReview(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/reviews`, body, customHeaders);
  }

  @Public()
  @ResponseMessage('Lấy danh sách đánh giá khóa học thành công')
  @Get(':courseId/reviews')
  async getCourseReviews(@Param('courseId') courseId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/reviews`, undefined, headers);
  }

  @ResponseMessage('Tạo ghi chú bài học thành công')
  @Post(':courseId/notes')
  async createCourseNote(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/notes`, body, customHeaders);
  }

  @ResponseMessage('Lấy toàn bộ ghi chú khóa học của học viên thành công')
  @Get('my/notes')
  async getMyCourseNotes(@User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/my/notes', undefined, customHeaders);
  }

  @ResponseMessage('Lấy danh sách ghi chú bài học thành công')
  @Get(':courseId/notes')
  async getCourseNotes(
    @Param('courseId') courseId: string,
    @Query('lesson_id') lessonId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    const qs = lessonId ? `?lesson_id=${lessonId}` : '';
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/notes${qs}`, undefined, customHeaders);
  }

  @ResponseMessage('Xóa ghi chú bài học thành công')
  @Delete('notes/:noteId')
  async deleteCourseNote(
    @Param('noteId') noteId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/notes/${noteId}`, undefined, customHeaders);
  }

  @ResponseMessage('Tạo câu hỏi Q&A thành công')
  @Post(':courseId/qna')
  async createCourseQnA(
    @Param('courseId') courseId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    const bodyWithAuthor = {
      ...body,
      author_name: (body.author_name as string) || user.email,
      author_avatar: (body.author_avatar as string) || '',
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/qna`, bodyWithAuthor, customHeaders);
  }

  @Public()
  @ResponseMessage('Lấy danh sách Q&A thành công')
  @Get(':courseId/qna')
  async getCourseQnA(
    @Param('courseId') courseId: string,
    @Query('lesson_id') lessonId: string,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const qs = lessonId ? `?lesson_id=${lessonId}` : '';
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/qna${qs}`, undefined, headers);
  }

  @ResponseMessage('Gửi câu trả lời Q&A thành công')
  @Post('qna/:qnaId/answers')
  async addQnAAnswer(
    @Param('qnaId') qnaId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    const normalizedRole = String(user?.role || '').trim().toUpperCase();
    const defaultRoleLabel =
      normalizedRole === 'ADMIN'
        ? 'Quản trị viên'
        : normalizedRole === 'INSTRUCTOR' || normalizedRole === 'TEACHER'
        ? 'Giảng viên'
        : user?.role || 'Nhân sự học thuật';
    const bodyWithAuthor = {
      ...body,
      author: (body.author as string) || defaultRoleLabel,
      author_role: (body.author_role as string) || defaultRoleLabel,
      author_avatar: (body.author_avatar as string) || '',
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/qna/${qnaId}/answers`, bodyWithAuthor, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa câu hỏi Q&A thành công')
  @Delete('qna/:qnaId')
  async deleteQnA(
    @Param('qnaId') qnaId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/qna/${qnaId}`, undefined, customHeaders);
  }

  @ResponseMessage('Upvote câu hỏi Q&A thành công')
  @Post('qna/:qnaId/upvote')
  async toggleQnAUpvote(
    @Param('qnaId') qnaId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/qna/${qnaId}/upvote`, undefined, customHeaders);
  }

  @ResponseMessage('Ghi danh khóa học thành công')
  @Post(':courseId/enroll')
  async enrollCourse(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/${courseId}/enroll`, undefined, customHeaders);
  }

  @ResponseMessage('Hủy ghi danh khóa học thành công')
  @Delete(':courseId/enroll')
  async unenrollCourse(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/${courseId}/enroll`, undefined, customHeaders);
  }

  @ResponseMessage('Lấy danh sách khóa học đã đăng ký thành công')
  @Get('my/enrolled')
  async getMyEnrolledCourses(
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', '/courses/my/enrolled', undefined, customHeaders);
  }

  @ResponseMessage('Kiểm tra trạng thái đăng ký khóa học thành công')
  @Get(':courseId/enrollment-status')
  async getEnrollmentStatus(
    @Param('courseId') courseId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const userId = user?.user_id;
    const customHeaders = {
      ...headers,
      ...(userId ? { 'x-user-id': userId } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${courseId}/enrollment-status`, undefined, customHeaders);
  }

  @Public()
  @ResponseMessage('Lấy chi tiết khóa học thành công')
  @Get(':id')
  async getCourseById(
    @Param('id') id: string,
    @Query('sanitize') sanitize: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    const qs = sanitize !== undefined ? `?sanitize=${sanitize}` : '';
    const res = await this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}${qs}`, undefined, customHeaders);
    return this.courseAuthorEnrichmentService.enrichCourseResponse(res, headers);
  }

  @Public()
  @ResponseMessage('Lấy toàn bộ cây chương trình học thành công')
  @Get(':id/curriculum')
  async getCourseCurriculum(
    @Param('id') id: string,
    @Query('sanitize') sanitize: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    const qs = sanitize !== undefined ? `?sanitize=${sanitize}` : '';
    const res = await this.apiGatewayService.forwardRequest('course', 'GET', `/courses/${id}/curriculum${qs}`, undefined, customHeaders);
    return this.courseAuthorEnrichmentService.enrichCourseResponse(res, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật khóa học thành công')
  @Put(':id')
  async updateCourse(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/${id}`, body, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa khóa học thành công')
  @Delete(':id')
  async deleteCourse(
    @Param('id') id: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/${id}`, undefined, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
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

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa chương học thành công')
  @Delete('modules/:moduleId')
  async deleteModule(
    @Param('moduleId') moduleId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/modules/${moduleId}`, undefined, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật chương học thành công')
  @Put('modules/:moduleId')
  async updateModule(
    @Param('moduleId') moduleId: string,
    @Body() body: Record<string, unknown>,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/modules/${moduleId}`, body, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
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

  @ResponseMessage('Lấy chi tiết bài học thành công')
  @Get('lessons/:lessonId')
  async getCourseLessonById(
    @Param('lessonId') lessonId: string,
    @User() user: IUser,
    @Headers() headers: IncomingHttpHeaders,
  ) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'GET', `/courses/lessons/${lessonId}`, undefined, customHeaders);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Cập nhật bài học thành công')
  @Put('lessons/:lessonId')
  async updateCourseLesson(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'PUT', `/courses/lessons/${lessonId}`, body, headers);
  }

  @Roles(UserRole.ADMIN, UserRole.INSTRUCTOR)
  @ResponseMessage('Xóa bài học thành công')
  @Delete('lessons/:lessonId')
  async deleteCourseLesson(@Param('lessonId') lessonId: string, @Headers() headers: IncomingHttpHeaders) {
    return this.apiGatewayService.forwardRequest('course', 'DELETE', `/courses/lessons/${lessonId}`, undefined, headers);
  }

  @ResponseMessage('Hoàn thành bài học thành công')
  @Post('lessons/:lessonId/complete')
  async completeCourseLesson(@Param('lessonId') lessonId: string, @Body() body: Record<string, unknown>, @User() user: IUser, @Headers() headers: IncomingHttpHeaders) {
    const customHeaders = {
      ...headers,
      ...(user?.user_id ? { 'x-user-id': user.user_id } : {}),
      ...(user?.email ? { 'x-user-email': user.email } : {}),
      ...(user?.role ? { 'x-user-role': user.role } : {}),
    };
    return this.apiGatewayService.forwardRequest('course', 'POST', `/courses/lessons/${lessonId}/complete`, body, customHeaders);
  }
}
