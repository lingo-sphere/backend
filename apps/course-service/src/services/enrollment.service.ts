// Service quản lý việc ghi danh, xác thực quyền truy cập và kiểm tra trạng thái học tập của người dùng đối với khóa học.

import { ForbiddenException, Injectable, Logger, NotFoundException, Optional, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { OutboxService, RedisService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';

@Injectable()
export class EnrollmentService {
  private readonly logger = new Logger(EnrollmentService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) {}

  private isVipUser(cached: unknown): boolean {
    if (!cached) return false;
    if (cached === true || cached === 'true' || cached === '1') return true;
    if (typeof cached === 'object' && cached !== null) {
      const obj = cached as Record<string, unknown>;
      return Boolean(obj.is_premium || obj.tier === 'PREMIUM');
    }
    if (typeof cached === 'string') {
      try {
        const parsed = JSON.parse(cached);
        return Boolean(parsed?.is_premium || parsed?.tier === 'PREMIUM');
      } catch {
        return false;
      }
    }
    return false;
  }

  private async checkVipStatus(userId: string): Promise<boolean> {
    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    if (this.isVipUser(isPremiumCached)) {
      return true;
    }

    if (this.discoveryClientService) {
      try {
        const profile = await this.discoveryClientService.callService<{ is_premium?: boolean; role?: string }>(
          'user-service',
          `/users/profile/${userId}`,
          { headers: { 'x-user-id': userId } },
        ).catch(() => null);

        if (profile?.is_premium || profile?.role === 'INSTRUCTOR' || profile?.role === 'ADMIN') {
          await this.redisService.set(
            `user:premium:${userId}`,
            { is_premium: true, tier: 'PREMIUM' },
            86400,
          ).catch(() => null);
          return true;
        }
      } catch {}
    }

    return false;
  }

  async resolveCourseIdentifiers(courseId: string): Promise<{ primaryId: string; allIds: string[] }> {
    let primaryId = courseId;
    let allIds = [courseId];

    if (Types.ObjectId.isValid(courseId)) {
      primaryId = courseId;
      const course = await this.courseModel.findById(courseId).select('slug').lean();
      if (course && course.slug) {
        allIds.push(course.slug);
      }
    } else {
      const match = courseId.match(/-c([a-fA-F0-9]{24})\.html$/i) || courseId.match(/c([a-fA-F0-9]{24})/i);
      const cleanSlug = courseId.replace(/\.html$/i, '');

      if (match && match[1]) {
        primaryId = match[1];
        allIds.push(primaryId);
        allIds.push(cleanSlug);
      } else {
        const course = await this.courseModel.findOne({ slug: cleanSlug }).select('_id slug').lean();
        if (course) {
          primaryId = course._id.toString();
          allIds.push(primaryId);
          allIds.push(cleanSlug);
        }
      }
    }

    return { primaryId, allIds: Array.from(new Set(allIds)) };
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

    const isVip = await this.checkVipStatus(userId);
    if (isVip) {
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
    const course = await this.courseModel.findById(primaryId);
    if (!course) {
      throw new NotFoundException('Khóa học không tồn tại');
    }

    const isFree = typeof course.price === 'number' && course.price <= 0;
    if (!isFree) {
      throw new ForbiddenException('Khóa học này yêu cầu thanh toán. Vui lòng mua khóa học trước khi đăng ký.');
    }

    return this.enrollCourseInternal(userId, primaryId, course.title);
  }

  async enrollCourseInternal(userId: string, courseId: string, courseTitle?: string) {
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
      await Promise.allSettled([
        this.redisService.del(`course:curriculum:${primaryId}:sanitized`),
        this.redisService.del(`course:curriculum:${primaryId}:full`),
        this.redisService.del(`course:curriculum:${primaryId}`),
      ]);

      try {
        await this.outboxService.createEvent('notification_queue', 'COURSE_ENROLLED', {
          event: 'COURSE_ENROLLED',
          user_id: userId,
          course_id: primaryId,
          course_title: courseTitle || course?.title || 'Khóa học LingoSphere',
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
    const course = await this.courseModel.findById(primaryId);
    if (course && course.price && course.price > 0) {
      throw new ForbiddenException('Không thể tự hủy ghi danh khóa học trả phí. Vui lòng liên hệ quản trị viên để được hỗ trợ.');
    }

    const deleteResult = await this.enrollmentModel.deleteMany({ user_id: userId, course_id: { $in: allIds } });
    if (deleteResult.deletedCount > 0) {
      await this.courseModel.updateOne(
        { _id: primaryId, students_count: { $gt: 0 } },
        { $inc: { students_count: -1 } },
      );
      await Promise.allSettled([
        this.redisService.del(`course:curriculum:${primaryId}:sanitized`),
        this.redisService.del(`course:curriculum:${primaryId}:full`),
        this.redisService.del(`course:curriculum:${primaryId}`),
      ]);
    }
    return { success: true, message: 'Đã hủy ghi danh khóa học thành công' };
  }

  async getMyEnrolledCourses(userId: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }

    const isVip = await this.checkVipStatus(userId);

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

    const isVip = await this.checkVipStatus(userId);
    if (isVip) {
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
