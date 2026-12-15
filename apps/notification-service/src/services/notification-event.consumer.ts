// Consumer lắng nghe các sự kiện RabbitMQ và điều hướng gửi email thông báo hoặc tạo thông báo in-app.

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotificationPreferencePolicy } from '@apps/notification-service/src/services/notification-preference.policy';
import { InjectModel } from '@nestjs/mongoose';
import { IdempotencyService, RabbitMQService } from '@libs/common/src';
import { NotificationCategory } from '@apps/notification-service/src/schemas/notification.schema';
import { gradingComparison } from '@libs/common/src/utils/grading-comparison.util';
import { courseResultUrl } from '@libs/common/src/utils/course-result-url.util';
import { EmailService } from '@apps/notification-service/src/email/email.service';
import { InAppNotificationService } from '@apps/notification-service/src/services/in-app-notification.service';
import {
  NotificationDeliveryLog,
  NotificationDeliveryLogModel,
} from '@apps/notification-service/src/schemas/notification-delivery-log.schema';

export interface NotificationEventData {
  event: string;
  event_id?: string;
  idempotency_key?: string;
  email?: string;
  user_id?: string;
  full_name?: string;
  app_url?: string;
  otp?: string;
  expire_minutes?: number;
  verification_url?: string;
  reset_url?: string;
  lesson_id?: string;
  lesson_title?: string;
  course_id?: string;
  course_title?: string;
  course_names?: string;
  course_ids?: string[];
  order_code?: string;
  score?: number;
  ai_score?: number;
  teacher_score?: number;
  previous_score?: number;
  session_id?: string;
  review_revision?: number;
  attempt_id?: string;
  total_scaled_score?: number;
  listening_scaled_score?: number;
  reading_scaled_score?: number;
  speaking_scaled_score?: number;
  writing_scaled_score?: number;
  exam_title?: string;
  teacher_feedback?: string;
  skill?: string;
  submission_id?: string;
  feedback?: string;
  action_url?: string;
  streak_days?: number;
  is_new_record?: boolean;
  streak_freezes_left?: number;
  due_count?: number;
  plan_slug?: string;
  plan_name?: string;
  billing_cycle?: string;
  amount?: number;
  expires_at?: string;
  reminder_time?: string;
  duration_minutes?: number;
  reminder_type?: string;
  violation_count?: number;
  is_locked?: boolean;
  locked_chapter_order?: number;
  unlocked_chapter_order?: number;
  retest_required_module_id?: string;
  skip_in_app?: boolean;
  reminder_schedule_key?: string;
  qna_id?: string;
  question_title?: string;
  answer_preview?: string;
  author_name?: string;
}

