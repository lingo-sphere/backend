/**
 * @file course.service.ts
 * @description Service xử lý logic lưu trữ, tạo mới, cập nhật và tìm kiếm khóa học
 */

import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { Course, CourseCategory, CourseModel, SkillType } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel, LessonType } from '@apps/course-service/src/schemas/course-lesson.schema';
import { LessonQuestion, LessonQuestionModel } from '@apps/course-service/src/schemas/lesson-question.schema';
import { Cart, CartModel } from '@apps/course-service/src/schemas/cart.schema';
import { Wishlist, WishlistModel } from '@apps/course-service/src/schemas/wishlist.schema';
import { CourseReview, CourseReviewModel } from '@apps/course-service/src/schemas/course-review.schema';
import { CourseNote, CourseNoteModel } from '@apps/course-service/src/schemas/course-note.schema';
import { CourseQnA, CourseQnAModel } from '@apps/course-service/src/schemas/course-qna.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { LearningRoadmap, LearningRoadmapModel } from '@apps/course-service/src/schemas/learning-roadmap.schema';
import { CreateLearningRoadmapDto } from '@apps/course-service/src/dto/course/create-learning-roadmap.dto';
import { CreateCourseDto } from '@apps/course-service/src/dto/course/create-course.dto';
import { UpdateCourseDto } from '@apps/course-service/src/dto/course/update-course.dto';
import {
  R2ClientContext,
  RedisService,
  ValidateObjectId,
  createR2Client,
  deleteR2ByPrefix,
  deleteR2Objects,
  extractR2StorageKey,
  paginateWithAqp,
  OutboxService,
} from '@libs/common/src';

