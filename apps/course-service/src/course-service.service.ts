import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Course, CourseCategory, CourseModel, SkillType } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel, LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionModel } from '@apps/course-service/src/schemas/lesson-question.schema';
import { CreateCourseDto, UpdateCourseDto } from '@apps/course-service/src/dto/create-course.dto';
import { CreateLessonDto, CreateModuleDto, UpdateLessonDto } from '@apps/course-service/src/dto/module-lesson.dto';
import {
  CompleteLessonDto,
  CreateLessonQuestionDto,
  SubmitLessonQuizDto,
  UpdateLessonQuestionDto,
} from '@apps/course-service/src/dto/lesson-question.dto';
import { RabbitMQService, RedisService, ValidateObjectId } from '@libs/common/src';

@Injectable()
export class CourseServiceService {
  private readonly logger = new Logger(CourseServiceService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    private readonly redisService: RedisService,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  // =========================================================================
  // COURSE ENDPOINTS
  // =========================================================================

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

  async getAllCourses(category?: string, targetScore?: number, approvalStatus?: string) {
    const filter: Record<string, unknown> = {};
    if (category) filter.category = category;
    if (targetScore) filter.target_score = { $lte: targetScore };
    if (approvalStatus) filter.approval_status = approvalStatus;

    return this.courseModel.find(filter).exec();
  }


  async getTeacherCourses(teacherId: string) {
    return this.courseModel.find({ author_id: teacherId }).sort({ created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async updateCourseApprovalStatus(courseId: string, status: string, rejectionReason?: string) {
    const course = await this.courseModel.findById(courseId);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    course.approval_status = status;
    course.is_published = status === 'PUBLISHED';
    if (rejectionReason) {
      course.rejection_reason = rejectionReason;
    }

    await course.save();
    await this.redisService.del(`course:curriculum:${courseId}`);

    return {
      message: `Khóa học đã được cập nhật trạng thái phê duyệt: ${status}`,
      course,
    };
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

  // =========================================================================
  // MODULE (CHƯƠNG HỌC) ENDPOINTS
  // =========================================================================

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

  // =========================================================================
  // LESSON & VIDEO ENDPOINTS
  // =========================================================================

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

    await this.questionModel.softDelete({ lesson_id: lessonId });
    await this.courseLessonModel.softDelete({ _id: lessonId });
    await this.courseModel.findByIdAndUpdate(lesson.course_id, { $inc: { total_lessons: -1 } });

    await this.redisService.del(`course:curriculum:${lesson.course_id}`);

    return { message: 'Đã xóa mềm bài học thành công' };
  }

  @ValidateObjectId()
  async getCourseCurriculum(courseId: string) {
    const cacheKey = `course:curriculum:${courseId}`;

    const cachedData = await this.redisService.get<Record<string, unknown>>(cacheKey);
    if (cachedData) {
      return cachedData;
    }


    const [course, modules] = await Promise.all([
      this.courseModel.findById(courseId),
      this.courseModuleModel.find({ course_id: courseId }).sort({ order_index: 1 }).exec(),
    ]);

    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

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

  // =========================================================================
  // LESSON QUESTIONS & QUIZ EVALUATION (CÂU HỎI & CHẤM ĐIỂM BÀI HỌC)
  // =========================================================================

  @ValidateObjectId()
  async createQuestion(lessonId: string, dto: CreateLessonQuestionDto) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const count = await this.questionModel.countDocuments({ lesson_id: lessonId });
    return this.questionModel.create({
      lesson_id: lessonId,
      question_type: dto.question_type,
      audio_url: dto.audio_url || '',
      image_url: dto.image_url || '',
      prompt: dto.prompt,
      options: dto.options,
      correct_option: dto.correct_option.trim().toUpperCase(),
      explanation: dto.explanation || '',
      order_index: dto.order_index || count + 1,
    });
  }

  @ValidateObjectId()
  async getLessonQuestions(lessonId: string) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    return this.questionModel.find({ lesson_id: lessonId }).sort({ order_index: 1 }).exec();
  }

  @ValidateObjectId()
  async updateQuestion(questionId: string, dto: UpdateLessonQuestionDto) {
    const updated = await this.questionModel.findByIdAndUpdate(
      questionId,
      {
        $set: {
          ...dto,
          ...(dto.correct_option ? { correct_option: dto.correct_option.trim().toUpperCase() } : {}),
        },
      },
      { new: true },
    );
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy câu hỏi cho ID: ${questionId}`);
    }
    return updated;
  }

  @ValidateObjectId()
  async deleteQuestion(questionId: string) {
    const deleted = await this.questionModel.softDelete({ _id: questionId });
    if (!deleted) {
      throw new NotFoundException(`Không tìm thấy câu hỏi cho ID: ${questionId}`);
    }
    return { message: 'Đã xóa câu hỏi thành công', result: deleted };
  }

  // =========================================================================
  // LESSON COMPLETION & RABBITMQ EVENT PUBLISHING
  // =========================================================================

  @ValidateObjectId()
  async completeLesson(lessonId: string, userId: string, dto?: CompleteLessonDto) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const timeSpent = dto?.time_spent_seconds || lesson.duration_seconds || 60;

    // Phát sự kiện qua RabbitMQ để Progress Service & Notification Service tiêu thụ
    const eventPayload = {
      event: 'LESSON_COMPLETED',
      user_id: userId,
      course_id: lesson.course_id.toString(),
      module_id: lesson.module_id.toString(),
      lesson_id: lessonId,
      lesson_title: lesson.title,
      is_completed: true,
      score: 100,
      time_spent_seconds: timeSpent,
      timestamp: Date.now(),
    };

    try {
      await this.rabbitMQService.publish('lingosphere_exchange', 'course.lesson.completed', eventPayload);
      this.logger.log(`Đã phát sự kiện RabbitMQ [course.lesson.completed] cho user ${userId} - lesson ${lessonId}`);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`Không thể gửi sự kiện RabbitMQ: ${msg}`);
    }

    return {
      message: 'Hoàn thành bài học thành công',
      data: eventPayload,
    };
  }

  @ValidateObjectId()
  async submitLessonQuiz(lessonId: string, userId: string, dto: SubmitLessonQuizDto) {
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const questions = await this.questionModel.find({ lesson_id: lessonId }).exec();
    if (!questions || questions.length === 0) {
      throw new BadRequestException('Bài học này chưa có câu hỏi trắc nghiệm để làm bài.');
    }

    let correctCount = 0;
    const answerMap = new Map<string, string>();
    dto.answers.forEach((ans) => answerMap.set(ans.question_id, ans.selected_option.trim().toUpperCase()));

    const results = questions.map((q) => {
      const selected = answerMap.get(q._id.toString()) || '';
      const isCorrect = selected === q.correct_option.toUpperCase();
      if (isCorrect) correctCount += 1;

      return {
        question_id: q._id,
        prompt: q.prompt,
        selected_option: selected,
        correct_option: q.correct_option,
        is_correct: isCorrect,
        explanation: q.explanation,
      };
    });

    const score = Math.round((correctCount / questions.length) * 100);
    const isCompleted = score >= 50; // Đạt từ 50% trở lên là hoàn thành

    // Phát sự kiện qua RabbitMQ
    const eventPayload = {
      event: 'LESSON_COMPLETED',
      user_id: userId,
      course_id: lesson.course_id.toString(),
      module_id: lesson.module_id.toString(),
      lesson_id: lessonId,
      lesson_title: lesson.title,
      is_completed: isCompleted,
      score,
      correct_count: correctCount,
      total_questions: questions.length,
      time_spent_seconds: dto.time_spent_seconds || 0,
      timestamp: Date.now(),
    };

    try {
      await this.rabbitMQService.publish('lingosphere_exchange', 'course.lesson.completed', eventPayload);
      this.logger.log(`Đã phát sự kiện RabbitMQ Quiz [course.lesson.completed] cho user ${userId} - score ${score}%`);
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`Không thể gửi sự kiện RabbitMQ Quiz: ${msg}`);
    }


    return {
      message: isCompleted ? 'Chúc mừng! Bạn đã hoàn thành bài Quiz!' : 'Bạn chưa đạt yêu cầu của bài Quiz, hãy xem lại lời giải nhé!',
      score,
      correct_count: correctCount,
      total_questions: questions.length,
      is_completed: isCompleted,
      results,
    };
  }
}
