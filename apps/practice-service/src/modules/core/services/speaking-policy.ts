import { BadRequestException } from '@nestjs/common';
import { dialogueRubric } from '@libs/common/src/utils/speaking-dialogue-grading.util';

export function speakingAudio(input: { audio_data?: string; mime_type?: string }) {
  const value = input.audio_data;
  if (typeof value !== 'string' || value.length > 12 * 1024 * 1024) throw new BadRequestException('Thiếu audio hoặc bản thu quá lớn');
  const dataUrl = value.startsWith('data:') ? value.match(/^data:([^,]+);base64,([\s\S]+)$/) : null;
  if (value.startsWith('data:') && !dataUrl) throw new BadRequestException('Dữ liệu bản thu không hợp lệ');
  const mime = (input.mime_type || dataUrl?.[1] || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (!['audio/webm', 'audio/mp4', 'audio/m4a', 'audio/wav', 'audio/x-wav', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/opus'].includes(mime))
    throw new BadRequestException('Định dạng ghi âm không được hỗ trợ');
  if (dataUrl && dataUrl[1].split(';')[0].toLowerCase() !== mime) throw new BadRequestException('Định dạng khai báo không khớp bản thu');
  const base64 = (dataUrl ? dataUrl[2] : value).replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new BadRequestException('Dữ liệu audio không phải base64 hợp lệ');
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length < 100) throw new BadRequestException('Bản thu trống hoặc quá ngắn');
  return { buffer, base64, mime };
}

/** Validate all turns before binding a recording session or spending AI quota. */
export function validateDialogueInput(exercise: any, dto: any, responseLimit?: number) {
  const required = (exercise.dialogue_scenario?.turns || []).filter(t => t.speaker === 'USER').map(t => t.turn_number);
  const submitted = dto.dialogue_turns_results;
  if (!required.length || !Array.isArray(submitted) || submitted.length !== required.length ||
      new Set(submitted.map(t => t?.turn_number)).size !== required.length || submitted.some(t => !t || !required.includes(t.turn_number)))
    throw new BadRequestException('Hãy nộp đúng một bản thu âm cho mỗi lượt của bạn');
  let duration = 0;
  for (const turn of submitted) {
    speakingAudio(turn);
    const seconds = turn.speaking_duration_seconds ?? (required.length === 1 ? dto.recording_duration_seconds ?? 0 : undefined);
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) throw new BadRequestException('Thiếu hoặc sai thời lượng từng lượt hội thoại');
    if (responseLimit !== undefined && seconds > responseLimit + 2) throw new BadRequestException('Bản thu vượt thời gian cho phép');
    duration += seconds;
  }
  return duration;
}

export function speakingPolicy(exercise: any, difficulty = 'MEDIUM') {
  if (!['EASY', 'MEDIUM', 'HARD'].includes(difficulty)) throw new BadRequestException('Độ khó không hợp lệ');
  const tier = exercise.tiered_time_limits?.[difficulty.toLowerCase()];
  return {
    preparation_time_seconds: tier?.preparation_time_seconds ?? exercise.preparation_time_seconds ?? 30,
    response_time_seconds: tier?.response_time_seconds ?? exercise.response_time_seconds ?? 45,
    show_hints: tier?.show_hints ?? true,
    max_record_attempts: tier?.max_record_attempts ?? 3,
  };
}

export function applySpeakingRubric(result: any, exercise: any) {
  if (exercise.task_policy_version === 'speaking-task-gate-v1') {
    if (result.score_policy?.version !== exercise.task_policy_version) throw new BadRequestException('Thiếu chính sách đáp ứng đề Speaking');
    return { ...result, scoring_policy: result.score_policy.version, authored_rubric: exercise.authored_rubric || exercise.rubric || {}, applied_rubric: exercise.exercise_type === 'SHORT_DIALOGUE' ? dialogueRubric(exercise.rubric) : exercise.rubric || {} };
  }
  const keys = { pronunciation: 'pronunciation', fluency: 'fluency', grammar: 'grammatical_accuracy', vocabulary: 'lexical_resource', coherence: 'naturalness', content: 'task_achievement' };
  const rubric = exercise.exercise_type === 'SHORT_DIALOGUE' ? dialogueRubric(exercise.rubric) : exercise.rubric || {};
  const weighted = Object.entries(keys).map(([name, criterion]) => ({ weight: Number(rubric[name] || 0), score: result.criteria_scores[criterion] }));
  const active = weighted.filter(row => row.weight > 0 && typeof row.score === 'number');
  const denominator = active.reduce((sum, row) => sum + row.weight, 0);
  if (weighted.some(row => row.weight > 0) && !denominator) throw new BadRequestException('Rubric không có tiêu chí có thể đánh giá cho bài này');
  const percent = denominator ? Math.round(active.reduce((sum, row) => sum + row.score * row.weight, 0) / denominator * 100) / 100 : result.overall_score;
  const max = exercise.max_score ?? 100;
  return { ...result, ai_overall_score: result.overall_score, overall_score: percent, raw_score: Math.round(percent * max) / 100, max_score: max, scoring_policy: exercise.exercise_type === 'SHORT_DIALOGUE' ? 'DIALOGUE_EVIDENCE_RUBRIC' : denominator ? 'CUSTOM_RUBRIC' : 'AI_TASK', authored_rubric: exercise.authored_rubric || exercise.rubric || {}, applied_rubric: rubric };
}

/** Client judgments and transcripts never become graded turn results. */
export function assessedDialogueTurns(turns: any[], submitted: any[], evaluated: any[]) {
  evaluated = Array.isArray(evaluated) ? evaluated : [];
  return turns.filter(turn => turn.speaker === 'USER').map(turn => {
    const input = submitted.find(row => row.turn_number === turn.turn_number) || {};
    const ai = evaluated.find(row => row.turn_number === turn.turn_number) || {};
    const score = (value: any) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
    return {
      turn_number: turn.turn_number,
      user_transcription: typeof ai.user_transcript === 'string' ? ai.user_transcript : undefined,
      goal_accomplished: ['YES', 'PARTIAL', 'NO'].includes(ai.goal_accomplished) ? ai.goal_accomplished : undefined,
      pronunciation_score: score(ai.pronunciation_score), accuracy_score: score(ai.response_quality_score),
      turn_fluency_score: score(ai.fluency_score),
      feedback: typeof ai.feedback === 'string' ? ai.feedback : undefined,
      better_alternative: typeof ai.better_alternative === 'string' ? ai.better_alternative : undefined,
      recording_take_id: input.recording_take_id,
      speaking_duration_seconds: typeof input.speaking_duration_seconds === 'number' && Number.isFinite(input.speaking_duration_seconds) && input.speaking_duration_seconds >= 0 ? input.speaking_duration_seconds : undefined,
    };
  });
}
