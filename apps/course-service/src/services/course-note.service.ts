/**
 * @file course-note.service.ts
 * @description Service quản lý ghi chú bài học của học viên trong quá trình học tập
 */

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { CourseNote, CourseNoteModel } from '@apps/course-service/src/schemas/course-note.schema';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';

@Injectable()
export class CourseNoteService {
  constructor(
    @InjectModel(CourseNote.name) private readonly noteModel: CourseNoteModel,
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
      isDeleted: false,
    };

    if (lessonId) {
      filter.lesson_id = lessonId;
    }

    return this.noteModel.find(filter).sort({ timestamp: 1, created_at: -1 }).exec();
  }

  async deleteCourseNote(noteId: string, userId: string) {
    return this.noteModel.findOneAndDelete({ _id: noteId, user_id: userId });
  }
}
