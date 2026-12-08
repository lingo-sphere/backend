import { BadRequestException } from '@nestjs/common';
import { teacherFeedbackOptions } from '../utils/teacher-feedback.util';

export const FIXED_RUBRIC_VERSION = 'independent-fixed-v2';
const labels: Record<string, string> = { task_achievement: 'Đáp ứng yêu cầu đề', grammatical_accuracy: 'Ngữ pháp', lexical_resource: 'Từ vựng',
  coherence: 'Mạch lạc và liên kết', naturalness: 'Diễn đạt tự nhiên', register: 'Văn phong', pronunciation: 'Phát âm', fluency: 'Độ trôi chảy' };
const controlled = (type: string) => ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(type);
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

export function fixedRubric(skill: string, task: any = {}) {
  task ||= {};
  if (!['SPEAKING', 'WRITING'].includes(skill)) throw new BadRequestException('Kỹ năng không có rubric tự luận');
  const originalType = text(task.exercise_type).toUpperCase();
  const type = ({ EMAIL_WRITING: 'WRITE_EMAIL', PICTURE_DESCRIPTION: 'DESCRIBE_PICTURE', DIALOGUE: 'SHORT_DIALOGUE', OPINION_RESPONSE: 'FREE_SPEAKING' } as Record<string, string>)[originalType] || originalType || (skill === 'WRITING' ? 'EXPRESS_OPINION' : 'FREE_SPEAKING');
  const extras = Array.isArray(task.task_requirements) ? task.task_requirements.map((r: any) => text(typeof r === 'string' ? r : r?.text || r?.description || r?.requirement)).filter(Boolean) : [];
  const turns = type === 'SHORT_DIALOGUE' && Array.isArray(task.dialogue_scenario?.turns)
    ? task.dialogue_scenario.turns.filter((r: any) => r?.speaker === 'USER').map((r: any, i: number) => ({
      turn_number: Number.isInteger(r.turn_number) ? r.turn_number : i + 1,
      text: text(r.user_guidance?.turn_goal_vi || r.user_guidance?.goal_vi) || `Hoàn thành lượt ${r.turn_number || i + 1}`,
    })) : [];
  if (turns.length && new Set(turns.map((r: any) => r.turn_number)).size !== turns.length) throw new BadRequestException('Đề có số lượt hội thoại trùng nhau');
  const requirements = type === 'SHORT_DIALOGUE' && turns.length
    ? [{ id: 'R0', text: 'Hoàn thành yêu cầu chính của cuộc hội thoại' }, ...turns.map((r: any, i: number) => ({ id: `R${i + 1}`, text: `Lượt ${r.turn_number}: ${r.text}`, turn_number: r.turn_number }))]
    : (extras.length ? extras : ['Hoàn thành yêu cầu chính của đề bài']).map((r: string, i: number) => ({ id: `R${i}`, text: r }));
  const writing = skill === 'WRITING';
  const weights: Record<string, number> = writing
    ? ['WRITE_EMAIL', 'EMAIL'].includes(type) ? { task_achievement: 30, grammatical_accuracy: 25, lexical_resource: 15, coherence: 12, naturalness: 8, register: 10 }
      : { task_achievement: 25, grammatical_accuracy: 25, lexical_resource: 25, coherence: 25, naturalness: 0, register: 0 }
    : { pronunciation: controlled(type) ? 50 : 25, fluency: controlled(type) ? 30 : 20, task_achievement: 20,
      grammatical_accuracy: controlled(type) ? 0 : 15, lexical_resource: controlled(type) ? 0 : 15, coherence: controlled(type) ? 0 : 5 };
  return { version: `${FIXED_RUBRIC_VERSION}:${skill}:${type}`, skill, standard: 'PRACTICAL', max_score: 100, aggregation: 'WEIGHTED', exercise_type: type,
    description: 'Chấm độc lập từ đề và bài làm gốc trên thang nội bộ 0–100. Không phải điểm chứng chỉ TOEIC/IELTS.', bands: [],
    task_policy: { version: 'independent-task-v2', requirements, partial_caps_enabled: !writing && !controlled(type) && type !== 'SHORT_DIALOGUE',
      coverage_mode: writing ? null : controlled(type) ? 'REFERENCE_COVERAGE' : type === 'SHORT_DIALOGUE' ? 'TURN_COVERAGE' : null,
      coverage_available: type === 'SHORT_DIALOGUE' ? turns.length > 0 : controlled(type) ? Boolean(text(task.source_text || task.reference_text || task.prompt_text_en || task.prompt_text)) : true },
    quick_feedback: teacherFeedbackOptions(Object.keys(weights)),
    criteria: Object.entries(weights).map(([key, weight]) => ({ key, label: labels[key], weight,
      applicable: writing || !controlled(type) || ['pronunciation', 'fluency', 'task_achievement'].includes(key),
      guidance: controlled(type) && ['grammatical_accuracy', 'lexical_resource', 'coherence'].includes(key) ? 'Không chấm năng lực diễn đạt độc lập từ một bài đọc/nhại có sẵn.'
        : ['pronunciation', 'fluency'].includes(key) ? 'Nghe bản thu gốc; không suy luận từ bản chép tự động.' : 'Đối chiếu bài làm gốc và ghi dẫn chứng.' })),
  };
}

