// Bộ lập lịch chạy tác vụ cronjob kiểm tra lịch học 2 nhịp và cảnh báo khóa chương khóa học.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { OutboxService } from '@libs/common/src';
import { DiscoveryClientService } from '@libs/config/src';
import {
  UserCourseProgress,
  UserCourseProgressModel,
} from '@apps/progress-service/src/schemas/user-course-progress.schema';
import {
  UserModuleProgress,
  UserModuleProgressModel,
  ModuleProgressStatus,
} from '@apps/progress-service/src/schemas/user-module-progress.schema';

@Injectable()
export class StudyReminderScheduler {
  private readonly logger = new Logger(StudyReminderScheduler.name);

  constructor(
    @InjectModel(UserCourseProgress.name)
    private readonly progressModel: UserCourseProgressModel,
    @InjectModel(UserModuleProgress.name)
    private readonly moduleProgressModel: UserModuleProgressModel,
    private readonly outboxService: OutboxService,
    private readonly configService: ConfigService,
    private readonly discoveryClientService: DiscoveryClientService,
  ) {}

  @Cron('*/1 * * * *', { name: 'course-study-reminder-cron' })
  async handleMinuteReminderCheck() {
    try {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const todayDateStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
      const dayOfWeek = now.getDay();
      const dayMap: Record<number, string> = {
        0: 'CN',
        1: 'T2',
        2: 'T3',
        3: 'T4',
        4: 'T5',
        5: 'T6',
        6: 'T7',
      };
      const todayCode = dayMap[dayOfWeek];

      await this.processStep1OnTime(timeStr, todayCode, todayDateStr);

      const fifteenMinsAgo = new Date(now.getTime() - 15 * 60 * 1000);
      const lateTargetTimeStr = fifteenMinsAgo.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      await this.processStep2LateWarning(lateTargetTimeStr, todayCode, todayDateStr, fifteenMinsAgo);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.error(`❌ [Course Reminder Cron Error]: ${msg}`);
    }
  }

  private async processStep1OnTime(timeStr: string, todayCode: string, todayDateStr: string) {
    const list = await this.progressModel.find({
      'study_schedule.is_reminder_enabled': true,
      'study_schedule.reminder_time': timeStr,
      'study_schedule.reminder_days': { $in: [todayCode, 'ALL', 'daily'] },
      'study_schedule.last_step1_sent_date': { $ne: todayDateStr },
      status: 'IN_PROGRESS',
    });

    if (!list || list.length === 0) return;

    this.logger.log(`⏰ [Step 1 - On Time] Phát hiện ${list.length} khóa học đến giờ học lúc [${timeStr}] (${todayCode})`);

    for (const p of list) {
      const appUrl = this.configService.get<string>('frontendUrl');
      const { email, full_name } = await this.getUserProfileInfo(p.user_id);
      const courseTitle = await this.getCourseTitle(p.course_id);

      await this.outboxService.createEvent('notification_queue', 'COURSE_STUDY_REMINDER', {
        event: 'COURSE_STUDY_REMINDER',
        reminder_type: 'ON_TIME',
        user_id: p.user_id,
        email: p.study_schedule.is_email_notification_enabled ? email : undefined,
        full_name: full_name,
        course_id: p.course_id,
        course_title: courseTitle,
        reminder_time: p.study_schedule?.reminder_time || timeStr,
        duration_minutes: p.study_schedule?.study_duration_minutes || 30,
        violation_count: p.chapter_lock?.violation_count || 0,
        app_url: appUrl ? `${appUrl}/course/${p.course_id}` : `/course/${p.course_id}`,
      });

      p.study_schedule.last_step1_sent_date = todayDateStr;
      await p.save();
    }
  }

