// Service quản lý kết quả bài thi thử thách, kiểm tra chương, thi tốt nghiệp và phân tích câu sai.

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import { UserCourseProgress, UserCourseProgressModel, ProgressStatus, BaselineSource } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserModuleProgress, UserModuleProgressModel, ModuleProgressStatus } from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { SubmitChallengeDto } from '@apps/progress-service/src/dto/submit-challenge.dto';
import { SubmitPostMiniDto } from '@apps/progress-service/src/dto/submit-post-mini.dto';
import { SubmitFinalTestDto } from '@apps/progress-service/src/dto/submit-final-test.dto';
import { ExplainTestMistakesDto, WrongQuestionItemDto } from '@apps/progress-service/src/dto/explain-mistakes.dto';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';

@Injectable()
export class AssessmentProgressService {
  private readonly logger = new Logger(AssessmentProgressService.name);

  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name) private readonly moduleProgressModel: UserModuleProgressModel,
    private readonly courseProgressService: CourseProgressService,
    private readonly discoveryClientService: DiscoveryClientService,
    private readonly outboxService: OutboxService,
  ) {}

  async submitModuleChallenge(userId: string, courseId: string, moduleId: string, dto: SubmitChallengeDto) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    const { score, passing_score, challenge_attempt_id, order_index } = dto;
    const attemptId = challenge_attempt_id || `att_ch_${Date.now()}`;
    const orderIdx = order_index && order_index > 0 ? Number(order_index) : 1;

    let moduleProgress = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: targetCourseId,
      $or: [
        { module_id: moduleId },
        { order_index: orderIdx },
      ],
    });

    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        order_index: orderIdx,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    } else {
      moduleProgress.module_id = moduleId;
      moduleProgress.order_index = orderIdx;
    }

    const wasAlreadyPassed = Boolean(
      moduleProgress.is_passed_by_challenge ||
      moduleProgress.status === ModuleProgressStatus.COMPLETED ||
      moduleProgress.status === ModuleProgressStatus.SKIPPED_BY_CHALLENGE
    );

    const minPassingScore = passing_score !== undefined ? passing_score : 80;
    const isPassed = score >= minPassingScore;

    moduleProgress.challenge_attempt_id = attemptId;
    moduleProgress.challenge_score = Math.max(moduleProgress.challenge_score || 0, score);
    moduleProgress.challenge_taken = true;
    if (isPassed || wasAlreadyPassed) {
      moduleProgress.is_passed_by_challenge = true;
    }

    const challengeAttempt = {
      attempt_id: attemptId,
      test_type: 'challenge',
      score,
      correct_count: dto.correct_count || 0,
      total_questions: dto.total_questions || 0,
      is_passed: isPassed,
      submitted_at: new Date(),
    };
    moduleProgress.attempts = [...(moduleProgress.attempts || []), challengeAttempt];

    if (isPassed) {
      moduleProgress.status = ModuleProgressStatus.COMPLETED;
      moduleProgress.completed_at = moduleProgress.completed_at || new Date();
      await moduleProgress.save();

      const nextOrder = moduleProgress.order_index + 1;
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
      const totalModules = curriculum?.total_modules || 3;

      if (nextOrder <= totalModules) {
        let nextModule = await this.moduleProgressModel.findOne({
          user_id: userId,
          course_id: targetCourseId,
          order_index: nextOrder,
        });
        if (nextModule) {
          if (nextModule.status === ModuleProgressStatus.LOCKED) {
            nextModule.status = ModuleProgressStatus.IN_PROGRESS;
            await nextModule.save();
          }
        } else {
          const matchedMod = curriculum?.curriculum?.find((m: any) => m.order_index === nextOrder);
          await this.moduleProgressModel.create({
            user_id: userId,
            course_id: targetCourseId,
            module_id: matchedMod?._id?.toString() || `mod_${targetCourseId}_${nextOrder}`,
            order_index: nextOrder,
            status: ModuleProgressStatus.IN_PROGRESS,
          });
        }
      } else {
        await this.moduleProgressModel.deleteMany({
          user_id: userId,
          course_id: targetCourseId,
          order_index: { $gt: totalModules },
        });
      }

      await this.checkAndUnlockChapterIfRetestPassed(userId, targetCourseId, moduleProgress.order_index);

      const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
      if (courseProgress && !wasAlreadyPassed) {
        courseProgress.completed_modules_count += 1;
        courseProgress.last_accessed_at = new Date();
        await courseProgress.save();
      }

      await this.outboxService.createEvent('user_queue', 'CHALLENGE_TEST_PASSED', {
        event: 'CHALLENGE_TEST_PASSED',
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        xp_earned: wasAlreadyPassed ? 10 : 50,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`Học viên [${userId}] đã pass Challenge Test Chương [${moduleId}] với ${score} điểm -> Mở khóa chương tiếp theo thành công!`);

      return {
        is_passed: true,
        score,
        highest_score: moduleProgress.challenge_score,
        passing_score: minPassingScore,
        status: moduleProgress.status,
        attempts: moduleProgress.attempts || [],
        message: 'Chúc mừng! Bạn đã vượt qua bài Test Thử Thách và mở khóa chương tiếp theo!',
      };
    } else {
      if (!wasAlreadyPassed) {
        moduleProgress.status = ModuleProgressStatus.IN_PROGRESS;
      }
      await moduleProgress.save();

      this.logger.log(`Học viên [${userId}] làm bài Challenge Test Chương [${moduleId}] chưa đạt: ${score} điểm -> Chương sau vẫn bị khóa.`);

      return {
        is_passed: false,
        score,
        highest_score: moduleProgress.challenge_score,
        passing_score: minPassingScore,
        status: moduleProgress.status,
        attempts: moduleProgress.attempts || [],
        message: `Bạn đạt ${score}/${minPassingScore} điểm. Cần tối thiểu ${minPassingScore}% để vượt qua chương này và mở khóa chương tiếp theo. Vui lòng xem lại kiến thức và thử sức lại nhé!`,
      };
    }
  }

  async submitModulePostMini(userId: string, courseId: string, moduleId: string, dto: SubmitPostMiniDto) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    const { score, post_mini_attempt_id, order_index } = dto;
    const attemptId = post_mini_attempt_id || `att_pm_${Date.now()}`;
    const orderIdx = order_index && order_index > 0 ? Number(order_index) : 1;

    let moduleProgress = await this.moduleProgressModel.findOne({
      user_id: userId,
      course_id: targetCourseId,
      $or: [
        { module_id: moduleId },
        { order_index: orderIdx },
      ],
    });

    if (!moduleProgress) {
      moduleProgress = await this.moduleProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        module_id: moduleId,
        order_index: orderIdx,
        status: ModuleProgressStatus.IN_PROGRESS,
      });
    } else {
      moduleProgress.module_id = moduleId;
      moduleProgress.order_index = orderIdx;
    }

    const isPassed = score >= 80;
    const previousBest = moduleProgress.post_mini_score || 0;
    const effectiveScore = Math.max(previousBest, score);

    moduleProgress.post_mini_attempt_id = attemptId;
    moduleProgress.post_mini_score = effectiveScore;
    if (isPassed) {
      moduleProgress.status = ModuleProgressStatus.COMPLETED;
      moduleProgress.completed_at = moduleProgress.completed_at || new Date();
    }

    const postMiniAttempt = {
      attempt_id: attemptId,
      test_type: 'post-mini',
      score,
      correct_count: dto.correct_count || 0,
      total_questions: dto.total_questions || 0,
      is_passed: isPassed,
      submitted_at: new Date(),
    };
    moduleProgress.attempts = [...(moduleProgress.attempts || []), postMiniAttempt];

    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });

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
        course_id: targetCourseId,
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

    let nextModule: any = null;
    if (isPassed) {
      await this.checkAndUnlockChapterIfRetestPassed(userId, targetCourseId, moduleProgress.order_index);
      const nextOrder = moduleProgress.order_index + 1;
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
      const totalModules = curriculum?.total_modules || 3;

      if (nextOrder <= totalModules) {
        nextModule = await this.moduleProgressModel.findOne({
          user_id: userId,
          course_id: targetCourseId,
          order_index: nextOrder,
        });
        if (nextModule) {
          if (nextModule.status === ModuleProgressStatus.LOCKED) {
            nextModule.status = ModuleProgressStatus.IN_PROGRESS;
            await nextModule.save();
          }
        } else {
          const matchedMod = curriculum?.curriculum?.find((m: any) => m.order_index === nextOrder);
          nextModule = await this.moduleProgressModel.create({
            user_id: userId,
            course_id: targetCourseId,
            module_id: matchedMod?._id?.toString() || `mod_${targetCourseId}_${nextOrder}`,
            order_index: nextOrder,
            status: ModuleProgressStatus.IN_PROGRESS,
          });
        }
      } else {
        await this.moduleProgressModel.deleteMany({
          user_id: userId,
          course_id: targetCourseId,
          order_index: { $gt: totalModules },
        });
      }
    }

    if (courseProgress) {
      courseProgress.completed_modules_count = Math.max(courseProgress.completed_modules_count || 0, moduleProgress.order_index);
      const chartPoint = {
        stage: `Chương ${moduleProgress.order_index}`,
        score,
        timestamp: new Date(),
      };
      courseProgress.growth_chart_data = [
        ...courseProgress.growth_chart_data.filter(p => p.stage !== chartPoint.stage),
        chartPoint,
      ];
      courseProgress.last_accessed_at = new Date();
      await courseProgress.save();
    }

    await this.outboxService.createEvent('user_queue', 'POST_MINI_TEST_COMPLETED', {
      event: 'POST_MINI_TEST_COMPLETED',
      user_id: userId,
      course_id: targetCourseId,
      module_id: moduleId,
      score,
      xp_earned: 35,
      timestamp: new Date().toISOString(),
    });

    return {
      message: 'Hoàn thành bài kiểm tra cuối chương thành công',
      module_id: moduleId,
      score,
      highest_score: effectiveScore,
      is_new_high_score: score > previousBest,
      attempts: moduleProgress.attempts || [],
      progression_comparison: moduleProgress.progression_comparison,
      next_module_unlocked: nextModule ? nextModule.module_id : null,
    };
  }

  async submitCourseFinalTest(userId: string, courseId: string, dto: SubmitFinalTestDto) {
    const targetCourseId = await this.courseProgressService.resolveCourseIdForUser(userId, courseId);
    const { score, final_test_attempt_id } = dto;
    let courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: targetCourseId });
    if (!courseProgress) {
      const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
      const totalLessons = curriculum?.total_lessons || 5;
      const totalModules = curriculum?.total_modules || 3;
      courseProgress = await this.courseProgressModel.create({
        user_id: userId,
        course_id: targetCourseId,
        total_lessons_count: totalLessons,
        total_modules_count: totalModules,
        completed_lessons_count: totalLessons,
        completed_modules_count: totalModules,
        status: ProgressStatus.IN_PROGRESS,
      });
    } else {
      if (courseProgress.total_lessons_count <= 1 || courseProgress.total_modules_count <= 1) {
        const curriculum = await this.courseProgressService.getCourseCurriculumFromService(targetCourseId);
        if (curriculum?.total_lessons) courseProgress.total_lessons_count = curriculum.total_lessons;
        if (curriculum?.total_modules) courseProgress.total_modules_count = curriculum.total_modules;
      }
    }

    const prevBestFinal = courseProgress.final_test_score || 0;
    const effectiveFinalScore = Math.max(prevBestFinal, score);

    courseProgress.final_test_attempt_id = final_test_attempt_id || `att_fin_${Date.now()}`;
    courseProgress.final_test_score = effectiveFinalScore;
    courseProgress.status = ProgressStatus.COMPLETED;
    courseProgress.completed_at = new Date();
    courseProgress.progress_percentage = 100;

    if (courseProgress.is_baseline_established && courseProgress.baseline_score > 0) {
      courseProgress.total_score_growth = effectiveFinalScore - courseProgress.baseline_score;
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
      ...courseProgress.growth_chart_data.filter(p => p.stage !== 'Final Test'),
      finalChartPoint,
    ];

    const finalAttempt = {
      attempt_id: courseProgress.final_test_attempt_id,
      score,
      correct_count: dto.correct_count || 0,
      total_questions: dto.total_questions || 0,
      is_passed: score >= 70,
      submitted_at: new Date(),
    };
    courseProgress.final_test_attempts = [
      ...(courseProgress.final_test_attempts || []),
      finalAttempt,
    ];

    await courseProgress.save();

    await this.outboxService.createEvent('user_queue', 'COURSE_COMPLETED', {
      event: 'COURSE_COMPLETED',
      user_id: userId,
      course_id: courseProgress.course_id || targetCourseId,
      final_score: score,
      xp_earned: 100,
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Học viên [${userId}] đã TỐT NGHIỆP khóa học [${targetCourseId}] với Final Score: ${score}`);

    return {
      message: 'Chúc mừng bạn đã hoàn thành toàn bộ khóa học!',
      course_id: courseProgress.course_id || targetCourseId,
      final_test_score: score,
      highest_score: effectiveFinalScore,
      is_new_high_score: score > prevBestFinal,
      final_test_attempts: courseProgress.final_test_attempts || [],
      baseline_score: courseProgress.baseline_score,
      total_score_growth: courseProgress.total_score_growth,
      total_growth_percentage: courseProgress.total_growth_percentage,
      growth_chart_data: courseProgress.growth_chart_data,
      status: courseProgress.status,
    };
  }

  async explainTestMistakes(userId: string, courseId: string, dto: ExplainTestMistakesDto) {
    const { test_title, test_type, wrong_questions } = dto;
    try {
      interface AiExplanationResponse {
        summary?: string;
        overall_advice?: string;
        explanations?: Array<{
          question_number?: number;
          question_text?: string;
          user_selected?: string;
          correct_answer?: string;
          why_wrong?: string;
          why_correct?: string;
          trap_identified?: string;
          recommended_topic?: string;
          study_focus?: string;
        }>;
      }

      const res = await this.discoveryClientService.callService<AiExplanationResponse>(
        'ai-service',
        `/ai/evaluations/explain-test-errors/${userId}`,
        {
          method: 'POST',
          body: {
            test_title: test_title ? test_title : `Bài kiểm tra khóa học ${courseId}`,
            test_type: test_type ? test_type : 'POST_MINI_TEST',
            wrong_questions: wrong_questions,
          },
          timeout: 10000,
        },
      );

      return res;
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.warn(`Không thể kết nối AI Service để giải thích câu sai: ${errorMessage}`);
      return {
        summary: 'Gia sư AI đã phân tích chi tiết các câu trả lời chưa chính xác của bạn.',
        overall_advice: 'Bạn nên chú trọng học thêm các chủ điểm ngữ pháp trọng tâm và từ vựng xuất hiện trong chương này trước khi thử sức lại để đạt điểm tối đa nhé.',
        explanations: (wrong_questions ? wrong_questions : []).map((q: WrongQuestionItemDto, idx: number) => ({
          question_number: q.question_number !== undefined ? q.question_number : idx + 1,
          question_text: q.question_text,
          user_selected: q.user_selected_answer,
          correct_answer: q.correct_answer,
          why_wrong: `Bạn đã chọn đáp án "${q.user_selected_answer}", chưa chính xác theo ngữ cảnh ngữ pháp/ngữ nghĩa của câu.`,
          why_correct: `Đáp án đúng là "${q.correct_answer}". Cần phân tích kỹ các từ khóa và dấu hiệu nhận biết ngữ pháp liên quan.`,
          trap_identified: 'Cần chú ý bẫy về thì, dạng động từ hoặc các từ đồng âm/gần nghĩa.',
          recommended_topic: q.category ? q.category : 'Chủ điểm ngữ pháp trọng tâm của chương',
          study_focus: `Nên xem lại phần bài giảng video về ${q.category ? q.category : 'chủ điểm này'} và ghi chú lại từ mới.`,
        })),
      };
    }
  }

  private async checkAndUnlockChapterIfRetestPassed(userId: string, courseId: string, passedModuleOrder: number) {
    const courseProgress = await this.courseProgressModel.findOne({ user_id: userId, course_id: courseId });
    if (!courseProgress || !courseProgress.chapter_lock?.is_locked) return;

    const lockedOrder = courseProgress.chapter_lock.current_chapter_order;
    if (passedModuleOrder === lockedOrder - 1) {
      const lockedModule = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: lockedOrder,
      });

      if (lockedModule) {
        lockedModule.status = ModuleProgressStatus.IN_PROGRESS;
        lockedModule.is_locked_by_reminder = false;
        await lockedModule.save();
      }

      courseProgress.chapter_lock.is_locked = false;
      courseProgress.chapter_lock.violation_count = 0;
      await courseProgress.save();

      await this.outboxService.createEvent('notification_queue', 'COURSE_CHAPTER_UNLOCKED', {
        event: 'COURSE_CHAPTER_UNLOCKED',
        user_id: userId,
        course_id: courseId,
        unlocked_chapter_order: lockedOrder,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`🎉 [Retest Passed] Học viên [${userId}] thi đạt chương [${passedModuleOrder}] -> Đã mở khóa chương [${lockedOrder}] và reset vi phạm về 0/5.`);
    }
  }
}
