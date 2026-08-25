import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { RabbitMQService } from '@libs/common/src';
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
  ) {}

  // =========================================================================
  // 1. GHI DANH KHÓA HỌC & KHỞI TẠO TIẾN ĐỘ
  // =========================================================================

  async enrollCourse(userId: string, dto: EnrollCourseDto) {
    let progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: dto.course_id });
    if (progress) {
      return progress;
    }

    progress = await this.courseProgressModel.create({
      user_id: userId,
      course_id: dto.course_id,
      total_lessons_count: dto.total_lessons_count,
      total_modules_count: dto.total_modules_count || 1,
      completed_lessons_count: 0,
      completed_modules_count: 0,
      progress_percentage: 0,
      status: ProgressStatus.IN_PROGRESS,
      baseline_source: BaselineSource.NONE,
      baseline_score: 0,
      is_baseline_established: false,
      growth_chart_data: [],
    });

    // Khởi tạo tiến độ cho các Module (Chương 1 mở trước, các chương sau bị khóa)
    const totalModules = dto.total_modules_count || 1;
    for (let i = 1; i <= totalModules; i++) {
      const existingModule = await this.moduleProgressModel.findOne({ user_id: userId, course_id: dto.course_id, order_index: i });
      if (!existingModule) {
        await this.moduleProgressModel.create({
          user_id: userId,
          course_id: dto.course_id,
          module_id: `mod_${dto.course_id}_${i}`,
          order_index: i,
          status: i === 1 ? ModuleProgressStatus.IN_PROGRESS : ModuleProgressStatus.LOCKED,
        });
      }
    }

    return progress;
  }

  // =========================================================================
  // 2. THIẾT LẬP MỐC NĂNG LỰC BAN ĐẦU (BASELINE ASSESSMENT)
  // =========================================================================

  async establishBaseline(userId: string, courseId: string, dto: EstablishBaselineDto) {
    const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!progress) {
      throw new NotFoundException('Học viên chưa ghi danh khóa học này');
    }

    progress.baseline_source = dto.baseline_source;
    progress.baseline_score = dto.baseline_score;
    progress.baseline_skills = dto.baseline_skills || {};
    progress.is_baseline_established = true;

    // Cập nhật điểm đầu tiên vào biểu đồ tăng trưởng
    const existingChart = progress.growth_chart_data || [];
    const filteredChart = existingChart.filter(p => p.stage !== 'Baseline');
    progress.growth_chart_data = [
      { stage: 'Baseline', score: dto.baseline_score, timestamp: new Date() },
      ...filteredChart,
    ];

    await progress.save();
    this.logger.log(`🎯 Đã thiết lập Baseline cho User [${userId}], Course [${courseId}]: ${dto.baseline_score} điểm (${dto.baseline_source})`);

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

  // =========================================================================
  // 3. THỰC HIỆN CHALLENGE TEST ĐẦU CHƯƠNG (NHẢY CÓC CHƯƠNG)
  // =========================================================================

  async submitModuleChallenge(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto) {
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

    const passingScore = dto.passing_score !== undefined ? dto.passing_score : 80;
    const isPassed = dto.score >= passingScore;

    moduleProgress.challenge_attempt_id = dto.challenge_attempt_id;
    moduleProgress.challenge_score = dto.score;
    moduleProgress.is_passed_by_challenge = isPassed;

    if (isPassed) {
      moduleProgress.status = ModuleProgressStatus.SKIPPED_BY_CHALLENGE;
      moduleProgress.completed_at = new Date();
      await moduleProgress.save();

      // Mở khóa chương kế tiếp
      const nextModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: moduleProgress.order_index + 1,
      });
      if (nextModule && nextModule.status === ModuleProgressStatus.LOCKED) {
        nextModule.status = ModuleProgressStatus.IN_PROGRESS;
        await nextModule.save();
      }

      // Cập nhật tiến độ khóa học
      const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
      if (courseProgress) {
        courseProgress.completed_modules_count += 1;
        courseProgress.last_accessed_at = new Date();
        await courseProgress.save();
      }

      // Phát sự kiện thưởng XP vì vượt qua Challenge Test
      await this.rabbitMQService.publish('user_queue', {
        event: 'CHALLENGE_TEST_PASSED',
        user_id: userId,
        course_id: courseId,
        module_id: moduleId,
        xp_earned: 50,
      });

      this.logger.log(`⚡ Học viên [${userId}] đã pass Challenge Test Chương [${moduleId}] với ${dto.score} điểm -> Nhảy cóc chương thành công!`);

      return {
        is_passed: true,
        score: dto.score,
        passing_score: passingScore,
        status: moduleProgress.status,
        message: 'Chúc mừng! Bạn đã vượt qua bài Challenge Test và mở khóa chương tiếp theo!',
      };
    } else {
      moduleProgress.status = ModuleProgressStatus.IN_PROGRESS;
      await moduleProgress.save();

      return {
        is_passed: false,
        score: dto.score,
        passing_score: passingScore,
        status: moduleProgress.status,
        message: 'Bạn chưa đạt điểm chuẩn Challenge Test. Hãy tiếp tục học theo lộ trình bài giảng của chương nhé!',
      };
    }
  }

  // =========================================================================
  // 4. THỰC HIỆN POST-MINI TEST CUỐI CHƯƠNG & SO SÁNH CUỐN CHIẾU
  // =========================================================================

  async submitModulePostMini(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto) {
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

    moduleProgress.post_mini_attempt_id = dto.post_mini_attempt_id;
    moduleProgress.post_mini_score = dto.score;
    moduleProgress.status = ModuleProgressStatus.COMPLETED;
    moduleProgress.completed_at = new Date();

    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });

    // TÍNH TOÁN SO SÁNH TIẾN BỘ CUỐN CHIẾU (CHAINING COMPARISON)
    let previousStage = 'Chưa có mốc tham chiếu';
    let previousScore = 0;
    let comparisonNote = 'Hoàn thành bài kiểm tra chương đầu tiên';

    if (moduleProgress.order_index === 1) {
      if (courseProgress && courseProgress.is_baseline_established && courseProgress.baseline_score > 0) {
        previousStage = 'Baseline';
        previousScore = courseProgress.baseline_score;
        const diff = dto.score - previousScore;
        const percent = Math.round((diff / (previousScore || 1)) * 100);
        comparisonNote = diff >= 0 ? `Tiến bộ +${diff} điểm (${percent}%) so với Baseline ban đầu` : `Giảm ${Math.abs(diff)} điểm so với Baseline`;
      } else {
        // Nếu chưa có Baseline trước đó -> Lấy Post-mini Test Ch.1 làm Baseline mới!
        if (courseProgress) {
          courseProgress.baseline_source = BaselineSource.POST_MINI_CH1;
          courseProgress.baseline_score = dto.score;
          courseProgress.is_baseline_established = true;
        }
        comparisonNote = 'Chưa có dữ liệu tham chiếu trước đó. Kết quả này được lưu làm mốc Baseline ban đầu.';
      }
    } else {
      // Từ Chương 2 trở đi -> Lấy kết quả Post-mini Test của Chương (N - 1)
      const prevModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: moduleProgress.order_index - 1,
      });

      if (prevModule && (prevModule.post_mini_score > 0 || prevModule.challenge_score > 0)) {
        previousStage = `Chương ${moduleProgress.order_index - 1}`;
        previousScore = prevModule.post_mini_score || prevModule.challenge_score;
        const diff = dto.score - previousScore;
        const percent = Math.round((diff / (previousScore || 1)) * 100);
        comparisonNote = diff >= 0 ? `Tiến bộ +${diff} điểm (+${percent}%) so với ${previousStage}` : `Giảm ${Math.abs(diff)} điểm so với ${previousStage}`;
      }
    }

    const scoreDiff = previousScore > 0 ? dto.score - previousScore : 0;
    const percentageImprovement = previousScore > 0 ? Math.round((scoreDiff / previousScore) * 100) : 0;

    moduleProgress.progression_comparison = {
      previous_stage: previousStage,
      previous_score: previousScore,
      current_score: dto.score,
      score_diff: scoreDiff,
      percentage_improvement: percentageImprovement,
      comparison_note: comparisonNote,
    };

    await moduleProgress.save();

    // Mở khóa chương tiếp theo
    const nextModule = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: courseId,
      order_index: moduleProgress.order_index + 1,
    });
    if (nextModule && nextModule.status === ModuleProgressStatus.LOCKED) {
      nextModule.status = ModuleProgressStatus.IN_PROGRESS;
      await nextModule.save();
    }

    // Cập nhật biểu đồ tăng trưởng trong Course Progress
    if (courseProgress) {
      courseProgress.completed_modules_count += 1;
      const chartPoint = {
        stage: `Chương ${moduleProgress.order_index}`,
        score: dto.score,
        timestamp: new Date(),
      };
      courseProgress.growth_chart_data = [
        ...(courseProgress.growth_chart_data || []).filter(p => p.stage !== chartPoint.stage),
        chartPoint,
      ];
      courseProgress.last_accessed_at = new Date();
      await courseProgress.save();
    }

    // Phát sự kiện RabbitMQ thưởng XP
    await this.rabbitMQService.publish('user_queue', {
      event: 'POST_MINI_TEST_COMPLETED',
      user_id: userId,
      course_id: courseId,
      module_id: moduleId,
      score: dto.score,
      xp_earned: 35,
    });

    return {
      message: 'Hoàn thành bài kiểm tra cuối chương thành công',
      module_id: moduleId,
      score: dto.score,
      progression_comparison: moduleProgress.progression_comparison,
      next_module_unlocked: nextModule ? nextModule.module_id : null,
    };
  }

  // =========================================================================
  // 5. THỰC HIỆN FINAL TEST TOÀN KHÓA & BÁO CÁO TIẾN BỘ TỔNG THỂ
  // =========================================================================

  async submitCourseFinalTest(userId: string, courseId: string, dto: SubmitFinalTestDto) {
    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!courseProgress) {
      throw new NotFoundException('Học viên chưa ghi danh khóa học này');
    }

    courseProgress.final_test_attempt_id = dto.final_test_attempt_id;
    courseProgress.final_test_score = dto.score;
    courseProgress.status = ProgressStatus.COMPLETED;
    courseProgress.completed_at = new Date();
    courseProgress.progress_percentage = 100;

    // So sánh tổng thể với Baseline ban đầu
    if (courseProgress.is_baseline_established && courseProgress.baseline_score > 0) {
      courseProgress.total_score_growth = dto.score - courseProgress.baseline_score;
      courseProgress.total_growth_percentage = Math.round(
        (courseProgress.total_score_growth / courseProgress.baseline_score) * 100,
      );
    } else {
      courseProgress.total_score_growth = 0;
      courseProgress.total_growth_percentage = 0;
    }

    // Thêm điểm Final Test vào biểu đồ tăng trưởng
    const finalChartPoint = {
      stage: 'Final Test',
      score: dto.score,
      timestamp: new Date(),
    };
    courseProgress.growth_chart_data = [
      ...(courseProgress.growth_chart_data || []).filter(p => p.stage !== 'Final Test'),
      finalChartPoint,
    ];

    await courseProgress.save();

    // Phát sự kiện RabbitMQ hoàn thành khóa học (+100 XP)
    await this.rabbitMQService.publish('user_queue', {
      event: 'COURSE_COMPLETED',
      user_id: userId,
      course_id: courseId,
      final_score: dto.score,
      xp_earned: 100,
    });

    this.logger.log(`🎓 Học viên [${userId}] đã TỐT NGHIỆP khóa học [${courseId}] với Final Score: ${dto.score} (Tăng trưởng: +${courseProgress.total_score_growth} điểm)`);

    return {
      message: 'Chúc mừng bạn đã hoàn thành toàn bộ khóa học!',
      course_id: courseId,
      final_test_score: dto.score,
      baseline_score: courseProgress.baseline_score,
      total_score_growth: courseProgress.total_score_growth,
      total_growth_percentage: courseProgress.total_growth_percentage,
      growth_chart_data: courseProgress.growth_chart_data,
      status: courseProgress.status,
    };
  }

  // =========================================================================
  // 6. LẤY TIẾN ĐỘ CHI TIẾT & BIỂU ĐỒ TĂNG TRƯỞNG
  // =========================================================================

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
      growth_chart_data: progress.growth_chart_data || [],
    };
  }

  // =========================================================================
  // 7. HOÀN THÀNH BÀI HỌC THƯỜNG (LESSON)
  // =========================================================================

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    let record = await this.lessonRecordModel.findOne({ user_id: userId, lesson_id: dto.lesson_id });
    const isFirstTime = !record || !record.is_completed;

    if (!record) {
      record = await this.lessonRecordModel.create({
        user_id: userId,
        course_id: dto.course_id,
        module_id: dto.module_id,
        lesson_id: dto.lesson_id,
        is_completed: true,
        score: dto.score || 100,
        time_spent_seconds: dto.time_spent_seconds || 0,
        completed_at: new Date(),
      });
    } else {
      record.is_completed = true;
      record.score = dto.score || record.score;
      record.completed_at = new Date();
      await record.save();
    }

    if (isFirstTime) {
      const progress = await this.courseProgressModel.findOne({ user_id: userId, course_id: dto.course_id });
      if (progress) {
        progress.completed_lessons_count += 1;
        progress.progress_percentage = Math.round(
          (progress.completed_lessons_count / progress.total_lessons_count) * 100,
        );
        progress.last_accessed_at = new Date();
        await progress.save();
      }

      await this.rabbitMQService.publish('user_queue', {
        event: 'LESSON_COMPLETED',
        user_id: userId,
        course_id: dto.course_id,
        lesson_id: dto.lesson_id,
        xp_earned: 20,
        duration_seconds: dto.time_spent_seconds || 0,
      });

      this.logger.log(`📢 Đã gửi sự kiện hoàn thành bài học: User [${userId}], Lesson [${dto.lesson_id}], +20 XP`);
    }

    return record;
  }

  async getUserProgress(userId: string) {
    return this.courseProgressModel.find({ user_id: userId }).exec();
  }

  // =========================================================================
  // 8. TEACHER PORTAL: THEO DÕI TIẾN ĐỘ TOÀN BỘ HỌC VIÊN TRONG KHÓA
  // =========================================================================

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

  // =========================================================================
  // 9. AI GIẢI THÍCH CHI TIẾT CÂU SAI SAU BÀI TEST (BR-10, MỤC 655)
  // =========================================================================

  async explainTestMistakes(userId: string, courseId: string, dto: ExplainTestMistakesDto) {
    try {
      const aiHost = this.configService.get('AI_SERVICE_HOST', 'localhost');
      const aiPort = this.configService.get('AI_SERVICE_PORT', 3007);
      const aiUrl = `http://${aiHost}:${aiPort}/ai/evaluations/explain-test-errors/${userId}`;

      const res = await firstValueFrom(
        this.httpService.post(aiUrl, {
          test_title: dto.test_title || `Bài kiểm tra khóa học ${courseId}`,
          test_type: dto.test_type || 'POST_MINI_TEST',
          wrong_questions: dto.wrong_questions || [],
        }),
      );

      return res.data;
    } catch (err: unknown) {
      const errorMessage = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.warn(`Không thể kết nối AI Service để giải thích câu sai: ${errorMessage}`);
      return {
        summary: 'Đã tổng hợp các câu hỏi cần cải thiện.',
        overall_advice: 'Hãy chú ý kiểm tra lại các từ vựng và chủ điểm ngữ pháp trong bài học liên quan.',
        explanations: (dto.wrong_questions || []).map((q: WrongQuestionItemDto, idx: number) => ({
          question_number: q.question_number || idx + 1,
          question_text: q.question_text,
          user_selected: q.user_selected_answer,
          correct_answer: q.correct_answer,
          why_wrong: `Bạn đã chọn đáp án ${q.user_selected_answer}, chưa chính xác với ngữ cảnh câu hỏi.`,
          why_correct: `Đáp án đúng là ${q.correct_answer}. Hãy chú ý các từ khóa chính trong câu.`,
          recommended_topic: q.category || 'Ngữ pháp cơ bản',
        })),
      };
    }
  }
}