  private async processStep2LateWarning(
    lateTargetTimeStr: string,
    todayCode: string,
    todayDateStr: string,
    fifteenMinsAgo: Date
  ) {
    const list = await this.progressModel.find({
      'study_schedule.is_reminder_enabled': true,
      'study_schedule.reminder_time': lateTargetTimeStr,
      'study_schedule.reminder_days': { $in: [todayCode, 'ALL', 'daily'] },
      'study_schedule.last_step1_sent_date': todayDateStr,
      'study_schedule.last_step2_sent_date': { $ne: todayDateStr },
      status: 'IN_PROGRESS',
    });

    if (!list || list.length === 0) return;

    for (const p of list) {
      const hasWatchedVideo = p.last_video_watched_at && new Date(p.last_video_watched_at) >= fifteenMinsAgo;

      if (hasWatchedVideo) {
        p.study_schedule.last_step2_sent_date = todayDateStr;
        await p.save();
        continue;
      }

      const activeModule = await this.moduleProgressModel
        .findOne({ user_id: p.user_id, course_id: p.course_id, status: { $in: ['IN_PROGRESS', 'LOCKED'] } })
        .sort({ order_index: 1 });

      const currentOrder = activeModule?.order_index || p.chapter_lock?.current_chapter_order || 1;
      const newViolationCount = (p.chapter_lock?.violation_count || 0) + 1;
      const shouldLock = newViolationCount >= 5 && currentOrder >= 2;

      let prevModuleId: string | undefined;
      if (currentOrder > 1) {
        const prevMod = await this.moduleProgressModel.findOne({
          user_id: p.user_id,
          course_id: p.course_id,
          order_index: currentOrder - 1,
        });
        prevModuleId = prevMod?.module_id;
      }

      if (!p.chapter_lock) {
        p.chapter_lock = {
          violation_count: newViolationCount,
          is_locked: shouldLock,
          current_chapter_order: currentOrder,
          locked_module_id: activeModule?.module_id,
          retest_required_module_id: prevModuleId,
          retest_passing_score: 70,
        };
      } else {
        p.chapter_lock.violation_count = newViolationCount;
        p.chapter_lock.is_locked = shouldLock;
        p.chapter_lock.current_chapter_order = currentOrder;
        p.chapter_lock.locked_module_id = activeModule?.module_id;
        p.chapter_lock.retest_required_module_id = prevModuleId;
        p.chapter_lock.retest_passing_score = p.chapter_lock.retest_passing_score || 70;
      }

      if (shouldLock && activeModule) {
        activeModule.status = ModuleProgressStatus.LOCKED;
        activeModule.is_locked_by_reminder = true;
        await activeModule.save();
      }

      const appUrl = this.configService.get<string>('frontendUrl');
      const { email, full_name } = await this.getUserProfileInfo(p.user_id);
      const courseTitle = await this.getCourseTitle(p.course_id);

      await this.outboxService.createEvent('notification_queue', 'COURSE_STUDY_REMINDER', {
        event: 'COURSE_STUDY_REMINDER',
        reminder_type: shouldLock ? 'CHAPTER_LOCKED' : 'LATE_WARNING',
        user_id: p.user_id,
        email: p.study_schedule.is_email_notification_enabled ? email : undefined,
        full_name: full_name,
        course_id: p.course_id,
        course_title: courseTitle,
        reminder_time: p.study_schedule?.reminder_time || lateTargetTimeStr,
        violation_count: newViolationCount,
        is_locked: shouldLock,
        locked_chapter_order: currentOrder,
        retest_required_module_id: prevModuleId,
        app_url: appUrl ? `${appUrl}/course/${p.course_id}` : `/course/${p.course_id}`,
      });

      p.study_schedule.last_step2_sent_date = todayDateStr;
      await p.save();

      this.logger.warn(
        `⚠️ [Step 2 - Late Warning] Học viên ${p.user_id} trễ 15p khóa ${p.course_id}. Vi phạm: ${newViolationCount}/5. Khóa chương: ${shouldLock}`
      );
    }
  }

