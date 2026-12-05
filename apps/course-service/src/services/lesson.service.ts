// Service xử lý nghiệp vụ chương học, bài giảng video và quản lý tiến độ bài học.

import { ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel, LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionModel } from '@apps/course-service/src/schemas/lesson-question.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { CreateModuleDto } from '@apps/course-service/src/dto/module/create-module.dto';
import { CreateLessonDto } from '@apps/course-service/src/dto/lesson/create-lesson.dto';
import { UpdateLessonDto } from '@apps/course-service/src/dto/lesson/update-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson/complete-lesson.dto';
import {
  OutboxService,
  R2ClientContext,
  RedisService,
  ValidateObjectId,
  createR2Client,
  deleteR2Objects,
  extractR2StorageKey,
  isStaffRole,
  normalizeQuestionsArray,
  normalizeToRelativePath,
} from '@libs/common/src';

@Injectable()
export class LessonService {
  private readonly logger = new Logger(LessonService.name);
  private readonly r2Context: R2ClientContext;

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
    private readonly configService: ConfigService,
  ) {
    this.r2Context = createR2Client(this.configService);
  }

  private async invalidateCourseCache(courseId: string | { toString(): string }): Promise<void> {
    const cid = courseId.toString();
    await Promise.all([
      this.redisService.del(
        `course:curriculum:${cid}`,
        `course:curriculum:${cid}:sanitized`,
        `course:curriculum:${cid}:full`,
        `course:detail:${cid}`,
        `course:${cid}`,
      ),
      this.redisService.delByPattern(`*course*${cid}*`),
    ]).catch(() => null);
  }

  @ValidateObjectId()
  async createModule(courseId: string, dto: CreateModuleDto) {
    const { title, description, order_index, is_free_preview, theory_file_url, theory_file_name } = dto;
    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const count = await this.courseModuleModel.countDocuments({ course_id: courseId });
    const module = await this.courseModuleModel.create({
      course_id: courseId,
      title,
      description: description,
      order_index: order_index,
      is_free_preview: is_free_preview,
      theory_file_url: normalizeToRelativePath(theory_file_url) || undefined,
      theory_file_name,
    });

    course.total_modules = count + 1;
    await course.save();

    await this.invalidateCourseCache(courseId);

    return module;
  }

  @ValidateObjectId()
  async getCourseModules(courseId: string) {
    return this.courseModuleModel.find({ course_id: courseId }).sort({ order_index: 1 }).exec();
  }

  async getCoursesModulesBatch(courseIds: string[]) {
    const cleanIds = Array.from(new Set(courseIds.map((id) => id.trim()).filter(Boolean)));
    if (cleanIds.length === 0) return [];
    return this.courseModuleModel
      .find({ course_id: { $in: cleanIds } })
      .sort({ order_index: 1 })
      .lean()
      .exec();
  }

  @ValidateObjectId()
  async updateModule(moduleId: string, dto: Record<string, unknown>) {
    const payload = { ...dto };
    if (typeof payload.theory_file_url === 'string') {
      payload.theory_file_url = normalizeToRelativePath(payload.theory_file_url) || undefined;
    }
    if (typeof payload.speaking_file_url === 'string') {
      payload.speaking_file_url = normalizeToRelativePath(payload.speaking_file_url) || undefined;
    }
    if (typeof payload.writing_file_url === 'string') {
      payload.writing_file_url = normalizeToRelativePath(payload.writing_file_url) || undefined;
    }
    if (typeof payload.test_audio_url === 'string') {
      payload.test_audio_url = normalizeToRelativePath(payload.test_audio_url) || undefined;
    }
    if (typeof payload.challenge_audio_url === 'string') {
      payload.challenge_audio_url = normalizeToRelativePath(payload.challenge_audio_url) || undefined;
    }
    if (typeof payload.audio_url === 'string') {
      payload.audio_url = normalizeToRelativePath(payload.audio_url) || undefined;
    }
    if (Array.isArray(payload.challenge_questions)) {
      payload.challenge_questions = normalizeQuestionsArray(payload.challenge_questions as Array<Record<string, unknown>>);
    }
    if (Array.isArray(payload.post_mini_questions)) {
      payload.post_mini_questions = normalizeQuestionsArray(payload.post_mini_questions as Array<Record<string, unknown>>);
    }
    const module = await this.courseModuleModel.findByIdAndUpdate(
      moduleId,
      { $set: payload },
      { new: true },
    );
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }
    await this.invalidateCourseCache(module.course_id);
    return module;
  }


  @ValidateObjectId()
  async deleteModule(moduleId: string) {
    const module = await this.courseModuleModel.findById(moduleId);
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }

    const lessons = await this.courseLessonModel.find({ module_id: moduleId }).exec();
    const lessonIds = lessons.map((l) => l._id);

    const questions = await this.questionModel.find({ lesson_id: { $in: lessonIds } }).exec();

    const mediaKeys: string[] = [];
    const addKey = (urlOrKey?: string) => {
      const key = extractR2StorageKey(urlOrKey);
      if (key) mediaKeys.push(key);
    };

    if (Array.isArray(module.challenge_questions)) {
      module.challenge_questions.forEach((q) => {
        if (q?.media_url) addKey(q.media_url);
      });
    }
    if (Array.isArray(module.post_mini_questions)) {
      module.post_mini_questions.forEach((q) => {
        if (q?.media_url) addKey(q.media_url);
      });
    }

    for (const lesson of lessons) {
      addKey(lesson.video_url);
    }

    for (const q of questions) {
      addKey(q.audio_url);
      addKey(q.image_url);
    }

    await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, mediaKeys, this.logger);

    await Promise.all([
      this.courseModuleModel.findByIdAndUpdate(moduleId, { isDeleted: true, deletedAt: new Date() }),
      this.courseLessonModel.updateMany({ module_id: moduleId }, { isDeleted: true, deletedAt: new Date() }),
    ]);

    const remainingLessonsCount = await this.courseLessonModel.countDocuments({
      course_id: module.course_id,
      isDeleted: { $ne: true },
    });
    const remainingModulesCount = await this.courseModuleModel.countDocuments({
      course_id: module.course_id,
      isDeleted: { $ne: true },
    });

    await this.courseModel.findByIdAndUpdate(module.course_id, {
      total_modules: remainingModulesCount,
      total_lessons: remainingLessonsCount,
    });

    await this.invalidateCourseCache(module.course_id);

    try {
      await this.outboxService.createEvent('progress_queue', 'MODULE_DELETED', {
        event: 'MODULE_DELETED',
        course_id: module.course_id.toString(),
        module_id: moduleId,
        remaining_lessons_count: remainingLessonsCount,
      });
    } catch {}

    return {
      message: 'Đã xóa vĩnh viễn chương học và các bài học, media liên quan thành công',
      deleted_lessons_count: lessons.length,
      deleted_files_count: mediaKeys.length,
    };
  }

  @ValidateObjectId()
  async createLesson(courseId: string, moduleId: string, dto: CreateLessonDto) {
    const { title, lesson_type, video_url, content_html, exam_id, duration_seconds, order_index, theory_file_url, theory_file_name } = dto;
    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const module = await this.courseModuleModel.findById(moduleId);
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }

    const count = await this.courseLessonModel.countDocuments({ module_id: moduleId });
    const cleanVideoUrl = video_url ? video_url.trim() : undefined;
    const lesson = await this.courseLessonModel.create({
      course_id: courseId,
      module_id: moduleId,
      title,
      lesson_type: cleanVideoUrl ? LessonType.VIDEO : lesson_type,
      video_url: normalizeToRelativePath(cleanVideoUrl) || '',
      theory_file_url: normalizeToRelativePath(theory_file_url) || undefined,
      theory_file_name,
      content_html: content_html,
      exam_id: exam_id,
      duration_seconds: duration_seconds,
      order_index: typeof order_index === 'number' ? order_index : count + 1,
    });

    course.total_lessons += 1;
    await course.save();

    await this.invalidateCourseCache(courseId);

    return lesson;
  }

  @ValidateObjectId()
  async getLessonById(lessonId: string, userId?: string, role?: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    if (isStaffRole(role)) {
      return lesson;
    }

    if (lesson.is_free_preview) {
      return lesson;
    }

    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException('Vui lòng đăng nhập để xem nội dung bài học');
    }

    const enrollment = await this.enrollmentModel.findOne({
      user_id: userId,
      course_id: lesson.course_id,
      isDeleted: false,
    });

    if (!enrollment) {
      throw new ForbiddenException('Bạn cần đăng ký khóa học này để xem nội dung bài học.');
    }

    return lesson;
  }

  @ValidateObjectId()
  async getModuleLessons(moduleId: string) {
    return this.courseLessonModel.find({ module_id: moduleId }, { content_html: 0 }).sort({ order_index: 1 }).exec();
  }

  @ValidateObjectId()
  async updateLesson(lessonId: string, dto: UpdateLessonDto) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const { title, video_url, content_html, exam_id, duration_seconds, order_index, theory_file_url, theory_file_name } = dto;

    if (video_url !== undefined && lesson.video_url && lesson.video_url !== video_url) {
      const mediaKeys: string[] = [];
      const oldVidKey = extractR2StorageKey(lesson.video_url);
      if (oldVidKey) mediaKeys.push(oldVidKey);

      if (mediaKeys.length > 0) {
        await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, mediaKeys, this.logger);
        this.logger.log(`[Lesson Video Cleanup] Đã xóa video cũ trên R2 khi cập nhật bài học ${lessonId}: ${mediaKeys.join(', ')}`);
      }
    }

    let finalVideoUrl = video_url;
    if (video_url !== undefined) {
      finalVideoUrl = video_url ? video_url.trim() : undefined;
    }

    const updated = await this.courseLessonModel.findByIdAndUpdate(
      lessonId,
      {
        $set: {
          title,
          ...(finalVideoUrl !== undefined ? { video_url: normalizeToRelativePath(finalVideoUrl) } : {}),
          ...(theory_file_url !== undefined ? { theory_file_url: normalizeToRelativePath(theory_file_url) } : {}),
          ...(theory_file_name !== undefined ? { theory_file_name } : {}),
          content_html,
          exam_id,
          duration_seconds,
          order_index,
        },
      },
      { new: true },
    );

    await this.invalidateCourseCache(updated!.course_id);

    return updated;
  }

  @ValidateObjectId()
  async deleteLesson(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const questions = await this.questionModel.find({ lesson_id: lessonId }).exec();

    const mediaKeys: string[] = [];
    const addKey = (urlOrKey?: string) => {
      const key = extractR2StorageKey(urlOrKey);
      if (key) mediaKeys.push(key);
    };

    addKey(lesson.video_url);

    for (const q of questions) {
      addKey(q.audio_url);
      addKey(q.image_url);
    }

    await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, mediaKeys, this.logger);

    await this.courseLessonModel.findByIdAndUpdate(lessonId, {
      isDeleted: true,
      deletedAt: new Date(),
    });

    const remainingLessonsCount = await this.courseLessonModel.countDocuments({
      course_id: lesson.course_id,
      isDeleted: { $ne: true },
    });

    await this.courseModel.findByIdAndUpdate(lesson.course_id, {
      total_lessons: remainingLessonsCount,
    });

    await this.invalidateCourseCache(lesson.course_id);

    try {
      await this.outboxService.createEvent('progress_queue', 'LESSON_DELETED', {
        event: 'LESSON_DELETED',
        course_id: lesson.course_id.toString(),
        lesson_id: lessonId,
        remaining_lessons_count: remainingLessonsCount,
      });
    } catch {}

    return {
      message: 'Đã xóa vĩnh viễn bài học và toàn bộ media liên quan thành công',
      deleted_files_count: mediaKeys.length,
      deleted_questions_count: questions.length,
    };
  }

  @ValidateObjectId()
  async completeLesson(lessonId: string, userId: string, dto?: CompleteLessonDto) {
    const { time_spent_seconds } = dto || {};
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const timeSpent = time_spent_seconds || 0;

    const eventPayload = {
      event: 'LESSON_COMPLETED',
      user_id: userId,
      course_id: lesson.course_id.toString(),
      module_id: lesson.module_id.toString(),
      lesson_id: lessonId,
      lesson_title: lesson.title,
      is_completed: true,
      score: 100,
      xp_earned: 50,
      duration_seconds: timeSpent,
      time_spent_seconds: timeSpent,
      timestamp: new Date().toISOString(),
    };

    await this.outboxService.createEvent('user_queue', 'LESSON_COMPLETED', eventPayload);

    return {
      message: 'Hoàn thành bài học thành công',
      data: eventPayload,
    };
  }
}
