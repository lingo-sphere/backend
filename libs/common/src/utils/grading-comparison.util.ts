/** Comparison to the original AI score, in points on the normalized 0–100 scale. */
export const AI_TEACHER_TOLERANCE_POINTS = 5;
/** Threshold for triggering teacher double-check on 0–100 scale (Practical/Objective). */
export const AI_TEACHER_LARGE_DISCREPANCY_POINTS = 15;
/** Threshold for triggering teacher double-check on TOEIC raw rubric scale (e.g. 0–3, 0–5). */
export const AI_TEACHER_TOEIC_LARGE_DISCREPANCY_RAW = 1;

export type DiscrepancyReason = 'SCORE_GAP' | 'OUTCOME_MISMATCH';
export type DiscrepantAreaKind =
  | 'CRITERION'
  | 'TASK_OUTCOME'
  | 'HOLISTIC_SCORE'
  | 'OBJECTIVE_QUESTION';

export interface DiscrepantArea {
  kind: DiscrepantAreaKind;
  key: string;
  label: string;
  severity: 'HIGH' | 'MODERATE';
  hint: string;
  question_index?: number;
  teacher_value?: number | string | null;
}

export interface CriterionComparisonItem {
  key: string;
  label: string;
  ai_score: number | null;
  teacher_score: number | null;
  delta_points: number | null;
  is_large: boolean;
}

export const CRITERION_LABELS_VI: Record<string, string> = {
  task_achievement: 'Hoàn thành yêu cầu đề',
  coherence: 'Mạch lạc & liên kết',
  coherence_cohesion: 'Mạch lạc & liên kết',
  lexical_resource: 'Vốn từ vựng',
  vocabulary: 'Từ vựng',
  grammatical_accuracy: 'Độ chính xác ngữ pháp',
  grammatical_range_accuracy: 'Ngữ pháp & độ chính xác',
  grammar: 'Ngữ pháp',
  naturalness: 'Độ tự nhiên',
  register: 'Văn phong phù hợp',
  pronunciation: 'Phát âm',
  fluency: 'Độ trôi chảy',
  content: 'Nội dung',
};

export interface DiscrepancyEvaluationInput {
  aiScore: unknown;
  teacherScore: unknown;
  aiRawScore?: unknown;
  teacherRawScore?: unknown;
  maxScore?: unknown;
  gradingStandard?: unknown;
  aiOutcome?: unknown;
  teacherOutcome?: unknown;
}

export interface DiscrepancyEvaluation {
  is_large: boolean;
  reasons: DiscrepancyReason[];
  standard: 'PRACTICAL' | 'TOEIC';
  unit: 'POINTS_100' | 'TOEIC_RAW';
  threshold_points: number;
  ai_score: number | null;
  teacher_score: number | null;
  delta_points: number | null;
  absolute_delta_points: number | null;
  ai_raw_score: number | null;
  teacher_raw_score: number | null;
  raw_delta: number | null;
  max_score: number;
  ai_outcome: string | null;
  teacher_outcome: string | null;
}

const OUTCOME_ALIASES: Record<string, string> = {
  ON_TOPIC: 'ON_TASK',
  PARTIAL_TASK: 'PARTIAL',
  VALID: 'ON_TASK',
  PASS: 'ON_TASK',
};

function normalizeOutcome(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const upper = value.trim().toUpperCase();
  const mapped = OUTCOME_ALIASES[upper] || upper;
  return ['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE'].includes(mapped) ? mapped : null;
}

export function gradingComparison(aiScore: unknown, teacherScore: unknown) {
  const valid = (score: unknown): score is number => typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 100;
  const available = valid(aiScore) && valid(teacherScore);
  const delta = available ? Math.round((teacherScore - aiScore) * 1e6) / 1e6 : null;
  return { version: 'ai-teacher-delta-v2', threshold_points: AI_TEACHER_TOLERANCE_POINTS,
    ai_score: valid(aiScore) ? aiScore : null, teacher_score: valid(teacherScore) ? teacherScore : null,
    delta_points: delta, absolute_delta_points: delta === null ? null : Math.abs(delta),
    status: delta === null ? 'UNAVAILABLE' : Math.abs(delta) > AI_TEACHER_TOLERANCE_POINTS ? 'REVIEW_REQUIRED' : 'WITHIN_TOLERANCE' };
}

