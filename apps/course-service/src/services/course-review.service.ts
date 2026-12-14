// Service quản lý đánh giá, xếp hạng và phản hồi của học viên đối với khóa học.

import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseReview, CourseReviewModel } from '@apps/course-service/src/schemas/course-review.schema';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import { RedisService } from '@libs/common/src';

@Injectable()
export class CourseReviewService {
  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseReview.name) private readonly reviewModel: CourseReviewModel,
    private readonly enrollmentService: EnrollmentService,
    private readonly redisService: RedisService,
  ) {}

  async createCourseReview(
    courseId: string,
    userId: string,
    payload: { rating: number; content?: string; user_name?: string; user_avatar?: string },
    role?: string,
  ) {
    await this.enrollmentService.verifyUserEnrollment(userId, courseId, role, 'gửi đánh giá khóa học');
    const { primaryId, allIds } = await this.enrollmentService.resolveCourseIdentifiers(courseId);
    const { rating, content, user_name, user_avatar } = payload;
    const safeRating = Math.max(1, Math.min(5, Number(rating) || 5));

    const existing = await this.reviewModel.findOne({
      course_id: { $in: allIds },
      user_id: userId,
      isDeleted: false,
    });

    // Mỗi tài khoản chỉ được đánh giá một khóa học một lần
    if (existing) {
      throw new ConflictException('Bạn đã đánh giá khóa học này rồi. Mỗi tài khoản chỉ được đánh giá một lần.');
    }

    let reviewDoc;
    try {
      reviewDoc = await this.reviewModel.create({
        course_id: primaryId,
        user_id: userId,
        user_name: user_name || 'Học viên',
        user_avatar: user_avatar || '',
        rating: safeRating,
        content: content || '',
      });
    } catch (err) {
      // Hai yêu cầu gửi cùng lúc: chỉ mục duy nhất (course_id, user_id) chặn bản thứ hai
      if ((err as { code?: number })?.code === 11000) {
        throw new ConflictException('Bạn đã đánh giá khóa học này rồi. Mỗi tài khoản chỉ được đánh giá một lần.');
      }
      throw err;
    }

    const allReviews = await this.reviewModel.find({ course_id: { $in: allIds }, isDeleted: false });
    const totalCount = allReviews.length;
    const avgRating = totalCount > 0
      ? Number((allReviews.reduce((sum, r) => sum + r.rating, 0) / totalCount).toFixed(1))
      : 0;

    await this.courseModel.findByIdAndUpdate(primaryId, {
      rating: avgRating,
      rating_count: totalCount,
    });

    await Promise.allSettled([
      this.redisService.del(`course:curriculum:v2:${primaryId}:sanitized`),
      this.redisService.del(`course:curriculum:v2:${primaryId}:full`),
      this.redisService.del(`course:curriculum:v2:${courseId}:sanitized`),
      this.redisService.del(`course:curriculum:v2:${courseId}:full`),
      this.redisService.del(`course:curriculum:${primaryId}:sanitized`),
      this.redisService.del(`course:curriculum:${primaryId}:full`),
      this.redisService.del(`course:curriculum:${primaryId}`),
      this.redisService.del(`course:curriculum:${courseId}:sanitized`),
      this.redisService.del(`course:curriculum:${courseId}:full`),
      this.redisService.del(`course:curriculum:${courseId}`),
      this.redisService.delByPattern('course:cache:list:*'),
    ]);

    return {
      review: reviewDoc,
      rating: avgRating,
      rating_count: totalCount,
    };
  }

  async getCourseReviews(courseId: string) {
    const { allIds } = await this.enrollmentService.resolveCourseIdentifiers(courseId);
    const reviews = await this.reviewModel
      .find({ course_id: { $in: allIds }, isDeleted: false })
      .sort({ created_at: -1 })
      .exec();

    const total = reviews.length;
    const distribution = [5, 4, 3, 2, 1].map((stars) => {
      const count = reviews.filter((r) => Math.round(r.rating) === stars).length;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;
      return { stars, count, percent };
    });

    const avgRating = total > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
      : 0;

    return {
      reviews,
      rating: avgRating,
      rating_count: total,
      distribution,
    };
  }
}
