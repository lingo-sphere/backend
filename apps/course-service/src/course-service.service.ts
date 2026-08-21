import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseCategory, CourseModel, SkillType } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel, LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';
import { CreateCourseDto, UpdateCourseDto } from '@apps/course-service/src/dto/create-course.dto';
import { CreateLessonDto, CreateModuleDto, UpdateLessonDto } from '@apps/course-service/src/dto/module-lesson.dto';
import { RedisService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class CourseServiceService {
  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    private readonly redisService: RedisService,
  ) {}

  async createCourse(dto: CreateCourseDto, authorId?: string) {
    const existing = await this.courseModel.findOne({ slug: dto.slug });
    if (existing) {
      throw new ConflictException('Slug khóa học đã tồn tại');
    }

    let skills = dto.skills;
    if (!skills || skills.length === 0) {
      if (dto.category === CourseCategory.TOEIC_4_SKILLS) {
        skills = [SkillType.LISTENING, SkillType.SPEAKING, SkillType.READING, SkillType.WRITING];
      } else {
        skills = [SkillType.LISTENING, SkillType.READING];
      }
    }

    return this.courseModel.create({
      ...dto,
      skills,
      author_id: authorId,
      is_published: false,
    });
  }

  async getAllCourses(category?: string, targetScore?: number) {
    const filter: any = {};
    if (category) filter.category = category;
    if (targetScore) filter.target_score = { $lte: targetScore };

    return this.courseModel.find(filter).exec();
  }

  @ValidateObjectId()
  async getCourseById(id: string) {
    const course = await this.courseModel.findById(id);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${id}`);
    }

    return this.getCourseCurriculum(id);
  }

  @ValidateObjectId()
  async updateCourse(id: string, dto: UpdateCourseDto) {
    const updated = await this.courseModel.findByIdAndUpdate(id, { $set: dto }, { new: true });
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${id}`);
    }
    await this.redisService.del(`course:curriculum:${id}`);
    return updated;
  }

  @ValidateObjectId()
  async deleteCourse(id: string) {
    const deleted = await this.courseModel.softDelete({ _id: id });
    await this.redisService.del(`course:curriculum:${id}`);
    return { message: 'Đã xóa mềm khóa học thành công', result: deleted };
  }

  @ValidateObjectId()
  async createModule(courseId: string, dto: CreateModuleDto) {
    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const count = await this.courseModuleModel.countDocuments({ course_id: courseId });
    const module = await this.courseModuleModel.create({
      course_id: courseId,
      title: dto.title,
      description: dto.description || '',
      order_index: dto.order_index || count + 1,
      is_free_preview: dto.is_free_preview || false,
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
      title: dto.title,
      lesson_type: dto.lesson_type || LessonType.VIDEO,
      video_url: dto.video_url || '',
      content_html: dto.content_html || '',
      exam_id: dto.exam_id || null,
      duration_seconds: dto.duration_seconds || 0,
      order_index: dto.order_index || count + 1,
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
    const updated = await this.courseLessonModel.findByIdAndUpdate(lessonId, { $set: dto }, { new: true });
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

    await this.courseLessonModel.softDelete({ _id: lessonId });
    await this.courseModel.findByIdAndUpdate(lesson.course_id, { $inc: { total_lessons: -1 } });

    await this.redisService.del(`course:curriculum:${lesson.course_id}`);

    return { message: 'Đã xóa mềm bài học thành công' };
  }

  @ValidateObjectId()
  async getCourseCurriculum(courseId: string) {
    const cacheKey = `course:curriculum:${courseId}`;

    const cachedData = await this.redisService.get<any>(cacheKey);
    if (cachedData) {
      return cachedData;
    }

    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const modules = await this.courseModuleModel.find({ course_id: courseId }).sort({ order_index: 1 }).exec();
    const moduleIds = modules.map((m) => m._id);

    const lessons = await this.courseLessonModel
      .find({ module_id: { $in: moduleIds } }, { content_html: 0 })
      .sort({ order_index: 1 })
      .exec();

    const structuredModules = modules.map((mod) => {
      const moduleLessons = lessons.filter((les) => les.module_id.toString() === mod._id.toString());
      return {
        ...mod.toObject(),
        lessons: moduleLessons,
      };
    });

    const result = {
      course,
      total_modules: modules.length,
      total_lessons: lessons.length,
      curriculum: structuredModules,
    };

    await this.redisService.set(cacheKey, result, 3600);

    return result;
  }
}