  @Cron('0 20 * * 6', { name: 'course-weekly-saturday-reminder-cron' })
  async handleWeeklySaturdayCron() {
    try {
      const now = new Date();
      const day = now.getDay();
      const diffToMonday = day === 0 ? 6 : day - 1;
      const monday = new Date(now);
      monday.setDate(now.getDate() - diffToMonday);
      monday.setHours(0, 0, 0, 0);

      const list = await this.progressModel.find({
        $or: [
          { 'study_schedule.is_reminder_enabled': false },
          { study_schedule: { $exists: false } },
        ],
        status: 'IN_PROGRESS',
      });

      if (!list || list.length === 0) return;

      this.logger.log(`📅 [Saturday Weekly Reminder] Kiểm tra ${list.length} học viên không đặt lịch học`);

      for (const p of list) {
        const hasWatchedVideoThisWeek = p.last_video_watched_at && new Date(p.last_video_watched_at) >= monday;

        if (hasWatchedVideoThisWeek) continue;

        const activeModule = await this.moduleProgressModel
          .findOne({ user_id: p.user_id, course_id: p.course_id, status: { $in: ['IN_PROGRESS', 'LOCKED'] } })
          .sort({ order_index: 1 });

        const currentOrder = activeModule?.order_index || p.chapter_lock?.current_chapter_order || 1;
        const newViolationCount = (p.chapter_lock?.violation_count || 0) + 1;
        const shouldLock = newViolationCount >= 5 && currentOrder >= 2;

        let prevModuleId: string | undefined;
        if (currentOrder > 1) {
          const prevMod = await this.moduleProgressModel.findOne({
            user_id: p.user_id,
            course_id: p.course_id,
            order_index: currentOrder - 1,
          });
          prevModuleId = prevMod?.module_id;
        }

        if (!p.chapter_lock) {
          p.chapter_lock = {
            violation_count: newViolationCount,
            is_locked: shouldLock,
            current_chapter_order: currentOrder,
            locked_module_id: activeModule?.module_id,
            retest_required_module_id: prevModuleId,
            retest_passing_score: 70,
          };
        } else {
          p.chapter_lock.violation_count = newViolationCount;
          p.chapter_lock.is_locked = shouldLock;
          p.chapter_lock.current_chapter_order = currentOrder;
          p.chapter_lock.locked_module_id = activeModule?.module_id;
          p.chapter_lock.retest_required_module_id = prevModuleId;
        }

        if (shouldLock && activeModule) {
          activeModule.status = ModuleProgressStatus.LOCKED;
          activeModule.is_locked_by_reminder = true;
          await activeModule.save();
        }

        const appUrl = this.configService.get<string>('frontendUrl');
        const { email, full_name } = await this.getUserProfileInfo(p.user_id);
        const courseTitle = await this.getCourseTitle(p.course_id);

        await this.outboxService.createEvent('notification_queue', 'COURSE_STUDY_REMINDER', {
          event: 'COURSE_STUDY_REMINDER',
          reminder_type: shouldLock ? 'CHAPTER_LOCKED' : 'WEEKLY_INACTIVE',
          user_id: p.user_id,
          email: email,
          full_name: full_name,
          course_id: p.course_id,
          course_title: courseTitle,
          violation_count: newViolationCount,
          is_locked: shouldLock,
          locked_chapter_order: currentOrder,
          retest_required_module_id: prevModuleId,
          app_url: appUrl ? `${appUrl}/course/${p.course_id}` : `/course/${p.course_id}`,
        });

        await p.save();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
      this.logger.error(`❌ [Weekly Reminder Cron Error]: ${msg}`);
    }
  }

  private async getUserProfileInfo(userId: string): Promise<{ email?: string; full_name?: string }> {
    try {
      interface UserProfileResponse {
        profile: {
          email?: string;
          full_name?: string;
        };
      }
      const res = await this.discoveryClientService.callService<UserProfileResponse>(
        'user-service',
        `/users/profile/${userId}`,
        { timeout: 2000 },
      );
      if (!res) {
        return { email: undefined, full_name: undefined };
      }
      return {
        email: res.profile.email,
        full_name: res.profile.full_name,
      };
    } catch {
      return { email: undefined, full_name: undefined };
    }
  }

  private async getCourseTitle(courseId: string): Promise<string> {
    try {
      interface CourseResponse {
        title: string;
      }
      const res = await this.discoveryClientService.callService<CourseResponse>(
        'course-service',
        `/courses/${courseId}`,
        { timeout: 2000 },
      );
      if (!res) {
        return 'Khóa học';
      }
      return res.title;
    } catch {
      return 'Khóa học';
    }
  }
}
