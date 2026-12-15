/** Interactive Practice Writing only; Course/Exam keep their grading policy. */
export const PRACTICE_WRITING_AI_BUDGET_MS = 25_000;
// Leave time for AI Service to persist its outcome before the caller gives up.
export const PRACTICE_WRITING_REQUEST_TIMEOUT_MS = 30_000;
export const WRITING_AI_UNAVAILABLE_MESSAGE =
  'Dịch vụ chấm AI đang bận hoặc phản hồi quá lâu. Bài viết đã được lưu, chưa tính điểm. Bạn có thể bấm “Thử chấm lại” trong Lịch sử.';
export const WRITING_RETRY_LIMIT_MESSAGE =
  'Lượt này đã thử chấm 3 lần nhưng chưa có kết quả. Bài viết vẫn được lưu; hãy chọn “Nhờ giáo viên” để được hỗ trợ.';
