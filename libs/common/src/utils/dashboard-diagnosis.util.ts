export const DASHBOARD_DIAGNOSIS_VERSION = 'dashboard-diagnosis-v5';
export const DIAGNOSIS_SKILLS = [
  'grammar',
  'reading',
  'listening',
  'writing',
  'speaking',
  'vocabulary',
  'pronunciation',
];
export interface DiagnosisEvidence {
  id: string;
  question: string;
  user_answer: string;
  correct_answer: string;
  options?: unknown[];
  context?: string;
  explanation?: string;
}
export interface DiagnosisTopic {
  topic_id: string;
  topic_name: string;
  skill: string;
  total_attempts: number;
  total_mistakes: number;
  accuracy_rate: number;
  sample_mistakes: DiagnosisEvidence[];
}
export interface DiagnosisResult {
  headline: string;
  diagnosed_weaknesses: Array<{
    topic_id: string;
    skill: string;
    root_cause: string;
    exam_trap: string;
    context_hint: string;
    next_morning_step: string;
    evidence_ids: string[];
  }>;
  next_morning_plan: Array<{
    step: number;
    duration: string;
    title: string;
    action_text: string;
    action_url: string;
  }>;
}
export function safeDiagnosisUrl(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    value.length > 600 ||
    /[\\\s\x00-\x1f]/.test(value)
  )
    return false;
  return /^\/(grammar|reading|listening|speaking|writing|ipa|practice(?:\/mistakes)?|vocabulary\/(?:notebook|wrong-words))(?:\?[^#]*)?$/.test(
    value,
  );
}
export function validateDiagnosis(
  value: any,
  topics: DiagnosisTopic[],
): DiagnosisResult | null {
  const text = (v: unknown, max = 1000) =>
    typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  if (
    !value ||
    value.error ||
    !text(value.headline) ||
    !Array.isArray(value.diagnosed_weaknesses) ||
    topics.length === 0
  )
    return null;
  const seen = new Set<string>();
  const diagnosed = [];
  for (const item of value.diagnosed_weaknesses) {
    const topic = topics.find((t) => t.topic_id === item?.topic_id);
    if (!topic || seen.has(topic.topic_id) || item.skill !== topic.skill)
      continue;
    if (
      !['root_cause', 'exam_trap', 'context_hint', 'next_morning_step'].every(
        (key) => text(item[key], 1500),
      )
    )
      continue;
    const validIds = Array.isArray(item.evidence_ids)
      ? [
          ...new Set<string>(
            item.evidence_ids.filter(
              (id: unknown) =>
                typeof id === 'string' &&
                topic.sample_mistakes.some((m) => m.id === id),
            ),
          ),
        ].slice(0, 3)
      : [];
    if (validIds.length === 0) continue;
    seen.add(topic.topic_id);
    diagnosed.push({
      topic_id: topic.topic_id,
      skill: topic.skill,
      root_cause: item.root_cause.trim(),
      exam_trap: item.exam_trap.trim(),
      context_hint: item.context_hint.trim(),
      next_morning_step: item.next_morning_step.trim(),
      evidence_ids: validIds,
    });
  }
  if (diagnosed.length === 0) return null;
  if (!Array.isArray(value.next_morning_plan)) return null;
  const plan = [];
  for (const step of value.next_morning_plan.slice(0, 3)) {
    if (
      !step ||
      !['duration', 'title', 'action_text'].every((key) =>
        text(step[key], 300),
      )
    )
      continue;
    const safeUrl = safeDiagnosisUrl(step.action_url)
      ? step.action_url
      : '/practice';
    plan.push({
      step: plan.length + 1,
      duration: step.duration.trim(),
      title: step.title.trim(),
      action_text: step.action_text.trim(),
      action_url: safeUrl,
    });
  }
  if (plan.length === 0) return null;
  return {
    headline: value.headline.trim(),
    diagnosed_weaknesses: diagnosed,
    next_morning_plan: plan,
  };
}
