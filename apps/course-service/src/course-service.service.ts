import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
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
import { Cart, CartModel } from '@apps/course-service/src/schemas/cart.schema';
import { Wishlist, WishlistModel } from '@apps/course-service/src/schemas/wishlist.schema';
import { OutboxService, RabbitMQService, RedisService, ValidateObjectId, paginateWithAqp } from '@libs/common/src';

@Injectable()
export class CourseServiceService {
  private readonly logger = new Logger(CourseServiceService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    @InjectModel(Cart.name) private readonly cartModel: CartModel,
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    private readonly redisService: RedisService,
    private readonly rabbitMQService: RabbitMQService,
    private readonly outboxService: OutboxService,
  ) {}

  async createCourse(dto: CreateCourseDto, authorId?: string) {
    const { slug, category, skills } = dto;
    const existing = await this.courseModel.findOne({ slug });
    if (existing) {
      throw new ConflictException('Slug khóa học đã tồn tại');
    }

    let courseSkills = skills;
    if (!courseSkills || courseSkills.length === 0) {
      if (category === CourseCategory.TOEIC_4_SKILLS) {
        courseSkills = [SkillType.LISTENING, SkillType.SPEAKING, SkillType.READING, SkillType.WRITING];
      } else {
        courseSkills = [SkillType.LISTENING, SkillType.READING];
      }
    }

    const course = await this.courseModel.create({
      ...dto,
      skills: courseSkills,
      author_id: authorId,
      is_published: dto.is_published ?? true,
      approval_status: 'PUBLISHED',
    });

    const modulesPayload = (dto as unknown as { modules?: Array<Record<string, unknown>> }).modules;
    if (Array.isArray(modulesPayload) && modulesPayload.length > 0) {
      const courseId = course._id.toString();
      let totalLessons = 0;
      for (let mIdx = 0; mIdx < modulesPayload.length; mIdx++) {
        const modData = modulesPayload[mIdx];
        const createdModule = await this.courseModuleModel.create({
          course_id: courseId,
          title: (modData.title as string) || `Chương ${mIdx + 1}`,
          description: (modData.description as string) || '',
          order_index: typeof modData.module_order === 'number' ? modData.module_order : typeof modData.order_index === 'number' ? modData.order_index : mIdx + 1,
          is_free_preview: Boolean(modData.is_free_preview),
          challenge_test_exam_id: modData.challenge_test_exam_id ? String(modData.challenge_test_exam_id) : undefined,
          challenge_passing_score: typeof modData.challenge_passing_score === 'number' ? modData.challenge_passing_score : 80,
          challenge_questions: Array.isArray(modData.challenge_questions) ? modData.challenge_questions : [],
          post_mini_test_exam_id: modData.post_mini_test_exam_id ? String(modData.post_mini_test_exam_id) : undefined,
          post_mini_passing_score: typeof modData.post_mini_passing_score === 'number' ? modData.post_mini_passing_score : 60,
          post_mini_questions: Array.isArray(modData.post_mini_questions) ? modData.post_mini_questions : [],
        });

        const lessonsPayload = modData.lessons as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(lessonsPayload) && lessonsPayload.length > 0) {
          totalLessons += lessonsPayload.length;
          for (let lIdx = 0; lIdx < lessonsPayload.length; lIdx++) {
            const lesData = lessonsPayload[lIdx];
            await this.courseLessonModel.create({
              course_id: courseId,
              module_id: createdModule._id.toString(),
              title: (lesData.title as string) || `Bài học ${lIdx + 1}`,
              lesson_type: (lesData.lesson_type as string) || (lesData.video_url ? LessonType.VIDEO : LessonType.READING),
              video_url: (lesData.video_url as string) || '',
              content_html: (lesData.content_html || lesData.content || '') as string,
              duration_seconds: typeof lesData.duration_seconds === 'number' ? lesData.duration_seconds : typeof lesData.duration_minutes === 'number' ? Number(lesData.duration_minutes) * 60 : 600,
              order_index: typeof lesData.lesson_order === 'number' ? lesData.lesson_order : typeof lesData.order_index === 'number' ? lesData.order_index : lIdx + 1,
            });
          }
        }
      }

      course.total_modules = modulesPayload.length;
      course.total_lessons = totalLessons;
      await course.save();
    }

