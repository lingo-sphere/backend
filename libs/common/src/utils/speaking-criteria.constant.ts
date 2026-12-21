// Khai báo danh sách tiêu chí và định dạng bài tập Speaking dùng chung toàn hệ thống.
export const SPEAKING_CRITERIA = [
  'pronunciation', // Phát âm: độ rõ âm, trọng âm và mức dễ hiểu.
  'fluency', // Độ lưu loát: tốc độ, nhịp nói và ngắt nghỉ.
  'grammatical_accuracy', // Độ chính xác ngữ pháp.
  'lexical_resource', // Vốn từ và cách dùng từ phù hợp.
  'task_achievement', // Đáp ứng nhiệm vụ; bài đọc theo mẫu là độ khớp văn bản gốc.
  'naturalness', // Mức độ tự nhiên trong diễn đạt.
] as const;

export const SPEAKING_TYPES = [
  'READ_ALOUD',
  'REPEAT_AFTER_AUDIO',
  'SHADOW_SPEAKING',
  'SHORT_DIALOGUE',
  'DESCRIBE_PICTURE',
  'ANSWER_QUESTION',
  'RESPOND_USING_INFORMATION',
  'OPINION_RESPONSE',
] as const;
