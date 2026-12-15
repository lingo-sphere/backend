import { collectManagedMedia, confirmContentMedia } from '@libs/common/src/utils/managed-media.util';
import { normalizeCourseQuestions, validateCourseQuestionPayload } from './course-question-normalizer';
import { assertCourseTestLimits, moduleTestQuestions } from './course-test-limits';
import { validateCourseTestDurations } from './course-duration.util';
// Service xử lý logic lưu trữ, tạo mới, cập nhật và tìm kiếm khóa học.
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { DiscoveryClientService } from '@libs/config/src';
import { Course, CourseCategory, CourseDocument, CourseModel, SkillType } from '@apps/course-service/src/schemas/course.schema';
import { CourseModule, CourseModuleModel } from '@apps/course-service/src/schemas/course-module.schema';
import { CourseLesson, CourseLessonModel } from '@apps/course-service/src/schemas/course-lesson.schema';
import { Cart, CartModel } from '@apps/course-service/src/schemas/cart.schema';
import { Wishlist, WishlistModel } from '@apps/course-service/src/schemas/wishlist.schema';
import { CourseReview, CourseReviewModel } from '@apps/course-service/src/schemas/course-review.schema';
import { CourseNote, CourseNoteModel } from '@apps/course-service/src/schemas/course-note.schema';
import { CourseQnA, CourseQnAModel } from '@apps/course-service/src/schemas/course-qna.schema';
import { CourseEnrollment, CourseEnrollmentModel } from '@apps/course-service/src/schemas/course-enrollment.schema';
import { CreateCourseDto } from '@apps/course-service/src/dto/course/create-course.dto';
import { UpdateCourseDto } from '@apps/course-service/src/dto/course/update-course.dto';
import { EnrollmentService } from '@apps/course-service/src/services/enrollment.service';
import { CourseReviewService } from '@apps/course-service/src/services/course-review.service';
import { CourseNoteService } from '@apps/course-service/src/services/course-note.service';
import { CourseQnAService } from '@apps/course-service/src/services/course-qna.service';
import {
  acquireCourseTestEditLock,
  buildActiveLearnersBlockMessage,
  buildOtherEditorBlockMessage,
  getCourseTestEditLock,
  getCourseTestEditLocksSummary,
  normalizeCourseLockScope,
  RedisService,
  releaseCourseTestEditLock,
  ValidateObjectId,
  extractR2StorageKey,
  normalizeToRelativePath,
  paginateWithAqp,
  OutboxService,
  IUser,
  UserRole,
  isStaffRole,
  type AssessmentEditorInfo,
} from '@libs/common/src';

@Injectable()
export class CourseService {
  private readonly logger = new Logger(CourseService.name);

