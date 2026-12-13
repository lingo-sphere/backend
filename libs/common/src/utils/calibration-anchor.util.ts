import { evaluateDiscrepancy } from './grading-comparison.util';

export type CalibrationSkill = 'SPEAKING' | 'WRITING';
export type CalibrationScoreBand = 'LOW' | 'MID' | 'HIGH';

export const AI_CALIBRATION_ANCHOR_QUEUE = 'ai_calibration_anchor_queue';
export const AI_CALIBRATION_ANCHOR_EVENT = 'TEACHER_CALIBRATION_ANCHOR_SYNC';

export interface TeacherCalibrationAnchorEvent {
  event: typeof AI_CALIBRATION_ANCHOR_EVENT;
  event_id: string;
  source_service: 'PRACTICE' | 'COURSE';
  anchor: CalibrationAnchorRecord;
}

export interface CalibrationAnchorRecord {
  skill: CalibrationSkill;
  exercise_id?: string;
  exercise_type: string;
  cefr_level?: string;
  grading_standard: 'PRACTICAL' | 'TOEIC';
  score_band: CalibrationScoreBand;
  overall_score: number;
  raw_score?: number | null;
  criteria_scores?: Record<string, number | null>;
  task_outcome?: string;
  excerpt: string;
  reviewer_rationale_short: string;
  source_submission_id: string;
  verified_by_teachers_count?: number;
  is_active?: boolean;
  rubric_version?: string;
  updated_at?: Date | string;
}

export interface CalibrationAnchorPromptItem {
  band: CalibrationScoreBand;
  overall_score: number;
  raw_score?: number | null;
  task_outcome?: string;
  criteria_scores: Record<string, number | null>;
  excerpt: string;
  rationale: string;
}

const BAND_ORDER: CalibrationScoreBand[] = ['LOW', 'MID', 'HIGH'];

export const DEFAULT_CALIBRATION_PROMPT_MAX_CHARS = 1200;

/**
 * Normalize an overall/raw score into LOW (<55%), MID (55..79%), HIGH (>=80%).
 */
export function classifyCalibrationScoreBand(
  score: number,
  gradingStandard: 'PRACTICAL' | 'TOEIC' = 'PRACTICAL',
  maxScore = 100,
): CalibrationScoreBand {
  const safeScore = Number.isFinite(score) ? score : 0;
  const pct =
    gradingStandard === 'TOEIC' && maxScore > 0 && maxScore <= 10
      ? (safeScore / maxScore) * 100
      : safeScore;
  if (pct < 55) return 'LOW';
  if (pct < 80) return 'MID';
  return 'HIGH';
}

