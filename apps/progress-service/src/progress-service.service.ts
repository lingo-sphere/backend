import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserCourseProgress, UserCourseProgressModel, ProgressStatus } from '@apps/progress-service/src/schemas/user-course-progress.schema';
import { UserLessonRecord, UserLessonRecordModel } from '@apps/progress-service/src/schemas/user-lesson-record.schema';
import { UserXpLog, UserXpLogDocument } from '@apps/progress-service/src/schemas/user-xp-log.schema';
import { CompleteLessonDto, EnrollCourseDto } from '@apps/progress-service/src/dto/progress.dto';

@Injectable()
export class ProgressServiceService {
  constructor(
    @InjectModel(UserCourseProgress.name) private readonly courseProgressModel: UserCourseProgressModel,
    @InjectModel(UserLessonRecord.name) private readonly lessonRecordModel: UserLessonRecordModel,
    @InjectModel(UserXpLog.name) private readonly xpLogModel: Model<UserXpLogDocument>,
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

      await this.xpLogModel.create({
        user_id: userId,
        amount: 20,
        source: 'LESSON_COMPLETE',
        description: `Completed lesson: ${dto.lesson_id}`,
      });
    }

    return record;
  }

  async getUserProgress(userId: string) {
    return this.courseProgressModel.find({ user_id: userId }).exec();
  }

  async getUserXpLogs(userId: string) {
    return this.xpLogModel.find({ user_id: userId }).sort({ created_at: -1 }).exec();
  }
}