@Injectable()
export class CourseService {
  private readonly logger = new Logger(CourseService.name);
  private readonly r2Context: R2ClientContext;

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(LessonQuestion.name) private readonly questionModel: LessonQuestionModel,
    @InjectModel(Cart.name) private readonly cartModel: CartModel,
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    @InjectModel(CourseReview.name) private readonly reviewModel: CourseReviewModel,
    @InjectModel(CourseNote.name) private readonly noteModel: CourseNoteModel,
    @InjectModel(CourseQnA.name) private readonly qnaModel: CourseQnAModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    @InjectModel(LearningRoadmap.name) private readonly roadmapModel: LearningRoadmapModel,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
  ) {
    this.r2Context = createR2Client(this.configService);
  }

  async generateUniqueSlug(titleOrSlug: string, excludeCourseId?: string): Promise<string> {
    let baseSlug = (titleOrSlug || '')
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    if (!baseSlug) {
      baseSlug = 'khoa-hoc';
    }

    let finalSlug = baseSlug;
    let counter = 1;

    while (true) {
      const query: Record<string, unknown> = { slug: finalSlug };
      if (excludeCourseId) {
        query._id = { $ne: excludeCourseId };
      }
      const exists = await this.courseModel.exists(query);
      if (!exists) {
        break;
      }
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    return finalSlug;
  }

  async createCourse(dto: CreateCourseDto, authorId?: string) {
    const finalSlug = await this.generateUniqueSlug(dto.slug || dto.title);
    const { category, skills } = dto;

    if (dto.discount_price !== undefined && dto.discount_price !== null && Number(dto.discount_price) > 0) {
      const price = Number(dto.price || 0);
      const discountPrice = Number(dto.discount_price);
      if (discountPrice >= price) {
        throw new BadRequestException('Giá khuyến mãi phải thấp hơn giá gốc của khóa học');
      }
    }

    let courseSkills = skills;
    if (!courseSkills || courseSkills.length === 0) {
      if (category === CourseCategory.TOEIC_4_SKILLS) {
        courseSkills = [SkillType.LISTENING, SkillType.SPEAKING, SkillType.READING, SkillType.WRITING];
      } else {
        courseSkills = [SkillType.LISTENING, SkillType.READING];
      }
    }

    const isPub = typeof dto.is_published === 'boolean' ? dto.is_published : true;
    const authorPayload = dto as unknown as Record<string, unknown>;
    const course = await this.courseModel.create({
      ...dto,
      slug: finalSlug,
      skills: courseSkills,
      author_id: authorId || authorPayload.author_id,
      author_name: authorPayload.author_name || 'Đội ngũ Giảng viên LingoSphere',
      author_email: authorPayload.author_email,
      author_avatar: authorPayload.author_avatar,
      author_title: authorPayload.author_title || 'Giảng viên chuyên môn',
      author_bio: authorPayload.author_bio,
      is_published: isPub,
      approval_status: isPub ? 'PUBLISHED' : 'DRAFT',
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
          test_audio_url: (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || (modData.audio_url as string) || undefined,
          challenge_audio_url: (modData.challenge_audio_url as string) || (modData.test_audio_url as string) || (modData.audio_url as string) || undefined,
          audio_url: (modData.audio_url as string) || (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || undefined,
          speaking_prompt: (modData.speaking_prompt as string) || undefined,
          speaking_file_url: (modData.speaking_file_url as string) || undefined,
          writing_prompt: (modData.writing_prompt as string) || undefined,
          writing_file_url: (modData.writing_file_url as string) || undefined,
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
              is_free_preview: Boolean(lesData.is_free_preview || lesData.is_preview),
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
    const result = await paginateWithAqp(this.courseModel, query, {
      defaultLimit: 20,
      defaultSort: { created_at: -1 },
    });

    if (result && Array.isArray((result as any).result)) {
      const courseIds = (result as any).result.map((c: any) => c._id.toString());
      const enrollmentCounts = await this.enrollmentModel.aggregate([
        { $match: { course_id: { $in: courseIds }, isDeleted: false } },
        { $group: { _id: '$course_id', count: { $sum: 1 } } },
      ]);
      const countMap = new Map<string, number>(
        enrollmentCounts.map((ec: any) => [ec._id.toString(), ec.count])
      );
      (result as any).result = (result as any).result.map((c: any) => {
        const idStr = c._id.toString();
        const actualCount = countMap.get(idStr) || 0;
        c.students_count = Math.max(c.students_count || 0, actualCount);
        return c;
      });
    }

    return result;
  }

  async getCourseEnrollments(courseId: string) {
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    return this.enrollmentModel.find({ course_id: { $in: allIds }, isDeleted: false }).sort({ enrolled_at: -1 }).exec();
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

    const {
      title,
      slug,
      description,
      thumbnail_url,
      category,
      skills,
      level,
      target_score,
      price,
      discount_price,
      pre_test_exam_id,
      final_test_exam_id,
      is_published,
    } = dto;
    const final_test_questions = (dto as Record<string, unknown>).final_test_questions;
    const final_test_passing_score = (dto as Record<string, unknown>).final_test_passing_score;
    const final_test_audio_url = (dto as Record<string, unknown>).final_test_audio_url;
    const final_test_speaking_prompt = (dto as Record<string, unknown>).final_test_speaking_prompt;
    const final_test_speaking_file_url = (dto as Record<string, unknown>).final_test_speaking_file_url;
    const final_test_writing_prompt = (dto as Record<string, unknown>).final_test_writing_prompt;
    const final_test_writing_file_url = (dto as Record<string, unknown>).final_test_writing_file_url;
    const courseId = course._id.toString();

    if (discount_price !== undefined && discount_price !== null && Number(discount_price) > 0) {
      const effectivePrice = price !== undefined ? Number(price) : Number(course.price || 0);
      const effectiveDiscount = Number(discount_price);
      if (effectiveDiscount >= effectivePrice) {
        throw new BadRequestException('Giá khuyến mãi phải thấp hơn giá gốc của khóa học');
      }
    }

    // Track obsolete and new media keys to auto-clean old files on Cloudflare R2
    const obsoleteMediaKeys: string[] = [];
    const newMediaKeys = new Set<string>();

    if (thumbnail_url) {
      const newThumbKey = extractR2StorageKey(thumbnail_url);
      if (newThumbKey) newMediaKeys.add(newThumbKey);
    }

    if (thumbnail_url !== undefined && course.thumbnail_url && course.thumbnail_url !== thumbnail_url) {
      const oldThumbKey = extractR2StorageKey(course.thumbnail_url);
      if (oldThumbKey && !newMediaKeys.has(oldThumbKey)) {
        obsoleteMediaKeys.push(oldThumbKey);
      }
    }

    if (typeof final_test_audio_url === 'string' && final_test_audio_url) {
      const newAudioKey = extractR2StorageKey(final_test_audio_url);
      if (newAudioKey) newMediaKeys.add(newAudioKey);
    }

    if (
      final_test_audio_url !== undefined &&
      course.final_test_audio_url &&
      course.final_test_audio_url !== final_test_audio_url
    ) {
      const oldAudioKey = extractR2StorageKey(course.final_test_audio_url);
      if (oldAudioKey && !newMediaKeys.has(oldAudioKey)) {
        obsoleteMediaKeys.push(oldAudioKey);
      }
    }

    if (typeof final_test_speaking_file_url === 'string' && final_test_speaking_file_url) {
      const newKey = extractR2StorageKey(final_test_speaking_file_url);
      if (newKey) newMediaKeys.add(newKey);
    }

    if (
      final_test_speaking_file_url !== undefined &&
      course.final_test_speaking_file_url &&
      course.final_test_speaking_file_url !== final_test_speaking_file_url
    ) {
      const oldKey = extractR2StorageKey(course.final_test_speaking_file_url);
      if (oldKey && !newMediaKeys.has(oldKey)) {
        obsoleteMediaKeys.push(oldKey);
      }
    }

    if (typeof final_test_writing_file_url === 'string' && final_test_writing_file_url) {
      const newKey = extractR2StorageKey(final_test_writing_file_url);
      if (newKey) newMediaKeys.add(newKey);
    }

    if (
      final_test_writing_file_url !== undefined &&
      course.final_test_writing_file_url &&
      course.final_test_writing_file_url !== final_test_writing_file_url
    ) {
      const oldKey = extractR2StorageKey(course.final_test_writing_file_url);
      if (oldKey && !newMediaKeys.has(oldKey)) {
        obsoleteMediaKeys.push(oldKey);
      }
    }

    let finalSlug = slug;
    if (slug && slug !== course.slug) {
      finalSlug = await this.generateUniqueSlug(slug, courseId);
    }

    const updated = await this.courseModel.findByIdAndUpdate(
      courseId,
      {
        $set: {
          title,
          ...(finalSlug ? { slug: finalSlug } : {}),
          description,
          thumbnail_url,
          category,
          skills,
          level,
          ...(typeof target_score === 'number' ? { target_score } : {}),
          price,
          discount_price,
          pre_test_exam_id,
          final_test_exam_id,
          final_test_passing_score: typeof final_test_passing_score === 'number' ? final_test_passing_score : 70,
          ...(typeof final_test_audio_url === 'string' ? { final_test_audio_url } : {}),
          ...(typeof final_test_speaking_prompt === 'string' ? { final_test_speaking_prompt } : {}),
          ...(typeof final_test_speaking_file_url === 'string' ? { final_test_speaking_file_url } : {}),
          ...(typeof final_test_writing_prompt === 'string' ? { final_test_writing_prompt } : {}),
          ...(typeof final_test_writing_file_url === 'string' ? { final_test_writing_file_url } : {}),
          ...(typeof is_published === 'boolean'
            ? {
                is_published,
                approval_status: is_published ? 'PUBLISHED' : 'DRAFT',
              }
            : {}),
          ...((dto as Record<string, unknown>).author_name ? { author_name: (dto as Record<string, unknown>).author_name } : {}),
          ...((dto as Record<string, unknown>).author_email ? { author_email: (dto as Record<string, unknown>).author_email } : {}),
          ...((dto as Record<string, unknown>).author_avatar ? { author_avatar: (dto as Record<string, unknown>).author_avatar } : {}),
          ...((dto as Record<string, unknown>).author_title ? { author_title: (dto as Record<string, unknown>).author_title } : {}),
          ...((dto as Record<string, unknown>).author_bio ? { author_bio: (dto as Record<string, unknown>).author_bio } : {}),
          ...(Array.isArray(final_test_questions) ? { final_test_questions } : {}),
        },
      },
      { new: true },
    );

    const modulesPayload = (dto as unknown as { modules?: Array<Record<string, unknown>> }).modules;
    if (Array.isArray(modulesPayload) && modulesPayload.length > 0) {
      for (const modData of modulesPayload) {
        if (Array.isArray(modData.challenge_questions)) {
          modData.challenge_questions.forEach((q: any) => {
            const k = extractR2StorageKey(q?.media_url);
            if (k) newMediaKeys.add(k);
          });
        }
        if (Array.isArray(modData.post_mini_questions)) {
          modData.post_mini_questions.forEach((q: any) => {
            const k = extractR2StorageKey(q?.media_url);
            if (k) newMediaKeys.add(k);
          });
        }
        const modAudio = (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || (modData.audio_url as string);
        if (modAudio) {
          const k = extractR2StorageKey(modAudio);
          if (k) newMediaKeys.add(k);
        }
        const lessonsPayload = modData.lessons as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(lessonsPayload)) {
          for (const lesData of lessonsPayload) {
            const k = extractR2StorageKey(lesData.video_url as string);
            if (k) newMediaKeys.add(k);
          }
        }
      }

      const oldLessons = await this.courseLessonModel.find({ course_id: courseId }).exec();
      const oldModules = await this.courseModuleModel.find({ course_id: courseId }).exec();

      for (const les of oldLessons) {
        const vidKey = extractR2StorageKey(les.video_url);
        if (vidKey && !newMediaKeys.has(vidKey)) {
          obsoleteMediaKeys.push(vidKey);
          if (les.qualities && typeof les.qualities === 'object') {
            Object.values(les.qualities).forEach((val) => {
              const qk = extractR2StorageKey(val as string);
              if (qk && !newMediaKeys.has(qk)) obsoleteMediaKeys.push(qk);
            });
          }
        }
      }

      for (const mod of oldModules) {
        if (Array.isArray(mod.challenge_questions)) {
          mod.challenge_questions.forEach((q: any) => {
            const k = extractR2StorageKey(q?.media_url);
            if (k && !newMediaKeys.has(k)) obsoleteMediaKeys.push(k);
          });
        }
        if (Array.isArray(mod.post_mini_questions)) {
          mod.post_mini_questions.forEach((q: any) => {
            const k = extractR2StorageKey(q?.media_url);
            if (k && !newMediaKeys.has(k)) obsoleteMediaKeys.push(k);
          });
        }
        const oldModAudio = mod.test_audio_url || mod.challenge_audio_url || mod.audio_url;
        if (oldModAudio) {
          const k = extractR2StorageKey(oldModAudio);
          if (k && !newMediaKeys.has(k)) obsoleteMediaKeys.push(k);
        }
      }

      await this.courseModuleModel.deleteMany({ course_id: courseId });
      await this.courseLessonModel.deleteMany({ course_id: courseId });

      let totalLessons = 0;
      for (let mIdx = 0; mIdx < modulesPayload.length; mIdx++) {
        const modData = modulesPayload[mIdx];
        const createdModule = await this.courseModuleModel.create({
          course_id: courseId,
          title: modData.title,
          description: modData.description,
          order_index: modData.order_index ?? modData.module_order ?? mIdx + 1,
          is_free_preview: modData.is_free_preview,
          challenge_test_exam_id: modData.challenge_test_exam_id,
          challenge_passing_score: typeof modData.challenge_passing_score === 'number' ? modData.challenge_passing_score : 80,
          challenge_questions: Array.isArray(modData.challenge_questions) ? modData.challenge_questions : [],
          post_mini_test_exam_id: modData.post_mini_test_exam_id,
          post_mini_passing_score: typeof modData.post_mini_passing_score === 'number' ? modData.post_mini_passing_score : 60,
          post_mini_questions: Array.isArray(modData.post_mini_questions) ? modData.post_mini_questions : [],
          test_audio_url: (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || (modData.audio_url as string) || undefined,
          challenge_audio_url: (modData.challenge_audio_url as string) || (modData.test_audio_url as string) || (modData.audio_url as string) || undefined,
          audio_url: (modData.audio_url as string) || (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || undefined,
          speaking_prompt: (modData.speaking_prompt as string) || undefined,
          speaking_file_url: (modData.speaking_file_url as string) || undefined,
          writing_prompt: (modData.writing_prompt as string) || undefined,
          writing_file_url: (modData.writing_file_url as string) || undefined,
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
              content_html: (lesData.content_html as string) || (lesData.content as string) || '',
              is_free_preview: Boolean(lesData.is_free_preview ?? lesData.is_preview),
              duration_seconds:
                typeof lesData.duration_seconds === 'number' && Number(lesData.duration_seconds) > 0
                  ? Number(lesData.duration_seconds)
                  : typeof lesData.duration_minutes === 'number' && Number(lesData.duration_minutes) > 0
                  ? Number(lesData.duration_minutes) * 60
                  : 600,
              order_index: (lesData.order_index as number) ?? (lesData.lesson_order as number) ?? lIdx + 1,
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

    if (Array.isArray(final_test_questions)) {
      final_test_questions.forEach((q: any) => {
        const k = extractR2StorageKey(q?.media_url);
        if (k) newMediaKeys.add(k);
      });
      if (Array.isArray(course.final_test_questions)) {
        course.final_test_questions.forEach((q: any) => {
          const k = extractR2StorageKey(q?.media_url);
          if (k && !newMediaKeys.has(k)) obsoleteMediaKeys.push(k);
        });
      }
    }

    if (obsoleteMediaKeys.length > 0) {
      await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, obsoleteMediaKeys, this.logger);
      this.logger.log(`[Course Update Cleanup] Đã tự động dọn dẹp ${obsoleteMediaKeys.length} file ảnh/video cũ trên Cloudflare R2 cho khóa học ${courseId}`);
    }

    await Promise.all([
      this.redisService.del(`course:curriculum:${courseId}`),
      this.redisService.del(`course:detail:${courseId}`),
      this.redisService.del(`course:${courseId}`),
    ]).catch(() => null);
    return updated;
  }

  @ValidateObjectId()
  async deleteCourse(id: string) {
    const course = await this.courseModel.findById(id);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${id}`);
    }

    const modules = await this.courseModuleModel.find({ course_id: id }).exec();
    const moduleIds = modules.map((m) => m._id);

    const lessons = await this.courseLessonModel
      .find({ $or: [{ course_id: id }, { module_id: { $in: moduleIds } }] })
      .exec();
    const lessonIds = lessons.map((l) => l._id);

    const questions = await this.questionModel
      .find({ lesson_id: { $in: lessonIds } })
      .exec();

    const mediaKeys: string[] = [];
    const folderPrefixes = new Set<string>();

    if (course.slug) {
      folderPrefixes.add(`courses/${course.slug}`);
    }

    const addKey = (urlOrKey?: string) => {
      const key = extractR2StorageKey(urlOrKey);
      if (!key) return;
      mediaKeys.push(key);
      const lastSlashIdx = key.lastIndexOf('/');
      if (lastSlashIdx > 0) {
        const folder = key.substring(0, lastSlashIdx);
        if (folder && folder !== 'courses' && folder !== 'course_video') {
          folderPrefixes.add(folder);
        }
      }
    };

    addKey(course.thumbnail_url);
    if (course.final_test_audio_url) addKey(course.final_test_audio_url);

    if (Array.isArray(course.final_test_questions)) {
      course.final_test_questions.forEach((q) => {
        if (q?.media_url) addKey(q.media_url);
      });
    }

    for (const mod of modules) {
      if (mod.test_audio_url) addKey(mod.test_audio_url);
      if (mod.challenge_audio_url) addKey(mod.challenge_audio_url);
      if (mod.audio_url) addKey(mod.audio_url);
      if (Array.isArray(mod.challenge_questions)) {
        mod.challenge_questions.forEach((q) => {
          if (q?.media_url) addKey(q.media_url);
        });
      }
      if (Array.isArray(mod.post_mini_questions)) {
        mod.post_mini_questions.forEach((q) => {
          if (q?.media_url) addKey(q.media_url);
        });
      }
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

    for (const prefix of folderPrefixes) {
      await deleteR2ByPrefix(this.r2Context.s3Client, this.r2Context.bucketName, prefix, this.logger);
    }
    await deleteR2Objects(this.r2Context.s3Client, this.r2Context.bucketName, mediaKeys, this.logger);

    await Promise.all([
      this.questionModel.deleteMany({ lesson_id: { $in: lessonIds } }),
      this.courseLessonModel.deleteMany({
        $or: [{ course_id: id }, { module_id: { $in: moduleIds } }],
      }),
      this.courseModuleModel.deleteMany({ course_id: id }),
      this.cartModel.deleteMany({ 'items.course_id': id }),
      this.wishlistModel.deleteMany({ course_id: id }),
      this.courseModel.deleteOne({ _id: id }),
    ]);

    await this.redisService.del(`course:curriculum:${id}`);
    await this.redisService.del(`course:detail:${id}`);

    return {
      message: 'Đã xóa vĩnh viễn khóa học và toàn bộ dữ liệu, media liên quan thành công',
      deleted_files_count: mediaKeys.length,
      deleted_lessons_count: lessons.length,
      deleted_modules_count: modules.length,
      deleted_questions_count: questions.length,
    };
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

    const courseObj = (course as any).toObject ? (course as any).toObject() : course;
    const result = {
      ...courseObj,
      course: courseObj,
      total_modules: modules.length,
      total_lessons: lessons.length,
      curriculum: structuredModules,
      modules: structuredModules,
    };

    await this.redisService.set(cacheKey, result, 3600);

    return result;
  }

  private async resolveCourseIdentifiers(courseId: string): Promise<{ primaryId: string; allIds: string[] }> {
    let primaryId = courseId;
    const allIds = [courseId];
    try {
      let course = null;
      if (Types.ObjectId.isValid(courseId)) {
        course = await this.courseModel.findById(courseId);
      }
      if (!course) {
        course = await this.courseModel.findOne({ slug: courseId });
      }
      if (course) {
        primaryId = course._id.toString();
        allIds.push(primaryId);
        if (course.slug) allIds.push(course.slug);
      }
    } catch {
      // Fallback
    }
    return {
      primaryId,
      allIds: Array.from(new Set(allIds.filter(Boolean))),
    };
  }

  async verifyUserEnrollment(userId: string, courseId: string, role?: string, actionName: string = 'sử dụng tính năng này'): Promise<boolean> {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException(`Vui lòng đăng nhập để ${actionName}.`);
    }
    const userRole = (role || '').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'INSTRUCTOR') {
      return true;
    }
    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    if (isPremiumCached === 'true' || isPremiumCached === '1') {
      return true;
    }
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    const enrollment = await this.enrollmentModel.findOne({
      user_id: userId,
      course_id: { $in: allIds },
      isDeleted: false,
    });
    if (!enrollment) {
      throw new ForbiddenException(`Bạn cần mua hoặc ghi danh khóa học này để ${actionName}.`);
    }
    return true;
  }

  async enrollCourse(userId: string, courseId: string) {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException('Vui lòng đăng nhập để đăng ký khóa học');
    }
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    let enrollment = await this.enrollmentModel.findOne({ user_id: userId, course_id: primaryId, isDeleted: false });
    if (!enrollment) {
      enrollment = await this.enrollmentModel.create({
        user_id: userId,
        course_id: primaryId,
        status: 'ACTIVE',
        enrolled_at: new Date(),
      });
      const course = await this.courseModel.findByIdAndUpdate(primaryId, { $inc: { students_count: 1 } });

      try {
        await this.outboxService.createEvent('notification_queue', 'COURSE_ENROLLED', {
          event: 'COURSE_ENROLLED',
          user_id: userId,
          course_id: primaryId,
          course_title: course?.title || 'Khóa học LingoSphere',
          enrolled_at: new Date().toISOString(),
        });
      } catch (err: unknown) {
        this.logger.warn(`[Outbox] Không thể ghi nhận sự kiện COURSE_ENROLLED: ${(err as Error)?.message}`);
      }
    }
    return enrollment;
  }

  async unenrollCourse(userId: string, courseId: string) {
    if (!userId || userId === 'guest_user') {
      throw new UnauthorizedException('Vui lòng đăng nhập');
    }
    const { allIds, primaryId } = await this.resolveCourseIdentifiers(courseId);
    await this.enrollmentModel.deleteMany({ user_id: userId, course_id: { $in: allIds } });
    await this.courseModel.findByIdAndUpdate(primaryId, { $inc: { students_count: -1 } });
    return { success: true, message: 'Đã hủy ghi danh khóa học thành công' };
  }

  async getMyEnrolledCourses(userId: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }
    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    const isVip = isPremiumCached === 'true' || isPremiumCached === '1';

    const enrollments = await this.enrollmentModel.find({ user_id: userId, isDeleted: false }).sort({ enrolled_at: -1 }).exec();
    const enrolledCourseIds = new Set(enrollments.map((e) => e.course_id));

    if (isVip) {
      const allPublishedCourses = await this.courseModel.find({ is_published: true, isDeleted: false }).exec();
      return allPublishedCourses.map((c) => {
        const existingEnrollment = enrollments.find((e) => e.course_id === c._id.toString());
        return {
          _id: existingEnrollment?._id || `vip_${c._id}`,
          user_id: userId,
          course_id: c._id.toString(),
          status: 'ACTIVE',
          enrolled_at: existingEnrollment?.enrolled_at || new Date(),
          course: c,
        };
      });
    }

    const courses = await this.courseModel.find({ _id: { $in: Array.from(enrolledCourseIds) }, isDeleted: false }).exec();
    return enrollments.map((e) => {
      const c = courses.find((course) => course._id.toString() === e.course_id);
      return {
        _id: e._id,
        user_id: e.user_id,
        course_id: e.course_id,
        status: e.status,
        enrolled_at: e.enrolled_at,
        course: c || null,
      };
    });
  }

  async getEnrollmentStatus(userId: string, courseId: string, role?: string) {
    if (!userId || userId === 'guest_user') {
      return { is_enrolled: false };
    }
    const userRole = (role || '').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'INSTRUCTOR') {
      return { is_enrolled: true, role: userRole };
    }
    const isPremiumCached = await this.redisService.get(`user:premium:${userId}`).catch(() => null);
    if (isPremiumCached === 'true' || isPremiumCached === '1') {
      return { is_enrolled: true, is_premium: true };
    }
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    const enrollment = await this.enrollmentModel.findOne({
      user_id: userId,
      course_id: { $in: allIds },
      isDeleted: false,
    });
    return {
      is_enrolled: Boolean(enrollment),
      enrolled_at: enrollment?.enrolled_at,
    };
  }

  async createCourseReview(
    courseId: string,
    userId: string,
    payload: { rating: number; content?: string; user_name?: string; user_avatar?: string },
    role?: string,
  ) {
    await this.verifyUserEnrollment(userId, courseId, role, 'gửi đánh giá khóa học');
    const { primaryId, allIds } = await this.resolveCourseIdentifiers(courseId);
    const { rating, content, user_name, user_avatar } = payload;
    const safeRating = Math.max(1, Math.min(5, Number(rating) || 5));

    const existing = await this.reviewModel.findOne({
      course_id: { $in: allIds },
      user_id: userId,
      isDeleted: false,
    });
    let reviewDoc;
    if (existing) {
      existing.rating = safeRating;
      existing.content = content || '';
      if (user_name) existing.user_name = user_name;
      if (user_avatar) existing.user_avatar = user_avatar;
      reviewDoc = await existing.save();
    } else {
      reviewDoc = await this.reviewModel.create({
        course_id: primaryId,
        user_id: userId,
        user_name: user_name || 'Học viên',
        user_avatar: user_avatar || '',
        rating: safeRating,
        content: content || '',
      });
    }

    const allReviews = await this.reviewModel.find({ course_id: { $in: allIds }, isDeleted: false });
    const totalCount = allReviews.length;
    const avgRating = totalCount > 0
      ? Number((allReviews.reduce((sum, r) => sum + r.rating, 0) / totalCount).toFixed(1))
      : 5.0;

    await this.courseModel.findByIdAndUpdate(primaryId, {
      rating: avgRating,
      rating_count: totalCount,
    });

    await this.redisService.del(`course:${primaryId}:curriculum`);
    await this.redisService.del(`course:${courseId}:curriculum`);

    return {
      review: reviewDoc,
      rating: avgRating,
      rating_count: totalCount,
    };
  }

  async getCourseReviews(courseId: string) {
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    const reviews = await this.reviewModel
      .find({ course_id: { $in: allIds }, isDeleted: false })
      .sort({ created_at: -1 })
      .exec();

    const total = reviews.length;
    const distribution = [5, 4, 3, 2, 1].map((stars) => {
      const count = reviews.filter((r) => Math.round(r.rating) === stars).length;
      const percent = total > 0 ? Math.round((count / total) * 100) : 0;
      return { stars, count, percent };
    });

    const avgRating = total > 0
      ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / total).toFixed(1))
      : 5.0;

    return {
      reviews,
      rating: avgRating,
      rating_count: total,
      distribution,
    };
  }

  async createCourseNote(
    courseId: string,
    userId: string,
    payload: { lesson_id: string; lesson_title?: string; timestamp: number; formatted_time?: string; content: string },
    role?: string,
  ) {
    await this.verifyUserEnrollment(userId, courseId, role, 'tạo ghi chú bài học');
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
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

  async getCourseNotes(courseId: string, userId: string, lessonId?: string, role?: string) {
    if (!userId || userId === 'guest_user') {
      return [];
    }
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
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
    await this.verifyUserEnrollment(userId, courseId, role, 'đặt câu hỏi Hỏi & Đáp');
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    const isAnonymous = Boolean(payload.is_anonymous);
    const question = await this.qnaModel.create({
      course_id: primaryId,
      user_id: userId,
      lesson_id: payload.lesson_id,
      lesson_title: payload.lesson_title || 'Bài học hiện tại',
      author_name: payload.author_name || 'Học viên',
      author_avatar: payload.author_avatar || '',
      is_anonymous: isAnonymous,
      title: payload.title,
      body: payload.body || '',
      upvotes: 0,
      upvoted_user_ids: [],
      is_answered: true,
      answers: [
        {
          id: `ans-${Date.now()}`,
          author: 'LingoSphere AI Tutor',
          author_role: 'Gia sư AI',
          body: `Chào bạn! Cảm ơn câu hỏi về "${payload.title}". Giảng viên và Trợ lý AI đã ghi nhận thắc mắc và sẽ phản hồi chi tiết trong giây lát!`,
          upvotes: 0,
          created_at: new Date(),
        },
      ],
    });
    return question;
  }

  async getCourseQnA(courseId: string, lessonId?: string) {
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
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

  async addQnAAnswer(
    qnaId: string,
    userId: string,
    payload: { author: string; author_role?: string; author_avatar?: string; body: string },
    role?: string,
  ) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }
    const isStaff = role === 'INSTRUCTOR' || role === 'ADMIN';
    if (!isStaff) {
      throw new ForbiddenException('Chỉ Giảng viên hoặc Quản trị viên mới có quyền giải đáp câu hỏi này.');
    }
    await this.verifyUserEnrollment(userId, qna.course_id, role, 'gửi câu trả lời Q&A');
    const newAnswer = {
      id: `ans-${Date.now()}`,
      user_id: userId,
      author: payload.author || (role === 'INSTRUCTOR' ? 'Giảng viên' : 'Quản trị viên'),
      author_role: payload.author_role || (role === 'INSTRUCTOR' ? 'Giảng viên' : 'Quản trị viên'),
      author_avatar: payload.author_avatar || '',
      body: payload.body,
      upvotes: 0,
      created_at: new Date(),
    };
    qna.answers.push(newAnswer);
    qna.is_answered = true;
    return qna.save();
  }

  async toggleQnAUpvote(qnaId: string, userId: string, role?: string) {
    const qna = await this.qnaModel.findById(qnaId);
    if (!qna) {
      throw new NotFoundException('Không tìm thấy câu hỏi Q&A');
    }
    await this.verifyUserEnrollment(userId, qna.course_id, role, 'bình chọn câu hỏi Q&A');
    const userIndex = qna.upvoted_user_ids.indexOf(userId);
    if (userIndex > -1) {
      qna.upvoted_user_ids.splice(userIndex, 1);
    } else {
      qna.upvoted_user_ids.push(userId);
    }
    qna.upvotes = qna.upvoted_user_ids.length;
    return qna.save();
  }
  // ==========================================
  // LEARNING ROADMAP (LỘ TRÌNH HỌC TẬP)
  // ==========================================
  async createRoadmap(dto: CreateLearningRoadmapDto) {
    const slug = dto.slug || (await this.generateUniqueSlug(dto.title));
    const created = await this.roadmapModel.create({
      ...dto,
      slug,
      is_published: dto.is_published !== undefined ? dto.is_published : true,
    });
    return created;
  }

  async getAllRoadmaps(query?: { skills_focus?: string; target_score?: number }) {
    const filter: Record<string, any> = { is_published: true };
    if (query?.skills_focus) filter.skills_focus = query.skills_focus;
    if (query?.target_score) filter.target_score = { $gte: Number(query.target_score) };
    return this.roadmapModel.find(filter).sort({ target_score: 1, created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async getRoadmapById(id: string) {
    const isObjectId = Types.ObjectId.isValid(id);
    const filter = isObjectId ? { $or: [{ _id: id }, { slug: id }] } : { slug: id };
    const roadmap = await this.roadmapModel.findOne(filter).exec();
    if (!roadmap) {
      throw new NotFoundException(`Không tìm thấy lộ trình cho ID: ${id}`);
    }

    const courseIds = (roadmap.stages || []).map((s) => s.course_id).filter(Boolean);
    const courses = await this.courseModel
      .find({ _id: { $in: courseIds } }, 'title slug thumbnail_url price discount_price target_score skills category')
      .exec();

    const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

    const populatedStages = (roadmap.stages || []).map((st: any) => ({
      ...(st && typeof st.toObject === 'function' ? st.toObject() : st),
      course: courseMap.get(st.course_id) || null,
    }));

    return {
      ...roadmap.toObject(),
      stages: populatedStages,
    };
  }

  @ValidateObjectId()
  async updateRoadmap(id: string, dto: Partial<CreateLearningRoadmapDto>) {
    const updated = await this.roadmapModel.findByIdAndUpdate(id, { $set: dto }, { new: true });
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy lộ trình: ${id}`);
    }
    return updated;
  }

  @ValidateObjectId()
  async deleteRoadmap(id: string) {
    const deleted = await this.roadmapModel.softDelete({ _id: id });
    return { message: 'Đã xóa lộ trình thành công', result: deleted };
  }

  async getRecommendedRoadmap(query: {
    total_score?: number;
    listening_score?: number;
    reading_score?: number;
    speaking_score?: number;
    writing_score?: number;
    skills_type?: string;
  }) {
    const totalScore = Number(query.total_score || 0);
    const skillsType = (query.skills_type || '2SKILLS').toUpperCase();

    const candidateRoadmaps = await this.roadmapModel
      .find({
        is_published: true,
        skills_focus: skillsType,
        min_entry_score: { $lte: totalScore },
        max_entry_score: { $gte: totalScore },
      })
      .sort({ target_score: 1 })
      .exec();

    let selectedRoadmap = candidateRoadmaps[0];

    if (!selectedRoadmap) {
      selectedRoadmap = await this.roadmapModel
        .findOne({ is_published: true, skills_focus: skillsType })
        .sort({ target_score: 1 })
        .exec();
    }

    let stagesWithCourses: any[] = [];
    let individualCourses: any[] = [];

    if (selectedRoadmap && selectedRoadmap.stages && selectedRoadmap.stages.length > 0) {
      const courseIds = selectedRoadmap.stages.map((s) => s.course_id);
      const courses = await this.courseModel
        .find({ _id: { $in: courseIds }, is_published: true })
        .exec();

      const courseMap = new Map(courses.map((c) => [c._id.toString(), c]));

      stagesWithCourses = selectedRoadmap.stages.map((s: any) => ({
        ...(s && typeof s.toObject === 'function' ? s.toObject() : s),
        course: courseMap.get(s.course_id) || null,
      }));

      individualCourses = courses;
    } else {
      const allCourses = await this.courseModel
        .find({ is_published: true, approval_status: 'PUBLISHED' })
        .sort({ target_score: 1 })
        .exec();

      const stage1Course = allCourses.find((c) => (c.target_score || 0) <= 500) || allCourses[0];
      const stage2Course = allCourses.find((c) => (c.target_score || 0) > 500 && (c.target_score || 0) <= 700) || allCourses[1] || allCourses[0];
      const stage3Course = allCourses.find((c) => (c.target_score || 0) > 700) || allCourses[2] || stage2Course;

      const dynamicStages = [
        {
          stage_order: 1,
          stage_title: 'Chặng 1: Nền tảng Từ vựng & Ngữ pháp Cốt lõi',
          stage_description: 'Lấy lại căn bản, phát âm chuẩn và làm quen với cấu trúc câu giao tiếp và đề thi',
          course_id: stage1Course?._id?.toString(),
          target_band: '450 - 550+',
          passing_score: 65,
          course: stage1Course,
        },
        {
          stage_order: 2,
          stage_title: 'Chặng 2: Bứt phá Phản xạ & Chiến thuật Xử lý Đề',
          stage_description: 'Nâng cao vốn từ chuyên sâu, bẫy đề thi và phản xạ trả lời nhanh',
          course_id: stage2Course?._id?.toString(),
          target_band: '650 - 750+',
          passing_score: 70,
          course: stage2Course,
        },
        {
          stage_order: 3,
          stage_title: 'Chặng 3: Luyện Đề Chuyên Sâu & Chinh Phục Điểm Cao',
          stage_description: 'Giải đề thực tế, làm chủ áp lực thời gian và tối ưu điểm số',
          course_id: stage3Course?._id?.toString(),
          target_band: '800 - 990+',
          passing_score: 75,
          course: stage3Course,
        },
      ].filter((s) => Boolean(s.course));

      const uniqueStages = [];
      const seenIds = new Set();
      for (const st of dynamicStages) {
        if (!seenIds.has(st.course_id)) {
          seenIds.add(st.course_id);
          uniqueStages.push(st);
        }
      }

      const rawTotalPrice = uniqueStages.reduce((acc, st) => acc + (st.course?.price || 499000), 0);
      const bundlePrice = Math.round((rawTotalPrice * 0.75) / 1000) * 1000;

      selectedRoadmap = {
        title: skillsType === '4SKILLS' ? 'Lộ Trình TOEIC 4 Kỹ Năng Toàn Diện' : 'Lộ Trình TOEIC 2 Kỹ Năng Bứt Phá Mục Tiêu',
        slug: `roadmap-${skillsType.toLowerCase()}-personalized`,
        description: 'Lộ trình được hệ thống tự động tối ưu hóa dựa trên bài kiểm tra năng lực đầu vào của bạn',
        skills_focus: skillsType,
        target_score: totalScore < 450 ? 650 : totalScore < 650 ? 800 : 950,
        bundle_price: bundlePrice,
        original_price: rawTotalPrice,
        stages: uniqueStages as any,
      } as any;

      stagesWithCourses = uniqueStages;
      individualCourses = uniqueStages.map((s) => s.course).filter(Boolean);
    }

    const weakSkills: string[] = [];
    if (query.listening_score && Number(query.listening_score) < 250) weakSkills.push('LISTENING');
    if (query.reading_score && Number(query.reading_score) < 250) weakSkills.push('READING');
    if (query.speaking_score && Number(query.speaking_score) < 120) weakSkills.push('SPEAKING');
    if (query.writing_score && Number(query.writing_score) < 120) weakSkills.push('WRITING');

    return {
      recommended_roadmap: {
        ...(selectedRoadmap.toObject ? selectedRoadmap.toObject() : selectedRoadmap),
        stages: stagesWithCourses,
        savings_percentage: 25,
      },
      individual_courses: individualCourses,
      assessment_summary: {
        baseline_total: totalScore,
        target_goal: selectedRoadmap.target_score || (totalScore + 200),
        estimated_study_months: stagesWithCourses.length * 2,
        weak_skills: weakSkills,
        skills_type: skillsType,
      },
    };
  }
}