    return course;
  }

  async getAllCourses(query?: Record<string, unknown> | string) {
    return paginateWithAqp(this.courseModel, query, {
      defaultLimit: 20,
      defaultSort: { created_at: -1 },
    });
  }

  async getRecommendedCourses(query: {
    total_score?: number;
    listening_score?: number;
    reading_score?: number;
    speaking_score?: number;
    weak_skills?: string[];
  }) {
    const totalScore = Number(query.total_score);
    const listeningScore = Number(query.listening_score);
    const readingScore = Number(query.reading_score);
    const weakSkills = query.weak_skills || [];

    let targetBandMin = 450;
    let targetBandMax = 650;
    let levelLabel = 'Sơ cấp (Beginner)';

    if (totalScore < 450) {
      targetBandMin = 450;
      targetBandMax = 600;
      levelLabel = 'Lấy lại nền tảng & Mục tiêu 450 - 550+';
    } else if (totalScore >= 450 && totalScore < 650) {
      targetBandMin = 600;
      targetBandMax = 750;
      levelLabel = 'Bứt phá điểm số & Mục tiêu 650 - 750+';
    } else {
      targetBandMin = 750;
      targetBandMax = 990;
      levelLabel = 'Luyện đề chuyên sâu & Mục tiêu 800 - 990+';
    }

    let primaryWeakSkill: string | null = null;
    if (listeningScore > 0 && readingScore > 0) {
      if (listeningScore < readingScore) {
        primaryWeakSkill = SkillType.LISTENING;
      } else if (readingScore < listeningScore) {
        primaryWeakSkill = SkillType.READING;
      }
    }

    const allPublished = await this.courseModel
      .find({
        is_published: true,
        approval_status: 'PUBLISHED',
      })
      .exec();

    const scoredCourses = allPublished.map((course) => {
      let matchScore = 0;
      const reasons: string[] = [];

      const target = course.target_score;
      if (target && target >= targetBandMin && target <= targetBandMax) {
        matchScore += 40;
        reasons.push(`Mục tiêu tiếp theo ${targetBandMin}+`);
      } else if (target && target >= targetBandMin - 100 && target <= targetBandMax + 100) {
        matchScore += 20;
      }

      if (primaryWeakSkill && course.skills?.includes(primaryWeakSkill)) {
        matchScore += 30;
        reasons.push(`Cải thiện kỹ năng ${primaryWeakSkill === SkillType.LISTENING ? 'Nghe' : 'Đọc'}`);
      }

      for (const skill of weakSkills) {
        if (course.skills?.includes(skill)) {
          matchScore += 15;
        }
      }

      return {
        course,
        matchScore,
        recommendation_reason: reasons.length > 0 ? reasons.join(' • ') : `Khóa học đề xuất cho trình độ ${levelLabel}`,
      };
    });

    scoredCourses.sort((a, b) => b.matchScore - a.matchScore);

    const topRecommendations = (scoredCourses.length > 0 ? scoredCourses : allPublished.map(c => ({ course: c, matchScore: 10, recommendation_reason: 'Khóa học chất lượng cao LingoSphere' })))
      .slice(0, 3)
      .map((item) => ({
        ...item.course.toObject(),
        recommendation_reason: item.recommendation_reason,
        match_score: item.matchScore,
      }));

    return {
      learner_score: {
        total: totalScore,
        listening: listeningScore,
        reading: readingScore,
        identified_weak_skill: primaryWeakSkill,
      },
      target_band: `${targetBandMin} - ${targetBandMax}+`,
      level_label: levelLabel,
      recommendations: topRecommendations,
    };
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

  async getCourseById(id: string) {
    let course = null;
    if (Types.ObjectId.isValid(id)) {
      course = await this.courseModel.findById(id);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: id });
    }
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID hoặc Slug: ${id}`);
    }

    return this.getCourseCurriculum(course._id.toString());
  }

  async updateCourse(id: string, dto: UpdateCourseDto) {
    let course = null;
    if (Types.ObjectId.isValid(id)) {
      course = await this.courseModel.findById(id);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: id });
    }
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID hoặc Slug: ${id}`);
    }

    const { title, description, thumbnail_url, category, skills, level, price, discount_price, pre_test_exam_id, final_test_exam_id } = dto;
    const final_test_questions = (dto as Record<string, unknown>).final_test_questions;
    const final_test_passing_score = (dto as Record<string, unknown>).final_test_passing_score;
    const courseId = course._id.toString();

    const updated = await this.courseModel.findByIdAndUpdate(
      courseId,
      {
        $set: {
          title,
          description,
          thumbnail_url,
          category,
          skills,
          level,
          price,
          discount_price,
          pre_test_exam_id,
          final_test_exam_id,
          final_test_passing_score: typeof final_test_passing_score === 'number' ? final_test_passing_score : 70,
          ...(Array.isArray(final_test_questions) ? { final_test_questions } : {}),
        },
      },
      { new: true },
    );

    const modulesPayload = (dto as unknown as { modules?: Array<Record<string, unknown>> }).modules;
    if (Array.isArray(modulesPayload) && modulesPayload.length > 0) {
      await this.courseModuleModel.deleteMany({ course_id: courseId });
      await this.courseLessonModel.deleteMany({ course_id: courseId });

      let totalLessons = 0;
      for (let mIdx = 0; mIdx < modulesPayload.length; mIdx++) {
        const modData = modulesPayload[mIdx];
        const createdModule = await this.courseModuleModel.create({
          course_id: courseId,
          title: modData.title,
          description: modData.description,
          order_index: modData.module_order,
          is_free_preview: modData.is_free_preview,
          challenge_test_exam_id: modData.challenge_test_exam_id,
          challenge_passing_score: typeof modData.challenge_passing_score === 'number' ? modData.challenge_passing_score : 80,
          challenge_questions: Array.isArray(modData.challenge_questions) ? modData.challenge_questions : [],
          post_mini_test_exam_id: modData.post_mini_test_exam_id,
          post_mini_passing_score: typeof modData.post_mini_passing_score === 'number' ? modData.post_mini_passing_score : 60,
          post_mini_questions: Array.isArray(modData.post_mini_questions) ? modData.post_mini_questions : [],
        });

        const lessonsPayload = modData.lessons as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(lessonsPayload) && lessonsPayload.length > 0) {
          totalLessons += lessonsPayload.length;
          for (let lIdx = 0; lIdx < lessonsPayload.length; lIdx++) {
            const lesData = lessonsPayload[lIdx];
            await this.courseLessonModel.create({
              course_id: courseId,
              module_id: createdModule._id.toString(),
              title: lesData.title,
              lesson_type: lesData.lesson_type,
              video_url: lesData.video_url,
              content_html: lesData.content,
              duration_seconds: lesData.duration_seconds,
              order_index: lesData.lesson_order,
            });
          }
        }
      }

      if (updated) {
        updated.total_modules = modulesPayload.length;
        updated.total_lessons = totalLessons;
        await updated.save();
      }
    }

    await this.redisService.del(`course:curriculum:${courseId}`);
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

  @ValidateObjectId()
  async createQuestion(lessonId: string, dto: CreateLessonQuestionDto) {
    const { question_type, audio_url, image_url, prompt, options, correct_option, explanation, order_index } = dto;
    const lesson = await this.courseLessonModel.findById(lessonId);
    if (!lesson) {
      throw new NotFoundException(`Không tìm thấy bài học cho ID: ${lessonId}`);
    }

    const count = await this.questionModel.countDocuments({ lesson_id: lessonId });
    return this.questionModel.create({
      lesson_id: lessonId,
      question_type,
      audio_url: audio_url,
      image_url: image_url,
      prompt,
      options,
      correct_option: correct_option.trim().toUpperCase(),
      explanation: explanation,
      order_index: typeof order_index === 'number' ? order_index : count + 1,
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
    const { correct_option } = dto;
    const updated = await this.questionModel.findByIdAndUpdate(
      questionId,
      {
        $set: {
          ...dto,
          ...(correct_option ? { correct_option: correct_option.trim().toUpperCase() } : {}),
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

  @ValidateObjectId()
  async submitLessonQuiz(lessonId: string, userId: string, dto: SubmitLessonQuizDto) {
    const { answers, time_spent_seconds } = dto;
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
    answers.forEach((ans) => answerMap.set(ans.question_id, ans.selected_option.trim().toUpperCase()));

    const results = questions.map((q) => {
      const selected = answerMap.get(q._id.toString());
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
    const isCompleted = score >= 50;

    const eventPayload = {
      event: 'LESSON_COMPLETED',
      user_id: userId,
      course_id: lesson.course_id.toString(),
      module_id: lesson.module_id.toString(),
      lesson_id: lessonId,
      lesson_title: lesson.title,
      is_completed: isCompleted,
      score,
      xp_earned: isCompleted ? 50 : 0,
      correct_count: correctCount,
      total_questions: questions.length,
      duration_seconds: time_spent_seconds,
      time_spent_seconds: time_spent_seconds,
      timestamp: new Date().toISOString(),
    };

    if (isCompleted) {
      await this.outboxService.createEvent('user_queue', 'LESSON_COMPLETED', eventPayload);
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

  async getCart(userId: string) {
    let cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      cart = await this.cartModel.create({
        user_id: userId,
        items: [],
        total_amount: 0,
        total_items: 0,
      });
    }
    return cart;
  }

  async addToCart(userId: string, courseId: string) {
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thêm vào giỏ hàng');
    }

    let cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      cart = await this.cartModel.create({
        user_id: userId,
        items: [],
        total_amount: 0,
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existingItem = cart.items.find((item) => item.course_id === cId || item.course_id === courseId);
    if (existingItem) {
      throw new ConflictException('Khóa học này đã có trong giỏ hàng của bạn');
    }

    cart.items.push({
      course_id: cId,
      title: course.title,
      thumbnail_url: course.thumbnail_url || '',
      instructor_name: course.author_name || 'LingoSphere Academic Team',
      price: course.price || 0,
      discount_price: course.discount_price || 0,
      added_at: new Date(),
    });

    cart.total_items = cart.items.length;
    cart.total_amount = cart.items.reduce((acc, it) => {
      const itPrice = it.discount_price && it.discount_price > 0 ? it.discount_price : it.price;
      return acc + itPrice;
    }, 0);

    await cart.save();
    return cart;
  }

  async removeFromCart(userId: string, courseId: string) {
    const cart = await this.cartModel.findOne({ user_id: userId });
    if (!cart) {
      throw new NotFoundException('Không tìm thấy giỏ hàng');
    }

    cart.items = cart.items.filter((item) => item.course_id !== courseId);
    cart.total_items = cart.items.length;
    cart.total_amount = cart.items.reduce((acc, it) => {
      const itPrice = it.discount_price && it.discount_price > 0 ? it.discount_price : it.price;
      return acc + itPrice;
    }, 0);

    await cart.save();
    return cart;
  }

  async clearCart(userId: string) {
    const cart = await this.cartModel.findOne({ user_id: userId });
    if (cart) {
      cart.items = [];
      cart.total_items = 0;
      cart.total_amount = 0;
      await cart.save();
      return cart;
    }
    return { user_id: userId, items: [], total_amount: 0, total_items: 0 };
  }

  async getWishlist(userId: string) {
    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }
    return wishlist;
  }

  async addToWishlist(userId: string, courseId: string) {
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thêm vào danh sách yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existing = wishlist.items.find((item) => item.course_id === cId || item.course_id === courseId);
    if (!existing) {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || 'LingoSphere Academic Team',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        level: course.level,
        added_at: new Date(),
      });
      wishlist.total_items = wishlist.items.length;
      await wishlist.save();
    }
    return wishlist;
  }

  async removeFromWishlist(userId: string, courseId: string) {
    const wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      throw new NotFoundException('Không tìm thấy danh sách yêu thích');
    }

    wishlist.items = wishlist.items.filter((item) => item.course_id !== courseId);
    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return wishlist;
  }

  async toggleWishlist(userId: string, courseId: string) {
    let course = null;
    if (Types.ObjectId.isValid(courseId)) {
      course = await this.courseModel.findById(courseId);
    }
    if (!course) {
      course = await this.courseModel.findOne({ slug: courseId });
    }
    if (!course) {
      throw new NotFoundException('Không tìm thấy khóa học để thao tác yêu thích');
    }

    let wishlist = await this.wishlistModel.findOne({ user_id: userId });
    if (!wishlist) {
      wishlist = await this.wishlistModel.create({
        user_id: userId,
        items: [],
        total_items: 0,
      });
    }

    const cId = course._id.toString();
    const existingIndex = wishlist.items.findIndex((item) => item.course_id === cId || item.course_id === courseId);
    let isWishlisted = false;

    if (existingIndex > -1) {
      wishlist.items.splice(existingIndex, 1);
      isWishlisted = false;
    } else {
      wishlist.items.push({
        course_id: cId,
        title: course.title,
        thumbnail_url: course.thumbnail_url || '',
        instructor_name: course.author_name || 'LingoSphere Academic Team',
        price: course.price || 0,
        discount_price: course.discount_price || 0,
        category: course.category,
        level: course.level,
        added_at: new Date(),
      });
      isWishlisted = true;
    }

    wishlist.total_items = wishlist.items.length;
    await wishlist.save();
    return { is_wishlisted: isWishlisted, wishlist };
  }
}
