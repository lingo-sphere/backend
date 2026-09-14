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
      theory_file_url,
      theory_file_name,
    });

    course.total_modules = count + 1;
    await course.save();

    await this.redisService.del(`course:curriculum:${courseId}`);

    return module;
  }

  @ValidateObjectId()
  async getCourseModules(courseId: string) {
    return this.courseModuleModel.find({ course_id: courseId }).sort({ order_index: 1 }).exec();
  }

  @ValidateObjectId()
  async updateModule(moduleId: string, dto: Record<string, unknown>) {
    const module = await this.courseModuleModel.findByIdAndUpdate(
      moduleId,
      { $set: dto },
      { new: true },
    );
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }
    await this.redisService.del(`course:curriculum:${module.course_id}`);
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
      if (lesson.qualities && typeof lesson.qualities === 'object') {
        Object.values(lesson.qualities).forEach((val) => {
          if (typeof val === 'string') addKey(val);
        });
      }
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

    await Promise.all([
      this.redisService.del(`course:curriculum:${module.course_id}`),
      this.redisService.del(`course:curriculum:${module.course_id}:sanitized`),
      this.redisService.del(`course:curriculum:${module.course_id}:full`),
    ]);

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
    const { video_url: finalVideoUrl, qualities: finalQualities } = this.normalizeVideoToHls(video_url);
    const lesson = await this.courseLessonModel.create({
      course_id: courseId,
      module_id: moduleId,
      title,
      lesson_type: finalVideoUrl ? LessonType.VIDEO : lesson_type,
      video_url: finalVideoUrl,
      qualities: finalQualities,
      theory_file_url,
      theory_file_name,
      content_html: content_html,
      exam_id: exam_id,
      duration_seconds: duration_seconds,
      order_index: typeof order_index === 'number' ? order_index : count + 1,
    });

    course.total_lessons += 1;
    await course.save();

    await this.redisService.del(`course:curriculum:${courseId}`);

    return lesson;
  }

  @ValidateObjectId()
  async getLessonById(lessonId: string, userId?: string, role?: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const userRole = (role || '').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'INSTRUCTOR') {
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

      if (lesson.qualities && typeof lesson.qualities === 'object') {
        Object.values(lesson.qualities).forEach((val) => {
          const qk = extractR2StorageKey(val as string);
          if (qk) mediaKeys.push(qk);
        });
      }

      if (mediaKeys.length > 0) {
        await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, mediaKeys, this.logger);
        this.logger.log(`[Lesson Video Cleanup] Đã xóa video cũ trên R2 khi cập nhật bài học ${lessonId}: ${mediaKeys.join(', ')}`);
      }
    }

    let finalVideoUrl = video_url;
    let finalQualities = lesson.qualities;
    if (video_url !== undefined) {
      const normalized = this.normalizeVideoToHls(video_url, lesson.qualities);
      finalVideoUrl = normalized.video_url;
      finalQualities = normalized.qualities;
    }

    const updated = await this.courseLessonModel.findByIdAndUpdate(
      lessonId,
      {
        $set: {
          title,
          ...(finalVideoUrl !== undefined ? { video_url: finalVideoUrl, qualities: finalQualities } : {}),
          ...(theory_file_url !== undefined ? { theory_file_url } : {}),
          ...(theory_file_name !== undefined ? { theory_file_name } : {}),
          content_html,
          exam_id,
          duration_seconds,
          order_index,
        },
      },
      { new: true },
    );

    await this.redisService.del(`course:curriculum:${updated!.course_id}`);

    return updated;
  }

  private normalizeVideoToHls(videoUrl?: string, existingQualities?: Record<string, string>): {
    video_url?: string;
    qualities?: Record<string, string>;
  } {
    if (!videoUrl || !videoUrl.trim()) {
      return { video_url: videoUrl, qualities: existingQualities };
    }

    const trimmed = videoUrl.trim();
    if (trimmed.includes('.m3u8')) {
      const folderMatch = trimmed.match(/(.+)\/hls\/([^/]+)\/master\.m3u8/);
      if (folderMatch) {
        const basePrefix = `${folderMatch[1]}/hls/${folderMatch[2]}`;
        const autoQualities = {
          auto: trimmed,
          '1080p': `${basePrefix}/1080p/playlist.m3u8`,
          '720p': `${basePrefix}/720p/playlist.m3u8`,
          '360p': `${basePrefix}/360p/playlist.m3u8`,
        };
        return {
          video_url: trimmed,
          qualities: existingQualities && Object.keys(existingQualities).length > 0 ? existingQualities : autoQualities,
        };
      }
      return { video_url: trimmed, qualities: existingQualities };
    }

    if (trimmed.includes('.mp4')) {
      const r2Match = trimmed.match(/(https:\/\/[^/]+\/courses\/[^/]+)/);
      if (r2Match) {
        const basePrefix = r2Match[1];
        const hlsMaster = `${basePrefix}/hls/master.m3u8`;
        const autoQualities = {
          auto: hlsMaster,
          '1080p': `${basePrefix}/hls/1080p/playlist.m3u8`,
          '720p': `${basePrefix}/hls/720p/playlist.m3u8`,
          '360p': `${basePrefix}/hls/360p/playlist.m3u8`,
        };
        return {
          video_url: hlsMaster,
          qualities: existingQualities && Object.keys(existingQualities).length > 0 ? existingQualities : autoQualities,
        };
      }
    }

    return { video_url: trimmed, qualities: existingQualities };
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
    if (lesson.qualities && typeof lesson.qualities === 'object') {
      Object.values(lesson.qualities).forEach((val) => {
        if (typeof val === 'string') addKey(val);
      });
    }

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

    await Promise.all([
      this.redisService.del(`course:curriculum:${lesson.course_id}`),
      this.redisService.del(`course:curriculum:${lesson.course_id}:sanitized`),
      this.redisService.del(`course:curriculum:${lesson.course_id}:full`),
    ]);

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
