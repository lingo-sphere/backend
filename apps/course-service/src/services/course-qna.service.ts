// Service quản lý hệ thống câu hỏi, trả lời và bình chọn hỏi đáp giữa học viên và nhân sự giảng dạy.

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseQnA, CourseQnAModel } from '@apps/course-service/src/schemas/course-qna.schema';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import { OutboxService, isStaffRole } from '@libs/common/src';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripHtmlPreview(html?: string): string {
  if (!html) return '';
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

@Injectable()
export class CourseQnAService {
  constructor(
    @InjectModel(CourseQnA.name) private readonly qnaModel: CourseQnAModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    private readonly enrollmentService: EnrollmentService,
    private readonly outboxService: OutboxService,
  ) {}

  private async resolveCourseRecord(courseIdOrSlug: string) {
    if (!courseIdOrSlug) return null;
    if (Types.ObjectId.isValid(courseIdOrSlug)) {
      const byId = await this.courseModel
        .findById(courseIdOrSlug)
        .select('_id title slug thumbnail_url author_id')
        .lean()
        .exec();
      if (byId) return byId;
    }
    const { primaryId } = await this.enrollmentService.resolveCourseIdentifiers(courseIdOrSlug);
    if (Types.ObjectId.isValid(primaryId)) {
      return this.courseModel
        .findById(primaryId)
        .select('_id title slug thumbnail_url author_id')
        .lean()
        .exec();
    }
    return this.courseModel
      .findOne({ slug: courseIdOrSlug })
      .select('_id title slug thumbnail_url author_id')
      .lean()
      .exec();
  }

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
      lesson_title: payload.lesson_title || '',
      author_name: payload.author_name || '',
      author_avatar: payload.author_avatar || '',
      is_anonymous: isAnonymous,
      title: payload.title,
      body: payload.body || '',
      upvotes: 0,
      upvoted_user_ids: [],
      is_answered: false,
      answers: [],
    });

    try {
      const course = await this.resolveCourseRecord(primaryId);
      const authorId = course?.author_id ? String(course.author_id) : '';
      if (authorId && authorId !== String(userId)) {
        await this.outboxService.createEvent('notification_queue', 'COURSE_QNA_QUESTION', {
          event: 'COURSE_QNA_QUESTION',
          event_id: `course-qna-q:${String(question._id)}`,
          user_id: authorId,
          course_id: String(course?._id || primaryId),
          course_title: course?.title || 'Khóa học LingoSphere',
          lesson_id: payload.lesson_id || '',
          lesson_title: payload.lesson_title || '',
          qna_id: String(question._id),
          question_title: payload.title,
          author_name: isAnonymous ? 'Học viên ẩn danh' : payload.author_name || 'Học viên',
          action_url: `/course-qna?courseId=${encodeURIComponent(String(course?._id || primaryId))}`,
        });
      }
    } catch {
      // Không chặn tạo câu hỏi nếu thông báo gặp lỗi tạm thời
    }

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

  async getAdminCourseQnA(
    userId: string,
    role?: string,
    query?: {
      course_id?: string;
      status?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ) {
    if (!isStaffRole(role)) {
      throw new ForbiddenException('Chỉ nhân sự giảng dạy hoặc Quản trị viên mới có quyền quản lý Hỏi & Đáp khóa học.');
    }

    const normalizedRole = (role || '').trim().toUpperCase();
    const isAdmin = normalizedRole === 'ADMIN';
    const page = Math.max(1, Number(query?.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query?.limit) || 10));

    const courseFilter: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (!isAdmin) {
      courseFilter.author_id = userId;
    }

    const accessibleCourses = await this.courseModel
      .find(courseFilter)
      .select('_id title slug thumbnail_url author_id')
      .sort({ created_at: -1 })
      .lean()
      .exec();

    const courseMap = new Map<
      string,
      { _id: string; title: string; slug?: string; thumbnail_url?: string }
    >();
    const allAllowedIdentifiers: string[] = [];

    for (const c of accessibleCourses) {
      const idStr = String(c._id);
      const entry = {
        _id: idStr,
        title: c.title || 'Khóa học',
        slug: c.slug,
        thumbnail_url: c.thumbnail_url,
      };
      courseMap.set(idStr, entry);
      allAllowedIdentifiers.push(idStr);
      if (c.slug) {
        courseMap.set(c.slug, entry);
        allAllowedIdentifiers.push(c.slug);
      }
    }

    const courseOptions = accessibleCourses.map((c) => ({
      _id: String(c._id),
      title: c.title || 'Khóa học',
    }));

    if (allAllowedIdentifiers.length === 0) {
      return {
        items: [],
        pagination: { page, limit, total: 0, total_pages: 1 },
        stats: { total: 0, pending: 0, answered: 0 },
        courses: courseOptions,
      };
    }

    let scopedCourseIds = allAllowedIdentifiers;
    if (query?.course_id && query.course_id !== 'ALL') {
      const requestedIds = query.course_id
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      const matchedIdentifiers: string[] = [];
      for (const reqId of requestedIds) {
        const matched = courseMap.get(reqId);
        if (matched) {
          matchedIdentifiers.push(matched._id);
          if (matched.slug) matchedIdentifiers.push(matched.slug);
        }
      }
      if (matchedIdentifiers.length === 0) {
        return {
          items: [],
          pagination: { page, limit, total: 0, total_pages: 1 },
          stats: { total: 0, pending: 0, answered: 0 },
          courses: courseOptions,
        };
      }
      scopedCourseIds = Array.from(new Set(matchedIdentifiers));
    }

    const baseFilter: Record<string, unknown> = {
      isDeleted: { $ne: true },
      course_id: { $in: scopedCourseIds },
    };

    const [totalAll, answeredAll, pendingAll] = await Promise.all([
      this.qnaModel.countDocuments(baseFilter),
      this.qnaModel.countDocuments({ ...baseFilter, is_answered: true }),
      this.qnaModel.countDocuments({ ...baseFilter, is_answered: { $ne: true } }),
    ]);

    const listFilter: Record<string, unknown> = { ...baseFilter };
    const statusParam = (query?.status || 'ALL').trim().toUpperCase();
    if (statusParam === 'PENDING' || statusParam === 'UNANSWERED') {
      listFilter.is_answered = { $ne: true };
    } else if (statusParam === 'ANSWERED') {
      listFilter.is_answered = true;
    }

    const searchText = (query?.search || '').trim();
    if (searchText) {
      const regex = new RegExp(escapeRegex(searchText), 'i');
      listFilter.$or = [
        { title: regex },
        { body: regex },
        { lesson_title: regex },
        { author_name: regex },
      ];
    }

    const total = await this.qnaModel.countDocuments(listFilter);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);

    const rows = await this.qnaModel
      .find(listFilter)
      .sort({ is_answered: 1, created_at: -1 })
      .skip((safePage - 1) * limit)
      .limit(limit)
      .lean()
      .exec();

    const items = rows.map((item) => {
      const courseMeta = courseMap.get(String(item.course_id));
      return {
        ...item,
        _id: String(item._id),
        course_id: courseMeta?._id || String(item.course_id),
        course_title: courseMeta?.title || 'Khóa học',
        course_slug: courseMeta?.slug || '',
        course_thumbnail: courseMeta?.thumbnail_url || '',
        author_name: item.is_anonymous ? 'Học viên ẩn danh' : item.author_name || 'Học viên',
        author_avatar: item.is_anonymous ? '' : item.author_avatar || '',
      };
    });

    return {
      items,
      pagination: {
        page: safePage,
        limit,
        total,
        total_pages: totalPages,
      },
      stats: {
        total: totalAll,
        pending: pendingAll,
        answered: answeredAll,
      },
      courses: courseOptions,
    };
  }

  async addQnAAnswer(
    qnaId: string,
    userId: string,
    payload: { author: string; author_role?: string; author_avatar?: string; body: string },
    role?: string,
  ) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna || qna.isDeleted) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }

    const isStaff = isStaffRole(role);
    if (!isStaff) {
      throw new ForbiddenException('Chỉ nhân sự giảng dạy hoặc Quản trị viên mới có quyền giải đáp câu hỏi này.');
    }

    const normalizedRole = (role || '').trim().toUpperCase();
    const course = await this.resolveCourseRecord(qna.course_id);
    if (normalizedRole !== 'ADMIN' && course?.author_id && String(course.author_id) !== String(userId)) {
      throw new ForbiddenException('Bạn chỉ có thể giải đáp câu hỏi thuộc khóa học do mình phụ trách.');
    }

    const defaultRoleLabel =
      normalizedRole === 'ADMIN'
        ? 'Quản trị viên'
        : normalizedRole === 'INSTRUCTOR' || normalizedRole === 'TEACHER'
        ? 'Giảng viên'
        : normalizedRole || 'Nhân sự học thuật';

    const newAnswer = {
      id: `ans-${Date.now()}`,
      user_id: userId,
      author: payload.author || defaultRoleLabel,
      author_role: payload.author_role || defaultRoleLabel,
      author_avatar: payload.author_avatar || '',
      body: payload.body,
      upvotes: 0,
      created_at: new Date(),
    };

    qna.answers.push(newAnswer);
    qna.is_answered = true;
    const saved = await qna.save();

    try {
      if (qna.user_id && String(qna.user_id) !== String(userId)) {
        const courseSlugPart = course?.slug ? `${course.slug}-c${String(course._id)}.html` : String(course?._id || qna.course_id);
        const lessonQuery = qna.lesson_id ? `?lesson=${encodeURIComponent(qna.lesson_id)}` : '';
        await this.outboxService.createEvent('notification_queue', 'COURSE_QNA_ANSWERED', {
          event: 'COURSE_QNA_ANSWERED',
          event_id: `course-qna-ans:${newAnswer.id}`,
          user_id: String(qna.user_id),
          course_id: String(course?._id || qna.course_id),
          course_title: course?.title || 'Khóa học LingoSphere',
          lesson_id: qna.lesson_id || '',
          lesson_title: qna.lesson_title || '',
          qna_id: String(qna._id),
          question_title: qna.title,
          answer_preview: stripHtmlPreview(payload.body).slice(0, 140),
          author_name: newAnswer.author,
          action_url: `/course/${courseSlugPart}${lessonQuery}`,
        });
      }
    } catch {
      // Không chặn lưu câu trả lời nếu thông báo gặp lỗi tạm thời
    }

    return saved;
  }

  async deleteQnA(qnaId: string, userId: string, role?: string) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna || qna.isDeleted) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }

    if (!isStaffRole(role)) {
      throw new ForbiddenException('Chỉ nhân sự giảng dạy hoặc Quản trị viên mới có quyền xóa câu hỏi này.');
    }

    const normalizedRole = (role || '').trim().toUpperCase();
    if (normalizedRole !== 'ADMIN') {
      const course = await this.resolveCourseRecord(qna.course_id);
      if (course?.author_id && String(course.author_id) !== String(userId)) {
        throw new ForbiddenException('Bạn chỉ có thể xóa câu hỏi thuộc khóa học do mình phụ trách.');
      }
    }

    qna.isDeleted = true;
    qna.deletedAt = new Date();
    await qna.save();
    return { success: true, message: 'Đã xóa câu hỏi Q&A thành công' };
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
