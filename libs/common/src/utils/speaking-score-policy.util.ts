import { BadRequestException } from '@nestjs/common';
import type { WritingTaskAssessment } from './writing-score-policy.util';
import { dialogueRubric } from './speaking-dialogue-grading.util';
import { semanticSpeechEvidence } from './azure-speaking.util';
import { SPEAKING_TASK_POLICY } from './speaking-calibration.util';

export { SPEAKING_TASK_POLICY };
export const controlledSpeaking = (type: string) => ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(type);
export const usesSpeakingTaskPolicy = (task: Record<string, any>) => task?.task_policy_version === SPEAKING_TASK_POLICY;
export function speakingTaskWeights(task: Record<string, any>) {
  const keys = ['pronunciation', 'fluency', 'grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness'];
  const aliases = ['pronunciation', 'fluency', 'grammar', 'vocabulary', 'content', 'coherence'];
  const rubric = task.exercise_type === 'SHORT_DIALOGUE' ? dialogueRubric(task.rubric) : task.rubric || {};
  const configured = aliases.map(k => rubric[k] ?? 0);
  if (configured.some(v => typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100)) throw new BadRequestException('Trọng số Speaking không hợp lệ');
  const controlled = controlledSpeaking(task.exercise_type);
  const defaults = controlled ? [50, 30, 0, 0, 20, 0] : [25, 20, 15, 15, 20, 5];
  const weights = Object.fromEntries(keys.map((k, i) => [k, controlled && [2, 3, 5].includes(i) ? 0 : configured.some(Boolean) ? configured[i] : defaults[i]]));
  if (!Object.values(weights).some(Boolean)) throw new BadRequestException('Rubric Speaking không có tiêu chí áp dụng');
  return weights;
}
export function speakingWeightedScore(scores: Record<string, number | null>, task: Record<string, any>) {
  const weights = speakingTaskWeights(task), sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Object.entries(weights).some(([k, w]) => w > 0 && (typeof scores[k] !== 'number' || !Number.isFinite(scores[k]) || scores[k]! < 0 || scores[k]! > 100))) throw new BadRequestException('Thiếu điểm tiêu chí Speaking');
  return Math.round(Object.entries(weights).reduce((n, [k, w]) => n + Number(scores[k] || 0) * w, 0) / sum);
}
export function speakingRequirements(task: Record<string, any>) {
  const prompt = task.task_prompt || task.prompt_text_en || task.prompt_text || task.title;
  if (typeof prompt !== 'string' || !prompt.trim()) throw new BadRequestException('Thiếu nhiệm vụ nói gốc');
  const turns = task.exercise_type === 'SHORT_DIALOGUE' ? task.dialogue_scenario?.turns?.filter((t: any) => t.speaker === 'USER') : [];
  if (task.exercise_type === 'SHORT_DIALOGUE' && (!turns?.length || new Set(turns.map((t: any) => t.turn_number)).size !== turns.length)) throw new BadRequestException('Thiếu hoặc trùng mục tiêu lượt hội thoại');
  const extra = !controlledSpeaking(task.exercise_type) && task.exercise_type !== 'SHORT_DIALOGUE' ? task.task_requirements || [] : [];
  if (!Array.isArray(extra) || extra.length > 100 || extra.some(r => typeof r !== 'string' || !r.trim())) throw new BadRequestException('Yêu cầu Speaking không hợp lệ');
  return [{ id: 'R0', text: prompt }, ...(turns || []).map((t: any, index: number) => ({ id: `R${index + 1}`, text: `Lượt ${t.turn_number}: ${t.user_guidance?.turn_goal_vi || t.user_guidance?.goal_vi || t.text_en || 'Thực hiện mục tiêu giao tiếp của lượt.'}`, turn_number: t.turn_number })), ...extra.map((text: string, index: number) => ({ id: `R${index + 1}`, text }))];
}
const normalizePolicyEvidence = (value: string) =>
  value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function validateSpeakingTaskAssessment(value: unknown, task: Record<string, any>, achievement: number, source: 'AI_TRANSCRIPT' | 'TEACHER_AUDIO_REVIEW' = 'AI_TRANSCRIPT', minimumReasonLength = 10) {
  const fail = (): never => { throw new BadRequestException('Đánh giá đáp ứng nhiệm vụ Speaking chưa nhất quán'); };
  const row = value as WritingTaskAssessment;
  const definitions = speakingRequirements(task);
  if (!row || !['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE'].includes(row.outcome) || typeof row.reason !== 'string' || row.reason.trim().length < minimumReasonLength || row.reason.length > 3000 || !Array.isArray(row.requirements) || row.requirements.length !== definitions.length || !Number.isFinite(achievement)) return fail();
  const seen = new Set<string>();
  const requirements = row.requirements.map(r => {
    const definition = definitions.find(d => d.id === r?.requirement_id);
    if (!definition || seen.has(r.requirement_id) || !['MET', 'PARTIAL', 'MISSING'].includes(r.status) || !Array.isArray(r.evidence) || r.evidence.length > 3) return fail();
    seen.add(r.requirement_id);
    const normalizedTranscript = normalizePolicyEvidence(String(task.transcript || ''));
    const evidence = r.evidence.map(q => {
      if (typeof q !== 'string' || !q.trim() || q.length > 1200) return fail();
      if (source === 'AI_TRANSCRIPT') {
        const normalizedQuote = normalizePolicyEvidence(q);
        if (!normalizedQuote || !normalizedTranscript.includes(normalizedQuote)) return fail();
      }
      return q.normalize('NFC');
    });
    if (r.status !== 'MISSING' && !evidence.length) return fail();
    return { requirement_id: r.requirement_id, text: definition.text, status: r.status, evidence };
  });
  const core = requirements.find(r => r.requirement_id === 'R0')!;
  const units = task.exercise_type === 'SHORT_DIALOGUE' ? requirements.filter(r => r.requirement_id !== 'R0') : requirements;
  if (row.outcome === 'OFF_TOPIC' || row.outcome === 'UNGRADABLE') {
    if (achievement > 29 || requirements.some(r => r.status !== 'MISSING')) return fail();
  } else if (row.outcome === 'ON_TASK') {
    if (achievement < 80 || requirements.some(r => r.status !== 'MET')) return fail();
  } else if (achievement <= 0 || achievement >= 80 || core.status === 'MISSING' || units.every(r => r.status === 'MISSING') || units.every(r => r.status === 'MET')) return fail();
  return { outcome: row.outcome, reason: row.reason.trim(), requirements, evidence_source: source };
}
/** Derive the summary from validated structured turn goals, never from prose keywords. */
export function speakingTaskAssessment(result: Record<string, any>, task: Record<string, any>) {
  const definitions = speakingRequirements(task);
  const dialogue = task.exercise_type === 'SHORT_DIALOGUE';
  if (!dialogue && !controlledSpeaking(task.exercise_type)) {
    if (result.task_assessment?.outcome === 'UNCERTAIN' || result.goal_accomplished === 'UNCERTAIN') throw new Error('COURSE_TASK_REVIEW_REQUIRED');
    const evidence = result.azure_assessments?.length ? result.azure_assessments.map(row => semanticSpeechEvidence(row.assessment)).join(' ') : result.transcript;
    const checked = validateSpeakingTaskAssessment(result.task_assessment, { ...task, transcript: evidence }, result.criteria_scores?.task_achievement);
    const goal = checked.outcome === 'ON_TASK' ? 'YES' : checked.outcome === 'PARTIAL' ? 'PARTIAL' : 'NO';
    if (result.goal_accomplished !== goal) throw new BadRequestException('Kết luận Speaking mâu thuẫn đối chiếu từng yêu cầu');
    return checked;
  }
  const rows = dialogue ? definitions.slice(1).map((d: any) => result.turn_evaluations?.find((t: any) => t.turn_number === d.turn_number)) : [result];
  if (rows.some((r: any) => !r || !['YES', 'PARTIAL', 'NO'].includes(r.goal_accomplished))) throw new BadRequestException('Thiếu đánh giá mục tiêu nói');
  const units = rows.map((r: any, index: number) => {
    if (!Array.isArray(r.missing_content) || (r.goal_accomplished === 'YES' ? r.missing_content.length > 0 : !r.missing_content.length)) throw new BadRequestException('Thiếu căn cứ mục tiêu Speaking');
    const content = r.criteria_scores?.task_achievement;
    if (!Number.isFinite(content) || (r.goal_accomplished === 'YES' && content < 80) || (r.goal_accomplished === 'NO' && content > 29) || (r.goal_accomplished === 'PARTIAL' && (content <= 0 || content >= 80))) throw new BadRequestException('Điểm nội dung Speaking mâu thuẫn mục tiêu');
    const transcript = dialogue ? r.user_transcript : result.transcript;
    return { requirement_id: dialogue ? `R${index + 1}` : 'R0', status: (r.goal_accomplished === 'YES' ? 'MET' : r.goal_accomplished === 'PARTIAL' ? 'PARTIAL' : 'MISSING') as 'MET' | 'PARTIAL' | 'MISSING', evidence: r.goal_accomplished === 'NO' ? [] : [String(transcript).slice(0, 1200)] };
  });
  const allMet = units.every(r => r.status === 'MET'), none = units.every(r => r.status === 'MISSING');
  const hasSpeech = Array.isArray(result.acoustic_transcripts)
    ? result.acoustic_transcripts.some((r: any) => r.speech_status === 'SPEECH' && String(r.transcript || '').trim())
    : !['NO_SPEECH', 'UNINTELLIGIBLE'].includes(result.speech_status) && String(result.transcript || '').replace(/\[(unintelligible|unclear)\]/gi, '').trim().length > 0;
  const outcome = none ? hasSpeech ? 'OFF_TOPIC' : 'UNGRADABLE' : allMet ? 'ON_TASK' : 'PARTIAL';
  const reason = dialogue ? `Đáp ứng đầy đủ ${units.filter(r => r.status === 'MET').length}/${units.length} lượt; ${units.filter(r => r.status === 'PARTIAL').length} lượt một phần; ${units.filter(r => r.status === 'MISSING').length} lượt chưa thực hiện mục tiêu. ${rows.flatMap((r: any) => r.missing_content).join('; ')}` : `${result.criteria_feedback?.task_achievement?.comment || result.detailed_feedback || 'Đánh giá nhiệm vụ nói.'} ${result.missing_content.join('; ')}`;
  const core = { requirement_id: 'R0', status: (none ? 'MISSING' : allMet ? 'MET' : 'PARTIAL') as 'MET' | 'PARTIAL' | 'MISSING', evidence: none ? [] : [String(result.transcript).slice(0, 1200)] };
  return validateSpeakingTaskAssessment({ outcome, reason: reason.slice(0, 3000), requirements: dialogue ? [core, ...units] : units }, { ...task, transcript: result.transcript }, result.criteria_scores.task_achievement);
}
export function applySpeakingScorePolicy(raw: number, standard: string, task: Record<string, any>, assessment: WritingTaskAssessment, achievement: number) {
  const units = assessment.requirements.filter(r => r.requirement_id !== 'R0');
  let cap: number | null = null;
  if (assessment.outcome === 'OFF_TOPIC' || assessment.outcome === 'UNGRADABLE') cap = 0;
  else if (standard === 'PRACTICAL' && controlledSpeaking(task.exercise_type)) cap = achievement;
  // Existing Speaking goal bands already define PARTIAL below 80. Apply that
  // upper bound to the assignment as well, rather than just its content diagnostic.
  else if (standard === 'PRACTICAL' && task.exercise_type === 'SHORT_DIALOGUE' && units.length) cap = Math.round(units.reduce((sum, r) => sum + (r.status === 'MET' ? 100 : r.status === 'PARTIAL' ? 79 : 0), 0) / units.length);
  else if (standard === 'PRACTICAL' && assessment.outcome === 'PARTIAL') cap = 79;
  if (!Number.isFinite(raw)) throw new BadRequestException('Thiếu điểm Speaking trước điều kiện');
  if (standard === 'TOEIC' && cap === 0 && raw !== 0) throw new BadRequestException('Điểm tác vụ Speaking không khớp kết luận chưa thực hiện nhiệm vụ');
  return { version: SPEAKING_TASK_POLICY, pre_policy_score: raw, final_score: cap === null ? raw : Math.min(raw, cap), applied_cap: cap,
    reason_code: cap === 0 ? assessment.outcome : controlledSpeaking(task.exercise_type) ? 'REFERENCE_COVERAGE' : task.exercise_type === 'SHORT_DIALOGUE' ? 'TURN_COVERAGE' : cap === 79 ? 'PARTIAL_TASK' : 'RUBRIC' };
}
