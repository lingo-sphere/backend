// Dịch vụ quản lý lịch học riêng theo khóa học, ghi nhận thời gian xem bài giảng và kiểm tra trạng thái khóa chương.

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  UserCourseProgress,
  UserCourseProgressModel,
} from '@apps/progress-service/src/schemas/user-course-progress.schema';
import {
  UserModuleProgress,
  UserModuleProgressModel,
} from '@apps/progress-service/src/schemas/user-module-progress.schema';
import { UpdateCourseScheduleDto } from '@apps/progress-service/src/dto/course-schedule.dto';

@Injectable()
export class CourseScheduleService {
  constructor(
    @InjectModel(UserCourseProgress.name)
    private readonly progressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name)
    private readonly moduleProgressModel: UserModuleProgressModel,
  ) {}

  async getCourseSchedule(userId: string, courseId: string) {
    let progress = await this.progressModel.findOne({ user_id: userId, course_id: courseId });
    if (!progress) {
      progress = await this.progressModel.create({
        user_id: userId,
        course_id: courseId,
        total_lessons_count: 1,
        total_modules_count: 1,
      });
    }

    const currentActiveModule = await this.moduleProgressModel
      .findOne({ user_id: userId, course_id: courseId, status: { $in: ['IN_PROGRESS', 'LOCKED'] } })
      .sort({ order_index: 1 });

    const currentOrder = currentActiveModule?.order_index || progress.chapter_lock?.current_chapter_order || 1;

    let previousModuleId: string | undefined;
    if (currentOrder > 1) {
      const prevMod = await this.moduleProgressModel.findOne({
        user_id: userId,
        course_id: courseId,
        order_index: currentOrder - 1,
      });
      previousModuleId = prevMod?.module_id;
    }

    return {
      course_id: courseId,
      user_id: userId,
      study_schedule: progress.study_schedule || {
        is_reminder_enabled: false,
        reminder_time: '20:00',
        reminder_days: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
        study_duration_minutes: 30,
        is_email_notification_enabled: true,
      },
      chapter_lock: {
        violation_count: progress.chapter_lock?.violation_count || 0,
        is_locked: Boolean(progress.chapter_lock?.is_locked && currentOrder >= 2),
        current_chapter_order: currentOrder,
        locked_module_id: currentActiveModule?.module_id,
        retest_required_module_id: previousModuleId || progress.chapter_lock?.retest_required_module_id,
        retest_passing_score: progress.chapter_lock?.retest_passing_score || 70,
      },
      last_video_watched_at: progress.last_video_watched_at,
    };
  }

  async updateCourseSchedule(userId: string, courseId: string, dto: UpdateCourseScheduleDto) {
    const progress = await this.progressModel.findOne({ user_id: userId, course_id: courseId });
    if (!progress) {
      throw new NotFoundException(`Không tìm thấy tiến trình học cho khóa học: ${courseId}`);
    }

    const existingSchedule = progress.study_schedule || {
      is_reminder_enabled: false,
      reminder_time: '20:00',
      reminder_days: ['T2', 'T4', 'T6'],
      study_duration_minutes: 30,
      is_email_notification_enabled: true,
    };

    if (dto.is_reminder_enabled !== undefined) {
      existingSchedule.is_reminder_enabled = dto.is_reminder_enabled;
    }
    if (dto.reminder_time !== undefined) {
      existingSchedule.reminder_time = dto.reminder_time;
    }
    if (dto.reminder_days !== undefined) {
      existingSchedule.reminder_days = dto.reminder_days;
    }
    if (dto.study_duration_minutes !== undefined) {
      existingSchedule.study_duration_minutes = dto.study_duration_minutes;
    }
    if (dto.is_email_notification_enabled !== undefined) {
      existingSchedule.is_email_notification_enabled = dto.is_email_notification_enabled;
    }

    progress.study_schedule = existingSchedule;
    await progress.save();

    return this.getCourseSchedule(userId, courseId);
  }

  async recordVideoWatch(userId: string, courseId: string) {
    const now = new Date();
    await this.progressModel.updateOne(
      { user_id: userId, course_id: courseId },
      {
        $set: {
          last_video_watched_at: now,
          last_accessed_at: now,
        },
      },
      { upsert: false }
    );
    return { success: true, timestamp: now.toISOString() };
  }
}
