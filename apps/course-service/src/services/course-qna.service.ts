/**
 * @file course-qna.service.ts
 * @description Service quản lý hệ thống câu hỏi, trả lời và bình chọn hỏi đáp giữa học viên và giảng viên
 */

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CourseQnA, CourseQnAModel } from '@apps/course-service/src/schemas/course-qna.schema';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';

@Injectable()
export class CourseQnAService {
  constructor(
    @InjectModel(CourseQnA.name) private readonly qnaModel: CourseQnAModel,
    private readonly enrollmentService: EnrollmentService,
  ) {}

  async createCourseQnA(
    courseId: string,
    userId: string,
    payload: {
      lesson_id?: string;
      lesson_title?: string;
      title: string;
      body?: string;
      author_name?: string;
      author_avatar?: string;
      is_anonymous?: boolean;
    },
    role?: string,
  ) {
    await this.enrollmentService.verifyUserEnrollment(userId, courseId, role, 'đặt câu hỏi Hỏi & Đáp');
    const { primaryId } = await this.enrollmentService.resolveCourseIdentifiers(courseId);
    const isAnonymous = Boolean(payload.is_anonymous);

    const question = await this.qnaModel.create({
      course_id: primaryId,
      user_id: userId,
      lesson_id: payload.lesson_id,
      lesson_title: payload.lesson_title || 'Bài học hiện tại',
      author_name: payload.author_name || 'Học viên',
      author_avatar: payload.author_avatar || '',
      is_anonymous: isAnonymous,
      title: payload.title,
      body: payload.body || '',
      upvotes: 0,
      upvoted_user_ids: [],
      is_answered: true,
      answers: [
        {
          id: `ans-${Date.now()}`,
          author: 'LingoSphere AI Tutor',
          author_role: 'Gia sư AI',
          body: `Chào bạn! Cảm ơn câu hỏi về "${payload.title}". Giảng viên và Trợ lý AI đã ghi nhận thắc mắc và sẽ phản hồi chi tiết trong giây lát!`,
          upvotes: 0,
          created_at: new Date(),
        },
      ],
    });

    return question;
  }

  async getCourseQnA(courseId: string, lessonId?: string) {
    const { allIds } = await this.enrollmentService.resolveCourseIdentifiers(courseId);
    const filter: Record<string, unknown> = {
      course_id: { $in: allIds },
      isDeleted: false,
    };

    if (lessonId) {
      filter.lesson_id = lessonId;
    }

    const list = await this.qnaModel.find(filter).sort({ upvotes: -1, created_at: -1 }).lean().exec();
    return list.map((item) => {
      if (item.is_anonymous) {
        return {
          ...item,
          author_name: 'Học viên ẩn danh',
          author_avatar: '',
        };
      }
      return item;
    });
  }

  async addQnAAnswer(
    qnaId: string,
    userId: string,
    payload: { author: string; author_role?: string; author_avatar?: string; body: string },
    role?: string,
  ) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }

    const isStaff = role === 'INSTRUCTOR' || role === 'ADMIN';
    if (!isStaff) {
      throw new ForbiddenException('Chỉ Giảng viên hoặc Quản trị viên mới có quyền giải đáp câu hỏi này.');
    }

    await this.enrollmentService.verifyUserEnrollment(userId, qna.course_id, role, 'gửi câu trả lời Q&A');

    const newAnswer = {
      id: `ans-${Date.now()}`,
      user_id: userId,
      author: payload.author || (role === 'INSTRUCTOR' ? 'Giảng viên' : 'Quản trị viên'),
      author_role: payload.author_role || (role === 'INSTRUCTOR' ? 'Giảng viên' : 'Quản trị viên'),
      author_avatar: payload.author_avatar || '',
      body: payload.body,
      upvotes: 0,
      created_at: new Date(),
    };

    qna.answers.push(newAnswer);
    qna.is_answered = true;
    return qna.save();
  }

  async toggleQnAUpvote(qnaId: string, userId: string, role?: string) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }

    await this.enrollmentService.verifyUserEnrollment(userId, qna.course_id, role, 'bình chọn câu hỏi Q&A');
    const userIndex = qna.upvoted_user_ids.indexOf(userId);

    if (userIndex > -1) {
      qna.upvoted_user_ids.splice(userIndex, 1);
    } else {
      qna.upvoted_user_ids.push(userId);
    }

    qna.upvotes = qna.upvoted_user_ids.length;
    return qna.save();
  }
}
