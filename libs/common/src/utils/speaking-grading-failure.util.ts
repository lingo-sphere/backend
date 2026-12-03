export function speakingGradingFailure(code = '', background = false) {
  const evidence = /(?:AUDIO_REVIEW_REQUIRED|TASK_REVIEW_REQUIRED|RECOGNITION_UNCERTAIN|NO_RECOGNIZABLE_SPEECH)/.test(code);
  const invalidAudio = /^(?:AUDIO_(?:INVALID|SIZE_INVALID|DECODE_FAILED|TOO_LONG)|AZURE_REFERENCE_REQUIRED)$/.test(code);
  const structure = /(?:EVIDENCE_INVALID|ERRORS_MISSING|LANGUAGE_BAND|RESULT_INVALID|ASSESSMENT_UNRESOLVED|TURN_MISSING)/.test(code);
  const transient = /(?:PROVIDER|UNAVAILABLE|TIMEOUT|TIMED_OUT|BUDGET|BUSY|OVERLOAD|RATE_LIMIT|503|429)/.test(code);
  return {
    category: evidence ? 'EVIDENCE_REVIEW' : invalidAudio ? 'AUDIO_INPUT' : structure ? 'RESULT_VALIDATION' : transient ? 'PROVIDER_TRANSIENT' : 'UNKNOWN',
    retryable: !evidence && !invalidAudio && (structure ? background : transient),
    message: evidence
      ? 'Chưa nhận diện đủ lời nói đáng tin cậy để kết luận điểm. Bản thu đã được giữ; bạn có thể nhờ giáo viên nghe kiểm tra. Đây chưa phải điểm 0.'
      : invalidAudio
        ? 'Bản thu hoặc văn bản tham chiếu chưa hợp lệ để chấm. Bài chưa có điểm; hãy kiểm tra bản thu hoặc nhờ giáo viên hỗ trợ.'
        : structure
          ? 'AI chưa trả đủ kết quả chấm hợp lệ sau khi kiểm tra. Bản thu vẫn được giữ và bài chưa được ghi điểm; bạn có thể nhờ giáo viên hỗ trợ.'
          : 'Dịch vụ chấm nói tạm thời chưa hoàn tất. Bản thu đã lưu và bài chưa được ghi điểm; có thể thử chấm lại hoặc nhờ giáo viên hỗ trợ.',
  };
}

export function speakingRetryPlan(code: string, attempt: number, background: boolean, now = Date.now(), jitter = Math.random()) {
  const failure = speakingGradingFailure(code, background);
  const retry = failure.retryable && background && attempt < 3;
  return { ...failure, retry, next_grading_at: retry
    ? new Date(now + 5000 * 2 ** Math.max(0, attempt - 1) + Math.floor(Math.max(0, Math.min(1, jitter)) * 1000)) : null };
}
