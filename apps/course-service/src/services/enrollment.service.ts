/**
 * @file enrollment.service.ts
 * @description Service quản lý việc ghi danh, xác thực quyền truy cập và kiểm tra trạng thái học tập của người dùng đối với khóa học
 */

import { ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { OutboxService, RedisService } from '@libs/common/src';

@Injectable()
export class EnrollmentService {
  private readonly logger = new Logger(EnrollmentService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
  ) {}

  async resolveCourseIdentifiers(courseId: string): Promise<{ primaryId: string; allIds: string[] }> {
    let primaryId = courseId;
    const allIds = [courseId];

    if (Types.ObjectId.isValid(courseId)) {
      primaryId = courseId;
      const course = await this.courseModel.findById(courseId).select('slug').lean();
      if (course && course.slug) allIds.push(course.slug);
    } else {
      const course = await this.courseModel.findOne({ slug: courseId }).select('_id slug').lean();
      if (course) {
        primaryId = course._id.toString();
        allIds.push(primaryId);
        if (course.slug) allIds.push(course.slug);
      }
    }

    return {
      primaryId,
      allIds: Array.from(new Set(allIds.filter(Boolean))),
    };
  }

  async verifyUserEnrollment(
    userId: string,
    courseId: string,
    role?: string,
    actionName: string = 'sử dụng tính năng này',
  ): Promise<boolean> {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException(`Vui lòng đăng nhập để ${actionName}.`);
    }

    const userRole = (role || '').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'INSTRUCTOR') {
      return true;
    }

    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    if (isPremiumCached === 'true' || isPremiumCached === '1') {
      return true;
    }

    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    const enrollment = await this.enrollmentModel.findOne({
      user_id: userId,
      course_id: { $in: allIds },
      isDeleted: false,
    });

    if (!enrollment) {
      throw new ForbiddenException(`Bạn cần mua hoặc ghi danh khóa học này để ${actionName}.`);
    }

    return true;
  }

  async enrollCourse(userId: string, courseId: string) {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException('Vui lòng đăng nhập để đăng ký khóa học');
    }

    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    let enrollment = await this.enrollmentModel.findOne({ user_id: userId, course_id: primaryId, isDeleted: false });

    if (!enrollment) {
      enrollment = await this.enrollmentModel.create({
        user_id: userId,
        course_id: primaryId,
        status: 'ACTIVE',
        enrolled_at: new Date(),
      });
      const course = await this.courseModel.findByIdAndUpdate(primaryId, { $inc: { students_count: 1 } });

      try {
        await this.outboxService.createEvent('notification_queue', 'COURSE_ENROLLED', {
          event: 'COURSE_ENROLLED',
          user_id: userId,
          course_id: primaryId,
          course_title: course?.title || 'Khóa học LingoSphere',
          enrolled_at: new Date().toISOString(),
        });
      } catch (err: unknown) {
        this.logger.warn(`Không thể ghi nhận sự kiện COURSE_ENROLLED: ${(err as Error)?.message}`);
      }
    }

    return enrollment;
  }

  async unenrollCourse(userId: string, courseId: string) {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }

    const { allIds, primaryId } = await this.resolveCourseIdentifiers(courseId);
    await this.enrollmentModel.deleteMany({ user_id: userId, course_id: { $in: allIds } });
    await this.courseModel.findByIdAndUpdate(primaryId, { $inc: { students_count: -1 } });
    return { success: true, message: 'Đã hủy ghi danh khóa học thành công' };
  }

  async getMyEnrolledCourses(userId: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }

    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    const isVip = isPremiumCached === 'true' || isPremiumCached === '1';

    const enrollments = await this.enrollmentModel.find({ user_id: userId, isDeleted: false }).sort({ enrolled_at: -1 }).exec();
    const enrolledCourseIds = new Set(enrollments.map((e) => e.course_id));

    if (isVip) {
      const allPublishedCourses = await this.courseModel.find({ is_published: true, isDeleted: false }).exec();
      return allPublishedCourses.map((c) => {
        const existingEnrollment = enrollments.find((e) => e.course_id === c._id.toString());
        return {
          _id: existingEnrollment?._id || `vip_${c._id}`,
          user_id: userId,
          course_id: c._id.toString(),
          status: 'ACTIVE',
          enrolled_at: existingEnrollment?.enrolled_at || new Date(),
          course: c,
        };
      });
    }

    const courses = await this.courseModel.find({ _id: { $in: Array.from(enrolledCourseIds) }, isDeleted: false }).exec();
    return enrollments.map((e) => {
      const c = courses.find((course) => course._id.toString() === e.course_id);
      return {
        _id: e._id,
        user_id: e.user_id,
        course_id: e.course_id,
        status: e.status,
        enrolled_at: e.enrolled_at,
        course: c || null,
      };
    });
  }

  async getEnrollmentStatus(userId: string, courseId: string, role?: string) {
    if (!userId || userId === 'guest_user') {
      return { is_enrolled: false };
    }

    const userRole = (role || '').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'INSTRUCTOR') {
      return { is_enrolled: true, role: userRole };
    }

    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    if (isPremiumCached === 'true' || isPremiumCached === '1') {
      return { is_enrolled: true, is_premium: true };
    }

    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    const enrollment = await this.enrollmentModel.findOne({
      user_id: userId,
      course_id: { $in: allIds },
      isDeleted: false,
    });

    return {
      is_enrolled: Boolean(enrollment),
      enrolled_at: enrollment?.enrolled_at,
    };
  }

  async resetUserEnrollments(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    const enrollments = await this.enrollmentModel.find({ user_id: userId }).exec();
    for (const enrollment of enrollments) {
      if (enrollment.course_id) {
        await this.courseModel.findByIdAndUpdate(enrollment.course_id, { $inc: { students_count: -1 } }).exec();
      }
    }
    await this.enrollmentModel.deleteMany({ user_id: userId }).exec();
    return { success: true, count: enrollments.length };
  }
}
