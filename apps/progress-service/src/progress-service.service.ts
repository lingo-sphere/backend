import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { RabbitMQService } from '@libs/common/src';
import { UserCourseProgress, UserCourseProgressModel, ProgressStatus } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserLessonRecord, UserLessonRecordModel } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { CompleteLessonDto, EnrollCourseDto } from '@apps/progress-service/src/dto/progress.dto';

@Injectable()
export class ProgressServiceService {
  private readonly logger = new Logger(ProgressServiceService.name);

  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserLessonRecord.name) private readonly lessonRecordModel: UserLessonRecordModel,
    private readonly rabbitMQService: RabbitMQService,
  ) {}

  async enrollCourse(userId: string, dto: EnrollCourseDto) {
    const existing = await this.courseProgressModel.findOne({ user_id: userId, course_id: dto.course_id });
    if (existing) {
      return existing;
    }

    return this.courseProgressModel.create({
      user_id: userId,
      course_id: dto.course_id,
      total_lessons_count: dto.total_lessons_count,
      completed_lessons_count: 0,
      progress_percentage: 0,
      status: ProgressStatus.IN_PROGRESS,
    });
  }

  async completeLesson(userId: string, dto: CompleteLessonDto) {
    let record = await this.lessonRecordModel.findOne({ user_id: userId, lesson_id: dto.lesson_id });
    const isFirstTime = !record || !record.is_completed;

    if (!record) {
      record = await this.lessonRecordModel.create({
        user_id: userId,
        course_id: dto.course_id,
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
        if (progress.progress_percentage >= 100) {
          progress.status = ProgressStatus.COMPLETED;
        }
        progress.last_accessed_at = new Date();
        await progress.save();
      }

      // Phát sự kiện LESSON_COMPLETED sang User Service để cộng XP & chuỗi Streak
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
}