export function gradeFixedRubric(skill: string, task: any, input: any, fixed?: ReturnType<typeof fixedRubric>) {
  const rubric = fixed || fixedRubric(skill, task), fail = (message: string): never => { throw new BadRequestException(message); };
  if (rubric.task_policy.coverage_available === false) fail('Thiếu văn bản/mục tiêu lượt gốc; cần khôi phục đề trước khi chấm.');
  if (!input || typeof input.criteria_scores !== 'object' || Array.isArray(input.criteria_scores) || !input.criteria_scores) fail('Cần phiếu điểm từng tiêu chí');
  if (Object.keys(input.reviewed_ai_feedback || {}).length) fail('Không sử dụng nhận xét AI trong phiếu chấm mù');
  if (Object.keys(input.criteria_scores).some(k => !rubric.criteria.some(c => c.key === k))) fail('Có tiêu chí ngoài rubric cố định');
  const scores: Record<string, number | null> = {};
  for (const c of rubric.criteria) {
    const value = input.criteria_scores[c.key];
    if (c.applicable && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100)) fail(`Cần điểm 0–100: ${c.label}`);
    if (!c.applicable && value != null) fail(`Tiêu chí không áp dụng: ${c.label}`);
    scores[c.key] = c.applicable ? value : null;
  }
  const a = input.task_assessment;
  if (!a || !['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE'].includes(a.outcome) || !text(a.reason) || a.reason.length > 3000 || !Array.isArray(a.requirements) || a.requirements.length !== rubric.task_policy.requirements.length) fail('Cần kết luận và đủ checklist yêu cầu');
  const seen = new Set();
  const requirements = a.requirements.map((r: any) => {
    const definition = rubric.task_policy.requirements.find(d => d.id === r?.requirement_id);
    if (!definition || seen.has(r.requirement_id) || !['MET', 'PARTIAL', 'MISSING'].includes(r.status) || !Array.isArray(r.evidence) || r.evidence.length > 3 || r.evidence.some((q: any) => !text(q) || q.length > 1200)) fail('Checklist/dẫn chứng không hợp lệ hoặc trùng yêu cầu');
    seen.add(r.requirement_id);
    if (r.status !== 'MISSING' && !r.evidence.length) fail('Yêu cầu đã thực hiện cần dẫn chứng từ bài gốc');
    if (skill === 'WRITING' && r.evidence.some((q: string) => !text(task?.student_submission).normalize('NFC').includes(q.trim().normalize('NFC')))) fail('Dẫn chứng phải có trong bài viết gốc');
    return { ...definition, requirement_id: r.requirement_id, status: r.status, evidence: r.evidence.map((q: string) => q.trim()) };
  });
  const achievement = scores.task_achievement!;
  const onTaskFloor = skill === 'WRITING' ? 70 : 80;
  if (a.outcome === 'ON_TASK' && (achievement < onTaskFloor || requirements.some(r => r.status !== 'MET'))) fail(`Đáp ứng đầy đủ cần mọi mục MET và điểm nhiệm vụ từ ${onTaskFloor}`);
  if (a.outcome === 'PARTIAL' && (achievement <= 0 || achievement >= 80 || requirements.find(r => r.id === 'R0')?.status === 'MISSING')) fail('Đáp ứng một phần cần 0 < điểm nhiệm vụ < 80 và R0 chưa được bỏ trống');
  if (['OFF_TOPIC', 'UNGRADABLE'].includes(a.outcome) && (achievement !== 0 || requirements.some(r => r.status !== 'MISSING'))) fail('Lệch đề/không có nội dung cần điểm nhiệm vụ 0 và mọi mục MISSING');
  if (skill === 'SPEAKING' && a.outcome === 'UNGRADABLE') {
    if (!['TECHNICAL_AUDIO', 'EMPTY_OR_MEANINGLESS'].includes(input.ungradable_reason)) fail('Chọn lý do không thể chấm bài nói');
    if (input.ungradable_reason === 'TECHNICAL_AUDIO') fail('Audio lỗi kỹ thuật cần khôi phục/thu lại; không dùng phiếu này để chốt 0 cho học viên');
  }
  let raw = Math.round(rubric.criteria.reduce((sum, c) => sum + Number(scores[c.key] || 0) * c.weight, 0) / 100);
  let cap: number | null = ['OFF_TOPIC', 'UNGRADABLE'].includes(a.outcome) ? 0 : null;
  let coverage: number | undefined;
  if (skill === 'SPEAKING' && a.outcome !== 'UNGRADABLE' && a.outcome !== 'OFF_TOPIC') {
    if (rubric.task_policy.coverage_mode === 'REFERENCE_COVERAGE') {
      coverage = input.reference_coverage;
      if (!rubric.task_policy.coverage_available || typeof coverage !== 'number' || !Number.isFinite(coverage) || coverage < 0 || coverage > 100) fail('Cần văn bản gốc và độ bao phủ 0–100');
      if ((a.outcome === 'ON_TASK' && coverage < 80) || (a.outcome === 'PARTIAL' && (coverage <= 0 || coverage >= 80))) fail('Độ bao phủ chưa khớp kết luận nhiệm vụ');
      cap = coverage;
    } else if (rubric.task_policy.coverage_mode === 'TURN_COVERAGE') {
      if (!rubric.task_policy.coverage_available) fail('Thiếu mục tiêu từng lượt gốc; cần khôi phục đề hội thoại trước khi chấm');
      const units = requirements.filter(r => r.id !== 'R0');
      cap = Math.round(units.reduce((sum, r) => sum + (r.status === 'MET' ? 100 : r.status === 'PARTIAL' ? 79 : 0), 0) / units.length);
      if (a.outcome === 'PARTIAL' && units.every(r => r.status === 'MET')) fail('Mọi lượt đã đáp ứng thì không kết luận một phần');
    } else if (a.outcome === 'PARTIAL') cap = 79;
  }
  const final = cap == null ? raw : Math.min(raw, cap);
  return { criteria_scores: scores, raw_score: final, overall_score: final, max_score: 100, rubric_snapshot: rubric,
    task_assessment: { outcome: a.outcome, reason: a.reason.trim(), requirements, evidence_source: skill === 'SPEAKING' ? 'TEACHER_AUDIO_REVIEW' : 'STUDENT_TEXT' },
    ...(coverage !== undefined ? { reference_coverage: coverage } : {}), ...(input.ungradable_reason ? { ungradable_reason: input.ungradable_reason } : {}),
    score_policy: { version: 'independent-task-v2', pre_policy_score: raw, final_score: final, applied_cap: cap,
      reason_code: cap === 0 ? a.outcome : rubric.task_policy.coverage_mode || (cap === 79 ? 'PARTIAL_TASK' : 'RUBRIC') } };
}
