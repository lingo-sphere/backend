import { BadRequestException } from '@nestjs/common';

export const WRITING_SCORE_POLICY = 'writing-task-gate-v1';
export const WRITING_TASK_REVIEW_MESSAGE = 'Đánh giá đáp ứng đề chưa nhất quán sau kiểm tra. Bài được giữ để xem xét; chưa tính điểm.';
export const TASK_OUTCOMES = ['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE', 'UNCERTAIN'] as const;
export interface WritingTaskAssessment {
  outcome: (typeof TASK_OUTCOMES)[number];
  reason: string;
  requirements: Array<{ requirement_id: string; text?: string; status: 'MET' | 'PARTIAL' | 'MISSING' | 'UNKNOWN'; evidence: string[] }>;
}
type TaskContext = { grading_version?: string; task_prompt?: string; task_requirements?: string[]; student_submission?: string };
export function usesWritingTaskPolicy(task: TaskContext) {
  return task?.grading_version === 'writing-v4';
}
/** IDs are derived from the frozen task, never from model output. R0 is the core purpose. */
export function writingRequirements(task: TaskContext) {
  if (!task || typeof task.task_prompt !== 'string' || !task.task_prompt.trim() || task.task_prompt.length > 20000 ||
    (task.task_requirements !== undefined && (!Array.isArray(task.task_requirements) || task.task_requirements.length > 100 || task.task_requirements.some(r => typeof r !== 'string' || !r.trim() || r.length > 20000))))
    throw new BadRequestException('Đề gốc hoặc danh sách yêu cầu Writing không hợp lệ');
  // Extract explicit numbered directions in legacy prompts, never the student's
  // answer or an arbitrary list in the incoming email. Keep frozen prompt as R0.
  let details = task.task_requirements || [];
  if (!details.length) {
    const section = task.task_prompt.match(/\[DIRECTIONS\s*\/\s*REQUIREMENTS\]\s*([\s\S]*)$/i)?.[1];
    if (section) {
      const numbered = [...section.matchAll(/^\s*\d+[.)]\s+([^\r\n]+(?:\r?\n(?!\s*\d+[.)]\s|\s*\[)[^\r\n]+)*)/gm)]
        .map(match => match[1].trim()).filter(Boolean);
      if (numbered.length && numbered.length <= 100) details = numbered;
    }
  }
  return [task.task_prompt || '', ...details].map((text, index) => ({ id: `R${index}`, text }));
}
export class WritingTaskAssessmentError extends BadRequestException {
  constructor(message = 'Đánh giá đáp ứng đề chưa nhất quán; cần kiểm tra lại') { super(message); }
}
export function validateWritingTaskAssessment(value: unknown, task: TaskContext, achievement: number | null, minimumReasonLength = 10): WritingTaskAssessment {
  const fail = () => { throw new WritingTaskAssessmentError(); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  const row = value as WritingTaskAssessment;
  if (!TASK_OUTCOMES.includes(row.outcome) || typeof row.reason !== 'string' || row.reason.trim().length < minimumReasonLength || row.reason.length > 3000 || row.outcome === 'UNCERTAIN') return fail();
  const requirements = writingRequirements(task);
  if (!Array.isArray(row.requirements) || row.requirements.length !== requirements.length) return fail();
  const source = (task.student_submission || '').normalize('NFC');
  const seen = new Set<string>();
  const checked = row.requirements.map(item => {
    if (!item || !requirements.some(r => r.id === item.requirement_id) || seen.has(item.requirement_id) || !['MET', 'PARTIAL', 'MISSING'].includes(item.status) || !Array.isArray(item.evidence) || item.evidence.length > 3) return fail();
    seen.add(item.requirement_id);
    const evidence = item.evidence.map(quote => {
      if (typeof quote !== 'string' || !quote.trim() || quote.length > 1200 || !source.includes(quote.normalize('NFC'))) return fail();
      return quote.normalize('NFC');
    });
    if (item.status !== 'MISSING' && !evidence.length) return fail();
    return { requirement_id: item.requirement_id, text: requirements.find(r => r.id === item.requirement_id)!.text, status: item.status, evidence };
  });
  const core = checked.find(r => r.requirement_id === 'R0')!;
  if (typeof achievement !== 'number' || !Number.isFinite(achievement)) return fail();
  if (row.outcome === 'OFF_TOPIC' || row.outcome === 'UNGRADABLE') {
    if (achievement !== 0 || checked.some(r => r.status !== 'MISSING')) return fail();
  } else if (row.outcome === 'ON_TASK') {
    if (achievement < 80 || checked.some(r => r.status !== 'MET')) return fail();
  } else if (achievement <= 0 || achievement >= 80 || core.status === 'MISSING') return fail();
  return { outcome: row.outcome, reason: row.reason.trim(), requirements: checked };
}
/** PRACTICAL has a hard task gate. TOEIC retains its task-specific holistic bands. */
export function applyWritingScorePolicy(standard: string, exerciseType: string, raw: number, assessment: WritingTaskAssessment, strictCourse = false) {
  if (!Number.isFinite(raw)) throw new WritingTaskAssessmentError();
  const gate = assessment.outcome === 'OFF_TOPIC' || assessment.outcome === 'UNGRADABLE';
  if (standard === 'TOEIC' && gate) {
    // Picture band 1 allows a meaningful response inconsistent with the picture.
    const ceiling = exerciseType === 'DESCRIBE_PICTURE' && assessment.outcome === 'OFF_TOPIC' ? 1 : 0;
    if (raw > ceiling) throw new WritingTaskAssessmentError('Điểm tác vụ TOEIC không khớp kết luận đáp ứng đề');
  }
  const partial = strictCourse && assessment.outcome === 'PARTIAL';
  if (partial && standard === 'TOEIC' && raw === (exerciseType === 'DESCRIBE_PICTURE' ? 3 : exerciseType === 'WRITE_EMAIL' ? 4 : 5)) throw new WritingTaskAssessmentError('Bài chưa hoàn thành yêu cầu không được nhận mức điểm tối đa');
  const cap = standard === 'PRACTICAL' ? gate ? 0 : partial ? 79 : null : null;
  const final = cap === null ? raw : Math.min(raw, cap);
  return { version: WRITING_SCORE_POLICY, pre_policy_score: raw, final_score: final,
    applied_cap: cap,
    reason_code: gate ? assessment.outcome : partial ? 'PARTIAL_TASK' : 'RUBRIC', partial_caps_enabled: strictCourse };
}
