/** Interactive Practice Writing only; Course/Exam keep their grading policy. */
export const PRACTICE_WRITING_AI_BUDGET_MS = 50_000;
// Leave time for AI Service to persist its outcome before the caller gives up.
export const PRACTICE_WRITING_REQUEST_TIMEOUT_MS = 55_000;
export const WRITING_RETRY_BURST_LIMIT = 3;
export const WRITING_RETRY_COOLDOWN_MS = 2 * 60_000;
export const WRITING_AI_UNAVAILABLE_MESSAGE =
  'Dịch vụ chấm AI đang bận hoặc phản hồi quá lâu. Bài viết đã được lưu, chưa tính điểm. Bạn có thể bấm “AI chấm lại” để thử lại.';
export const WRITING_RETRY_LIMIT_MESSAGE =
  'Lượt này vừa thử chấm 3 lần liên tiếp nhưng dịch vụ AI chưa phản hồi. Bài viết vẫn được lưu; vui lòng chờ khoảng 2 phút rồi bấm “AI chấm lại”.';
