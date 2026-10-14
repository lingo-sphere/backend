// Service quản lý ghi chú bài học của học viên trong quá trình học tập.
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CourseNote, CourseNoteModel } from '@apps/course-service/src/schemas/course-note.schema';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';

@Injectable()
export class CourseNoteService {
  constructor(
    @InjectModel(CourseNote.name) private readonly noteModel: CourseNoteModel,
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    private readonly enrollmentService: EnrollmentService,
  ) {}

  async createCourseNote(
    courseId: string,
    userId: string,
    payload: { lesson_id: string; lesson_title?: string; timestamp: number; formatted_time?: string; content: string },
    role?: string,
  ) {
    await this.enrollmentService.verifyUserEnrollment(userId, courseId, role, 'tạo ghi chú bài học');
    const { primaryId } = await this.enrollmentService.resolveCourseIdentifiers(courseId);

    return this.noteModel.create({
      course_id: primaryId,
      user_id: userId,
      lesson_id: payload.lesson_id,
      lesson_title: payload.lesson_title || '',
      timestamp: Math.floor(payload.timestamp || 0),
      formatted_time: payload.formatted_time || '00:00',
      content: payload.content || '',
    });
  }

  async getCourseNotes(courseId: string, userId: string, lessonId?: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }

    const { allIds } = await this.enrollmentService.resolveCourseIdentifiers(courseId);
    const filter: Record<string, unknown> = {
      course_id: { $in: allIds },
      user_id: userId,
      $or: [{ isDeleted: false }, { isDeleted: { $exists: false } }],
    };

    if (lessonId) {
      filter.lesson_id = lessonId;
    }

    const notes = await this.noteModel.find(filter).sort({ timestamp: 1, created_at: -1 }).lean().exec();
    return notes.map((n) => ({
      ...n,
      _id: (n as Record<string, unknown>)._id ? (n as Record<string, unknown>)._id.toString() : '',
    }));
  }

  async getMyCourseNotes(userId: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }

    const notes = await this.noteModel
      .find({ user_id: userId, isDeleted: false })
      .sort({ created_at: -1 })
      .lean()
      .exec();

    if (!notes || notes.length === 0) {
      return [];
    }

    const courseIds = Array.from(new Set(notes.map((n) => n.course_id).filter(Boolean)));
    const courses = await this.courseModel
      .find({
        $or: [
          { _id: { $in: courseIds } },
          { id: { $in: courseIds } },
          { slug: { $in: courseIds } },
        ],
      })
      .select('title slug thumbnail_url')
      .lean()
      .exec();

    const courseMap = new Map<string, { title: string; slug: string; thumbnail_url?: string }>();
    for (const c of courses) {
      if (c._id) courseMap.set(c._id.toString(), { title: c.title, slug: c.slug, thumbnail_url: c.thumbnail_url });
      if ((c as Record<string, unknown>).id) courseMap.set(String((c as Record<string, unknown>).id), { title: c.title, slug: c.slug, thumbnail_url: c.thumbnail_url });
      if (c.slug) courseMap.set(c.slug, { title: c.title, slug: c.slug, thumbnail_url: c.thumbnail_url });
    }

    return notes.map((n) => {
      const courseInfo = courseMap.get(n.course_id.toString()) || courseMap.get(n.course_id);
      return {
        _id: (n as Record<string, unknown>)._id ? (n as Record<string, unknown>)._id.toString() : '',
        course_id: n.course_id,
        course_title: courseInfo?.title || 'Khóa học',
        course_slug: courseInfo?.slug || n.course_id,
        course_thumbnail: courseInfo?.thumbnail_url || '',
        lesson_id: n.lesson_id,
        lesson_title: n.lesson_title || '',
        timestamp: n.timestamp || 0,
        formatted_time: n.formatted_time || '00:00',
        content: n.content,
        created_at: (n as Record<string, unknown>).created_at || (n as Record<string, unknown>).createdAt || new Date().toISOString(),
      };
    });
  }

  async deleteCourseNote(noteId: string, userId: string) {
    return this.noteModel.findOneAndDelete({ _id: noteId, user_id: userId });
  }
}
