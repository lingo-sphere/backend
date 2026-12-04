export function courseGradingRetry(
  code: string,
  attempt: number,
  now = Date.now(),
) {
  const needsReview =
    /COURSE_AUDIO_REVIEW_REQUIRED|COURSE_TASK_REVIEW_REQUIRED|COURSE_AZURE_EVIDENCE_REQUIRED|COURSE_ACOUSTIC_SCORE_MISMATCH|COURSE_INPUT_CONFLICT|SPEAKING_AUDIO_REVIEW_REQUIRED|SPEAKING_LANGUAGE_EVIDENCE_INVALID|AZURE_RESULT_INVALID/.test(
      code,
    ) ||
    (attempt >= 3 &&
      /ASSESSMENT_UNRESOLVED|TASK_ASSESSMENT|INPUT_CONFLICT/.test(code));
  return {
    status: needsReview ? 'REVIEW_REQUIRED' : 'PENDING',
    grading_retry_count: attempt,
    grading_error_code: code,
    next_grading_at: needsReview
      ? null
      : new Date(
          now +
            Math.min(
              900000,
              30000 * 2 ** Math.min(5, Math.max(0, attempt - 1)),
            ),
        ),
    grading_error: needsReview
      ? 'Bài đã nộp đang chờ xác minh bằng chứng chấm. Chưa có điểm hợp lệ; kết quả bài thi tiếp tục ở trạng thái chờ.'
      : 'Bài đã được lưu và đang chờ hệ thống hoàn tất chấm, xác thực điểm. Hệ thống sẽ tự thử lại và cập nhật kết quả.',
  };
}