@Injectable()
export class NotificationEventConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationEventConsumer.name);

  constructor(
    private readonly rabbitMQService: RabbitMQService,
    private readonly idempotencyService: IdempotencyService,
    private readonly emailService: EmailService,
    private readonly inAppNotificationService: InAppNotificationService,
    @InjectModel(NotificationDeliveryLog.name)
    private readonly deliveryLogModel: NotificationDeliveryLogModel,
    private readonly preferencePolicy: NotificationPreferencePolicy,
  ) {}

  onModuleInit() {
    this.listenToNotificationQueue();
  }

  private async listenToNotificationQueue() {
    await this.rabbitMQService.consume<NotificationEventData>(
      'notification_queue',
      async (data) => {
        if (!data || !data.event) return;

        const isAuthEvent =
          data.event === 'OTP_VERIFICATION' || data.event === 'FORGOT_PASSWORD';
        const deduplicationKey =
          data.event_id ||
          data.idempotency_key ||
          (isAuthEvent
            ? `${data.event}:${data.email}:${data.otp || Date.now()}`
            : data.user_id
            ? `${data.event}:${data.user_id}:${
                data.reminder_type ||
                data.plan_slug ||
                data.course_id ||
                data.lesson_id ||
                'single'
              }`
            : data.email
            ? `${data.event}:${data.email}`
            : undefined);
        const lockTtl = isAuthEvent ? 300 : 86400;

        if (deduplicationKey) {
          const isAllowed = await this.idempotencyService.checkAndLock(
            `notification:${deduplicationKey}`,
            lockTtl,
          );
          if (!isAllowed) {
            this.logger.warn(
              `[Notification Queue] Bỏ qua sự kiện trùng lặp: [${deduplicationKey}]`,
            );
            return;
          }
        }

        const target = data.email ? data.email : data.user_id;
        this.logger.log(
          `[Notification Queue] Đang xử lý sự kiện: [${data.event}] cho [${target}]`,
        );

        try {
          switch (data.event) {
            case 'PRACTICE_GRADING_FAILED':
            case 'PRACTICE_GRADING_COMPLETED':
              if (data.user_id)
                await this.inAppNotificationService.createNotification({
                  recipient_id: data.user_id,
                  notification_type: data.event,
                  notification_category: NotificationCategory.PRACTICE,
                  title:
                    data.event === 'PRACTICE_GRADING_FAILED'
                      ? 'Your submission is saved; grading needs another try'
                      : `Your ${data.skill || ''} practice result is ready`,
                  title_vi:
                    data.event === 'PRACTICE_GRADING_FAILED'
                      ? 'Bài đã lưu nhưng chưa chấm được'
                      : `Bài luyện ${data.skill || ''} đã có kết quả`,
                  content:
                    data.event === 'PRACTICE_GRADING_FAILED'
                      ? 'No score was recorded. Open your history to retry or request teacher support.'
                      : 'Open your saved submission to see the grade and feedback.',
                  content_vi:
                    data.event === 'PRACTICE_GRADING_FAILED'
                      ? 'Nội dung vẫn được giữ, chưa ghi điểm. Mở lịch sử để thử chấm lại hoặc yêu cầu giáo viên hỗ trợ.'
                      : 'Bài đã chấm xong. Mở bài nộp để xem điểm và góp ý cải thiện.',
                  source_service: 'PRACTICE',
                  source_id: data.submission_id,
                  action_type: 'NAVIGATE',
                  action_url: data.action_url,
                  data: {
                    skill: data.skill,
                    submission_id: data.submission_id,
                  },
                });
              break;
            case 'PRACTICE_REVIEW_RESOLVED':
              if (data.user_id)
                await this.inAppNotificationService.createNotification({
                  recipient_id: data.user_id,
                  notification_type: 'PRACTICE_REVIEW_RESOLVED',
                  notification_category: NotificationCategory.PRACTICE,
                  title: `Giáo viên đã chấm xong bài luyện tập ${data.skill || ''}`,
                  content: `Giáo viên đã chốt kết quả bài của bạn.${typeof data.score === 'number' ? ` Điểm: ${data.score}/100.` : ''} ${
                    data.feedback || ''
                  }`,
                  source_service: 'PRACTICE',
                  source_id: data.submission_id,
                  action_type: 'NAVIGATE',
                  action_url: data.submission_id && ['SPEAKING', 'WRITING'].includes(data.skill || '')
                    ? `/${data.skill!.toLowerCase()}/result/${encodeURIComponent(data.submission_id)}` : data.action_url,
                  priority: 'HIGH',
                  data: {
                    skill: data.skill,
                    submission_id: data.submission_id,
                    score: data.score,
                  },
                });
              break;
            case 'WELCOME_EMAIL':
              await this.handleWelcomeEmail(data);
              break;

            case 'OTP_VERIFICATION':
              await this.handleOtpVerification(data);
              break;

            case 'FORGOT_PASSWORD':
              await this.handleForgotPassword(data);
              break;

            case 'PAYMENT_SUCCESS':
            case 'SUBSCRIPTION_ACTIVATED':
              await this.handlePaymentSuccess(data);
              break;

            case 'COURSE_PURCHASE_SUCCESS':
              await this.handleCoursePurchaseSuccess(data);
              break;

            case 'COURSE_ENROLLED':
              await this.handleCourseEnrolled(data);
              break;

            case 'COURSE_QNA_QUESTION':
              await this.handleCourseQnAQuestion(data);
              break;

            case 'COURSE_QNA_ANSWERED':
              await this.handleCourseQnAAnswered(data);
              break;

            case 'STUDY_REMINDER':
              await this.handleStudyReminder(data);
              break;

            case 'COURSE_STUDY_REMINDER':
              await this.handleCourseStudyReminder(data);
              break;

            case 'COURSE_TEST_GRADED':
              await this.handleCourseTestGraded(data);
              break;

            case 'COURSE_GRADE_ADJUSTED':
              await this.handleCourseGradeAdjusted(data);
              break;

            case 'COURSE_CHAPTER_UNLOCKED':
              await this.handleCourseChapterUnlocked(data);
              break;

            case 'LESSON_COMPLETED':
              await this.handleLessonCompleted(data);
              break;

            case 'TOEIC_ATTEMPT_SUBMITTED':
              await this.handleToeicAttemptSubmitted(data);
              break;

            case 'EXAM_SCORE_UPDATED':
              await this.handleExamScoreUpdated(data);
              break;

            case 'STREAK_REMINDER':
              await this.handleStreakReminder(data);
              break;

            case 'STREAK_UPDATED':
              await this.handleStreakUpdated(data);
              break;

            case 'SRS_DUE_REMINDER':
              await this.handleSrsDueReminder(data);
              break;

            default:
              this.logger.warn(
                `[Notification Queue] Sự kiện chưa được hỗ trợ: ${data.event}`,
              );
          }

          if (deduplicationKey) {
            await this.idempotencyService.markSuccess(
              `notification:${deduplicationKey}`,
            );
          }
        } catch (err: unknown) {
          if (deduplicationKey) {
            await this.idempotencyService.unlock(
              `notification:${deduplicationKey}`,
            );
          }
          const msg = err instanceof Error ? err.message : 'Lỗi không xác định';
          this.logger.error(
            `[Notification Queue] Lỗi khi xử lý sự kiện [${data.event}]: ${msg}`,
          );
          throw err;
        }
      },
    );
  }

  private async handleWelcomeEmail(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendWelcomeEmail(
        data.email,
        data.full_name ? data.full_name : 'Học Viên Mới',
        data.app_url,
        data.user_id,
      );
    }
    if (data.user_id && !data.skip_in_app) {
      const name = data.full_name ? data.full_name : '';
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'WELCOME_EMAIL',
        notification_category: NotificationCategory.AUTH,
        title: 'Chào mừng bạn đến với LingoSphere!',
        title_vi: 'Chào mừng bạn đến với LingoSphere!',
        content: `Xin chào ${name}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        content_vi: `Xin chào ${name}, chúc mừng bạn đã gia nhập LingoSphere Academy! Hãy bắt đầu làm bài test đầu tiên nhé.`,
        data: { email: data.email },
        source_service: 'AUTH',
        action_type: 'NAVIGATE',
        action_url: '/placement-test',
      });
    }

    await this.inAppNotificationService.createNotification({
      recipient_id: 'ALL_ADMINS',
      recipient_type: 'ADMIN',
      notification_type: 'NEW_USER_REGISTERED',
      notification_category: NotificationCategory.USER,
      title: '👤 Học viên mới đăng ký tài khoản',
      title_vi: '👤 Học viên mới đăng ký tài khoản',
      content: `Học viên ${
        data.full_name || data.email || 'mới'
      } vừa hoàn tất đăng ký tài khoản trên hệ thống.`,
      content_vi: `Học viên ${
        data.full_name || data.email || 'mới'
      } vừa hoàn tất đăng ký tài khoản trên hệ thống.`,
      priority: 'NORMAL',
      source_service: 'AUTH',
      source_id: data.user_id,
      action_type: 'NAVIGATE',
      action_url: '/users',
      data: {
        user_id: data.user_id,
        email: data.email,
        full_name: data.full_name,
      },
    });
  }

  private async handleOtpVerification(data: NotificationEventData) {
    if (!data.email || !data.otp) return;
    await this.emailService.sendOtpEmail(
      data.email,
      data.full_name,
      data.otp,
      data.expire_minutes,
      data.verification_url,
    );
  }

  private async handleForgotPassword(data: NotificationEventData) {
    if (!data.email || !data.otp) return;
    await this.emailService.sendForgotPasswordEmail(
      data.email,
      data.full_name,
      data.otp,
      data.reset_url,
      data.expire_minutes,
    );

    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'SECURITY_ALERT',
        notification_category: NotificationCategory.AUTH,
        title: 'Yêu cầu đặt lại mật khẩu',
        title_vi: 'Yêu cầu đặt lại mật khẩu',
        content: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString(
          'vi-VN',
        )}.`,
        content_vi: `Một yêu cầu đổi mật khẩu đã được gửi cho tài khoản của bạn lúc ${new Date().toLocaleTimeString(
          'vi-VN',
        )}.`,
        priority: 'HIGH',
        source_service: 'AUTH',
        action_type: 'NAVIGATE',
        action_url: '/settings',
      });
    }
  }

  private async handleLessonCompleted(data: NotificationEventData) {
    if (!data.user_id) return;
    const lessonTitle = data.lesson_title ? data.lesson_title : 'Bài học';
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'LESSON_COMPLETED',
      notification_category: NotificationCategory.COURSE,
      title: 'Hoàn thành bài học xuất sắc! 🎉',
      title_vi: 'Hoàn thành bài học xuất sắc! 🎉',
      content: `Chúc mừng bạn đã hoàn thành bài học "${lessonTitle}"!`,
      content_vi: `Chúc mừng bạn đã hoàn thành bài học "${lessonTitle}"!`,
      source_service: 'COURSE',
      source_id: data.lesson_id,
      action_type: 'NAVIGATE',
      action_url: data.course_id ? `/course/${data.course_id}` : '/courses',
      data: { course_id: data.course_id, lesson_id: data.lesson_id },
    });
  }

  private async handleToeicAttemptSubmitted(data: NotificationEventData) {
    if (!data.user_id) return;
    const totalScore =
      data.total_scaled_score !== undefined ? data.total_scaled_score : 0;
    const listeningScore =
      data.listening_scaled_score !== undefined
        ? data.listening_scaled_score
        : 0;
    const readingScore =
      data.reading_scaled_score !== undefined ? data.reading_scaled_score : 0;
    const speakingScore =
      typeof data.speaking_scaled_score === 'number'
        ? data.speaking_scaled_score
        : undefined;
    const writingScore =
      typeof data.writing_scaled_score === 'number'
        ? data.writing_scaled_score
        : undefined;
    const examTitle = data.exam_title || 'Bài thi TOEIC';
    const hasSw = speakingScore !== undefined || writingScore !== undefined;
    const swSuffix = hasSw
      ? `${speakingScore !== undefined ? `, Speaking: ${speakingScore}/200` : ''}${writingScore !== undefined ? `, Writing: ${writingScore}/200` : ''}`
      : '';
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'TOEIC_RESULT_READY',
      notification_category: NotificationCategory.EXAM,
      title: `Exam result ready: ${examTitle}`,
      title_vi: `Kết quả "${examTitle}" đã sẵn sàng! 📊`,
      content: `Score: ${totalScore}/990 (Listening: ${listeningScore}, Reading: ${readingScore}${swSuffix}). Open to view detailed feedback.`,
      content_vi: `Bạn đạt ${totalScore}/990 (Listening: ${listeningScore}, Reading: ${readingScore}${swSuffix}). Nhấn để xem chi tiết!`,
      source_service: 'EXAM',
      source_id: data.attempt_id,
      action_type: 'NAVIGATE',
      action_url:
        data.action_url ||
        (data.attempt_id ? `/exam-history/${data.attempt_id}` : '/exam-history'),
      priority: 'HIGH',
      data: {
        attempt_id: data.attempt_id,
        total_scaled_score: totalScore,
        listening_scaled_score: listeningScore,
        reading_scaled_score: readingScore,
        ...(speakingScore !== undefined
          ? { speaking_scaled_score: speakingScore }
          : {}),
        ...(writingScore !== undefined
          ? { writing_scaled_score: writingScore }
          : {}),
      },
    });
  }

  private async handleExamScoreUpdated(data: NotificationEventData) {
    const totalScore =
      data.total_scaled_score !== undefined ? data.total_scaled_score : 0;
    const listeningScore =
      data.listening_scaled_score !== undefined
        ? data.listening_scaled_score
        : 0;
    const readingScore =
      data.reading_scaled_score !== undefined ? data.reading_scaled_score : 0;
    const examTitle = data.exam_title || 'Bài thi TOEIC';
    const actionUrl = data.attempt_id
      ? `/exam-history/${data.attempt_id}`
      : '/exam-history';
    const scoreSummary = [
      `Nghe: ${listeningScore}/495`, `Đọc: ${readingScore}/495`,
      ...(typeof data.speaking_scaled_score === 'number' ? [`Nói: ${data.speaking_scaled_score}/200`] : []),
      ...(typeof data.writing_scaled_score === 'number' ? [`Viết: ${data.writing_scaled_score}/200`] : []),
    ].join('; ');
    const reviewContent = `Giáo viên đã chốt kết quả bài thi "${examTitle}". ${scoreSummary}.${data.teacher_feedback ? ` Nhận xét: ${data.teacher_feedback}` : ''}`;

    if (data.email) {
      try {
        const delivered = await this.emailService.sendExamScoreUpdatedEmail({
          userId: data.user_id,
          email: data.email,
          fullName: data.full_name || 'Học viên',
          examTitle,
          totalScore,
          listeningScore,
          readingScore,
          speakingScore: data.speaking_scaled_score,
          writingScore: data.writing_scaled_score,
          teacherFeedback: data.teacher_feedback,
          attemptId: data.attempt_id || '',
          appUrl: data.app_url,
        });
        await this.deliveryLogModel.create({
          user_id: data.user_id,
          recipient_email: data.email,
          channel: 'EMAIL',
          event_type: 'EXAM_SCORE_UPDATED',
          title: `📊 Cập nhật điểm bài thi TOEIC: ${examTitle}`,
          content: reviewContent,
          status: delivered ? 'DELIVERED' : 'SKIPPED',
          sent_at: new Date(),
        });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Lỗi gửi email';
        await this.deliveryLogModel.create({
          user_id: data.user_id,
          recipient_email: data.email,
          channel: 'EMAIL',
          event_type: 'EXAM_SCORE_UPDATED',
          title: `📊 Cập nhật điểm bài thi TOEIC: ${examTitle}`,
          content: reviewContent,
          status: 'FAILED',
          error_message: errorMsg,
          sent_at: new Date(),
        });
      }
    }

    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'EXAM_SCORE_UPDATED',
        notification_category: NotificationCategory.EXAM,
        title: 'Giáo viên đã chấm xong bài thi',
        title_vi: 'Giáo viên đã chấm xong bài thi',
        content: reviewContent,
        content_vi: reviewContent,
        source_service: 'EXAM',
        source_id: data.attempt_id,
        action_type: 'NAVIGATE',
        action_url: actionUrl,
        priority: 'HIGH',
        data: { attempt_id: data.attempt_id, speaking_scaled_score: data.speaking_scaled_score,
          writing_scaled_score: data.writing_scaled_score, event_id: data.event_id },
      });
    }
  }

  private async handleStudyReminder(data: NotificationEventData) {
    if (
      data.reminder_schedule_key &&
      (!data.user_id ||
        !(await this.preferencePolicy.isCurrentDailyReminder(
          data.user_id,
          data.reminder_schedule_key,
        )))
    ) {
      this.logger.log(`Skipped outdated study reminder for ${data.user_id}`);
      return;
    }
    if (data.email) {
      try {
        const delivered = await this.emailService.sendStudyReminderEmail(
          data.email,
          data.full_name || 'Học viên',
          data.reminder_time || '20:00',
          data.duration_minutes || 30,
          data.streak_days || 1,
          data.app_url,
          data.user_id,
        );
        await this.deliveryLogModel.create({
          user_id: data.user_id,
          recipient_email: data.email,
          channel: 'EMAIL',
          event_type: 'ON_TIME',
          title: `⏰ [${
            data.reminder_time || '20:00'
          }] Đã đến giờ học tiếng Anh hôm nay rồi! 🎯`,
          content: `Dành ra ${
            data.duration_minutes || 30
          } phút hôm nay để giữ vững phong độ và đạt mục tiêu TOEIC nhé!`,
          status: delivered ? 'DELIVERED' : 'SKIPPED',
          sent_at: new Date(),
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        this.logger.error(
          `Failed study reminder email for user ${data.user_id}: ${message}`,
        );
        throw err;
      }
    }
    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'DAILY_STUDY_REMINDER',
        notification_category: NotificationCategory.SYSTEM,
        title: `⏰ [${
          data.reminder_time || '20:00'
        }] Đã đến giờ học tiếng Anh hôm nay rồi! 🎯`,
        title_vi: `⏰ [${
          data.reminder_time || '20:00'
        }] Đã đến giờ học tiếng Anh hôm nay rồi! 🎯`,
        content: `Dành ra ${
          data.duration_minutes || 30
        } phút hôm nay để giữ vững phong độ và đạt mục tiêu TOEIC nhé!`,
        content_vi: `Dành ra ${
          data.duration_minutes || 30
        } phút hôm nay để giữ vững phong độ và đạt mục tiêu TOEIC nhé!`,
        source_service: 'SYSTEM',
        action_type: 'NAVIGATE',
        action_url: '/courses',
        priority: 'HIGH',
      });
    }
  }

  private async handleCourseStudyReminder(data: NotificationEventData) {
    const courseTitle = data.course_title || 'Khóa học';
    const type = data.reminder_type || 'ON_TIME';
    const violations = data.violation_count || 0;
    const actionUrl =
      data.app_url ||
      (data.course_id ? `/course/${data.course_id}` : '/courses');

    let title = `⏰ [${
      data.reminder_time || '20:00'
    }] Đã đến giờ học: ${courseTitle}! 🎯`;
    let content = `Đã đến giờ học theo lịch đăng ký của bạn cho khóa "${courseTitle}". Hãy vào học ngay để duy trì tiến độ nhé!`;
    let priority = 'NORMAL';

    if (type === 'LATE_WARNING') {
      title = `⚠️ Cảnh báo trễ học: Bạn đã muộn 15 phút (${courseTitle})`;
      content = `Bạn đã trễ 15 phút buổi học hôm nay và chưa xem bài giảng. Vi phạm tích lũy: ${violations}/5 lần. Nếu đủ 5 lần, chương học sẽ bị khóa và bạn phải thi lại chương trước!`;
      priority = 'HIGH';
    } else if (type === 'CHAPTER_LOCKED') {
      title = `🚫 Khóa chương học: Bạn đã vi phạm vắng học 5 lần (${courseTitle})`;
      content = `Chương ${
        data.locked_chapter_order || ''
      } của khóa "${courseTitle}" đã bị tạm khóa do bạn vắng học 5 buổi. Bạn cần làm lại bài kiểm tra của chương trước và đạt điểm sàn để mở khóa tiếp!`;
      priority = 'URGENT';
    } else if (type === 'WEEKLY_INACTIVE') {
      title = `📅 Nhắc nhở học tập cuối tuần: Khóa học ${courseTitle}`;
      content = `Tuần này bạn chưa xem video bài giảng nào cho khóa "${courseTitle}". Vi phạm tích lũy: ${violations}/5 lần. Hãy dành thời gian học ngay cuối tuần này nhé!`;
      priority = 'HIGH';
    }

    if (data.email) {
      try {
        const delivered = await this.emailService.sendStudyReminderEmail(
          data.email,
          data.full_name || 'Học viên',
          data.reminder_time || '20:00',
          data.duration_minutes || 30,
          data.streak_days || 1,
          actionUrl,
          data.user_id,
          'COURSE',
        );
        await this.deliveryLogModel.create({
          user_id: data.user_id,
          course_id: data.course_id,
          recipient_email: data.email,
          channel: 'EMAIL',
          event_type: type,
          title,
          content,
          violation_count: violations,
          status: delivered ? 'DELIVERED' : 'SKIPPED',
          sent_at: new Date(),
        });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Lỗi gửi email';
        await this.deliveryLogModel.create({
          user_id: data.user_id,
          course_id: data.course_id,
          recipient_email: data.email,
          channel: 'EMAIL',
          event_type: type,
          title,
          content,
          violation_count: violations,
          status: 'FAILED',
          error_message: errorMsg,
          sent_at: new Date(),
        });
        throw err;
      }
    }

    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'COURSE_STUDY_REMINDER',
        notification_category: NotificationCategory.SYSTEM,
        title,
        title_vi: title,
        content,
        content_vi: content,
        source_service: 'PROGRESS',
        source_id: data.course_id,
        action_type: 'NAVIGATE',
        action_url: data.course_id ? `/course/${data.course_id}` : '/courses',
        priority,
      });
    }
  }

  private async handleCourseTestGraded(data: NotificationEventData) {
    if (!data.user_id) return;
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_TEST_GRADED',
      notification_category: NotificationCategory.COURSE,
      title: 'Your course test has been graded',
      title_vi: 'Bài kiểm tra đã chấm xong',
      content: `Your course test result is ready: ${data.score}/100.`,
      content_vi: `Bài kiểm tra đã có đầy đủ điểm: ${data.score}/100. Bạn có thể mở khóa học để xem nhận xét.`,
      source_service: 'PROGRESS',
      source_id: data.course_id,
      action_type: 'NAVIGATE',
      action_url: data.course_id ? courseResultUrl(data.course_id, data.session_id) : '/courses',
      data: { course_id: data.course_id, session_id: data.session_id },
      priority: 'HIGH',
    });
  }

  private async handleCourseGradeAdjusted(data: NotificationEventData) {
    const comparison = gradingComparison(data.ai_score, data.teacher_score);
    if (!data.user_id || !data.course_id || typeof data.teacher_score !== 'number' || !Number.isFinite(data.teacher_score)) return;
    const skill = data.skill === 'SPEAKING' ? 'Speaking' : data.skill === 'WRITING' ? 'Writing' : 'bài kiểm tra';
    const content = `Giáo viên đã chốt điểm ${skill}: ${data.teacher_score}/100.${data.teacher_feedback ? ` Nhận xét: ${data.teacher_feedback}` : ''} Bấm để xem kết quả chi tiết.`;
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_GRADE_ADJUSTED',
      notification_category: NotificationCategory.COURSE,
      title: 'Your course test has been reviewed by a teacher',
      title_vi: `Giáo viên đã chấm xong ${skill}`,
      content: `Your teacher has finalized your course test grade: ${data.teacher_score}/100.${data.teacher_feedback ? ` Feedback: ${data.teacher_feedback}` : ''} Open the notification to view your result.`,
      content_vi: content,
      source_service: 'PROGRESS', source_type: 'COURSE_SKILL_REVIEW', source_id: data.submission_id,
      action_type: 'NAVIGATE', action_url: courseResultUrl(data.course_id, data.session_id),
      priority: 'HIGH',
      data: { course_id: data.course_id, session_id: data.session_id, submission_id: data.submission_id,
        skill: data.skill, ai_score: data.ai_score, teacher_score: data.teacher_score,
        delta_points: comparison.delta_points, threshold_points: comparison.threshold_points,
        review_revision: data.review_revision, opened_chapters_preserved: true, event_id: data.event_id },
    });
  }

  private async handleCourseChapterUnlocked(data: NotificationEventData) {
    if (!data.user_id) return;
    const actionUrl = data.course_id ? `/course/${data.course_id}` : '/courses';
    const order = data.unlocked_chapter_order
      ? `Chương ${data.unlocked_chapter_order}`
      : 'Chương học tiếp theo';

    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_CHAPTER_UNLOCKED',
      notification_category: NotificationCategory.COURSE,
      title: `🎉 Mở khóa thành công ${order}!`,
      title_vi: `🎉 Mở khóa thành công ${order}!`,
      content: `Chúc mừng bạn đã hoàn thành bài thi đạt yêu cầu! ${order} đã được mở khóa và số lần nhắc nhở đã được reset về 0/5. Hãy tiếp tục học tập tốt nhé!`,
      content_vi: `Chúc mừng bạn đã hoàn thành bài thi đạt yêu cầu! ${order} đã được mở khóa và số lần nhắc nhở đã được reset về 0/5. Hãy tiếp tục học tập tốt nhé!`,
      source_service: 'PROGRESS',
      source_id: data.course_id,
      action_type: 'NAVIGATE',
      action_url: actionUrl,
      priority: 'HIGH',
    });
  }

  private async handleStreakReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    const days = data.streak_days !== undefined ? data.streak_days : 0;
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'STREAK_REMINDER',
      notification_category: NotificationCategory.GAMIFICATION,
      title: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      title_vi: 'Đừng để mất chuỗi Streak hôm nay! 🔥',
      content: `Bạn đang giữ chuỗi Streak ${days} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      content_vi: `Bạn đang giữ chuỗi Streak ${days} ngày liên tiếp. Hãy học ngay 5 phút để giữ phong độ nhé!`,
      source_service: 'USER',
      action_type: 'NAVIGATE',
      action_url: '/practice',
      priority: 'HIGH',
    });
  }

  private async handleStreakUpdated(data: NotificationEventData) {
    if (!data.user_id) return;
    const days = data.streak_days !== undefined ? data.streak_days : 1;
    const isNewRecord = !!data.is_new_record;

    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'STREAK_UPDATED',
      notification_category: NotificationCategory.GAMIFICATION,
      title: isNewRecord
        ? `🏆 Phá kỷ lục Streak ${days} ngày! 🔥`
        : `🔥 Chuỗi học tập ${days} ngày liên tiếp!`,
      title_vi: isNewRecord
        ? `🏆 Phá kỷ lục Streak ${days} ngày! 🔥`
        : `🔥 Chuỗi học tập ${days} ngày liên tiếp!`,
      content: isNewRecord
        ? `Chúc mừng bạn đã lập kỷ lục chuỗi học tập mới với ${days} ngày liên tiếp! Hãy tiếp tục duy trì phong độ đỉnh cao này nhé! 💪`
        : `Tuyệt vời! Bạn vừa hoàn thành bài học và duy trì chuỗi Streak ${days} ngày liên tiếp. Cố gắng mỗi ngày nhé! 🚀`,
      content_vi: isNewRecord
        ? `Chúc mừng bạn đã lập kỷ lục chuỗi học tập mới với ${days} ngày liên tiếp! Hãy tiếp tục duy trì phong độ đỉnh cao này nhé! 💪`
        : `Tuyệt vời! Bạn vừa hoàn thành bài học và duy trì chuỗi Streak ${days} ngày liên tiếp. Cố gắng mỗi ngày nhé! 🚀`,
      data: {
        current_streak: days,
        is_new_record: isNewRecord,
        streak_freezes_left: data.streak_freezes_left,
      },
      source_service: 'USER',
      action_type: 'NAVIGATE',
      action_url: '/progress',
      priority: 'HIGH',
    });
  }

  private async handlePaymentSuccess(data: NotificationEventData) {
    if (data.email) {
      await this.emailService.sendPaymentSuccessEmail(
        data.email,
        data.full_name || 'Học Viên',
        data.plan_name,
        data.amount,
        data.billing_cycle,
        data.expires_at,
        data.app_url,
      );
    }

    const cycleName =
      data.billing_cycle === 'MONTHLY'
        ? '1 tháng'
        : data.billing_cycle === 'QUARTERLY'
        ? '3 tháng'
        : data.billing_cycle === 'YEARLY'
        ? '1 năm'
        : 'Trọn đời';

    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'PAYMENT_SUCCESS',
        notification_category: NotificationCategory.SUBSCRIPTION,
        title: '👑 Kích hoạt gói LingoSphere Premium thành công!',
        title_vi: '👑 Kích hoạt gói LingoSphere Premium thành công!',
        content: `Chúc mừng bạn đã nâng cấp thành công gói Premium (${cycleName}). Toàn bộ khóa học, đề thi TOEIC và quyền lợi AI đã được mở khóa!`,
        content_vi: `Chúc mừng bạn đã nâng cấp thành công gói Premium (${cycleName}). Toàn bộ khóa học, đề thi TOEIC và quyền lợi AI đã được mở khóa!`,
        priority: 'HIGH',
        data: {
          plan_slug: data.plan_slug,
          billing_cycle: data.billing_cycle,
          amount: data.amount,
          expires_at: data.expires_at,
        },
        source_service: 'USER',
        action_type: 'NAVIGATE',
        action_url: '/courses',
      });
    }

    await this.inAppNotificationService.createNotification({
      recipient_id: 'ALL_ADMINS',
      recipient_type: 'ADMIN',
      notification_type: 'SUBSCRIPTION_PURCHASED',
      notification_category: NotificationCategory.SUBSCRIPTION,
      title: '👑 Học viên đăng ký gói Premium',
      title_vi: '👑 Học viên đăng ký gói Premium',
      content: `Học viên ${
        data.full_name || data.email || 'Học viên'
      } vừa đăng ký gói ${data.plan_name || 'Premium'} (${cycleName} - ${Number(
        data.amount || 0,
      ).toLocaleString('vi-VN')} đ).`,
      content_vi: `Học viên ${
        data.full_name || data.email || 'Học viên'
      } vừa đăng ký gói ${data.plan_name || 'Premium'} (${cycleName} - ${Number(
        data.amount || 0,
      ).toLocaleString('vi-VN')} đ).`,
      priority: 'HIGH',
      source_service: 'USER',
      action_type: 'NAVIGATE',
      action_url: '/users',
      data: {
        plan_slug: data.plan_slug,
        billing_cycle: data.billing_cycle,
        amount: data.amount,
        user_id: data.user_id,
        email: data.email,
        full_name: data.full_name,
      },
    });
  }

  private async handleCoursePurchaseSuccess(data: NotificationEventData) {
    const courseNames = data.course_names || 'Khóa học LingoSphere';
    const formattedAmount = Number(data.amount || 0).toLocaleString('vi-VN');

    if (data.email) {
      await this.emailService.sendCoursePurchaseSuccessEmail(
        data.email,
        data.full_name || 'Học viên',
        data.order_code || 'LS',
        courseNames,
        data.amount || 0,
        data.app_url,
      );
    }

    if (data.user_id && !data.skip_in_app) {
      await this.inAppNotificationService.createNotification({
        recipient_id: data.user_id,
        notification_type: 'PAYMENT_SUCCESS',
        notification_category: NotificationCategory.COURSE,
        title: '🎓 Thanh toán khóa học thành công!',
        title_vi: '🎓 Thanh toán khóa học thành công!',
        content: `Đơn hàng #${
          data.order_code || ''
        } (${formattedAmount} đ) đã được xác nhận. Khóa học "${courseNames}" đã được mở khóa toàn bộ!`,
        content_vi: `Đơn hàng #${
          data.order_code || ''
        } (${formattedAmount} đ) đã được xác nhận. Khóa học "${courseNames}" đã được mở khóa toàn bộ!`,
        priority: 'HIGH',
        data: {
          order_code: data.order_code,
          course_names: courseNames,
          amount: data.amount,
        },
        source_service: 'COURSE',
        action_type: 'NAVIGATE',
        action_url:
          data.course_ids?.length === 1
            ? `/course/${data.course_ids[0]}`
            : '/courses',
      });
    }

    await this.inAppNotificationService.createNotification({
      recipient_id: 'ALL_ADMINS',
      recipient_type: 'ADMIN',
      notification_type: 'COURSE_ORDER_COMPLETED',
      notification_category: NotificationCategory.COURSE,
      title: '🎓 Học viên mua khóa học thành công',
      title_vi: '🎓 Học viên mua khóa học thành công',
      content: `Học viên ${
        data.full_name || data.email || 'Học viên'
      } vừa thanh toán thành công khóa học "${courseNames}" (Đơn #${
        data.order_code || ''
      } - ${formattedAmount} đ).`,
      content_vi: `Học viên ${
        data.full_name || data.email || 'Học viên'
      } vừa thanh toán thành công khóa học "${courseNames}" (Đơn #${
        data.order_code || ''
      } - ${formattedAmount} đ).`,
      priority: 'HIGH',
      source_service: 'COURSE',
      source_id: data.order_code,
      action_type: 'NAVIGATE',
      action_url: '/courses',
      data: {
        order_code: data.order_code,
        course_names: courseNames,
        amount: data.amount,
        user_id: data.user_id,
        email: data.email,
        full_name: data.full_name,
      },
    });
  }

  private async handleCourseEnrolled(data: NotificationEventData) {
    if (!data.user_id) return;
    const courseTitle = data.course_title || 'Khóa học TOEIC';

    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_UPDATE',
      notification_category: NotificationCategory.COURSE,
      title: '🎉 Đăng ký khóa học thành công!',
      title_vi: '🎉 Đăng ký khóa học thành công!',
      content: `Chúc mừng bạn đã ghi danh khóa học "${courseTitle}". Hãy bắt đầu bài học đầu tiên ngay nhé!`,
      content_vi: `Chúc mừng bạn đã ghi danh khóa học "${courseTitle}". Hãy bắt đầu bài học đầu tiên ngay nhé!`,
      source_service: 'COURSE',
      source_id: data.course_id,
      action_type: 'NAVIGATE',
      action_url: data.course_id ? `/course/${data.course_id}` : '/courses',
    });
  }

  private async handleCourseQnAQuestion(data: NotificationEventData) {
    if (!data.user_id) return;
    const courseTitle = data.course_title || 'Khóa học';
    const questionTitle = data.question_title || 'Câu hỏi mới';
    const authorName = data.author_name || 'Học viên';

    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_QNA_QUESTION',
      notification_category: NotificationCategory.COURSE,
      title: `Câu hỏi mới trong khóa "${courseTitle}"`,
      title_vi: `Câu hỏi mới trong khóa "${courseTitle}"`,
      content: `${authorName} vừa đặt câu hỏi: "${questionTitle}".`,
      content_vi: `${authorName} vừa đặt câu hỏi: "${questionTitle}".`,
      source_service: 'COURSE',
      source_id: data.qna_id || data.course_id,
      action_type: 'NAVIGATE',
      action_url: data.action_url || '/course-qna',
      priority: 'HIGH',
    });
  }

  private async handleCourseQnAAnswered(data: NotificationEventData) {
    if (!data.user_id) return;
    const courseTitle = data.course_title || 'Khóa học';
    const questionTitle = data.question_title || 'câu hỏi của bạn';
    const authorName = data.author_name || 'Giảng viên';

    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'COURSE_QNA_ANSWERED',
      notification_category: NotificationCategory.COURSE,
      title: `${authorName} đã giải đáp câu hỏi của bạn`,
      title_vi: `${authorName} đã giải đáp câu hỏi của bạn`,
      content: `Câu hỏi "${questionTitle}" trong khóa "${courseTitle}" đã có phản hồi mới.`,
      content_vi: `Câu hỏi "${questionTitle}" trong khóa "${courseTitle}" đã có phản hồi mới.`,
      source_service: 'COURSE',
      source_id: data.qna_id || data.course_id,
      action_type: 'NAVIGATE',
      action_url: data.action_url || (data.course_id ? `/course/${data.course_id}` : '/courses'),
      priority: 'HIGH',
    });
  }

  private async handleSrsDueReminder(data: NotificationEventData) {
    if (!data.user_id) return;
    const dueCount = data.due_count !== undefined ? data.due_count : 0;
    await this.inAppNotificationService.createNotification({
      recipient_id: data.user_id,
      notification_type: 'SRS_DUE_REMINDER',
      notification_category: NotificationCategory.VOCABULARY,
      title: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      title_vi: 'Đã đến giờ ôn tập từ vựng Spaced Repetition! 🧠',
      content: `Bạn có ${dueCount} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      content_vi: `Bạn có ${dueCount} từ vựng cần ôn tập hôm nay để củng cố trí nhớ dài hạn. Hãy vào ôn ngay nhé!`,
      source_service: 'VOCABULARY',
      action_type: 'NAVIGATE',
      action_url: '/vocabulary',
      priority: 'HIGH',
    });
  }
}
