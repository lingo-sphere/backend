import { DiscoveryClientService } from '@libs/config/src';
import { collectManagedMedia, confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
// Service xử lý nghiệp vụ chương học, bài giảng video và quản lý tiến độ bài học.

import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel, LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { CreateModuleDto } from '@apps/course-service/src/dto/module/create-module.dto';
import { assertCourseTestLimits, moduleTestQuestions } from '@apps/course-service/src/services/course-test-limits';
import { validateCourseTestDurations } from '@apps/course-service/src/services/course-duration.util';
import { CreateLessonDto } from '@apps/course-service/src/dto/lesson/create-lesson.dto';
import { UpdateLessonDto } from '@apps/course-service/src/dto/lesson/update-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson/complete-lesson.dto';
import {
  buildActiveLearnersBlockMessage,
  buildOtherEditorBlockMessage,
  getCourseTestEditLock,
  OutboxService,
  RedisService,
  ValidateObjectId,
  extractR2StorageKey,
  isStaffRole,
  normalizeQuestionsArray,
  normalizeToRelativePath,
} from '@libs/common/src';

@Injectable()
export class LessonService {
  private readonly logger = new Logger(LessonService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
    private readonly configService: ConfigService,
    private readonly discovery: DiscoveryClientService,
  ) {}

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
    validateCourseTestDurations(dto);
    await confirmContentMedia(this.discovery, dto, courseId);
    const { title, description, order_index, is_free_preview, theory_file_url, theory_file_name } = dto;
    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const count = await this.courseModuleModel.countDocuments({ course_id: courseId });
    const module = await this.courseModuleModel.create({
      ...(dto.challenge_duration_minutes !== undefined ? { challenge_duration_minutes: dto.challenge_duration_minutes } : {}),
      ...(dto.assessment_config ? { assessment_config: dto.assessment_config } : {}),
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

  private async assertModuleTestEditable(
    courseId: string,
    moduleId: string,
    editorId?: string,
  ): Promise<void> {
    try {
      const res = await this.discovery.callService<{
        modules?: Record<string, number>;
      }>('progress', `/progress/internal/courses/${encodeURIComponent(courseId)}/active-sessions`, {
        method: 'GET',
        timeout: 4000,
      });
      const activeCount = Number(res?.modules?.[moduleId] || 0);
      if (activeCount > 0) {
        throw new ConflictException({
          code: 'COURSE_TEST_HAS_ACTIVE_LEARNERS',
          message: buildActiveLearnersBlockMessage(activeCount, 'bài kiểm tra chương này'),
          active_learner_count: activeCount,
          scope: `module:${moduleId}`,
        });
      }
    } catch (error) {
      if (error instanceof ConflictException) throw error;
    }

    const existingLock = await getCourseTestEditLock(this.redisService, courseId, moduleId, 'challenge');
    if (existingLock && editorId && existingLock.editor_id !== editorId) {
      throw new ConflictException({
        code: 'COURSE_TEST_BEING_EDITED_BY_OTHER',
        message: buildOtherEditorBlockMessage(existingLock.editor_name || existingLock.editor_email),
        edit_lock: existingLock,
      });
    }
  }

  @ValidateObjectId()
  async updateModule(moduleId: string, dto: Record<string, unknown>, editorId?: string) {
    const existingForLock = await this.courseModuleModel
      .findById(moduleId)
      .select('course_id assessment_config')
      .lean()
      .exec();
    const touchesModuleTest = [
      'challenge_questions',
      'post_mini_questions',
      'challenge_passing_score',
      'post_mini_passing_score',
      'challenge_duration_minutes',
      'post_mini_duration_minutes',
      'challenge_audio_url',
      'test_audio_url',
      'speaking_prompt',
      'writing_prompt',
      'speaking_tasks',
      'writing_tasks',
      'assessment_config',
    ].some((key) => dto[key] !== undefined);
    if (existingForLock && touchesModuleTest) {
      await this.assertModuleTestEditable(String(existingForLock.course_id), moduleId, editorId);
    }
    const durationConfig = dto.challenge_duration_minutes !== undefined ? existingForLock : null;
    validateCourseTestDurations(dto, durationConfig?.assessment_config);
    await confirmContentMedia(this.discovery, dto, moduleId);
    const payload = { ...dto };
    const nextTestQuestions = moduleTestQuestions(payload);
    if (nextTestQuestions) {
      const existingModule = await this.courseModuleModel.findById(moduleId).lean().exec();
      if (existingModule) {
        const parentCourse = await this.courseModel.findById(existingModule.course_id).select('category').lean().exec();
        assertCourseTestLimits(
          'CHAPTER',
          parentCourse?.category,
          nextTestQuestions,
          moduleTestQuestions(existingModule as unknown as Record<string, unknown>),
          `Bài kiểm tra "${existingModule.title || 'chương học'}"`,
        );
      }
    }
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
  async deleteModule(moduleId: string, editorId?: string) {
    const module = await this.courseModuleModel.findById(moduleId);
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }
    await this.assertModuleTestEditable(String(module.course_id), moduleId, editorId);

    const lessons = await this.courseLessonModel.find({ module_id: moduleId }).exec();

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


    await Promise.all([
      this.courseModuleModel.findByIdAndUpdate(moduleId, { isDeleted: true, deletedAt: new Date() }),
      this.courseLessonModel.updateMany({ module_id: moduleId }, { isDeleted: true, deletedAt: new Date() }),
    ]);

    await this.outboxService.createEvent('media.lifecycle', 'MEDIA_RELEASE', { event: 'MEDIA_RELEASE', source_service: 'COURSE', content_id: String(module.course_id), file_keys: [...new Set([...mediaKeys, ...collectManagedMedia(module.toObject()), ...lessons.flatMap(l => collectManagedMedia(l.toObject()))])] });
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
      deleted_files_count: 0,
      cleanup_scheduled_count: mediaKeys.length,
    };
  }

  @ValidateObjectId()
  async createLesson(courseId: string, moduleId: string, dto: CreateLessonDto) {
    await confirmContentMedia(this.discovery, dto, courseId);
    const { title, lesson_type, video_url, content_html, exam_id, duration_seconds, order_index } = dto;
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
    await confirmContentMedia(this.discovery, dto, lessonId);
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const { title, video_url, content_html, exam_id, duration_seconds, order_index } = dto;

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
          content_html,
          exam_id,
          duration_seconds,
          order_index,
        },
      },
      { new: true },
    );

    if (video_url !== undefined && lesson.video_url && lesson.video_url !== video_url) await this.outboxService.createEvent('media.lifecycle', 'MEDIA_RELEASE', { event: 'MEDIA_RELEASE', source_service: 'COURSE', content_id: String(lesson.course_id), file_keys: [extractR2StorageKey(lesson.video_url)].filter(Boolean) });
    await this.invalidateCourseCache(updated!.course_id);

    return updated;
  }

  @ValidateObjectId()
  async deleteLesson(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const mediaKeys: string[] = [];
    const addKey = (urlOrKey?: string) => {
      const key = extractR2StorageKey(urlOrKey);
      if (key) mediaKeys.push(key);
    };

    addKey(lesson.video_url);


    await this.courseLessonModel.findByIdAndUpdate(lessonId, {
      isDeleted: true,
      deletedAt: new Date(),
    });

    await this.outboxService.createEvent('media.lifecycle', 'MEDIA_RELEASE', { event: 'MEDIA_RELEASE', source_service: 'COURSE', content_id: String(lesson.course_id), file_keys: mediaKeys });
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
      message: 'Đã lưu trữ bài học và lên lịch dọn media không còn sử dụng',
      deleted_files_count: mediaKeys.length,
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
