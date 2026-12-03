export function writingLengthFacts(task: { student_submission: string; min_words?: number; max_words?: number }) {
  const count = task.student_submission.trim().split(/\s+/).filter(Boolean).length;
  const minimum = task.min_words || 0, maximum = task.max_words || 0;
  return { word_count: count, min_words: minimum, max_words: maximum,
    length_status: minimum > 0 && count < minimum ? 'BELOW_MINIMUM' : maximum > 0 && count > maximum ? 'ABOVE_MAXIMUM' : 'WITHIN_RANGE' };
}

/** Guard explicit numerical-length claims; do not confuse language quality with word count. */
export function writingLengthClaimConflict(task: Parameters<typeof writingLengthFacts>[0], comments: string[]) {
  if (writingLengthFacts(task).length_status !== 'WITHIN_RANGE') return false;
  const text = comments.join('\n').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase();
  return /(?:chua|khong)\s+(?:dat|du)\s+(?:do dai|so tu|muc toi thieu)|(?:chua du|khong du|thieu)\s+(?:so luong\s+)?\d+\s*tu|duoi\s+(?:muc\s+)?(?:toi thieu|\d+\s*tu)|(?:vuot qua|qua)\s+(?:do dai|so tu|gioi han)\s+(?:toi da|cho phep)/u.test(text);
}
