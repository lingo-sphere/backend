export function courseGradingRetry(
  code: string,
  attempt: number,
  now = Date.now(),
) {
  return {
    status: 'PENDING',
    grading_retry_count: attempt,
    grading_error_code: code,
    next_grading_at: new Date(
      now + Math.min(900000, 30000 * 2 ** Math.min(5, Math.max(0, attempt - 1))),
    ),
    grading_error: 'Bài đã được lưu. Hệ thống đang tự thử chấm lại bằng AI và sẽ cập nhật điểm khóa học khi hoàn tất.',
  };
}
