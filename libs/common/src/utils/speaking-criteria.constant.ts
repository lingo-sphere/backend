// Khai báo danh sách tiêu chí và định dạng bài tập Speaking dùng chung toàn hệ thống.
export const SPEAKING_CRITERIA = [
  'pronunciation',
  'fluency',
  'grammatical_accuracy',
  'lexical_resource',
  'task_achievement',
  'naturalness',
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
