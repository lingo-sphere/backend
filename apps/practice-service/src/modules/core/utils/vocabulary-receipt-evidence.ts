import { BadRequestException } from '@nestjs/common';
import { practiceDay, practiceDayStart } from './practice-period';
export function vocabularyReceiptEvidence(event: any) {
  if (
    !event ||
    event.event_id !== `vocabulary:${event.session_id}` ||
    !/^[a-f\d]{24}$/i.test(event.session_id || '') ||
    !event.user_id ||
    !['LEARN_NEW', 'REVIEW'].includes(event.session_type)
  )
    throw new BadRequestException('Sự kiện vocabulary không hợp lệ');
  for (const key of [
    'duration_seconds',
    'vocab_reviewed',
    'quiz_attempts',
    'quiz_correct',
    'self_ratings',
  ]) {
    if (!Number.isInteger(event[key]) || event[key] < 0)
      throw new BadRequestException('Số liệu vocabulary không hợp lệ');
  }
  if (event.quiz_correct > event.quiz_attempts)
    throw new BadRequestException('Số câu đúng không hợp lệ');
  const day = practiceDayStart(event.study_date);
  const timestamp = event.completed_at || event.timestamp;
  const occurred_at = timestamp ? new Date(timestamp) : day;
  if (
    !Number.isFinite(occurred_at.getTime()) ||
    practiceDay(occurred_at) !== event.study_date
  )
    throw new BadRequestException('Ngày sự kiện vocabulary không khớp');
  return {
    occurred_at,
    event: { ...event },
    evidence_precision: timestamp ? 'TIMESTAMP' : 'DAY',
  };
}