function truncateClean(text: string, maxLen: number): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 3)).trimEnd()}...`;
}

function sanitizeCriteriaScores(
  scores?: Record<string, number | null>,
): Record<string, number | null> {
  if (!scores || typeof scores !== 'object') return {};
  const out: Record<string, number | null> = {};
  for (const [key, value] of Object.entries(scores)) {
    if (value === null) {
      out[key] = null;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = Math.round(value * 100) / 100;
    }
  }
  return out;
}

function toTimestamp(value?: Date | string): number {
  if (!value) return 0;
  const ts = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Pick at most one representative anchor per score band (LOW, MID, HIGH),
 * preferring exact exercise matches first (tierPriority), higher teacher count, then recency.
 */
export function selectBalancedCalibrationAnchors(
  records: Array<CalibrationAnchorRecord & { _tier?: number }>,
  maxCount = 3,
): CalibrationAnchorRecord[] {
  if (!Array.isArray(records) || !records.length) return [];

  const bestByBand = new Map<CalibrationScoreBand, CalibrationAnchorRecord & { _tier?: number }>();

  for (const row of records) {
    if (!row || !BAND_ORDER.includes(row.score_band)) continue;
    if (!row.excerpt?.trim() || !row.reviewer_rationale_short?.trim()) continue;

    const current = bestByBand.get(row.score_band);
    if (!current) {
      bestByBand.set(row.score_band, row);
      continue;
    }

    const rowTier = row._tier ?? 0;
    const curTier = current._tier ?? 0;
    if (rowTier < curTier) {
      bestByBand.set(row.score_band, row);
      continue;
    }
    if (rowTier > curTier) continue;

    const rowVer = row.verified_by_teachers_count ?? 1;
    const curVer = current.verified_by_teachers_count ?? 1;
    if (rowVer > curVer) {
      bestByBand.set(row.score_band, row);
      continue;
    }
    if (rowVer === curVer && toTimestamp(row.updated_at) > toTimestamp(current.updated_at)) {
      bestByBand.set(row.score_band, row);
    }
  }

  const ordered: CalibrationAnchorRecord[] = [];
  for (const band of BAND_ORDER) {
    const picked = bestByBand.get(band);
    if (picked) {
      const { _tier: _ignored, ...clean } = picked;
      ordered.push(clean);
      if (ordered.length >= maxCount) break;
    }
  }
  return ordered;
}

/**
 * Convert raw anchor records into compact prompt items strictly bounded under maxChars (~300 tokens).
 * Dynamically allocates per-item excerpt/rationale budgets so all 3 bands (LOW, MID, HIGH) fit cleanly.
 */
export function formatCalibrationAnchorsForPrompt(
  records: CalibrationAnchorRecord[],
  maxChars = DEFAULT_CALIBRATION_PROMPT_MAX_CHARS,
): CalibrationAnchorPromptItem[] {
  if (!Array.isArray(records) || !records.length) return [];

  const selected = records.slice(0, 3);
  const totalBudget = Math.max(360, maxChars);
  const perItemBudget = Math.floor((totalBudget - 10) / selected.length);
  const formatted: CalibrationAnchorPromptItem[] = [];
  let remaining = totalBudget - 4;

  for (let i = 0; i < selected.length; i++) {
    const row = selected[i];
    const criteria = sanitizeCriteriaScores(row.criteria_scores);
    const baseItem: CalibrationAnchorPromptItem = {
      band: row.score_band,
      overall_score: Math.round(row.overall_score * 100) / 100,
      ...(row.raw_score !== undefined ? { raw_score: row.raw_score } : {}),
      ...(row.task_outcome ? { task_outcome: row.task_outcome } : {}),
      criteria_scores: criteria,
      excerpt: '',
      rationale: '',
    };
    const overhead = JSON.stringify(baseItem).length + 4;
    const itemAllowance = Math.min(perItemBudget, remaining) - overhead;
    const textPool = Math.max(60, itemAllowance);
    const excerptLimit = Math.min(200, Math.max(36, Math.floor(textPool * 0.52)));
    const rationaleLimit = Math.min(140, Math.max(30, textPool - excerptLimit));

    const item: CalibrationAnchorPromptItem = {
      ...baseItem,
      excerpt: truncateClean(row.excerpt, excerptLimit),
      rationale: truncateClean(row.reviewer_rationale_short, rationaleLimit),
    };

    const itemLen = JSON.stringify(item).length + 1;
    if (formatted.length > 0 && itemLen > remaining) {
      // Tighten minimally only if remaining budget is tight
      const tighterPool = Math.max(40, remaining - overhead);
      item.excerpt = truncateClean(row.excerpt, Math.max(24, Math.floor(tighterPool * 0.5)));
      item.rationale = truncateClean(row.reviewer_rationale_short, Math.max(20, tighterPool - Math.floor(tighterPool * 0.5)));
      if (JSON.stringify(item).length + 1 > remaining) break;
    }

    formatted.push(item);
    remaining -= JSON.stringify(item).length + 1;
  }

  return formatted;
}

/**
 * Compact Vietnamese calibration block for Speaking LLM system prompt.
 */
export function formatCalibrationAnchorsTextBlock(
  anchors?: CalibrationAnchorPromptItem[],
  skill: CalibrationSkill = 'SPEAKING',
): string {
  if (!Array.isArray(anchors) || !anchors.length) return '';
  const payload = JSON.stringify(anchors);
  const clipped = payload.length > DEFAULT_CALIBRATION_PROMPT_MAX_CHARS
    ? payload.slice(0, DEFAULT_CALIBRATION_PROMPT_MAX_CHARS)
    : payload;
  return `\nMỐC HIỆU CHUẨN ĐIỂM GIÁO VIÊN (${skill} CALIBRATION ANCHORS — chỉ dùng để neo độ khắt khe và phân tầng LOW/MID/HIGH theo đúng chuẩn rubric; tuyệt đối không bắt học viên lặp lại ý hay từ của bài mẫu): ${clipped}`;
}

const CONTROLLED_SPEAKING_TYPES = new Set([
  'READ_ALOUD',
  'REPEAT_AFTER_AUDIO',
  'SHADOW_SPEAKING',
]);

function firstFiniteNumber(...candidates: unknown[]): number | null {
  for (const v of candidates) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return null;
}

function buildTeacherRationale(
  teacherAssessment: Record<string, any> | undefined,
  doc: Record<string, any>,
  approvedScore: number,
  maxScore: number,
): string {
  const feedback =
    teacherAssessment?.feedback ||
    doc?.practice_review?.feedback ||
    doc?.teacher_consensus_summary?.feedback ||
    doc?.teacher_feedback ||
    doc?.official_score_approval?.reason ||
    '';
  const notes = teacherAssessment?.teacher_notes || doc?.practice_review?.teacher_grading?.teacher_notes || '';
  const tags: string[] = Array.isArray(teacherAssessment?.feedback_tags)
    ? teacherAssessment.feedback_tags
    : Array.isArray(doc?.practice_review?.teacher_grading?.feedback_tags)
      ? doc.practice_review.teacher_grading.feedback_tags
      : [];

  const parts: string[] = [];
  if (typeof feedback === 'string' && feedback.trim()) parts.push(feedback.trim());
  if (typeof notes === 'string' && notes.trim() && notes.trim() !== feedback.trim()) {
    parts.push(notes.trim());
  }
  if (tags.length && parts.join(' ').length < 180) {
    parts.push(`[Tags: ${tags.slice(0, 4).join(', ')}]`);
  }
  const combined = parts.join(' | ').trim();
  return truncateClean(combined || `Giáo viên xác nhận điểm ${approvedScore}/${maxScore}.`, 280);
}

function resolveCefrLevel(doc: Record<string, any>): string {
  const raw =
    doc?.classification_snapshot?.cefr_level ||
    doc?.task_snapshot?.cefr_level ||
    doc?.classification_snapshot?.writing_level ||
    doc?.task_snapshot?.writing_level ||
    doc?.estimated_cefr ||
    'B1';
  return String(raw).trim().toUpperCase() || 'B1';
}

function resolveReviewerCount(doc: Record<string, any>): number {
  const reviewers = doc?.teacher_consensus_summary?.selected_reviewers;
  return Array.isArray(reviewers) && reviewers.length > 0 ? reviewers.length : 1;
}

function hasLargeSingleTeacherDiscrepancy(
  doc: Record<string, any>,
  grading: Record<string, any> | undefined,
  approvedScore: number,
  rawScore: number | null,
  standard: 'PRACTICAL' | 'TOEIC',
  maxScore: number,
  outcome: string | undefined,
): boolean {
  const reviewersCount = resolveReviewerCount(doc);
  if (reviewersCount > 1) return false;
  if (doc?.practice_review?.grading_comparison?.is_large_discrepancy === true) return true;
  if (doc?.grading_comparison?.is_large_discrepancy === true) return true;
  const aiScore = firstFiniteNumber(
    doc?.original_ai_score,
    doc?.ai_evaluation?.overall_score,
    doc?.grading_origin !== 'TEACHER' ? doc?.ai_score : null,
  );
  const aiRawScore = firstFiniteNumber(
    doc?.original_ai_raw_score,
    doc?.ai_evaluation?.raw_score,
  );
  const aiOutcome = doc?.ai_evaluation?.task_assessment?.outcome;
  if (aiScore === null && aiRawScore === null) return false;
  const check = evaluateDiscrepancy({
    aiScore,
    teacherScore: approvedScore,
    aiRawScore,
    teacherRawScore: rawScore,
    maxScore,
    gradingStandard: standard,
    aiOutcome,
    teacherOutcome: outcome ?? grading?.task_assessment?.outcome,
  });
  return check.is_large;
}

/**
 * Shared single-source-of-truth extractor for Practice Writing teacher-graded submissions.
 * Prioritizes official teacher criteria_scores & outcome from teacherAssessment / practice_review.teacher_grading.
 */
export function buildWritingCalibrationAnchor(
  doc: Record<string, any>,
  teacherAssessment?: Record<string, any>,
): CalibrationAnchorRecord | null {
  if (!doc || !doc._id) return null;
  const grading = teacherAssessment || doc?.practice_review?.teacher_grading;
  const outcome =
    grading?.task_assessment?.outcome ||
    doc?.teacher_consensus_summary?.outcome ||
    doc?.ai_evaluation?.task_assessment?.outcome;
  if (outcome === 'UNGRADABLE' || doc?.is_empty_submission === true) return null;

  const content = String(doc?.content || '').trim();
  if (content.length < 15) return null;

  const approvedScore = firstFiniteNumber(
    grading?.overall_score,
    doc?.teacher_consensus_summary?.score,
    doc?.practice_review?.score,
    doc?.final_score,
    doc?.overall_score,
  );
  if (approvedScore === null) return null;

  const exerciseType = String(
    doc?.exercise_type ||
      doc?.classification_snapshot?.exercise_type ||
      doc?.task_snapshot?.exercise_type ||
      grading?.rubric_snapshot?.exercise_type ||
      '',
  ).trim();
  if (!exerciseType) return null;

  const standardRaw =
    grading?.rubric_snapshot?.standard ||
    doc?.practice_review?.grading_standard ||
    doc?.grading_standard ||
    doc?.task_snapshot?.grading_standard;
  const standard: 'PRACTICAL' | 'TOEIC' = standardRaw === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
  const maxScore = firstFiniteNumber(grading?.max_score, doc?.practice_review?.max_score, doc?.max_score, 100) || 100;
  const rawScore = firstFiniteNumber(grading?.raw_score, doc?.practice_review?.raw_score, doc?.raw_score);

  const teacherCriteria = grading?.criteria_scores;
  const aiCriteria = doc?.ai_evaluation?.criteria_scores;
  const criteriaScores = teacherCriteria
    ? sanitizeCriteriaScores(teacherCriteria)
    : sanitizeCriteriaScores({
        task_achievement: doc?.task_achievement_score ?? aiCriteria?.task_achievement ?? null,
        grammatical_accuracy: doc?.grammatical_accuracy_score ?? aiCriteria?.grammatical_accuracy ?? null,
        lexical_resource: doc?.lexical_resource_score ?? aiCriteria?.lexical_resource ?? null,
        coherence: doc?.coherence_score ?? aiCriteria?.coherence ?? null,
        naturalness: doc?.naturalness_score ?? aiCriteria?.naturalness ?? null,
        register: doc?.register_score ?? aiCriteria?.register ?? null,
      });

  return {
    skill: 'WRITING',
    exercise_id: doc?.exercise_id ? String(doc.exercise_id) : undefined,
    exercise_type: exerciseType,
    cefr_level: resolveCefrLevel(doc),
    grading_standard: standard,
    score_band: classifyCalibrationScoreBand(
      standard === 'TOEIC' && rawScore !== null ? rawScore : approvedScore,
      standard,
      standard === 'TOEIC' ? maxScore : 100,
    ),
    overall_score: approvedScore,
    raw_score: rawScore,
    criteria_scores: criteriaScores,
    task_outcome: outcome,
    excerpt: truncateClean(content, 360),
    reviewer_rationale_short: buildTeacherRationale(grading, doc, approvedScore, standard === 'TOEIC' ? maxScore : 100),
    source_submission_id: String(doc._id),
    verified_by_teachers_count: resolveReviewerCount(doc),
    is_active: !hasLargeSingleTeacherDiscrepancy(doc, grading, approvedScore, rawScore, standard, maxScore, outcome),
    rubric_version: grading?.rubric_snapshot?.version || doc?.grading_version || 'writing-v4',
  };
}

/**
 * Shared single-source-of-truth extractor for Practice Speaking teacher-graded attempts.
 * Skips controlled scripted tasks (READ_ALOUD / REPEAT_AFTER_AUDIO / SHADOW_SPEAKING) and UNGRADABLE turns.
 */
export function buildSpeakingCalibrationAnchor(
  doc: Record<string, any>,
  teacherAssessment?: Record<string, any>,
): CalibrationAnchorRecord | null {
  if (!doc || !doc._id) return null;
  const grading = teacherAssessment || doc?.practice_review?.teacher_grading;
  const outcome =
    grading?.task_assessment?.outcome ||
    doc?.teacher_consensus_summary?.outcome ||
    doc?.ai_evaluation?.task_assessment?.outcome;
  if (outcome === 'UNGRADABLE') return null;

  const exerciseType = String(
    doc?.exercise_type ||
      doc?.classification_snapshot?.exercise_type ||
      doc?.task_snapshot?.exercise_type ||
      grading?.rubric_snapshot?.exercise_type ||
      '',
  ).trim();
  if (!exerciseType || CONTROLLED_SPEAKING_TYPES.has(exerciseType)) return null;

  const dialogueTranscript = Array.isArray(doc?.dialogue_turns_results)
    ? doc.dialogue_turns_results
        .map((t: any) => String(t?.user_transcription || '').trim())
        .filter(Boolean)
        .join(' ')
    : '';
  const transcript = String(
    doc?.transcription || doc?.ai_evaluation?.transcript || dialogueTranscript || '',
  ).trim();
  const clearSpeech = transcript.replace(/\[(?:unintelligible|unclear)\]/gi, ' ').replace(/\s+/g, ' ').trim();
  const unclearMatches = transcript.match(/\[(?:unintelligible|unclear)\]/gi) || [];
  const clearWords = clearSpeech ? clearSpeech.split(/\s+/).filter(Boolean).length : 0;
  if (clearSpeech.length < 10 || clearWords < 3 || unclearMatches.length >= clearWords) return null;

  const approvedScore = firstFiniteNumber(
    grading?.overall_score,
    doc?.teacher_consensus_summary?.score,
    doc?.practice_review?.score,
    doc?.final_score,
    doc?.overall_score,
  );
  if (approvedScore === null) return null;

  const standardRaw =
    grading?.rubric_snapshot?.standard ||
    doc?.practice_review?.grading_standard ||
    doc?.grading_standard ||
    doc?.task_snapshot?.grading_standard;
  const standard: 'PRACTICAL' | 'TOEIC' = standardRaw === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
  const maxScore = firstFiniteNumber(grading?.max_score, doc?.practice_review?.max_score, doc?.max_score, 100) || 100;
  const rawScore = firstFiniteNumber(grading?.raw_score, doc?.practice_review?.raw_score, doc?.raw_score);

  const teacherCriteria = grading?.criteria_scores;
  const aiCriteria = doc?.ai_evaluation?.criteria_scores;
  const criteriaScores = teacherCriteria
    ? sanitizeCriteriaScores(teacherCriteria)
    : sanitizeCriteriaScores({
        pronunciation: doc?.pronunciation_score ?? aiCriteria?.pronunciation ?? null,
        fluency: doc?.fluency_score ?? aiCriteria?.fluency ?? null,
        grammatical_accuracy: doc?.grammar_score ?? aiCriteria?.grammatical_accuracy ?? null,
        lexical_resource: doc?.vocabulary_score ?? aiCriteria?.lexical_resource ?? null,
        task_achievement: doc?.content_score ?? aiCriteria?.task_achievement ?? null,
        naturalness: doc?.coherence_score ?? aiCriteria?.naturalness ?? null,
      });

  return {
    skill: 'SPEAKING',
    exercise_id: doc?.exercise_id ? String(doc.exercise_id) : undefined,
    exercise_type: exerciseType,
    cefr_level: resolveCefrLevel(doc),
    grading_standard: standard,
    score_band: classifyCalibrationScoreBand(
      standard === 'TOEIC' && rawScore !== null ? rawScore : approvedScore,
      standard,
      standard === 'TOEIC' ? maxScore : 100,
    ),
    overall_score: approvedScore,
    raw_score: rawScore,
    criteria_scores: criteriaScores,
    task_outcome: outcome,
    excerpt: truncateClean(transcript, 360),
    reviewer_rationale_short: buildTeacherRationale(grading, doc, approvedScore, standard === 'TOEIC' ? maxScore : 100),
    source_submission_id: String(doc._id),
    verified_by_teachers_count: resolveReviewerCount(doc),
    is_active: !hasLargeSingleTeacherDiscrepancy(doc, grading, approvedScore, rawScore, standard, maxScore, outcome),
    rubric_version: grading?.rubric_snapshot?.version || doc?.grading_version || 'speaking-v4',
  };
}

/**
 * Shared single-source-of-truth extractor for Course Test (progress_db.user_skill_submissions)
 * teacher-graded Speaking/Writing submissions. Uses `COURSE:<id>` prefix to avoid cross-DB ID collisions.
 */
export function buildCourseSkillCalibrationAnchor(
  doc: Record<string, any>,
  teacherAssessment?: Record<string, any>,
): CalibrationAnchorRecord | null {
  if (!doc || !doc._id) return null;
  const skill = String(doc?.skill || '').toUpperCase();
  if (skill !== 'WRITING' && skill !== 'SPEAKING') return null;

  const grading = teacherAssessment || doc?.teacher_grading;
  const outcome =
    grading?.task_assessment?.outcome ||
    doc?.teacher_consensus_summary?.outcome ||
    doc?.ai_evaluation?.task_assessment?.outcome;
  if (outcome === 'UNGRADABLE') return null;

  const exerciseType = String(
    doc?.task_snapshot?.exercise_type ||
      grading?.rubric_snapshot?.exercise_type ||
      (skill === 'WRITING' ? 'EXPRESS_OPINION' : ''),
  ).trim();
  if (!exerciseType) return null;
  if (skill === 'SPEAKING' && CONTROLLED_SPEAKING_TYPES.has(exerciseType)) return null;

  const excerptRaw =
    skill === 'WRITING'
      ? String(doc?.essay_text || '').trim()
      : String(doc?.ai_evaluation?.transcript || doc?.whisper_transcript || '').trim();
  const minLen = skill === 'WRITING' ? 15 : 10;
  if (excerptRaw.length < minLen) return null;

  const approvedScore = firstFiniteNumber(
    grading?.overall_score,
    doc?.teacher_consensus_summary?.score,
    doc?.teacher_score,
    doc?.final_score,
  );
  if (approvedScore === null) return null;

  const standardRaw =
    grading?.rubric_snapshot?.standard || doc?.task_snapshot?.grading_standard || 'PRACTICAL';
  const standard: 'PRACTICAL' | 'TOEIC' = standardRaw === 'TOEIC' ? 'TOEIC' : 'PRACTICAL';
  const maxScore = firstFiniteNumber(grading?.max_score, 100) || 100;
  const rawScore = firstFiniteNumber(grading?.raw_score);

  const teacherCriteria = grading?.criteria_scores;
  const aiCriteria = doc?.ai_evaluation?.criteria_scores;
  const criteriaScores = teacherCriteria
    ? sanitizeCriteriaScores(teacherCriteria)
    : sanitizeCriteriaScores(aiCriteria || {});

  const exerciseId = doc?.task_snapshot?.exercise_id
    ? String(doc.task_snapshot.exercise_id)
    : doc?.course_id && doc?.module_id
      ? `course:${doc.course_id}:${doc.module_id}`
      : undefined;

  return {
    skill: skill as CalibrationSkill,
    exercise_id: exerciseId,
    exercise_type: exerciseType,
    cefr_level: resolveCefrLevel(doc),
    grading_standard: standard,
    score_band: classifyCalibrationScoreBand(
      standard === 'TOEIC' && rawScore !== null ? rawScore : approvedScore,
      standard,
      standard === 'TOEIC' ? maxScore : 100,
    ),
    overall_score: approvedScore,
    raw_score: rawScore,
    criteria_scores: criteriaScores,
    task_outcome: outcome,
    excerpt: truncateClean(excerptRaw, 360),
    reviewer_rationale_short: buildTeacherRationale(grading, doc, approvedScore, standard === 'TOEIC' ? maxScore : 100),
    source_submission_id: `COURSE:${String(doc._id)}`,
    verified_by_teachers_count: resolveReviewerCount(doc),
    is_active: !hasLargeSingleTeacherDiscrepancy(doc, grading, approvedScore, rawScore, standard, maxScore, outcome),
    rubric_version:
      grading?.rubric_snapshot?.version ||
      doc?.grading_version ||
      (skill === 'WRITING' ? 'writing-v4' : 'speaking-v4'),
  };
}
