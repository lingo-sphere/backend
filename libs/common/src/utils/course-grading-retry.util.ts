export function courseGradingRetry(
  code: string,
  attempt: number,
  now = Date.now(),
) {
  if (code === 'COURSE_INPUT_CONFLICT') {
    return {
      status: 'REVIEW_REQUIRED', grading_owner: 'TEACHER', grading_retry_count: attempt,
      grading_error_code: code, next_grading_at: null,
      teacher_handoff_reason: code, teacher_queue_entered_at: new Date(now),
      grading_error: 'Bài nộp đã được giữ nguyên nhưng dữ liệu chấm không khớp với lần trước. Bài chưa có điểm và cần giáo viên kiểm tra; hệ thống đã dừng tự thử lại.',
    };
  }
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
