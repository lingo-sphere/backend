// Nhận diện phiên bản lịch nhắc học để bỏ qua message được tạo trước khi người dùng đổi lịch.
export interface StudyReminderSettings {
  is_reminder_enabled?: boolean;
  reminder_time?: string;
  reminder_days?: string[];
  reminder_timezone?: string;
  study_duration_minutes?: number;
}

export function studyReminderScheduleKey(
  settings: StudyReminderSettings,
): string {
  const days = settings.reminder_days || [];
  const everyDay =
    days.length === 0 ||
    days.some((day) => ['ALL', 'daily', 'everyday'].includes(day));
  return JSON.stringify([
    settings.is_reminder_enabled === true,
    settings.reminder_time,
    everyDay ? 'ALL' : [...new Set(days)].sort(),
    settings.reminder_timezone || 'Asia/Ho_Chi_Minh',
    settings.study_duration_minutes,
  ]);
}
