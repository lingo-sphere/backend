import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseModel } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionModel } from '@apps/course-service/src/schemas/lesson-question.schema';
import { CreateLessonDto, CreateModuleDto, UpdateLessonDto } from '@apps/course-service/src/dto/module-lesson.dto';
import { CompleteLessonDto } from '@apps/course-service/src/dto/lesson-question.dto';
import { OutboxService, RedisService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class LessonService {
  private readonly logger = new Logger(LessonService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    private readonly redisService: RedisService,
    private readonly outboxService: OutboxService,
  ) {}

  @ValidateObjectId()
  async createModule(courseId: string, dto: CreateModuleDto) {
    const { title, description, order_index, is_free_preview } = dto;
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
  async deleteModule(moduleId: string) {
    const module = await this.courseModuleModel.findById(moduleId);
    if (!module) {
      throw new NotFoundException(`Không tìm thấy chương học cho ID: ${moduleId}`);
    }

    await this.courseLessonModel.softDelete({ module_id: moduleId });
    await this.courseModuleModel.softDelete({ _id: moduleId });

    await this.courseModel.findByIdAndUpdate(module.course_id, { $inc: { total_modules: -1 } });

    await this.redisService.del(`course:curriculum:${module.course_id}`);

    return { message: 'Đã xóa mềm chương học và các bài học liên quan thành công' };
  }

  @ValidateObjectId()
  async createLesson(courseId: string, moduleId: string, dto: CreateLessonDto) {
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
    const lesson = await this.courseLessonModel.create({
      course_id: courseId,
      module_id: moduleId,
      title,
      lesson_type,
      video_url: video_url,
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
  async getLessonById(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }
    return lesson;
  }

  @ValidateObjectId()
  async getModuleLessons(moduleId: string) {
    return this.courseLessonModel.find({ module_id: moduleId }, { content_html: 0 }).sort({ order_index: 1 }).exec();
  }

  @ValidateObjectId()
  async updateLesson(lessonId: string, dto: UpdateLessonDto) {
    const { title, video_url, content_html, exam_id, duration_seconds, order_index } = dto;
    const updated = await this.courseLessonModel.findByIdAndUpdate(
      lessonId,
      {
        $set: {
          title,
          video_url,
          content_html,
          exam_id,
          duration_seconds,
          order_index,
        },
      },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    await this.redisService.del(`course:curriculum:${updated.course_id}`);

    return updated;
  }

  @ValidateObjectId()
  async deleteLesson(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    await this.questionModel.softDelete({ lesson_id: lessonId });
    await this.courseLessonModel.softDelete({ _id: lessonId });
    await this.courseModel.findByIdAndUpdate(lesson.course_id, { $inc: { total_lessons: -1 } });

    await this.redisService.del(`course:curriculum:${lesson.course_id}`);

    return { message: 'Đã xóa mềm bài học thành công' };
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
