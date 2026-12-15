// Service trung gian điều phối các nghiệp vụ khóa học, bài giảng và bài kiểm tra.

import { Injectable } from '@nestjs/common';
import { CourseService } from '@apps/course-service/src/services/course.service';
import { LessonService } from '@apps/course-service/src/services/lesson.service';
import { CartService } from '@apps/course-service/src/services/cart.service';
import { WishlistService } from '@apps/course-service/src/services/wishlist.service';
import { CreateCourseDto } from '@apps/course-service/src/dto/course/create-course.dto';
import { UpdateCourseDto } from '@apps/course-service/src/dto/course/update-course.dto';
import { CreateModuleDto } from '@apps/course-service/src/dto/module/create-module.dto';
import { CreateLessonDto } from '@apps/course-service/src/dto/lesson/create-lesson.dto';
import { UpdateLessonDto } from '@apps/course-service/src/dto/lesson/update-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson/complete-lesson.dto';
import { DiscoveryClientService } from '@libs/config/src';
import { IUser } from '@libs/common/src';

@Injectable()
export class CourseServiceService {
  constructor(
    private readonly courseService: CourseService,
    private readonly lessonService: LessonService,
    private readonly cartService: CartService,
    private readonly wishlistService: WishlistService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  createCourse(dto: CreateCourseDto, authorId?: string) {
    return this.courseService.createCourse(dto, authorId);
  }

  getAllCourses(query?: Record<string, unknown> | string) {
    return this.courseService.getAllCourses(query);
  }

  getRecommendedCourses(query: {
    user_id?: string;
    total_score?: number;
    listening_score?: number;
    reading_score?: number;
    speaking_score?: number;
    weak_skills?: string[];
    category?: string;
    current_course_id?: string;
  }) {
    return this.courseService.getRecommendedCourses(query);
  }

  getTeacherCourses(teacherId: string) {
    return this.courseService.getTeacherCourses(teacherId);
  }

  updateCourseApprovalStatus(courseId: string, status: string, rejectionReason?: string) {
    return this.courseService.updateCourseApprovalStatus(courseId, status, rejectionReason);
  }

  getBestsellers(category?: string) {
    return this.courseService.getBestsellers(category);
  }

  getCourseById(id: string, sanitizeQuery?: string, user?: IUser) {
    return this.courseService.getCourseById(id, sanitizeQuery, user);
  }

  getCourseEnrollments(courseId: string) {
    return this.courseService.getCourseEnrollments(courseId);
  }

  getCourseCurriculum(courseId: string, sanitizeQuery?: string, user?: IUser) {
    return this.courseService.getCourseCurriculumWithUser(courseId, sanitizeQuery, user);
  }

  updateCourse(id: string, dto: UpdateCourseDto, user?: IUser) {
    return this.courseService.updateCourse(id, dto, user);
  }

  deleteCourse(id: string, user?: IUser) {
    return this.courseService.deleteCourse(id, user);
  }

  createModule(courseId: string, dto: CreateModuleDto) {
    return this.lessonService.createModule(courseId, dto);
  }

  getCourseModules(courseId: string) {
    return this.lessonService.getCourseModules(courseId);
  }

  getCoursesModulesBatch(courseIds: string[]) {
    return this.lessonService.getCoursesModulesBatch(courseIds);
  }

  deleteModule(moduleId: string, editorId?: string) {
    return this.lessonService.deleteModule(moduleId, editorId);
  }

  updateModule(moduleId: string, dto: Record<string, unknown>, editorId?: string) {
    return this.lessonService.updateModule(moduleId, dto, editorId);
  }

  getCourseTestLockStatus(courseId: string, scope?: string) {
    return this.courseService.getCourseTestLockStatus(courseId, scope);
  }

  getBatchCourseTestLockStatus(courseIds: string[]) {
    return this.courseService.getBatchCourseTestLockStatus(courseIds);
  }

  acquireCourseTestLock(
    courseId: string,
    scope: string,
    editor: { editor_id: string; editor_name?: string; editor_email?: string },
  ) {
    return this.courseService.acquireCourseTestLock(courseId, scope, editor);
  }

  releaseCourseTestLock(courseId: string, scope: string, editorId?: string) {
    return this.courseService.releaseCourseTestLock(courseId, scope, editorId);
  }


  createLesson(courseId: string, moduleId: string, dto: CreateLessonDto) {
    return this.lessonService.createLesson(courseId, moduleId, dto);
  }

  getLessonById(lessonId: string, userId?: string, role?: string) {
    return this.lessonService.getLessonById(lessonId, userId, role);
  }

  getModuleLessons(moduleId: string) {
    return this.lessonService.getModuleLessons(moduleId);
  }

  updateLesson(lessonId: string, dto: UpdateLessonDto) {
    return this.lessonService.updateLesson(lessonId, dto);
  }

  deleteLesson(lessonId: string) {
    return this.lessonService.deleteLesson(lessonId);
  }

  completeLesson(lessonId: string, userId: string, dto?: CompleteLessonDto) {
    return this.lessonService.completeLesson(lessonId, userId, dto);
  }

  getCart(userId: string) {
    return this.cartService.getCart(userId);
  }

  addToCart(userId: string, courseId: string) {
    return this.cartService.addToCart(userId, courseId);
  }

  removeFromCart(userId: string, courseId: string) {
    return this.cartService.removeFromCart(userId, courseId);
  }

  clearCart(userId: string) {
    return this.cartService.clearCart(userId);
  }

  getWishlist(userId: string) {
    return this.wishlistService.getWishlist(userId);
  }

  addToWishlist(userId: string, courseId: string) {
    return this.wishlistService.addToWishlist(userId, courseId);
  }

  removeFromWishlist(userId: string, courseId: string) {
    return this.wishlistService.removeFromWishlist(userId, courseId);
  }

  toggleWishlist(userId: string, courseId: string) {
    return this.wishlistService.toggleWishlist(userId, courseId);
  }

  createCourseReview(courseId: string, userId: string, payload: { rating: number; content?: string; user_name?: string; user_avatar?: string }, role?: string) {
    return this.courseService.createCourseReview(courseId, userId, payload, role);
  }

  getCourseReviews(courseId: string) {
    return this.courseService.getCourseReviews(courseId);
  }

  createCourseNote(courseId: string, userId: string, payload: { lesson_id: string; lesson_title?: string; timestamp: number; formatted_time?: string; content: string }, role?: string) {
    return this.courseService.createCourseNote(courseId, userId, payload, role);
  }

  getCourseNotes(courseId: string, userId: string, lessonId?: string, role?: string) {
    return this.courseService.getCourseNotes(courseId, userId, lessonId, role);
  }

  getMyCourseNotes(userId: string) {
    return this.courseService.getMyCourseNotes(userId);
  }

  deleteCourseNote(noteId: string, userId: string) {
    return this.courseService.deleteCourseNote(noteId, userId);
  }

  createCourseQnA(courseId: string, userId: string, payload: { lesson_id?: string; lesson_title?: string; title: string; body?: string; author_name?: string; author_avatar?: string; is_anonymous?: boolean }, role?: string) {
    return this.courseService.createCourseQnA(courseId, userId, payload, role);
  }

  getCourseQnA(courseId: string, lessonId?: string) {
    return this.courseService.getCourseQnA(courseId, lessonId);
  }

  getAdminCourseQnA(
    userId: string,
    role?: string,
    query?: { course_id?: string; status?: string; search?: string; page?: number; limit?: number },
  ) {
    return this.courseService.getAdminCourseQnA(userId, role, query);
  }

  addQnAAnswer(qnaId: string, userId: string, payload: { author: string; author_role?: string; author_avatar?: string; body: string }, role?: string) {
    return this.courseService.addQnAAnswer(qnaId, userId, payload, role);
  }

  deleteQnA(qnaId: string, userId: string, role?: string) {
    return this.courseService.deleteQnA(qnaId, userId, role);
  }

  toggleQnAUpvote(qnaId: string, userId: string, role?: string) {
    return this.courseService.toggleQnAUpvote(qnaId, userId, role);
  }

  enrollCourse(userId: string, courseId: string) {
    return this.courseService.enrollCourse(userId, courseId);
  }

  unenrollCourse(userId: string, courseId: string) {
    return this.courseService.unenrollCourse(userId, courseId);
  }

  getMyEnrolledCourses(userId: string) {
    return this.courseService.getMyEnrolledCourses(userId);
  }

  getEnrollmentStatus(userId: string, courseId: string, role?: string) {
    return this.courseService.getEnrollmentStatus(userId, courseId, role);
  }

  resetUserData(userId: string) {
    return this.courseService.resetUserData(userId);
  }
}
