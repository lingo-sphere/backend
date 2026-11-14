export type CourseQuestionSkill = 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING';
const skills = new Set<CourseQuestionSkill>(['LISTENING', 'READING', 'SPEAKING', 'WRITING']);
export interface CourseSkillQuestion {
  skill_type?: unknown; part_number?: unknown; question_text?: unknown; question_text_en?: unknown;
  question_type?: unknown; audio_url?: unknown; media_url?: unknown;
}
export function normalizedCourseSkill(value: unknown): CourseQuestionSkill | undefined {
  const skill = typeof value === 'string' ? value.trim().toUpperCase() as CourseQuestionSkill : undefined;
  return skill && skills.has(skill) ? skill : undefined;
}

/** Only a section label, real TOEIC part or per-question audio is evidence.
 * A photo and a shared test audio do not classify every question as Listening. */
export function courseSkillEvidence(q: CourseSkillQuestion): { skill: CourseQuestionSkill; source: string } | undefined {
  const text = String(q.question_text || q.question_text_en || '');
  const section = text.match(/^\s*\[([^\]]+)\]/)?.[1] || '';
  const label = /\bLISTENING\b|ĐỀ (?:THI|KIỂM TRA) NGHE/i.test(section) ? 'LISTENING'
    : /\bREADING\b|ĐỀ (?:THI|KIỂM TRA) ĐỌC/i.test(section) ? 'READING' : undefined;
  const part = Number(q.part_number || section.match(/\bPart\s*([1-7])\b/i)?.[1]);
  const partSkill = Number.isInteger(part) && part >= 1 && part <= 7 ? part <= 4 ? 'LISTENING' : 'READING' : undefined;
  if (label && partSkill && label !== partSkill) return undefined;
  if (label) return { skill: label, source: 'explicit_section_label' };
  if (partSkill) return { skill: partSkill, source: 'toeic_part' };
  const type = normalizedCourseSkill(q.question_type);
  if (type === 'SPEAKING' || type === 'WRITING') return { skill: type, source: 'task_type' };
  if (typeof q.audio_url === 'string' && q.audio_url.trim() || /\.(mp3|wav|ogg|m4a|aac|webm)(?:[?#].*)?$/i.test(String(q.media_url || '')))
    return { skill: 'LISTENING', source: 'question_audio' };
  return undefined;
}

export function resolveCourseQuestionSkill(q: CourseSkillQuestion): CourseQuestionSkill | undefined {
  return normalizedCourseSkill(q.skill_type) || courseSkillEvidence(q)?.skill;
}
