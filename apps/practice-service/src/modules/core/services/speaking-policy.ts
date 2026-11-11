import { BadRequestException } from '@nestjs/common';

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
  const keys = { pronunciation: 'pronunciation', fluency: 'fluency', grammar: 'grammatical_accuracy', vocabulary: 'lexical_resource', coherence: 'naturalness', content: 'task_achievement' };
  const weighted = Object.entries(keys).map(([name, criterion]) => ({ weight: Number(exercise.rubric?.[name] || 0), score: result.criteria_scores[criterion] }));
  const active = weighted.filter(row => row.weight > 0 && typeof row.score === 'number');
  const denominator = active.reduce((sum, row) => sum + row.weight, 0);
  if (weighted.some(row => row.weight > 0) && !denominator) throw new BadRequestException('Rubric không có tiêu chí có thể đánh giá cho bài này');
  const percent = denominator ? Math.round(active.reduce((sum, row) => sum + row.score * row.weight, 0) / denominator * 100) / 100 : result.overall_score;
  const max = exercise.max_score ?? 100;
  return { ...result, ai_overall_score: result.overall_score, overall_score: percent, raw_score: Math.round(percent * max) / 100, max_score: max, scoring_policy: denominator ? 'CUSTOM_RUBRIC' : 'AI_TASK', applied_rubric: exercise.rubric || {} };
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
    };
  });
}
