// Bộ chuyển đổi dữ liệu hoạt động học tập, thanh toán và gói cước sang định dạng nhật ký Dashboard Admin.

export interface AdminActivityProfileRef {
  user_id: string;
  full_name?: string;
  email?: string;
  avatar_url?: string;
}

export interface AdminActivityPlanRef {
  _id: { toString(): string };
  name_vi?: string;
  name_en?: string;
}

export interface LeanBehaviorRecord {
  _id: { toString(): string };
  user_id: string;
  event_type: string;
  event_data?: Record<string, unknown>;
  platform?: string;
  created_at?: Date;
}

export interface LeanSubscriptionRecord {
  _id: { toString(): string };
  user_id: string;
  plan_id?: { toString(): string } | string;
  price_paid?: number;
  payment_id?: string;
  payment_method?: string;
  quota_snapshot?: Record<string, unknown>;
  started_at?: Date;
  created_at?: Date;
}

export interface LeanPaymentOrderRecord {
  _id: { toString(): string };
  order_code: string;
  user_id: string;
  order_type: string;
  plan_slug?: string;
  amount: number;
  paid_at?: Date;
  created_at?: Date;
}

export interface AdminActivityLogItem {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string | null;
  actionType: string;
  actionNameVi: string;
  actionNameEn: string;
  detail: string;
  resultValue: string | null;
  platform: string;
  timestamp: Date;
}

interface ActivityLabelMetadata {
  actionType: string;
  actionNameVi: string;
  actionNameEn: string;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const ACTIVITY_EVENT_METADATA: Record<string, ActivityLabelMetadata> = {
  TOEIC_ATTEMPT_SUBMITTED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Hoàn thành bài thi TOEIC',
    actionNameEn: 'Completed TOEIC exam',
  },
  EXAM_COMPLETED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Hoàn thành bài thi TOEIC',
    actionNameEn: 'Completed TOEIC exam',
  },
  EXAM_PASS: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Hoàn thành bài thi TOEIC',
    actionNameEn: 'Completed TOEIC exam',
  },
  USER_PLACEMENT_COMPLETED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Hoàn thành bài đánh giá đầu vào',
    actionNameEn: 'Completed placement test',
  },
  VOCABULARY_SESSION_COMPLETED: {
    actionType: 'VOCAB_STUDY',
    actionNameVi: 'Hoàn thành phiên học từ vựng',
    actionNameEn: 'Completed vocabulary session',
  },
  SRS_REVIEW_COMPLETED: {
    actionType: 'VOCAB_STUDY',
    actionNameVi: 'Ôn tập thẻ ghi nhớ SRS',
    actionNameEn: 'Completed SRS review',
  },
  SPEAKING_COMPLETED: {
    actionType: 'SPEAKING_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện Nói',
    actionNameEn: 'Completed speaking practice',
  },
  SPEAKING_SUBMITTED: {
    actionType: 'SPEAKING_PRACTICE',
    actionNameVi: 'Nộp bài luyện Nói',
    actionNameEn: 'Submitted speaking practice',
  },
  PRONUNCIATION_COMPLETED: {
    actionType: 'SPEAKING_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện phát âm',
    actionNameEn: 'Completed pronunciation practice',
  },
  WRITING_COMPLETED: {
    actionType: 'WRITING_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện Viết',
    actionNameEn: 'Completed writing practice',
  },
  WRITING_SUBMITTED: {
    actionType: 'WRITING_PRACTICE',
    actionNameVi: 'Nộp bài luyện Viết',
    actionNameEn: 'Submitted writing practice',
  },
  LISTENING_COMPLETED: {
    actionType: 'LISTENING_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện Nghe',
    actionNameEn: 'Completed listening practice',
  },
  READING_COMPLETED: {
    actionType: 'READING_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện Đọc',
    actionNameEn: 'Completed reading practice',
  },
  GRAMMAR_COMPLETED: {
    actionType: 'GRAMMAR_PRACTICE',
    actionNameVi: 'Hoàn thành bài luyện Ngữ pháp',
    actionNameEn: 'Completed grammar practice',
  },
  LESSON_COMPLETED: {
    actionType: 'LESSON_COMPLETE',
    actionNameVi: 'Hoàn thành bài học khóa học',
    actionNameEn: 'Completed course lesson',
  },
  LESSON_COMPLETE: {
    actionType: 'LESSON_COMPLETE',
    actionNameVi: 'Hoàn thành bài học khóa học',
    actionNameEn: 'Completed course lesson',
  },
  MODULE_COMPLETED: {
    actionType: 'COURSE_COMPLETE',
    actionNameVi: 'Hoàn thành chương học',
    actionNameEn: 'Completed course module',
  },
  MODULE_COMPLETE: {
    actionType: 'COURSE_COMPLETE',
    actionNameVi: 'Hoàn thành chương học',
    actionNameEn: 'Completed course module',
  },
  COURSE_COMPLETED: {
    actionType: 'COURSE_COMPLETE',
    actionNameVi: 'Hoàn thành khóa học',
    actionNameEn: 'Completed course',
  },
  COURSE_COMPLETE: {
    actionType: 'COURSE_COMPLETE',
    actionNameVi: 'Hoàn thành khóa học',
    actionNameEn: 'Completed course',
  },
  CHALLENGE_TEST_PASSED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Vượt qua bài kiểm tra thử thách',
    actionNameEn: 'Passed challenge test',
  },
  POST_MINI_TEST_COMPLETED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Hoàn thành bài kiểm tra cuối chương',
    actionNameEn: 'Completed module mini test',
  },
  CHALLENGE_PASSED: {
    actionType: 'TOEIC_TEST',
    actionNameVi: 'Vượt qua bài kiểm tra đánh giá',
    actionNameEn: 'Passed assessment test',
  },
  DAILY_STREAK: {
    actionType: 'ACTIVITY',
    actionNameVi: 'Duy trì chuỗi học liên tiếp',
    actionNameEn: 'Maintained study streak',
  },
  ACHIEVEMENT: {
    actionType: 'ACTIVITY',
    actionNameVi: 'Mở khóa thành tích mới',
    actionNameEn: 'Unlocked new achievement',
  },
  DAILY_LOGIN: {
    actionType: 'ACTIVITY',
    actionNameVi: 'Điểm danh học tập hằng ngày',
    actionNameEn: 'Daily learning check-in',
  },
  PRACTICE_COMPLETED: {
    actionType: 'PRACTICE_COMPLETE',
    actionNameVi: 'Hoàn thành bài luyện tập',
    actionNameEn: 'Completed practice exercise',
  },
  PRACTICE_COMPLETE: {
    actionType: 'PRACTICE_COMPLETE',
    actionNameVi: 'Hoàn thành bài luyện tập',
    actionNameEn: 'Completed practice exercise',
  },
};

