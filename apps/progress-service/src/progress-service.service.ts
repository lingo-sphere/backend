import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { OutboxService, RabbitMQService } from '@libs/common/src';
import { UserCourseProgress, UserCourseProgressModel, ProgressStatus, BaselineSource } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressModel, ModuleProgressStatus } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { UserLessonRecord, UserLessonRecordModel } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { CompleteLessonDto, EnrollCourseDto, EstablishBaselineDto, SubmitChallengeDto, SubmitFinalTestDto, SubmitPostMiniDto } from '@apps/progress-service/src/dto/progress.dto';
import { ExplainTestMistakesDto, WrongQuestionItemDto } from '@apps/progress-service/src/dto/explain-mistakes.dto';

@Injectable()
export class ProgressServiceService {
  private readonly logger = new Logger(ProgressServiceService.name);

  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name) private readonly moduleProgressModel: UserModuleProgressModel,
    @InjectModel(UserLessonRecord.name) private readonly lessonRecordModel: UserLessonRecordModel,
    private readonly rabbitMQService: RabbitMQService,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly outboxService: OutboxService,
  ) {}

  async enrollCourse(userId: string, dto: EnrollCourseDto) {
    const { course_id, total_lessons_count, total_modules_count } = dto;
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id });
    if (progress) {
      return progress;
    }

    progress = await this.courseProgressModel.create({
      user_id: userId,
      course_id,
      total_lessons_count,
      total_modules_count: total_modules_count ? total_modules_count : 1,
      completed_lessons_count: 0,
      completed_modules_count: 0,
      progress_percentage: 0,
      status: ProgressStatus.IN_PROGRESS,
      baseline_source: BaselineSource.NONE,
      baseline_score: 0,
      is_baseline_established: false,
      growth_chart_data: [],
    });

    const totalModules = total_modules_count ? total_modules_count : 1;
    for (let i = 1; i <= totalModules; i++) {
      const existingModule = await this.moduleProgressModel.findOne({ user_id: userId, course_id, order_index: i });
      if (!existingModule) {
        await this.moduleProgressModel.create({
          user_id: userId,
          course_id,
          module_id: `mod_${course_id}_${i}`,
          order_index: i,
          status: i === 1 ? ModuleProgressStatus.IN_PROGRESS : ModuleProgressStatus.LOCKED,
        });
      }
    }

    return progress;
  }

  async establishBaseline(userId: string, courseId: string, dto: EstablishBaselineDto) {
    const { baseline_source, baseline_score, baseline_skills } = dto;
    const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!progress) {
      throw new NotFoundException('Học viên chưa ghi danh khóa học này');
    }

    progress.baseline_source = baseline_source;
    progress.baseline_score = baseline_score;
    progress.baseline_skills = baseline_skills ? baseline_skills : {};
    progress.is_baseline_established = true;

    const existingChart = progress.growth_chart_data;
    const filteredChart = existingChart.filter(p => p.stage !== 'Baseline');
    progress.growth_chart_data = [
      { stage: 'Baseline', score: baseline_score, timestamp: new Date() },
      ...filteredChart,
    ];

    await progress.save();
    this.logger.log(`🎯 Đã thiết lập Baseline cho User [${userId}], Course [${courseId}]: ${baseline_score} điểm (${baseline_source})`);

    return {
      message: 'Thiết lập mốc năng lực ban đầu thành công',
      baseline: {
        source: progress.baseline_source,
        score: progress.baseline_score,
        skills: progress.baseline_skills,
        is_established: progress.is_baseline_established,
      },
    };
  }

  async submitModuleChallenge(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto) {
    const { score, passing_score, challenge_attempt_id } = dto;
    let moduleProgress = await this.moduleProgressModel.findOne({ user_id: userId, module_id: moduleId });
    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: courseId,
        module_id: moduleId,
        order_index: 1,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    }

    const minPassingScore = passing_score !== undefined ? passing_score : 80;
    const isPassed = score >= minPassingScore;

    moduleProgress.challenge_attempt_id = challenge_attempt_id;
    moduleProgress.challenge_score = score;
    moduleProgress.is_passed_by_challenge = isPassed;

    if (isPassed) {
      moduleProgress.status = ModuleProgressStatus.SKIPPED_BY_CHALLENGE;
      moduleProgress.completed_at = new Date();
      await moduleProgress.save();

      const nextModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: moduleProgress.order_index + 1,
      });
      if (nextModule && nextModule.status === ModuleProgressStatus.LOCKED) {
        nextModule.status = ModuleProgressStatus.IN_PROGRESS;
        await nextModule.save();
      }

      const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
      if (courseProgress) {
        courseProgress.completed_modules_count += 1;
        courseProgress.last_accessed_at = new Date();
        await courseProgress.save();
      }

      await this.outboxService.createEvent('user_queue', 'CHALLENGE_TEST_PASSED', {
        event: 'CHALLENGE_TEST_PASSED',
        user_id: userId,
        course_id: courseId,
        module_id: moduleId,
        xp_earned: 50,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`⚡ Học viên [${userId}] đã pass Challenge Test Chương [${moduleId}] với ${score} điểm -> Nhảy cóc chương thành công!`);

      return {
        is_passed: true,
        score,
        passing_score: minPassingScore,
        status: moduleProgress.status,
        message: 'Chúc mừng! Bạn đã vượt qua bài Challenge Test và mở khóa chương tiếp theo!',
      };
    } else {
      moduleProgress.status = ModuleProgressStatus.IN_PROGRESS;
      await moduleProgress.save();

      return {
        is_passed: false,
        score,
        passing_score: minPassingScore,
        status: moduleProgress.status,
        message: 'Bạn chưa đạt điểm chuẩn Challenge Test. Hãy tiếp tục học theo lộ trình bài giảng của chương nhé!',
      };
    }
  }

  async submitModulePostMini(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto) {
    const { score, post_mini_attempt_id } = dto;
    let moduleProgress = await this.moduleProgressModel.findOne({ user_id: userId, module_id: moduleId });
    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: courseId,
        module_id: moduleId,
        order_index: 1,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    }

    moduleProgress.post_mini_attempt_id = post_mini_attempt_id;
    moduleProgress.post_mini_score = score;
    moduleProgress.status = ModuleProgressStatus.COMPLETED;
    moduleProgress.completed_at = new Date();

    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });

    let previousStage = 'Chưa có mốc tham chiếu';
    let previousScore = 0;
    let comparisonNote = 'Hoàn thành bài kiểm tra chương đầu tiên';

    if (moduleProgress.order_index === 1) {
      if (courseProgress && courseProgress.is_baseline_established && courseProgress.baseline_score > 0) {
        previousStage = 'Baseline';
        previousScore = courseProgress.baseline_score;
        const diff = score - previousScore;
        const percent = previousScore > 0 ? Math.round((diff / previousScore) * 100) : 0;
        comparisonNote = diff >= 0 ? `Tiến bộ +${diff} điểm (${percent}%) so với Baseline ban đầu` : `Giảm ${Math.abs(diff)} điểm so với Baseline`;
      } else {
        if (courseProgress) {
          courseProgress.baseline_source = BaselineSource.POST_MINI_CH1;
          courseProgress.baseline_score = score;
          courseProgress.is_baseline_established = true;
        }
        comparisonNote = 'Chưa có dữ liệu tham chiếu trước đó. Kết quả này được lưu làm mốc Baseline ban đầu.';
      }
    } else {
      const prevModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: moduleProgress.order_index - 1,
      });

      if (prevModule && (prevModule.post_mini_score > 0 || prevModule.challenge_score > 0)) {
        previousStage = `Chương ${moduleProgress.order_index - 1}`;
        previousScore = prevModule.post_mini_score > 0 ? prevModule.post_mini_score : prevModule.challenge_score;
        const diff = score - previousScore;
        const percent = previousScore > 0 ? Math.round((diff / previousScore) * 100) : 0;
        comparisonNote = diff >= 0 ? `Tiến bộ +${diff} điểm (+${percent}%) so với ${previousStage}` : `Giảm ${Math.abs(diff)} điểm so với ${previousStage}`;
      }
    }

    const scoreDiff = previousScore > 0 ? score - previousScore : 0;
    const percentageImprovement = previousScore > 0 ? Math.round((scoreDiff / previousScore) * 100) : 0;

    moduleProgress.progression_comparison = {
      previous_stage: previousStage,
      previous_score: previousScore,
      current_score: score,
      score_diff: scoreDiff,
      percentage_improvement: percentageImprovement,
      comparison_note: comparisonNote,
    };

    await moduleProgress.save();

    const nextModule = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: courseId,
      order_index: moduleProgress.order_index + 1,
    });
    if (nextModule && nextModule.status === ModuleProgressStatus.LOCKED) {
      nextModule.status = ModuleProgressStatus.IN_PROGRESS;
      await nextModule.save();
    }

    if (courseProgress) {
      courseProgress.completed_modules_count += 1;
      const chartPoint = {
        stage: `Chương ${moduleProgress.order_index}`,
        score,
        timestamp: new Date(),
      };
      courseProgress.growth_chart_data = [
        ...(courseProgress.growth_chart_data || []).filter(p => p.stage !== chartPoint.stage),
        chartPoint,
      ];
      courseProgress.last_accessed_at = new Date();
      await courseProgress.save();
    }

    await this.outboxService.createEvent('user_queue', 'POST_MINI_TEST_COMPLETED', {
      event: 'POST_MINI_TEST_COMPLETED',
      user_id: userId,
      course_id: courseId,
      module_id: moduleId,
      score,
      xp_earned: 35,
      timestamp: new Date().toISOString(),
    });

    return {
      message: 'Hoàn thành bài kiểm tra cuối chương thành công',
      module_id: moduleId,
      score,
      progression_comparison: moduleProgress.progression_comparison,
      next_module_unlocked: nextModule ? nextModule.module_id : null,
    };
  }

  async submitCourseFinalTest(userId: string, courseId: string, dto: SubmitFinalTestDto) {
    const { score, final_test_attempt_id } = dto;
    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!courseProgress) {
      throw new NotFoundException('Học viên chưa ghi danh khóa học này');
    }

    courseProgress.final_test_attempt_id = final_test_attempt_id;
    courseProgress.final_test_score = score;
    courseProgress.status = ProgressStatus.COMPLETED;
    courseProgress.completed_at = new Date();
    courseProgress.progress_percentage = 100;

    if (courseProgress.is_baseline_established && courseProgress.baseline_score > 0) {
      courseProgress.total_score_growth = score - courseProgress.baseline_score;
      courseProgress.total_growth_percentage = Math.round(
        (courseProgress.total_score_growth / courseProgress.baseline_score) * 100,
      );
    } else {
      courseProgress.total_score_growth = 0;
      courseProgress.total_growth_percentage = 0;
    }

    const finalChartPoint = {
      stage: 'Final Test',
      score,
      timestamp: new Date(),
    };
    courseProgress.growth_chart_data = [
      ...(courseProgress.growth_chart_data || []).filter(p => p.stage !== 'Final Test'),
      finalChartPoint,
    ];

    await courseProgress.save();

    await this.outboxService.createEvent('user_queue', 'COURSE_COMPLETED', {
      event: 'COURSE_COMPLETED',
      user_id: userId,
      course_id: courseId,
      final_score: score,
      xp_earned: 100,
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`🎓 Học viên [${userId}] đã TỐT NGHIỆP khóa học [${courseId}] với Final Score: ${score} (Tăng trưởng: +${courseProgress.total_score_growth} điểm)`);

    return {
      message: 'Chúc mừng bạn đã hoàn thành toàn bộ khóa học!',
      course_id: courseId,
      final_test_score: score,
      baseline_score: courseProgress.baseline_score,
      total_score_growth: courseProgress.total_score_growth,
      total_growth_percentage: courseProgress.total_growth_percentage,
      growth_chart_data: courseProgress.growth_chart_data,
      status: courseProgress.status,
    };
  }

  async getCourseProgressDetail(userId: string, courseId: string) {
    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    const moduleProgresses = await this.moduleProgressModel
      .find({ user_id: userId, course_id: courseId })
      .sort({ order_index: 1 })
      .exec();

    return {
      course_progress: courseProgress,
      modules_progress: moduleProgresses,
    };
  }

  async getGrowthChart(userId: string, courseId: string) {
    const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!progress) {
      throw new NotFoundException('Không tìm thấy tiến độ của khóa học này');
    }

    return {
      course_id: courseId,
      baseline_source: progress.baseline_source,
      baseline_score: progress.baseline_score,
      is_baseline_established: progress.is_baseline_established,
      total_score_growth: progress.total_score_growth,
      total_growth_percentage: progress.total_growth_percentage,
      growth_chart_data: progress.growth_chart_data,
    };
  }

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    const { course_id, module_id, lesson_id, score, time_spent_seconds } = dto;
    let record = await this.lessonRecordModel.findOne({ user_id: userId, lesson_id });
    const isFirstTime = !record ? true : !record.is_completed;

    if (!record) {
      record = await this.lessonRecordModel.create({
        user_id: userId,
        course_id,
        module_id,
        lesson_id,
        is_completed: true,
        score: score !== undefined ? score : 100,
        time_spent_seconds: time_spent_seconds,
        completed_at: new Date(),
      });
    } else {
      record.is_completed = true;
      record.score = score !== undefined ? score : record.score;
      record.completed_at = new Date();
      await record.save();
    }

    if (isFirstTime) {
      const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id });
      if (progress) {
        progress.completed_lessons_count += 1;
        progress.progress_percentage = Math.round(
          (progress.completed_lessons_count / progress.total_lessons_count) * 100,
        );
        progress.last_accessed_at = new Date();
        await progress.save();
      }

      await this.outboxService.createEvent('user_queue', 'LESSON_COMPLETED', {
        event: 'LESSON_COMPLETED',
        user_id: userId,
        course_id,
        lesson_id,
        xp_earned: 20,
        duration_seconds: time_spent_seconds,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`📢 Đã gửi sự kiện hoàn thành bài học: User [${userId}], Lesson [${lesson_id}], +20 XP`);
    }

    return record;
  }

  async getUserProgress(userId: string) {
    return this.courseProgressModel.find({ user_id: userId }).exec();
  }

  async getCourseStudentsProgress(courseId: string) {
    const enrollments = await this.courseProgressModel.find({ course_id: courseId }).exec();

    const totalStudents = enrollments.length;
    const completedStudents = enrollments.filter(e => e.status === ProgressStatus.COMPLETED).length;
    const avgProgress = totalStudents > 0
      ? Math.round(enrollments.reduce((acc, curr) => acc + (curr.progress_percentage || 0), 0) / totalStudents)
      : 0;

    return {
      course_id: courseId,
      total_students: totalStudents,
      completed_students: completedStudents,
      average_progress_percentage: avgProgress,
      students: enrollments.map(e => ({
        user_id: e.user_id,
        status: e.status,
        progress_percentage: e.progress_percentage,
        completed_lessons: e.completed_lessons_count,
        total_lessons: e.total_lessons_count,
        baseline_score: e.baseline_score,
        baseline_source: e.baseline_source,
        final_test_score: e.final_test_score,
        total_score_growth: e.total_score_growth,
        growth_chart_data: e.growth_chart_data,
        last_accessed_at: e.last_accessed_at,
        created_at: e.created_at,
      })),
    };
  }

  async explainTestMistakes(userId: string, courseId: string, dto: ExplainTestMistakesDto) {
    const { test_title, test_type, wrong_questions } = dto;
    try {
      const aiHost = this.configService.getOrThrow<string>('ai.host');
      const aiPort = this.configService.getOrThrow<number>('ai.port');
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/explain-test-errors/${userId}`;

      const res = await firstValueFrom(
        this.httpService.post(aiUrl, {
          test_title: test_title ? test_title : `Bài kiểm tra khóa học ${courseId}`,
          test_type: test_type ? test_type : 'POST_MINI_TEST',
          wrong_questions: wrong_questions,
        }),
      );

      return res.data;
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`Không thể kết nối AI Service để giải thích câu sai: ${errorMessage}`);
      return {
        summary: 'Đã tổng hợp các câu hỏi cần cải thiện.',
        overall_advice: 'Hãy chú ý kiểm tra lại các từ vựng và chủ điểm ngữ pháp trong bài học liên quan.',
        explanations: (wrong_questions ? wrong_questions : []).map((q: WrongQuestionItemDto, idx: number) => ({
          question_number: q.question_number !== undefined ? q.question_number : idx + 1,
          question_text: q.question_text,
          user_selected: q.user_selected_answer,
          correct_answer: q.correct_answer,
          why_wrong: `Bạn đã chọn đáp án ${q.user_selected_answer}, chưa chính xác với ngữ cảnh câu hỏi.`,
          why_correct: `Đáp án đúng là ${q.correct_answer}. Hãy chú ý các từ khóa chính trong câu.`,
          recommended_topic: q.category ? q.category : 'Ngữ pháp cơ bản',
        })),
      };
    }
  }
}