  constructor(
    @InjectModel(Course.name) private readonly courseModel: CourseModel,
    @InjectModel(CourseModule.name) private readonly courseModuleModel: CourseModuleModel,
    @InjectModel(CourseLesson.name) private readonly courseLessonModel: CourseLessonModel,
    @InjectModel(Cart.name) private readonly cartModel: CartModel,
    @InjectModel(Wishlist.name) private readonly wishlistModel: WishlistModel,
    @InjectModel(CourseReview.name) private readonly reviewModel: CourseReviewModel,
    @InjectModel(CourseNote.name) private readonly noteModel: CourseNoteModel,
    @InjectModel(CourseQnA.name) private readonly qnaModel: CourseQnAModel,
    @InjectModel(CourseEnrollment.name) private readonly enrollmentModel: CourseEnrollmentModel,
    private readonly enrollmentService: EnrollmentService,
    private readonly courseReviewService: CourseReviewService,
    private readonly courseNoteService: CourseNoteService,
    private readonly courseQnAService: CourseQnAService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
    @Optional() private readonly discoveryClientService?: DiscoveryClientService,
  ) {}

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
        query._id = { $ne: Types.ObjectId.isValid(excludeCourseId) ? new Types.ObjectId(excludeCourseId) : excludeCourseId };
      }
      const existsInDb = await this.courseModel.collection.findOne(query);
      if (!existsInDb) {
        break;
      }
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    return finalSlug;
  }

  /** Kiểm tra giới hạn số câu đề cuối khóa và đề cuối từng chương trong payload. */
  private assertTestQuestionLimits(
    payload: Record<string, unknown>,
    category: unknown,
    previousFinalQuestions?: unknown[],
    previousModules: Array<Record<string, unknown>> = [],
  ) {
    assertCourseTestLimits('FINAL', category, payload.final_test_questions as unknown[] | undefined, previousFinalQuestions);
    const modules = payload.modules;
    if (!Array.isArray(modules)) return;
    const previousById = new Map(previousModules.map((m) => [String(m._id), m]));
    (modules as Array<Record<string, unknown>>).forEach((mod, idx) => {
      const prev = previousById.get(String(mod._id || mod.id || ''));
      const title = typeof mod.title === 'string' && mod.title.trim() ? mod.title.trim() : `Chương ${idx + 1}`;
      assertCourseTestLimits('CHAPTER', category, moduleTestQuestions(mod), moduleTestQuestions(prev), `Bài kiểm tra "${title}"`);
    });
  }

  async createCourse(dto: CreateCourseDto, authorId?: string) {
    validateCourseTestDurations(dto);
    const mediaContentId = new Types.ObjectId();
    await confirmContentMedia(this.discoveryClientService, dto, String(mediaContentId));
    validateCourseQuestionPayload(dto as unknown as Record<string, unknown>);
    this.assertTestQuestionLimits(dto as unknown as Record<string, unknown>, dto.category);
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
    const rawFinalQuestions = Array.isArray(authorPayload.final_test_questions)
      ? normalizeCourseQuestions(authorPayload.final_test_questions as Array<Record<string, unknown>>)
      : undefined;
    const course = await this.courseModel.create({
      ...dto,
      _id: mediaContentId,
      thumbnail_url: normalizeToRelativePath(dto.thumbnail_url),
      document_url: normalizeToRelativePath(authorPayload.document_url as string | undefined) || undefined,
      final_test_audio_url: normalizeToRelativePath(authorPayload.final_test_audio_url as string | undefined) || undefined,
      final_test_speaking_file_url: normalizeToRelativePath(authorPayload.final_test_speaking_file_url as string | undefined) || undefined,
      final_test_writing_file_url: normalizeToRelativePath(authorPayload.final_test_writing_file_url as string | undefined) || undefined,
      ...(rawFinalQuestions ? { final_test_questions: rawFinalQuestions } : {}),
      slug: finalSlug,
      skills: courseSkills,
      author_id: authorId || authorPayload.author_id,
      author_name: authorPayload.author_name || '',
      author_email: authorPayload.author_email,
      author_avatar: normalizeToRelativePath(authorPayload.author_avatar as string | undefined) || authorPayload.author_avatar,
      author_title: authorPayload.author_title || '',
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
        const rawModAudio = (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || (modData.audio_url as string);
        const createdModule = await this.courseModuleModel.create({
          course_id: courseId,
          title: (modData.title as string) || `Chương ${mIdx + 1}`,
          description: (modData.description as string) || '',
          order_index: typeof modData.module_order === 'number' ? modData.module_order : typeof modData.order_index === 'number' ? modData.order_index : mIdx + 1,
          is_free_preview: Boolean(modData.is_free_preview),
          challenge_test_exam_id: modData.challenge_test_exam_id ? String(modData.challenge_test_exam_id) : undefined,
          ...(typeof modData.challenge_duration_minutes === 'number' ? { challenge_duration_minutes: modData.challenge_duration_minutes } : {}),
          challenge_passing_score: typeof modData.challenge_passing_score === 'number' ? modData.challenge_passing_score : 80,
          challenge_questions: normalizeCourseQuestions(modData.challenge_questions as Array<Record<string, unknown>>),
          post_mini_test_exam_id: modData.post_mini_test_exam_id ? String(modData.post_mini_test_exam_id) : undefined,
          post_mini_passing_score: typeof modData.post_mini_passing_score === 'number' ? modData.post_mini_passing_score : 60,
          post_mini_questions: normalizeCourseQuestions(modData.post_mini_questions as Array<Record<string, unknown>>),
          test_audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          challenge_audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          assessment_config: modData.assessment_config as Record<string, any>,
          speaking_prompt: (modData.speaking_prompt as string) || undefined,
          speaking_file_url: normalizeToRelativePath(modData.speaking_file_url as string) || undefined,
          writing_prompt: (modData.writing_prompt as string) || undefined,
          writing_file_url: normalizeToRelativePath(modData.writing_file_url as string) || undefined,
          theory_file_url: normalizeToRelativePath(modData.theory_file_url as string) || undefined,
          theory_file_name: (modData.theory_file_name as string) || undefined,
        });

        const lessonsPayload = modData.lessons as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(lessonsPayload) && lessonsPayload.length > 0) {
          totalLessons += lessonsPayload.length;
          for (let lIdx = 0; lIdx < lessonsPayload.length; lIdx++) {
            const lesData = lessonsPayload[lIdx];
            await this.courseLessonModel.create({
              course_id: courseId,
              module_id: createdModule._id.toString(),
              title: lesData.title as string,
              lesson_type: lesData.lesson_type as string,
              video_url: normalizeToRelativePath(lesData.video_url as string),
              content_html: (lesData.content_html as string) || '',
              duration_seconds: typeof lesData.duration_seconds === 'number' ? lesData.duration_seconds : 0,
              is_free_preview: Boolean(lesData.is_free_preview),
              order_index: typeof lesData.order_index === 'number' ? lesData.order_index : lIdx + 1,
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
    const queryKey = typeof query === 'string' ? query : JSON.stringify(query || {});
    const cacheKey = `course:cache:list:v2:${queryKey}`;
    const cached = await this.redisService.get<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const result = await paginateWithAqp<CourseDocument, CourseDocument>(this.courseModel, query, {
      defaultLimit: 20,
      defaultSort: { created_at: -1 },
    });

    if (result && Array.isArray(result.result)) {
      const courseIds = result.result.map((c) => c._id.toString());
      const courseObjectIds = courseIds
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));
      const allCourseIdentifiers = Array.from(
        new Set([
          ...courseIds,
          ...result.result.map((c) => c.slug).filter((s): s is string => Boolean(s)),
        ]),
      );

      const [enrollmentCounts, reviewStats, durationStats, bestsellerIds] = await Promise.all([
        courseIds.length
          ? this.enrollmentModel.aggregate<{ _id: Types.ObjectId | string; count: number }>([
              { $match: { course_id: { $in: allCourseIdentifiers }, isDeleted: false } },
              { $group: { _id: '$course_id', count: { $sum: 1 } } },
            ])
          : Promise.resolve([]),
        courseIds.length
          ? this.reviewModel.aggregate<{ _id: string; count: number; totalRating: number }>([
              { $match: { course_id: { $in: allCourseIdentifiers }, isDeleted: false } },
              { $group: { _id: '$course_id', count: { $sum: 1 }, totalRating: { $sum: '$rating' } } },
            ])
          : Promise.resolve([]),
        courseIds.length
          ? this.courseLessonModel.aggregate<{ _id: Types.ObjectId | string; totalSeconds: number }>([
              {
                $match: {
                  course_id: { $in: [...courseIds, ...courseObjectIds] },
                  isDeleted: { $ne: true },
                },
              },
              { $group: { _id: '$course_id', totalSeconds: { $sum: { $ifNull: ['$duration_seconds', 0] } } } },
            ])
          : Promise.resolve([]),
        this.getBestsellerCourseIds(),
      ]);

      const countMap = new Map<string, number>(
        enrollmentCounts.map((ec) => [ec._id.toString(), ec.count]),
      );
      const reviewMap = new Map<string, { count: number; totalRating: number }>(
        reviewStats.map((rs) => [rs._id.toString(), { count: rs.count, totalRating: rs.totalRating }]),
      );
      const durationMap = new Map<string, number>();
      for (const ds of durationStats) {
        const key = ds._id.toString();
        durationMap.set(key, (durationMap.get(key) || 0) + (ds.totalSeconds || 0));
      }

      const enrichedResult = result.result.map((c) => {
        const plain = typeof c.toObject === 'function' ? c.toObject() : { ...c };
        const idStr = c._id.toString();
        const slugStr = c.slug || '';
        const enrolledCount = (countMap.get(idStr) || 0) + (slugStr && slugStr !== idStr ? countMap.get(slugStr) || 0 : 0);
        const revById = reviewMap.get(idStr);
        const revBySlug = slugStr && slugStr !== idStr ? reviewMap.get(slugStr) : undefined;
        const totalReviews = (revById?.count || 0) + (revBySlug?.count || 0);
        const totalStars = (revById?.totalRating || 0) + (revBySlug?.totalRating || 0);
        const avgRating = totalReviews > 0 ? Number((totalStars / totalReviews).toFixed(1)) : 0;
        const totalDurationSeconds = durationMap.get(idStr) || 0;

        return {
          ...plain,
          students_count: enrolledCount,
          rating: avgRating,
          rating_count: totalReviews,
          total_duration_seconds: totalDurationSeconds,
          total_duration_minutes: Math.round(totalDurationSeconds / 60),
          is_bestseller: bestsellerIds.has(idStr),
        };
      });

      const responsePayload = {
        ...result,
        result: enrichedResult,
      };
      await this.redisService.set(cacheKey, responsePayload, 60);
      return responsePayload;
    }

    await this.redisService.set(cacheKey, result, 60);
    return result;
  }

  async getBestsellerCourseIds(category?: string): Promise<Set<string>> {
    const cacheKey = `course:cache:bestsellers:${category || 'all'}`;
    const cached = await this.redisService.get<string[]>(cacheKey);
    if (Array.isArray(cached)) return new Set(cached);

    const filter: Record<string, unknown> = {
      is_published: true,
      isDeleted: { $ne: true },
      approval_status: 'PUBLISHED',
    };
    if (category) {
      filter.category = category;
    }

    const courses = await this.courseModel.find(filter).select('_id students_count').lean().exec();
    if (!courses || courses.length === 0) return new Set();

    const courseIds = courses.map((c) => c._id.toString());
    const enrollmentCounts = await this.enrollmentModel.aggregate<{ _id: string; count: number }>([
      { $match: { course_id: { $in: courseIds }, isDeleted: false } },
      { $group: { _id: '$course_id', count: { $sum: 1 } } },
    ]);
    const countMap = new Map<string, number>(
      enrollmentCounts.map((ec) => [ec._id.toString(), ec.count])
    );

    let maxStudents = 0;
    const effectiveCounts = new Map<string, number>();
    for (const c of courses) {
      const idStr = c._id.toString();
      const count = countMap.get(idStr) || 0;
      effectiveCounts.set(idStr, count);
      if (count > maxStudents) {
        maxStudents = count;
      }
    }

    const bestsellerIds = new Set<string>();
    if (maxStudents > 0) {
      for (const [idStr, count] of effectiveCounts.entries()) {
        if (count === maxStudents) {
          bestsellerIds.add(idStr);
        }
      }
    }
    await this.redisService.set(cacheKey, [...bestsellerIds], 120);
    return bestsellerIds;
  }

  async isCourseBestseller(courseId: string, category?: string): Promise<boolean> {
    const [categoryBestsellers, overallBestsellers] = await Promise.all([
      category ? this.getBestsellerCourseIds(category) : Promise.resolve(new Set<string>()),
      this.getBestsellerCourseIds(),
    ]);
    return categoryBestsellers.has(courseId) || overallBestsellers.has(courseId);
  }

  async getBestsellers(category?: string) {
    const bestsellerIds = await this.getBestsellerCourseIds(category);
    if (bestsellerIds.size === 0) return [];
    return this.courseModel
      .find({ _id: { $in: Array.from(bestsellerIds) }, is_published: true, isDeleted: { $ne: true } })
      .lean()
      .exec();
  }

  async getCourseEnrollments(courseId: string) {
    const { allIds } = await this.resolveCourseIdentifiers(courseId);
    return this.enrollmentModel.find({ course_id: { $in: allIds }, isDeleted: false }).sort({ enrolled_at: -1 }).exec();
  }

  async getRecommendedCourses(query: {
    user_id?: string;
    total_score?: number;
    listening_score?: number;
    reading_score?: number;
    speaking_score?: number;
    weak_skills?: string[];
    category?: string;
    current_course_id?: string;
  }) {
    const userId = query.user_id?.trim();
    let totalScore = Number(query.total_score || 0);
    let listeningScore = Number(query.listening_score || 0);
    let readingScore = Number(query.reading_score || 0);
    const weakSkillSet = new Set<string>(
      (query.weak_skills || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean),
    );
    const category = query.category;
    const currentCourseId = query.current_course_id;
    let enrolledCourseObjectIds: Types.ObjectId[] = [];

    if (userId) {
      const [enrollments, userProfileRes, weaknessesRes] = await Promise.all([
        this.enrollmentModel
          .find({ user_id: userId, isDeleted: { $ne: true } })
          .select('course_id')
          .lean()
          .catch(() => []),
        totalScore <= 0 && this.discoveryClientService
          ? this.discoveryClientService
              .callService<any>('user', `/users/profile/${encodeURIComponent(userId)}`, { timeout: 2000 })
              .catch(() => null)
          : Promise.resolve(null),
        weakSkillSet.size === 0 && this.discoveryClientService
          ? this.discoveryClientService
              .callService<any>(
                'practice',
                `/practice/analytics/${encodeURIComponent(userId)}/weaknesses/all?period=30d`,
                { timeout: 2000 },
              )
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      enrolledCourseObjectIds = (enrollments || [])
        .map((e: any) => String(e?.course_id || ''))
        .filter((id) => Types.ObjectId.isValid(id))
        .map((id) => new Types.ObjectId(id));

      const prof = userProfileRes?.profile || userProfileRes?.data?.profile || userProfileRes || null;
      if (prof) {
        if (totalScore <= 0) {
          totalScore = Number(
            prof.current_estimated_score ||
              prof.placement_test_score ||
              prof.placement_4skills_test_score ||
              prof.placement_2skills_test_score ||
              0,
          );
        }
        if (listeningScore <= 0) {
          listeningScore = Number(
            prof.placement_listening_score ||
              prof.placement_4skills_listening_score ||
              prof.placement_2skills_listening_score ||
              0,
          );
        }
        if (readingScore <= 0) {
          readingScore = Number(
            prof.placement_reading_score ||
              prof.placement_4skills_reading_score ||
              prof.placement_2skills_reading_score ||
              0,
          );
        }
      }

      const rawWeaknesses: any[] = Array.isArray(weaknessesRes?.weaknesses)
        ? weaknessesRes.weaknesses
        : Array.isArray(weaknessesRes)
          ? weaknessesRes
          : [];
      for (const w of rawWeaknesses.slice(0, 6)) {
        const sk = String(w?.skill || w?.domain || '').trim().toUpperCase();
        if (['LISTENING', 'READING', 'SPEAKING', 'WRITING', 'GRAMMAR', 'VOCABULARY'].includes(sk)) {
          weakSkillSet.add(sk);
        }
      }
    }
    const weakSkills = Array.from(weakSkillSet);

    let targetBandMin = 450;
    let targetBandMax = 650;
    let levelLabel = 'Sơ cấp (Beginner)';

    let currentCourse: CourseDocument | null = null;
    if (currentCourseId) {
      const match = currentCourseId.match(/-c([a-fA-F0-9]{24})\.html$/i) || currentCourseId.match(/c([a-fA-F0-9]{24})/i);
      const cleanId = match ? match[1] : currentCourseId.replace(/\.html$/i, '');
      if (Types.ObjectId.isValid(cleanId)) {
        currentCourse = await this.courseModel.findById(cleanId).exec();
      }
      if (!currentCourse) {
        currentCourse = await this.courseModel.findOne({ slug: cleanId }).exec();
      }
      if (!currentCourse && Types.ObjectId.isValid(currentCourseId)) {
        currentCourse = await this.courseModel.findById(currentCourseId).exec();
      }
      if (!currentCourse) {
        currentCourse = await this.courseModel.findOne({ slug: currentCourseId }).exec();
      }
    }

    if (currentCourse) {
      const currentTarget = Number(currentCourse.target_score || 500);
      targetBandMin = currentTarget + 50;
      targetBandMax = Math.min(990, currentTarget + 250);
      levelLabel = `Khóa học nâng cấp tiếp theo: Mục tiêu ${targetBandMin} - ${targetBandMax}+`;
    } else if (totalScore < 450) {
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

    const filter: Record<string, unknown> = {
      is_published: true,
      $or: [
        { approval_status: 'PUBLISHED' },
        { approval_status: { $exists: false } },
        { approval_status: null },
      ],
    };
    const excludedIds: Types.ObjectId[] = [...enrolledCourseObjectIds];
    if (currentCourse) {
      excludedIds.push(currentCourse._id as Types.ObjectId);
    }
    if (excludedIds.length > 0) {
      filter._id = { $nin: excludedIds };
    }

    let allPublished = await this.courseModel.find(filter).exec();
    if (allPublished.length === 0 && enrolledCourseObjectIds.length > 0) {
      // Nếu user đã đăng ký tất cả khóa học, chỉ loại trừ currentCourse để vẫn trả danh sách tham khảo
      const fallbackFilter = { ...filter };
      if (currentCourse) fallbackFilter._id = { $ne: currentCourse._id };
      else delete fallbackFilter._id;
      allPublished = await this.courseModel.find(fallbackFilter).exec();
    }

    const scoredCourses = allPublished.map((course) => {
      let matchScore = 0;
      const reasons: string[] = [];

      const target = course.target_score;
      if (target && target >= targetBandMin && target <= targetBandMax) {
        matchScore += 50;
        reasons.push(`Mục tiêu tiếp theo ${targetBandMin}+`);
      } else if (target && target >= targetBandMin - 100 && target <= targetBandMax + 100) {
        matchScore += 25;
      }

      if (category && course.category === category) {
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
    await this.invalidateCourseCache(courseId);

    return {
      message: `Khóa học đã được cập nhật trạng thái phê duyệt: ${status}`,
      course,
    };
  }

  async getCourseById(id: string, sanitizeQuery?: string | boolean, user?: IUser) {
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

    const courseId = course._id.toString();
    const shouldSanitize = await this.resolveShouldSanitize(courseId, sanitizeQuery, user);
    return this.getCourseCurriculum(courseId, shouldSanitize);
  }

  async getCourseCurriculumWithUser(id: string, sanitizeQuery?: string | boolean, user?: IUser) {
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

    const courseId = course._id.toString();
    const shouldSanitize = await this.resolveShouldSanitize(courseId, sanitizeQuery, user);
    return this.getCourseCurriculum(courseId, shouldSanitize);
  }

  private async resolveShouldSanitize(
    courseId: string,
    sanitizeParam?: string | boolean,
    user?: IUser,
  ): Promise<boolean> {
    if (typeof sanitizeParam === 'boolean') {
      return sanitizeParam;
    }
    if (typeof sanitizeParam === 'string' && sanitizeParam !== '') {
      return sanitizeParam === 'true';
    }

    if (!user || !user.user_id || user.user_id === 'guest_user') {
      return true;
    }

    const role = (user.role || '').toUpperCase();
    if (isStaffRole(role)) {
      return false;
    }

    const enrollmentStatus = await this.enrollmentService.getEnrollmentStatus(user.user_id, courseId, role);
    if (enrollmentStatus.is_enrolled) {
      return false;
    }

    return true;
  }

  async updateCourse(id: string, dto: UpdateCourseDto, user?: IUser) {
    await confirmContentMedia(this.discoveryClientService, dto, id);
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

    if (user && user.role !== UserRole.ADMIN) {
      if (course.author_id && course.author_id.toString() !== user.user_id) {
        throw new ForbiddenException('Bạn không có quyền chỉnh sửa khóa học của giảng viên khác');
      }
    }

    const rawUpdate = dto as unknown as Record<string, unknown>;
    const touchesModules = Array.isArray(rawUpdate.modules) || rawUpdate.is_published === false;
    const touchesFinalTest = [
      'final_test_questions',
      'final_test_passing_score',
      'final_test_duration_minutes',
      'final_test_audio_url',
      'final_test_exam_id',
      'speaking_prompt',
      'writing_prompt',
      'speaking_tasks',
      'writing_tasks',
      'assessment_config',
    ].some((key) => rawUpdate[key] !== undefined);
    if (touchesModules) {
      await this.assertCourseTestEditable(String(course._id), 'all', user?.user_id);
    } else if (touchesFinalTest) {
      await this.assertCourseTestEditable(String(course._id), 'final', user?.user_id);
    }

    validateCourseTestDurations(dto, course.assessment_config);

    const {
      title,
      slug,
      description,
      thumbnail_url,
      category,
      skills,
      target_score,
      price,
      discount_price,
      pre_test_exam_id,
      final_test_exam_id,
      is_published,
    } = dto;
    const beforeModules = await this.courseModuleModel.find({ course_id: String(course._id) }).lean();
    const beforeLessons = await this.courseLessonModel.find({ course_id: String(course._id) }).lean();
    const previousAssets = new Set([...collectManagedMedia(course.toObject()), ...beforeModules.flatMap(m => collectManagedMedia(m)), ...beforeLessons.flatMap(l => collectManagedMedia(l))]);
    const updatePayload = dto as unknown as Record<string, unknown>;
    validateCourseQuestionPayload(updatePayload);
    {
      const hasModulesPayload = Array.isArray(updatePayload.modules) && (updatePayload.modules as unknown[]).length > 0;
      const previousModules = hasModulesPayload
        ? await this.courseModuleModel.find({ course_id: course._id.toString() }).lean().exec()
        : [];
      this.assertTestQuestionLimits(
        updatePayload,
        category ?? course.category,
        course.final_test_questions as unknown[] | undefined,
        previousModules as unknown as Array<Record<string, unknown>>,
      );
    }
    const final_test_questions = updatePayload.final_test_questions;
    const final_test_passing_score = updatePayload.final_test_passing_score;
    const final_test_audio_url = updatePayload.final_test_audio_url;
    const final_test_speaking_prompt = updatePayload.final_test_speaking_prompt;
    const final_test_speaking_file_url = updatePayload.final_test_speaking_file_url;
    const final_test_writing_prompt = updatePayload.final_test_writing_prompt;
    const final_test_writing_file_url = updatePayload.final_test_writing_file_url;
    const courseId = course._id.toString();

    if (discount_price !== undefined && discount_price !== null && Number(discount_price) > 0) {
      const effectivePrice = price !== undefined ? Number(price) : Number(course.price || 0);
      const effectiveDiscount = Number(discount_price);
      if (effectiveDiscount >= effectivePrice) {
        throw new BadRequestException('Giá khuyến mãi phải thấp hơn giá gốc của khóa học');
      }
    }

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
          thumbnail_url: thumbnail_url !== undefined ? normalizeToRelativePath(thumbnail_url) : undefined,
          ...(updatePayload.document_url ? { document_url: normalizeToRelativePath(updatePayload.document_url as string) } : {}),
          ...(updatePayload.document_name ? { document_name: updatePayload.document_name } : {}),
          category,
          skills,
          ...(typeof target_score === 'number' ? { target_score } : {}),
          price,
          discount_price,
          pre_test_exam_id,
          final_test_exam_id,
          ...(dto.final_test_duration_minutes !== undefined ? { final_test_duration_minutes: dto.final_test_duration_minutes } : {}),
          ...(updatePayload.assessment_config ? { assessment_config: updatePayload.assessment_config } : {}),
          final_test_passing_score: typeof final_test_passing_score === 'number' ? final_test_passing_score : 70,
          ...(typeof final_test_audio_url === 'string' ? { final_test_audio_url: normalizeToRelativePath(final_test_audio_url) } : {}),
          ...(typeof final_test_speaking_prompt === 'string' ? { final_test_speaking_prompt } : {}),
          ...(typeof final_test_speaking_file_url === 'string' ? { final_test_speaking_file_url: normalizeToRelativePath(final_test_speaking_file_url) } : {}),
          ...(typeof final_test_writing_prompt === 'string' ? { final_test_writing_prompt } : {}),
          ...(typeof final_test_writing_file_url === 'string' ? { final_test_writing_file_url: normalizeToRelativePath(final_test_writing_file_url) } : {}),
          ...(typeof is_published === 'boolean'
            ? {
                is_published,
                approval_status: is_published ? 'PUBLISHED' : 'DRAFT',
              }
            : {}),
          ...(updatePayload.author_name ? { author_name: updatePayload.author_name } : {}),
          ...(updatePayload.author_email ? { author_email: updatePayload.author_email } : {}),
          ...(updatePayload.author_avatar ? { author_avatar: normalizeToRelativePath(updatePayload.author_avatar as string) } : {}),
          ...(typeof updatePayload.author_title === 'string' ? { author_title: updatePayload.author_title } : {}),
          ...(typeof updatePayload.author_bio === 'string' ? { author_bio: updatePayload.author_bio } : {}),
          ...(Array.isArray(final_test_questions)
            ? { final_test_questions: normalizeCourseQuestions(final_test_questions as Array<Record<string, unknown>>) }
            : {}),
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

      const oldModulesMap = new Map<string, any>();
      oldModules.forEach((m) => oldModulesMap.set(m._id.toString(), m));

      const oldLessonsMap = new Map<string, any>();
      oldLessons.forEach((l) => oldLessonsMap.set(l._id.toString(), l));

      const preservedModuleIds = new Set<string>();
      const preservedLessonIds = new Set<string>();
      let totalLessons = 0;

      for (let mIdx = 0; mIdx < modulesPayload.length; mIdx++) {
        const modData = modulesPayload[mIdx];
        const rawModAudio = (modData.test_audio_url as string) || (modData.challenge_audio_url as string) || (modData.audio_url as string);
        const candidateModId = String(modData._id || modData.id || '');
        const isExistingMod = Types.ObjectId.isValid(candidateModId) && oldModulesMap.has(candidateModId);
        validateCourseTestDurations(modData, oldModulesMap.get(candidateModId)?.assessment_config);

        const moduleFields = {
          course_id: courseId,
          title: modData.title,
          description: modData.description,
          order_index: modData.order_index ?? modData.module_order ?? mIdx + 1,
          is_free_preview: modData.is_free_preview,
          theory_file_url: normalizeToRelativePath(modData.theory_file_url as string) || undefined,
          theory_file_name: (modData.theory_file_name as string) || undefined,
          challenge_test_exam_id: modData.challenge_test_exam_id,
          ...(typeof modData.challenge_duration_minutes === 'number' ? { challenge_duration_minutes: modData.challenge_duration_minutes } : {}),
          challenge_passing_score: typeof modData.challenge_passing_score === 'number' ? modData.challenge_passing_score : 80,
          challenge_questions: normalizeCourseQuestions(modData.challenge_questions as Array<Record<string, unknown>>),
          post_mini_test_exam_id: modData.post_mini_test_exam_id,
          post_mini_passing_score: typeof modData.post_mini_passing_score === 'number' ? modData.post_mini_passing_score : 60,
          post_mini_questions: normalizeCourseQuestions(modData.post_mini_questions as Array<Record<string, unknown>>),
          test_audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          challenge_audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          audio_url: normalizeToRelativePath(rawModAudio) || undefined,
          assessment_config: modData.assessment_config as Record<string, any>,
          speaking_prompt: (modData.speaking_prompt as string) || undefined,
          speaking_file_url: normalizeToRelativePath(modData.speaking_file_url as string) || undefined,
          writing_prompt: (modData.writing_prompt as string) || undefined,
          writing_file_url: normalizeToRelativePath(modData.writing_file_url as string) || undefined,
        };

        let resolvedModuleId = candidateModId;
        if (isExistingMod) {
          await this.courseModuleModel.findByIdAndUpdate(candidateModId, { $set: moduleFields });
          preservedModuleIds.add(candidateModId);
        } else {
          const createdModule = await this.courseModuleModel.create(moduleFields);
          resolvedModuleId = createdModule._id.toString();
          preservedModuleIds.add(resolvedModuleId);
        }

        const lessonsPayload = modData.lessons as Array<Record<string, unknown>> | undefined;
        if (Array.isArray(lessonsPayload) && lessonsPayload.length > 0) {
          totalLessons += lessonsPayload.length;
          for (let lIdx = 0; lIdx < lessonsPayload.length; lIdx++) {
            const lesData = lessonsPayload[lIdx];
            const candidateLesId = String(lesData._id || lesData.id || '');
            const isExistingLesson = Types.ObjectId.isValid(candidateLesId) && oldLessonsMap.has(candidateLesId);

            const lessonFields = {
              course_id: courseId,
              module_id: resolvedModuleId,
              title: lesData.title as string,
              lesson_type: lesData.lesson_type as string,
              video_url: normalizeToRelativePath(lesData.video_url as string),
              content_html: (lesData.content_html as string) || '',
              is_free_preview: Boolean(lesData.is_free_preview),
              duration_seconds: typeof lesData.duration_seconds === 'number' ? lesData.duration_seconds : 0,
              order_index: typeof lesData.order_index === 'number' ? lesData.order_index : lIdx + 1,
            };

            if (isExistingLesson) {
              await this.courseLessonModel.findByIdAndUpdate(candidateLesId, {
                $set: lessonFields,
                $unset: { theory_file_url: '', theory_file_name: '' },
              });
              preservedLessonIds.add(candidateLesId);
            } else {
              const createdLesson = await this.courseLessonModel.create(lessonFields);
              preservedLessonIds.add(createdLesson._id.toString());
            }
          }
        }
      }

      const staleModules = oldModules.filter((m) => !preservedModuleIds.has(m._id.toString()));
      if (staleModules.length > 0) {
        await this.courseModuleModel.deleteMany({ _id: { $in: staleModules.map((m) => m._id) } });
      }

      const staleLessons = oldLessons.filter((l) => !preservedLessonIds.has(l._id.toString()));
      if (staleLessons.length > 0) {
        await this.courseLessonModel.deleteMany({ _id: { $in: staleLessons.map((l) => l._id) } });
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

    const afterModules = await this.courseModuleModel.find({ course_id: courseId }).lean();
    const afterLessons = await this.courseLessonModel.find({ course_id: courseId }).lean();
    const currentAssets = new Set([...collectManagedMedia(updated?.toObject()), ...afterModules.flatMap(m => collectManagedMedia(m)), ...afterLessons.flatMap(l => collectManagedMedia(l))]);
    const releasedAssets = [...previousAssets].filter(key => !currentAssets.has(key));
    if (releasedAssets.length) await this.outboxService.createEvent('media.lifecycle', 'MEDIA_RELEASE', {
      event: 'MEDIA_RELEASE', source_service: 'COURSE', content_id: courseId, file_keys: releasedAssets,
    });

    await this.invalidateCourseCache(courseId);
    return updated;
  }

  @ValidateObjectId()
  async deleteCourse(id: string, user?: IUser) {
    const course = await this.courseModel.findById(id);
    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${id}`);
    }

    if (user && user.role !== UserRole.ADMIN) {
      if (course.author_id && course.author_id.toString() !== user.user_id) {
        throw new ForbiddenException('Bạn không có quyền xóa khóa học của giảng viên khác');
      }
    }

    await this.assertCourseTestEditable(id, 'all', user?.user_id);

    const modules = await this.courseModuleModel.find({ course_id: id }).exec();
    const moduleIds = modules.map((m) => m._id);

    const lessons = await this.courseLessonModel
      .find({ $or: [{ course_id: id }, { module_id: { $in: moduleIds } }] })
      .exec();

    const mediaKeys: string[] = [];

    const addKey = (urlOrKey?: string) => { const key = extractR2StorageKey(urlOrKey); if (key) mediaKeys.push(key); };

    addKey(course.thumbnail_url);
    addKey(course.document_url);
    if (course.final_test_audio_url) addKey(course.final_test_audio_url);
    if (course.final_test_speaking_file_url) addKey(course.final_test_speaking_file_url);
    if (course.final_test_writing_file_url) addKey(course.final_test_writing_file_url);

    if (Array.isArray(course.final_test_questions)) {
      course.final_test_questions.forEach((q) => {
        if (q?.media_url) addKey(q.media_url);
        if (q?.image_url) addKey(q.image_url);
      });
    }

    for (const mod of modules) {
      if (mod.test_audio_url) addKey(mod.test_audio_url);
      if (mod.challenge_audio_url) addKey(mod.challenge_audio_url);
      if (mod.audio_url) addKey(mod.audio_url);
      if (mod.theory_file_url) addKey(mod.theory_file_url);
      if (mod.speaking_file_url) addKey(mod.speaking_file_url);
      if (mod.writing_file_url) addKey(mod.writing_file_url);
      if (Array.isArray(mod.challenge_questions)) {
        mod.challenge_questions.forEach((q) => {
          if (q?.media_url) addKey(q.media_url);
          if (q?.image_url) addKey(q.image_url);
        });
      }
      if (Array.isArray(mod.post_mini_questions)) {
        mod.post_mini_questions.forEach((q) => {
          if (q?.media_url) addKey(q.media_url);
          if (q?.image_url) addKey(q.image_url);
        });
      }
    }

    for (const lesson of lessons) {
      addKey(lesson.video_url);
    }

    // Physical deletion is handled by media-service after all owners release their references.

    await Promise.all([
      this.enrollmentModel.updateMany(
        { course_id: id },
        { isDeleted: true, status: 'ARCHIVED' },
      ),
      this.courseLessonModel.updateMany(
        { $or: [{ course_id: id }, { module_id: { $in: moduleIds } }] },
        { isDeleted: true },
      ),
      this.courseModuleModel.updateMany({ course_id: id }, { isDeleted: true }),
      this.courseModel.updateOne(
        { _id: id },
        { isDeleted: true, is_published: false, approval_status: 'ARCHIVED' },
      ),
      this.cartModel.deleteMany({ 'items.course_id': id }),
      this.wishlistModel.deleteMany({ course_id: id }),
    ]);

    await this.outboxService.createEvent('media.lifecycle', 'MEDIA_RELEASE', { event: 'MEDIA_RELEASE', source_service: 'COURSE', content_id: id,
      file_keys: [...new Set([...mediaKeys, ...collectManagedMedia(course.toObject()), ...modules.flatMap(m => collectManagedMedia(m.toObject())), ...lessons.flatMap(l => collectManagedMedia(l.toObject()))])] });
    await this.invalidateCourseCache(id);

    return {
      message: 'Đã chuyển khóa học sang trạng thái lưu trữ (Soft-delete) và dọn dẹp các bản ghi liên quan thành công',
      deleted_files_count: 0,
      cleanup_scheduled_count: mediaKeys.length,
      deleted_lessons_count: lessons.length,
      deleted_modules_count: modules.length,
    };
  }

  private async computeInstructorStats(
    authorId: string | undefined,
    fallbackCourseId: string,
    fallbackStudentsCount: number,
    fallbackRating: number,
    fallbackRatingCount: number,
  ): Promise<{
    courses_count: number;
    students_count: number;
    rating: number;
    rating_count: number;
  }> {
    if (!authorId || !authorId.trim()) {
      return {
        courses_count: 1,
        students_count: fallbackStudentsCount,
        rating: fallbackRating,
        rating_count: fallbackRatingCount,
      };
    }

    const authorCourses = await this.courseModel
      .find({
        author_id: authorId,
        isDeleted: { $ne: true },
        $or: [
          { is_published: true },
          ...(Types.ObjectId.isValid(fallbackCourseId) ? [{ _id: new Types.ObjectId(fallbackCourseId) }] : []),
        ],
      })
      .select('_id slug students_count')
      .lean()
      .exec();

    if (!authorCourses || authorCourses.length === 0) {
      return {
        courses_count: 1,
        students_count: fallbackStudentsCount,
        rating: fallbackRating,
        rating_count: fallbackRatingCount,
      };
    }

    const courseIdList = authorCourses.map((c) => c._id.toString());
    const allIdentifiers = Array.from(
      new Set([
        ...courseIdList,
        ...authorCourses.map((c) => c.slug).filter((s): s is string => Boolean(s)),
      ]),
    );

    const [enrollmentsAgg, reviewsAgg] = await Promise.all([
      this.enrollmentModel.aggregate<{ _id: string; count: number }>([
        { $match: { course_id: { $in: allIdentifiers }, isDeleted: false } },
        { $group: { _id: '$course_id', count: { $sum: 1 } } },
      ]),
      this.reviewModel.aggregate<{ _id: null; count: number; totalRating: number }>([
        { $match: { course_id: { $in: allIdentifiers }, isDeleted: false } },
        { $group: { _id: null, count: { $sum: 1 }, totalRating: { $sum: '$rating' } } },
      ]),
    ]);

    const enrollMap = new Map<string, number>(
      enrollmentsAgg.map((e) => [e._id.toString(), e.count]),
    );

    let totalStudents = 0;
    for (const c of authorCourses) {
      const idStr = c._id.toString();
      const slugStr = c.slug || '';
      const enrolled =
        (enrollMap.get(idStr) || 0) +
        (slugStr && slugStr !== idStr ? enrollMap.get(slugStr) || 0 : 0);
      totalStudents += enrolled;
    }

    const totalReviewCount = reviewsAgg[0]?.count || 0;
    const totalStars = reviewsAgg[0]?.totalRating || 0;
    const avgInstructorRating =
      totalReviewCount > 0 ? Number((totalStars / totalReviewCount).toFixed(1)) : 0;

    return {
      courses_count: authorCourses.length,
      students_count: totalStudents,
      rating: avgInstructorRating,
      rating_count: totalReviewCount,
    };
  }

  private async fetchActiveCourseSessions(courseId: string): Promise<{
    total_active: number;
    final_active: number;
    modules: Record<string, number>;
  }> {
    try {
      const res = await this.discoveryClientService.callService<{
        total_active?: number;
        final_active?: number;
        modules?: Record<string, number>;
      }>('progress', `/progress/internal/courses/${encodeURIComponent(courseId)}/active-sessions`, {
        method: 'GET',
        timeout: 4000,
      });
      return {
        total_active: Number(res?.total_active || 0),
        final_active: Number(res?.final_active || 0),
        modules: res?.modules && typeof res.modules === 'object' ? res.modules : {},
      };
    } catch (error) {
      this.logger.warn(
        `[CourseLock] Không kiểm tra được phiên làm bài đang hoạt động cho khóa học ${courseId}: ${error instanceof Error ? error.message : 'unknown'}`,
      );
      return { total_active: 0, final_active: 0, modules: {} };
    }
  }

  private resolveScopeActiveCount(
    summary: { total_active: number; final_active: number; modules: Record<string, number> },
    normalizedScope: string,
  ): number {
    if (normalizedScope === 'all') return summary.total_active;
    if (normalizedScope === 'final') return summary.final_active;
    if (normalizedScope.startsWith('module:')) {
      const modId = normalizedScope.slice('module:'.length);
      return Number(summary.modules[modId] || 0);
    }
    return summary.total_active;
  }

  async assertCourseTestEditable(courseId: string, scope = 'all', editorId?: string): Promise<void> {
    const normalizedScope = normalizeCourseLockScope(scope);
    const activeSummary = await this.fetchActiveCourseSessions(courseId);
    const activeCount = this.resolveScopeActiveCount(activeSummary, normalizedScope);
    if (activeCount > 0) {
      const label =
        normalizedScope === 'final'
          ? 'bài thi tốt nghiệp khóa học này'
          : normalizedScope.startsWith('module:')
            ? 'bài kiểm tra chương này'
            : 'bài kiểm tra trong khóa học này';
      throw new ConflictException({
        code: 'COURSE_TEST_HAS_ACTIVE_LEARNERS',
        message: buildActiveLearnersBlockMessage(activeCount, label),
        active_learner_count: activeCount,
        scope: normalizedScope,
      });
    }
    const existingLock = await getCourseTestEditLock(
      this.redisService,
      courseId,
      normalizedScope.startsWith('module:') ? normalizedScope.slice('module:'.length) : undefined,
      normalizedScope === 'final' ? 'final-test' : undefined,
    );
    if (existingLock && editorId && existingLock.editor_id !== editorId) {
      throw new ConflictException({
        code: 'COURSE_TEST_BEING_EDITED_BY_OTHER',
        message: buildOtherEditorBlockMessage(existingLock.editor_name || existingLock.editor_email),
        edit_lock: existingLock,
      });
    }
  }

  async getCourseTestLockStatus(courseId: string, scope?: string) {
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    const modules = await this.courseModuleModel
      .find({ course_id: primaryId, isDeleted: { $ne: true } })
      .select('_id')
      .lean()
      .exec();
    const moduleIds = modules.map((m) => String(m._id));
    const [activeSummary, editLocks] = await Promise.all([
      this.fetchActiveCourseSessions(primaryId),
      getCourseTestEditLocksSummary(this.redisService, primaryId, moduleIds),
    ]);

    const normalizedScope = scope ? normalizeCourseLockScope(scope) : 'all';
    const scopeActiveCount = this.resolveScopeActiveCount(activeSummary, normalizedScope);
    const scopeLock =
      editLocks.locks[normalizedScope] || editLocks.locks['all'] || null;

    return {
      course_id: primaryId,
      scope: normalizedScope,
      is_being_edited: Boolean(scopeLock),
      edit_lock: scopeLock,
      active_learner_count: scopeActiveCount,
      can_edit: scopeActiveCount === 0,
      can_start: !scopeLock,
      active_sessions: activeSummary,
      test_edit_locks: {
        all: editLocks.all,
        final: editLocks.final,
        modules: editLocks.modules,
      },
    };
  }

  async getBatchCourseTestLockStatus(courseIds: string[]) {
    const uniqueIds = Array.from(new Set(courseIds.filter(Boolean)));
    if (uniqueIds.length === 0) return { by_course: {} };
    try {
      const qs = encodeURIComponent(uniqueIds.join(','));
      const res = await this.discoveryClientService.callService<{
        by_course?: Record<string, { total_active: number; final_active: number; modules: Record<string, number> }>;
      }>('progress', `/progress/internal/courses/active-sessions?courseIds=${qs}`, {
        method: 'GET',
        timeout: 4000,
      });
      return { by_course: res?.by_course || {} };
    } catch {
      return { by_course: {} };
    }
  }

  async acquireCourseTestLock(courseId: string, scope: string, editor: AssessmentEditorInfo) {
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    const normalizedScope = normalizeCourseLockScope(scope);
    const activeSummary = await this.fetchActiveCourseSessions(primaryId);
    const activeCount = this.resolveScopeActiveCount(activeSummary, normalizedScope);
    if (activeCount > 0) {
      const label =
        normalizedScope === 'final'
          ? 'bài thi tốt nghiệp khóa học này'
          : normalizedScope.startsWith('module:')
            ? 'bài kiểm tra chương này'
            : 'bài kiểm tra trong khóa học này';
      throw new ConflictException({
        code: 'COURSE_TEST_HAS_ACTIVE_LEARNERS',
        message: buildActiveLearnersBlockMessage(activeCount, label),
        active_learner_count: activeCount,
        scope: normalizedScope,
      });
    }
    const lock = await acquireCourseTestEditLock(
      this.redisService,
      primaryId,
      normalizedScope,
      editor,
    );
    return {
      course_id: primaryId,
      scope: normalizedScope,
      locked: true,
      edit_lock: lock,
      active_learner_count: 0,
    };
  }

  async releaseCourseTestLock(courseId: string, scope: string, editorId?: string) {
    const { primaryId } = await this.resolveCourseIdentifiers(courseId);
    return releaseCourseTestEditLock(this.redisService, primaryId, scope, editorId);
  }

  private async attachLiveTestEditLocks<T extends Record<string, unknown>>(
    courseId: string,
    payload: T,
  ): Promise<T> {
    const rawMods = Array.isArray(payload.modules)
      ? (payload.modules as Array<Record<string, unknown>>)
      : Array.isArray(payload.curriculum)
        ? (payload.curriculum as Array<Record<string, unknown>>)
        : [];
    const moduleIds = rawMods
      .map((m) => String(m?._id || m?.id || ''))
      .filter(Boolean);
    const summary = await getCourseTestEditLocksSummary(this.redisService, courseId, moduleIds);
    const liveLocks = {
      all: summary.all,
      final: summary.final,
      modules: summary.modules,
    };
    const nextCourse =
      payload.course && typeof payload.course === 'object'
        ? { ...(payload.course as Record<string, unknown>), test_edit_locks: liveLocks }
        : payload.course;
    return {
      ...payload,
      test_edit_locks: liveLocks,
      ...(nextCourse ? { course: nextCourse } : {}),
    };
  }

  @ValidateObjectId()
  async getCourseCurriculum(courseId: string, sanitize = true) {
    const cacheKey = `course:curriculum:v2:${courseId}:${sanitize ? 'sanitized' : 'full'}`;

    const cachedData = await this.redisService.get<Record<string, unknown>>(cacheKey);
    if (cachedData) {
      return this.attachLiveTestEditLocks(courseId, cachedData);
    }

    const [course, modules, actualEnrollments, actualReviews] = await Promise.all([
      this.courseModel.findById(courseId),
      this.courseModuleModel.find({ course_id: courseId, isDeleted: { $ne: true } }).sort({ order_index: 1 }).exec(),
      this.enrollmentModel.countDocuments({ course_id: courseId, isDeleted: false }),
      this.reviewModel.find({ course_id: courseId, isDeleted: false }).select('rating').lean(),
    ]);

    if (!course) {
      throw new NotFoundException(`Không tìm thấy khóa học cho ID: ${courseId}`);
    }

    const moduleIds = modules.map((m) => m._id);

    const lessons = await this.courseLessonModel
      .find({ module_id: { $in: moduleIds }, isDeleted: { $ne: true } }, { content_html: 0 })
      .sort({ order_index: 1 })
      .exec();

    const sanitizeQuestion = (q: unknown) => {
      const qObj = (q && typeof (q as { toObject?: () => Record<string, unknown> }).toObject === 'function')
        ? (q as { toObject: () => Record<string, unknown> }).toObject()
        : { ...(q as Record<string, unknown>) };
      const { correct_answer, explanation, ...safeQ } = qObj;
      return safeQ;
    };

    const structuredModules = modules.map((mod) => {
      const modObj = mod.toObject ? mod.toObject() : mod;
      const challengeQuestions = Array.isArray(modObj.challenge_questions)
        ? (sanitize ? modObj.challenge_questions.map(sanitizeQuestion) : modObj.challenge_questions)
        : [];
      const postMiniQuestions = Array.isArray(modObj.post_mini_questions)
        ? (sanitize ? modObj.post_mini_questions.map(sanitizeQuestion) : modObj.post_mini_questions)
        : [];
      const moduleLessons = lessons
        .filter((les) => les.module_id.toString() === mod._id.toString())
        .map((les) => {
          const lesObj = (les.toObject ? les.toObject() : les) as unknown as Record<string, unknown>;
          const {
            theory_file_url: _removedTheoryUrl,
            theory_file_name: _removedTheoryName,
            ...cleanLesson
          } = lesObj;
          const isPreview = Boolean(les.is_free_preview);
          return {
            ...cleanLesson,
            video_url: sanitize ? (isPreview ? lesObj.video_url : null) : lesObj.video_url,
          };
        });
      return {
        ...modObj,
        challenge_questions: challengeQuestions,
        post_mini_questions: postMiniQuestions,
        lessons: moduleLessons,
      };
    });

    const courseObj = course.toObject();
    const effectiveStudentsCount = actualEnrollments;
    const reviewsCount = actualReviews.length;
    const avgRating = reviewsCount > 0
      ? Number((actualReviews.reduce((sum: number, r: { rating?: number }) => sum + (r.rating || 0), 0) / reviewsCount).toFixed(1))
      : 0;
    const totalDurationSeconds = lessons.reduce(
      (sum, lesson) => sum + (Number(lesson.duration_seconds) || 0),
      0,
    );

    const finalTestQuestions = Array.isArray(courseObj.final_test_questions)
      ? (sanitize ? courseObj.final_test_questions.map(sanitizeQuestion) : courseObj.final_test_questions)
      : [];
    const [isBestseller, instructorStats] = await Promise.all([
      this.isCourseBestseller(course._id.toString(), course.category),
      this.computeInstructorStats(
        courseObj.author_id,
        course._id.toString(),
        effectiveStudentsCount,
        avgRating,
        reviewsCount,
      ),
    ]);
    const coursePayload = {
      ...courseObj,
      students_count: effectiveStudentsCount,
      is_bestseller: isBestseller,
      rating: avgRating,
      rating_count: reviewsCount,
      total_duration_seconds: totalDurationSeconds,
      total_duration_minutes: Math.round(totalDurationSeconds / 60),
      instructor_stats: instructorStats,
      final_test_questions: finalTestQuestions,
    };
    const result = {
      ...coursePayload,
      course: coursePayload,
      total_modules: modules.length,
      total_lessons: lessons.length,
      curriculum: structuredModules,
      modules: structuredModules,
    };

    await this.redisService.set(cacheKey, result, 3600);

    return this.attachLiveTestEditLocks(courseId, result);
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
    } catch {}
    return {
      primaryId,
      allIds: Array.from(new Set(allIds.filter(Boolean))),
    };
  }

  async invalidateCourseCache(courseId: string): Promise<void> {
    try {
      const { allIds } = await this.resolveCourseIdentifiers(courseId);
      const keysToDelete: string[] = [];
      for (const id of allIds) {
        keysToDelete.push(
          `course:curriculum:v2:${id}:sanitized`,
          `course:curriculum:v2:${id}:full`,
          `course:curriculum:${id}`,
          `course:curriculum:${id}:sanitized`,
          `course:curriculum:${id}:full`,
          `course:detail:${id}`,
          `course:${id}`,
        );
      }
      await this.redisService.del(...keysToDelete).catch(() => null);
      await this.redisService.delByPattern('course:cache:list:*').catch(() => null);
      for (const id of allIds) {
        await this.redisService.delByPattern(`*course*${id}*`).catch(() => null);
      }
    } catch (err: unknown) {
      const msg = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`[Course Cache Invalidation Error] Lỗi xóa cache khóa học [${courseId}]: ${msg}`);
    }
  }

  async verifyUserEnrollment(userId: string, courseId: string, role?: string, actionName: string = 'sử dụng tính năng này'): Promise<boolean> {
    return this.enrollmentService.verifyUserEnrollment(userId, courseId, role, actionName);
  }

  async enrollCourse(userId: string, courseId: string) {
    return this.enrollmentService.enrollCourse(userId, courseId);
  }

  async unenrollCourse(userId: string, courseId: string) {
    return this.enrollmentService.unenrollCourse(userId, courseId);
  }

  async getMyEnrolledCourses(userId: string) {
    return this.enrollmentService.getMyEnrolledCourses(userId);
  }

  async getEnrollmentStatus(userId: string, courseId: string, role?: string) {
    return this.enrollmentService.getEnrollmentStatus(userId, courseId, role);
  }

  async createCourseReview(
    courseId: string,
    userId: string,
    payload: { rating: number; content?: string; user_name?: string; user_avatar?: string },
    role?: string,
  ) {
    return this.courseReviewService.createCourseReview(courseId, userId, payload, role);
  }

  async getCourseReviews(courseId: string) {
    return this.courseReviewService.getCourseReviews(courseId);
  }

  async createCourseNote(
    courseId: string,
    userId: string,
    payload: { lesson_id: string; lesson_title?: string; timestamp: number; formatted_time?: string; content: string },
    role?: string,
  ) {
    return this.courseNoteService.createCourseNote(courseId, userId, payload, role);
  }

  async getCourseNotes(courseId: string, userId: string, lessonId?: string, _role?: string) {
    return this.courseNoteService.getCourseNotes(courseId, userId, lessonId);
  }

  async getMyCourseNotes(userId: string) {
    return this.courseNoteService.getMyCourseNotes(userId);
  }

  async deleteCourseNote(noteId: string, userId: string) {
    return this.courseNoteService.deleteCourseNote(noteId, userId);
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
    return this.courseQnAService.createCourseQnA(courseId, userId, payload, role);
  }

  async getCourseQnA(courseId: string, lessonId?: string) {
    return this.courseQnAService.getCourseQnA(courseId, lessonId);
  }

  async getAdminCourseQnA(
    userId: string,
    role?: string,
    query?: { course_id?: string; status?: string; search?: string; page?: number; limit?: number },
  ) {
    return this.courseQnAService.getAdminCourseQnA(userId, role, query);
  }

  async addQnAAnswer(
    qnaId: string,
    userId: string,
    payload: { author: string; author_role?: string; author_avatar?: string; body: string },
    role?: string,
  ) {
    return this.courseQnAService.addQnAAnswer(qnaId, userId, payload, role);
  }

  async deleteQnA(qnaId: string, userId: string, role?: string) {
    return this.courseQnAService.deleteQnA(qnaId, userId, role);
  }

  async toggleQnAUpvote(qnaId: string, userId: string, role?: string) {
    return this.courseQnAService.toggleQnAUpvote(qnaId, userId, role);
  }

  async resetUserData(userId: string) {
    await this.enrollmentService.resetUserEnrollments(userId);
    await Promise.all([
      this.cartModel.deleteMany({ user_id: userId }).exec(),
      this.wishlistModel.deleteMany({ user_id: userId }).exec(),
      this.noteModel.deleteMany({ user_id: userId }).exec(),
      this.reviewModel.deleteMany({ user_id: userId }).exec(),
    ]);
    return { success: true, message: 'Đã đặt lại dữ liệu khóa học thành công' };
  }
}