export function evaluateDiscrepancy(input: DiscrepancyEvaluationInput): DiscrepancyEvaluation {
  const base = gradingComparison(input.aiScore, input.teacherScore);
  const standard: 'PRACTICAL' | 'TOEIC' = input.gradingStandard === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
  const maxScore =
    typeof input.maxScore === 'number' && Number.isFinite(input.maxScore) && input.maxScore > 0
      ? input.maxScore
      : 100;
  const validRaw = (score: unknown): score is number =>
    typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= maxScore;
  const aiRaw = validRaw(input.aiRawScore) ? input.aiRawScore : null;
  const teacherRaw = validRaw(input.teacherRawScore) ? input.teacherRawScore : null;
  const rawDelta =
    aiRaw !== null && teacherRaw !== null ? Math.round((teacherRaw - aiRaw) * 1e6) / 1e6 : null;

  const useToeicRaw = standard === 'TOEIC' && maxScore <= 10 && rawDelta !== null;
  const unit: 'POINTS_100' | 'TOEIC_RAW' = useToeicRaw ? 'TOEIC_RAW' : 'POINTS_100';
  const threshold = useToeicRaw
    ? AI_TEACHER_TOEIC_LARGE_DISCREPANCY_RAW
    : AI_TEACHER_LARGE_DISCREPANCY_POINTS;

  const scoreGapLarge = useToeicRaw
    ? Math.abs(rawDelta!) > AI_TEACHER_TOEIC_LARGE_DISCREPANCY_RAW
    : base.absolute_delta_points !== null &&
      base.absolute_delta_points > AI_TEACHER_LARGE_DISCREPANCY_POINTS;

  const aiOutcome = normalizeOutcome(input.aiOutcome);
  const teacherOutcome = normalizeOutcome(input.teacherOutcome);
  const severeOff = new Set(['OFF_TOPIC', 'UNGRADABLE']);
  const outcomeMismatch = Boolean(
    aiOutcome &&
      teacherOutcome &&
      ((aiOutcome === 'ON_TASK' && severeOff.has(teacherOutcome)) ||
        (teacherOutcome === 'ON_TASK' && severeOff.has(aiOutcome))),
  );

  const reasons: DiscrepancyReason[] = [];
  if (scoreGapLarge) reasons.push('SCORE_GAP');
  if (outcomeMismatch) reasons.push('OUTCOME_MISMATCH');

  return {
    is_large: reasons.length > 0,
    reasons,
    standard,
    unit,
    threshold_points: threshold,
    ai_score: base.ai_score,
    teacher_score: base.teacher_score,
    delta_points: base.delta_points,
    absolute_delta_points: base.absolute_delta_points,
    ai_raw_score: aiRaw,
    teacher_raw_score: teacherRaw,
    raw_delta: rawDelta,
    max_score: maxScore,
    ai_outcome: aiOutcome,
    teacher_outcome: teacherOutcome,
  };
}

export function compareCriteriaScores(
  aiCriteria?: Record<string, number | null> | null,
  teacherCriteria?: Record<string, number | null> | null,
  rubricCriteria?: Array<{ key: string; label?: string; applicable?: boolean }> | null,
): CriterionComparisonItem[] {
  const aiMap = aiCriteria && typeof aiCriteria === 'object' ? aiCriteria : {};
  const teacherMap = teacherCriteria && typeof teacherCriteria === 'object' ? teacherCriteria : {};
  const orderedKeys: string[] = [];
  const labelMap = new Map<string, string>();

  if (Array.isArray(rubricCriteria)) {
    for (const c of rubricCriteria) {
      if (c?.key && c.applicable !== false) {
        orderedKeys.push(c.key);
        if (c.label) labelMap.set(c.key, c.label);
      }
    }
  }
  for (const key of [...Object.keys(teacherMap), ...Object.keys(aiMap)]) {
    if (!orderedKeys.includes(key)) orderedKeys.push(key);
  }

  const validScore = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100;

  const items: CriterionComparisonItem[] = [];
  for (const key of orderedKeys) {
    const aiVal = validScore(aiMap[key]) ? aiMap[key] : null;
    const teacherVal = validScore(teacherMap[key]) ? teacherMap[key] : null;
    if (aiVal === null && teacherVal === null) continue;
    const delta =
      aiVal !== null && teacherVal !== null ? Math.round((teacherVal - aiVal) * 10) / 10 : null;
    items.push({
      key,
      label: labelMap.get(key) || CRITERION_LABELS_VI[key] || key,
      ai_score: aiVal,
      teacher_score: teacherVal,
      delta_points: delta,
      is_large: delta !== null && Math.abs(delta) > AI_TEACHER_LARGE_DISCREPANCY_POINTS,
    });
  }
  return items;
}

/**
 * Identify specific rubric criteria, task outcome, holistic band, or objective questions
 * that diverge most from automated AI grading so the teacher can jump directly to them.
 * Never returns AI scores or direction of discrepancy (safe for blind recheck).
 */