const DEFAULT_ACTIVITY_META: ActivityLabelMetadata = {
  actionType: 'ACTIVITY',
  actionNameVi: 'Hoạt động học tập',
  actionNameEn: 'Learning activity',
};

export function getVietnamTodayBounds(nowMs: number = Date.now()): {
  todayVn: string;
  dayStartUtc: Date;
} {
  const todayVn = new Date(nowMs + VN_OFFSET_MS).toISOString().split('T')[0];
  const dayStartUtc = new Date(`${todayVn}T00:00:00.000+07:00`);
  return { todayVn, dayStartUtc };
}

function resolveUserIdentity(
  userId: string,
  profile?: AdminActivityProfileRef,
) {
  const trimmedName = profile?.full_name?.trim();
  const trimmedEmail = profile?.email?.trim() ?? '';
  return {
    userName:
      trimmedName && trimmedName.length > 0
        ? trimmedName
        : trimmedEmail || userId,
    userEmail: trimmedEmail,
    userAvatar: profile?.avatar_url?.trim() || null,
  };
}

function formatVndAmount(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function extractResultValue(eventData: Record<string, unknown>): string | null {
  const rawScore = eventData.score;
  if (typeof rawScore === 'string' && rawScore.trim().length > 0) {
    return rawScore.trim();
  }
  if (typeof rawScore === 'number' && Number.isFinite(rawScore)) {
    return `${rawScore}`;
  }
  const rawPercent = eventData.score_percent;
  if (typeof rawPercent === 'number' && Number.isFinite(rawPercent)) {
    return `${Math.round(rawPercent)}%`;
  }
  const rawPlacement = eventData.placement_test_score;
  if (typeof rawPlacement === 'number' && Number.isFinite(rawPlacement)) {
    return `${rawPlacement}`;
  }
  return null;
}

export function mapBehaviorToActivity(
  record: LeanBehaviorRecord,
  profile?: AdminActivityProfileRef,
): AdminActivityLogItem {
  const identity = resolveUserIdentity(record.user_id, profile);
  const eventData =
    record.event_data && typeof record.event_data === 'object'
      ? record.event_data
      : {};
  const meta = ACTIVITY_EVENT_METADATA[record.event_type] ?? DEFAULT_ACTIVITY_META;

  return {
    id: `beh:${record._id.toString()}`,
    userId: record.user_id,
    userName: identity.userName,
    userEmail: identity.userEmail,
    userAvatar: identity.userAvatar,
    actionType: meta.actionType,
    actionNameVi:
      typeof eventData.title_vi === 'string' &&
      eventData.title_vi.trim().length > 0
        ? eventData.title_vi.trim()
        : meta.actionNameVi,
    actionNameEn:
      typeof eventData.title_en === 'string' &&
      eventData.title_en.trim().length > 0
        ? eventData.title_en.trim()
        : meta.actionNameEn,
    detail: typeof eventData.detail === 'string' ? eventData.detail.trim() : '',
    resultValue: extractResultValue(eventData),
    platform: record.platform?.trim() || 'WEB',
    timestamp:
      record.created_at instanceof Date
        ? record.created_at
        : new Date(record.created_at ?? Date.now()),
  };
}

export function mapSubscriptionToActivity(
  record: LeanSubscriptionRecord,
  plan?: AdminActivityPlanRef,
  profile?: AdminActivityProfileRef,
): AdminActivityLogItem {
  const identity = resolveUserIdentity(record.user_id, profile);
  const snapshotPlanName =
    record.quota_snapshot && typeof record.quota_snapshot.plan_name === 'string'
      ? record.quota_snapshot.plan_name.trim()
      : '';
  const planNameVi = snapshotPlanName || plan?.name_vi?.trim() || 'Gói VIP';
  const planNameEn = plan?.name_en?.trim() || snapshotPlanName || 'VIP Plan';
  const pricePaid =
    typeof record.price_paid === 'number' && record.price_paid > 0
      ? record.price_paid
      : 0;
  const timestampSource = record.started_at ?? record.created_at ?? new Date();

  return {
    id: `sub:${record._id.toString()}`,
    userId: record.user_id,
    userName: identity.userName,
    userEmail: identity.userEmail,
    userAvatar: identity.userAvatar,
    actionType: 'PREMIUM_UPGRADE',
    actionNameVi: `Kích hoạt ${planNameVi}`,
    actionNameEn: `Activated ${planNameEn}`,
    detail: record.payment_method?.trim() || '',
    resultValue: pricePaid > 0 ? formatVndAmount(pricePaid) : 'VIP',
    platform: 'WEB',
    timestamp:
      timestampSource instanceof Date
        ? timestampSource
        : new Date(timestampSource),
  };
}

export function mapPaidOrderToActivity(
  record: LeanPaymentOrderRecord,
  profile?: AdminActivityProfileRef,
): AdminActivityLogItem {
  const identity = resolveUserIdentity(record.user_id, profile);
  const isCourse = record.order_type === 'COURSE';
  const timestampSource = record.paid_at ?? record.created_at ?? new Date();

  return {
    id: `order:${record._id.toString()}`,
    userId: record.user_id,
    userName: identity.userName,
    userEmail: identity.userEmail,
    userAvatar: identity.userAvatar,
    actionType: isCourse ? 'COURSE_PURCHASE' : 'PREMIUM_UPGRADE',
    actionNameVi: isCourse ? 'Thanh toán khóa học' : 'Thanh toán gói VIP',
    actionNameEn: isCourse ? 'Purchased course' : 'Paid VIP subscription',
    detail: record.order_code,
    resultValue: record.amount > 0 ? formatVndAmount(record.amount) : null,
    platform: 'WEB',
    timestamp:
      timestampSource instanceof Date
        ? timestampSource
        : new Date(timestampSource),
  };
}

export function mergeRecentActivities(
  items: AdminActivityLogItem[],
  limit: number = 30,
): AdminActivityLogItem[] {
  return [...items]
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
    .slice(0, limit);
}
