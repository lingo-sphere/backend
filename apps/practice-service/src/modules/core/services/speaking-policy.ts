import { controlledSpeaking, SPEAKING_TASK_POLICY, speakingTaskWeights } from '@libs/common/src/utils/speaking-score-policy.util';
import { SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION } from '@libs/common/src/utils/speaking-calibration.util';
import { BadRequestException } from '@nestjs/common';
import { dialogueRubric } from '@libs/common/src/utils/speaking-dialogue-grading.util';

import { speakingAudio } from '@libs/common/src/utils/speaking-audio.util';
export { speakingAudio };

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
  if (result.score_policy?.version !== SPEAKING_TASK_POLICY || result.grading_version !== SPEAKING_CALIBRATED_GRADING_VERSION || result.speaking_prompt_version !== SPEAKING_PROMPT_VERSION)
    throw new BadRequestException('Phiên bản chấm Speaking không khớp phiên bản hiện tại');
  return { ...result, scoring_policy: result.score_policy.version, authored_rubric: exercise.authored_rubric || exercise.rubric || {}, applied_rubric: controlledSpeaking(exercise.exercise_type) ? speakingTaskWeights(exercise) : exercise.exercise_type === 'SHORT_DIALOGUE' ? dialogueRubric(exercise.rubric) : exercise.rubric || {} };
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