export function buildBlindDiscrepantAreas(params: {
  skill: string;
  discrepancy: DiscrepancyEvaluation;
  aiCriteria?: Record<string, number | null> | null;
  teacherCriteria?: Record<string, number | null> | null;
  rubricCriteria?: Array<{ key: string; label?: string; applicable?: boolean }> | null;
  rubricAggregation?: string;
  aiQuestionGrades?: Array<{ index: number; is_correct: boolean }> | null;
  teacherQuestionGrades?: Array<{ index: number; is_correct: boolean }> | null;
}): DiscrepantArea[] {
  const areas: DiscrepantArea[] = [];

  if (params.skill === 'OBJECTIVE') {
    const aiByIndex = new Map(
      (params.aiQuestionGrades || []).map((q) => [q.index, Boolean(q.is_correct)]),
    );
    const diffs = (params.teacherQuestionGrades || [])
      .filter((q) => aiByIndex.has(q.index) && aiByIndex.get(q.index) !== Boolean(q.is_correct))
      .sort((a, b) => a.index - b.index);
    for (const q of diffs) {
      areas.push({
        kind: 'OBJECTIVE_QUESTION',
        key: `question:${q.index}`,
        label: `Câu ${q.index + 1}`,
        severity: 'HIGH',
        question_index: q.index,
        teacher_value: q.is_correct ? 'Đúng' : 'Sai',
        hint: 'Kết quả đúng/sai của câu này khác với hệ thống chấm tự động — hãy đối chiếu lại đề và lựa chọn của học viên.',
      });
    }
    return areas;
  }

  // 1. Check task outcome difference (even ON_TASK vs PARTIAL matters because PARTIAL triggers score caps)
  const { ai_outcome: aiOutcome, teacher_outcome: teacherOutcome } = params.discrepancy;
  if (aiOutcome && teacherOutcome && aiOutcome !== teacherOutcome) {
    const severeOff = new Set(['OFF_TOPIC', 'UNGRADABLE']);
    const isSevere =
      (aiOutcome === 'ON_TASK' && severeOff.has(teacherOutcome)) ||
      (teacherOutcome === 'ON_TASK' && severeOff.has(aiOutcome));
    areas.push({
      kind: 'TASK_OUTCOME',
      key: 'task_outcome',
      label: 'Mức độ đáp ứng yêu cầu đề',
      severity: isSevere ? 'HIGH' : 'MODERATE',
      teacher_value: teacherOutcome,
      hint: isSevere
        ? 'Kết luận mức đáp ứng đề khác hoàn toàn đánh giá tự động — mức này quyết định việc áp trần 0 điểm hoặc điểm bài làm.'
        : 'Mức đáp ứng yêu cầu đề khác với đánh giá tự động — lưu ý mức này có thể kích hoạt trần điểm (cap) làm thay đổi mạnh tổng điểm.',
    });
  }

  // 2. Check TOEIC holistic raw score gap
  if (
    params.rubricAggregation === 'HOLISTIC' &&
    params.discrepancy.unit === 'TOEIC_RAW' &&
    params.discrepancy.raw_delta !== null &&
    Math.abs(params.discrepancy.raw_delta) > AI_TEACHER_TOEIC_LARGE_DISCREPANCY_RAW
  ) {
    areas.push({
      kind: 'HOLISTIC_SCORE',
      key: 'raw_score',
      label: `Điểm tác vụ TOEIC (0–${params.discrepancy.max_score})`,
      severity: 'HIGH',
      teacher_value: params.discrepancy.teacher_raw_score,
      hint: `Điểm tổng tác vụ chênh lệch quá ${AI_TEACHER_TOEIC_LARGE_DISCREPANCY_RAW} bậc so với đánh giá tự động — hãy đối chiếu lại mô tả các mức band.`,
    });
  }

  // 3. Compare per-criterion scores (sorted by largest absolute difference first)
  const criteriaDiffs = compareCriteriaScores(
    params.aiCriteria,
    params.teacherCriteria,
    params.rubricCriteria,
  )
    .filter((item) => item.delta_points !== null)
    .sort((a, b) => Math.abs(b.delta_points!) - Math.abs(a.delta_points!));

  const largeCriteria = criteriaDiffs.filter(
    (item) => Math.abs(item.delta_points!) > AI_TEACHER_LARGE_DISCREPANCY_POINTS,
  );
  const selectedCriteria =
    largeCriteria.length > 0
      ? largeCriteria
      : criteriaDiffs.filter((item) => Math.abs(item.delta_points!) >= 10).slice(0, 2);

  for (const item of selectedCriteria) {
    const abs = Math.abs(item.delta_points!);
    areas.push({
      kind: 'CRITERION',
      key: item.key,
      label: item.label,
      severity: abs >= 20 ? 'HIGH' : 'MODERATE',
      teacher_value: item.teacher_score,
      hint:
        abs >= 20
          ? 'Tiêu chí này có mức chênh lệch rất lớn so với đánh giá tự động — hãy kiểm tra xem có gõ nhầm điểm hoặc đánh giá quá chênh so với bài gốc không.'
          : 'Tiêu chí này có chênh lệch đáng kể so với đánh giá tự động — hãy đối chiếu lại với mô tả rubric.',
    });
  }

  return areas;
}
