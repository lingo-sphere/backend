import { BadRequestException } from '@nestjs/common';
import { locateWritingEvidence } from './writing-evidence.util';

export const WRITING_SCORE_POLICY = 'writing-task-gate-v2';
export const WRITING_TASK_REVIEW_MESSAGE = 'Đánh giá đáp ứng đề chưa nhất quán sau kiểm tra. Bài được giữ để xem xét; chưa tính điểm.';
export const TASK_OUTCOMES = ['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE', 'UNCERTAIN'] as const;

export const WRITING_CRITERIA_BANDS = ['B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6'] as const;
export type WritingCriteriaBand = (typeof WRITING_CRITERIA_BANDS)[number];
export const WRITING_BAND_RANGES: Record<WritingCriteriaBand, [number, number]> = {
  B0: [0, 0],
  B1: [1, 39],
  B2: [40, 54],
  B3: [55, 69],
  B4: [70, 79],
  B5: [80, 89],
  B6: [90, 100],
};

export const WRITING_ERROR_SEVERITIES = ['MINOR', 'MODERATE', 'MAJOR'] as const;
export type WritingErrorSeverity = (typeof WRITING_ERROR_SEVERITIES)[number];
export const WRITING_ERROR_SEVERITY_WEIGHTS: Record<WritingErrorSeverity, number> = {
  MAJOR: 2.0,
  MODERATE: 1.0,
  MINOR: 0.4,
};

/** Core syntactic/verb grammar rules cannot be downgraded to MINOR (0.4) to dodge caps. */
const CORE_GRAMMAR_RULE_CODES = new Set<string>([
  'SUBJECT_VERB_AGREEMENT',
  'VERB_FORM',
  'SENTENCE_STRUCTURE',
  'PASSIVE',
  'CONDITIONAL',
  'RELATIVE_CLAUSE',
  'WORD_ORDER',
  'MODAL',
  'TENSES_PRESENT_SIMPLE',
  'TENSES_PAST_SIMPLE',
  'TENSES_PRESENT_PERFECT',
  'TENSES_PAST_PERFECT',
  'TENSES_FUTURE_SIMPLE',
  'TENSES_PRESENT_CONTINUOUS',
  'TENSES_PAST_CONTINUOUS',
]);

export function inferWritingErrorSeverity(
  category: string,
  severity?: unknown,
  ruleCode?: unknown,
): WritingErrorSeverity {
  const isCoreRule = typeof ruleCode === 'string' && CORE_GRAMMAR_RULE_CODES.has(ruleCode);
  if (severity === 'MAJOR') return 'MAJOR';
  if (severity === 'MODERATE') return 'MODERATE';
  if (severity === 'MINOR') {
    return isCoreRule ? 'MODERATE' : 'MINOR';
  }
  if (isCoreRule) return 'MODERATE';
  if (category === 'PUNCTUATION' || category === 'FORMAT' || category === 'STYLE' || category === 'SPELLING') {
    return 'MINOR';
  }
  return 'MODERATE';
}

export function bandForWritingScore(score: number): WritingCriteriaBand {
  if (score <= 0) return 'B0';
  if (score <= 39) return 'B1';
  if (score <= 54) return 'B2';
  if (score <= 69) return 'B3';
  if (score <= 79) return 'B4';
  if (score <= 89) return 'B5';
  return 'B6';
}

export function clampScoreToWritingBand(score: number, band: unknown): number {
  if (typeof band !== 'string' || !(band in WRITING_BAND_RANGES)) return score;
  const [low, high] = WRITING_BAND_RANGES[band as WritingCriteriaBand];
  return Math.max(low, Math.min(high, score));
}

export function computeWeightedWritingErrors(
  errors: Array<{ category?: string; severity?: unknown; rule_code?: unknown }>,
  wordCount: number,
) {
  const mandatory = errors.filter((e) => !['STYLE', 'FORMAT'].includes(String(e?.category || '')));
  let substantiveCount = 0;
  const weightedPoints = Math.round(
    mandatory.reduce((sum, e) => {
      const sev = inferWritingErrorSeverity(String(e?.category || 'GRAMMAR'), e?.severity, e?.rule_code);
      if (sev === 'MODERATE' || sev === 'MAJOR') substantiveCount += 1;
      return sum + WRITING_ERROR_SEVERITY_WEIGHTS[sev];
    }, 0) * 10,
  ) / 10;
  const densityPer100w = wordCount > 0 ? Math.round((weightedPoints / wordCount) * 1000) / 10 : 0;
  return {
    mandatory_error_count: mandatory.length,
    substantive_error_count: substantiveCount,
    weighted_error_points: weightedPoints,
    weighted_error_density_per_100w: densityPer100w,
  };
}

export function grammarCapFromWeightedErrors(
  weightedPoints: number,
  densityPer100w: number,
  wordCount = 100,
  substantiveErrorCount?: number,
): number | null {
  const shortTask = wordCount > 0 && wordCount < 60;

  if ((weightedPoints >= 6 && densityPer100w >= 12) || (shortTask && weightedPoints >= 4 && densityPer100w >= 12) || weightedPoints >= 18) {
    return 42;
  }
  if ((weightedPoints >= 5.5 && densityPer100w >= 8) || (shortTask && weightedPoints >= 3 && densityPer100w >= 8) || weightedPoints >= 13) {
    return 55;
  }
  if ((weightedPoints >= 3.5 && densityPer100w >= 5) || (shortTask && weightedPoints >= 2 && densityPer100w >= 5) || weightedPoints >= 8) {
    return 68;
  }
  if (weightedPoints >= 2.0 && (substantiveErrorCount === undefined || substantiveErrorCount >= 2)) {
    return 82;
  }
  if (typeof substantiveErrorCount === 'number' && substantiveErrorCount >= 1) {
    return 90;
  }
  return null;
}

export function applySemiCompensatoryBlend(
  weightedScore: number,
  scores: Record<string, number | null | undefined>,
): number {
  const core = [scores.task_achievement, scores.grammatical_accuracy].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v),
  );
  if (!core.length) return weightedScore;
  const minCore = Math.min(...core);
  if (minCore >= weightedScore) return weightedScore;
  return Math.round(0.85 * weightedScore + 0.15 * minCore);
}

/** Smooth, strictly monotonic compression into [floor..cap] to prevent ceiling clumping. */
export function smoothScaleBelowCap(score: number, cap: number): { finalScore: number; floor: number } {
  if (cap <= 0) return { finalScore: 0, floor: 0 };
  const spread = Math.min(12, Math.max(4, Math.round(cap * 0.22)));
  const floor = Math.max(1, cap - spread);
  if (score <= floor) return { finalScore: Math.max(0, Math.round(score)), floor };
  const ratio = Math.max(0, Math.min(1, (score - floor) / Math.max(1, 100 - floor)));
  const scaled = Math.min(cap, Math.round(floor + (cap - floor) * ratio));
  return { finalScore: scaled, floor };
}

const CEFR_LADDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type WritingCefrLevel = (typeof CEFR_LADDER)[number];

/** Estimate demonstrated CEFR relative to exercise target level and achieved score (prevents A2 95/100 claiming C2). */
export function estimateWritingCefr(
  exerciseLevel: string | undefined,
  overallScore: number,
  criteriaScores?: Record<string, number | null | undefined>,
): WritingCefrLevel {
  const norm = String(exerciseLevel || 'B1').toUpperCase();
  const baseIdx = Math.max(0, CEFR_LADDER.indexOf(norm as WritingCefrLevel));
  if (overallScore <= 0 || overallScore < 25) {
    return 'A1';
  }
  if (overallScore < 40) {
    return CEFR_LADDER[Math.min(1, Math.max(0, baseIdx - 2))];
  }
  if (overallScore < 55) {
    return CEFR_LADDER[Math.min(2, Math.max(0, baseIdx - 1))];
  }
  if (overallScore < 70) {
    return CEFR_LADDER[Math.min(3, baseIdx >= 3 ? baseIdx - 1 : baseIdx)];
  }
  if (overallScore < 88) {
    return CEFR_LADDER[baseIdx];
  }
  const g = typeof criteriaScores?.grammatical_accuracy === 'number' ? criteriaScores.grammatical_accuracy : overallScore;
  const v = typeof criteriaScores?.lexical_resource === 'number' ? criteriaScores.lexical_resource : overallScore;
  if (overallScore >= 94 && g >= 90 && v >= 90) {
    const maxAllowed = baseIdx >= 4 ? 5 : Math.min(4, baseIdx + 1);
    return CEFR_LADDER[Math.min(maxAllowed, baseIdx + 1)];
  }
  return CEFR_LADDER[baseIdx];
}

export interface WritingCapReason {
  cap: number;
  code: string;
  detail: string;
}

export interface WritingStrictSignals {
  word_count?: number;
  min_words?: number;
  length_ratio?: number;
  unique_word_ratio?: number;
  prompt_overlap_ratio?: number;
  mandatory_error_count?: number;
  substantive_error_count?: number;
  weighted_error_points?: number;
  weighted_error_density_per_100w?: number;
  visual_contradicted_count?: number;
  visual_contradicted_ratio?: number;
  missing_keywords_count?: number;
  task_achievement?: number | null;
  grammatical_accuracy?: number | null;
  coherence?: number | null;
  register?: number | null;
}

export interface WritingTaskAssessment {
  outcome: (typeof TASK_OUTCOMES)[number];
  reason: string;
  requirements: Array<{ requirement_id: string; text?: string; status: 'MET' | 'PARTIAL' | 'MISSING' | 'UNKNOWN'; evidence: string[] }>;
}
type TaskContext = { grading_version?: string; task_prompt?: string; task_requirements?: string[]; student_submission?: string };
export function usesWritingTaskPolicy(_task?: TaskContext) {
  return true;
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
      if (typeof quote !== 'string' || !quote.trim() || quote.length > 1200) return fail();
      const loc = locateWritingEvidence(source, quote);
      if (loc.status === 'INVALID') return fail();
      return loc.original.normalize('NFC');
    });
    if (item.status !== 'MISSING' && !evidence.length) return fail();
    return { requirement_id: item.requirement_id, text: requirements.find(r => r.id === item.requirement_id)!.text, status: item.status, evidence };
  });
  const core = checked.find(r => r.requirement_id === 'R0')!;
  if (typeof achievement !== 'number' || !Number.isFinite(achievement)) return fail();
  if (row.outcome === 'OFF_TOPIC' || row.outcome === 'UNGRADABLE') {
    if (achievement !== 0 || checked.some(r => r.status !== 'MISSING')) return fail();
  } else if (row.outcome === 'ON_TASK') {
    if (achievement < 70 || checked.some(r => r.status !== 'MET')) return fail();
  } else if (achievement <= 0 || achievement >= 80 || core.status === 'MISSING') return fail();
  return { outcome: row.outcome, reason: row.reason.trim(), requirements: checked };
}
/** Single unified deterministic 0–100 ceiling ladder with smooth scaling (writing-task-gate-v2). */
export function applyWritingScorePolicy(
  standard: string,
  exerciseType: string,
  raw: number,
  assessment: WritingTaskAssessment,
  partialCapsEnabled = true,
  signals?: WritingStrictSignals,
) {
  if (!Number.isFinite(raw)) throw new WritingTaskAssessmentError();
  const gate = assessment.outcome === 'OFF_TOPIC' || assessment.outcome === 'UNGRADABLE';
  if (standard === 'TOEIC') {
    if (gate) {
      // Picture band 1 allows a meaningful response inconsistent with the picture.
      const ceiling = exerciseType === 'DESCRIBE_PICTURE' && assessment.outcome === 'OFF_TOPIC' ? 1 : 0;
      if (raw > ceiling) throw new WritingTaskAssessmentError('Điểm tác vụ TOEIC không khớp kết luận đáp ứng đề');
    }
    const partialToeic = partialCapsEnabled && assessment.outcome === 'PARTIAL';
    if (partialToeic && raw === (exerciseType === 'DESCRIBE_PICTURE' ? 3 : exerciseType === 'WRITE_EMAIL' ? 4 : 5)) {
      throw new WritingTaskAssessmentError('Bài chưa hoàn thành yêu cầu không được nhận mức điểm tối đa');
    }
    return {
      version: WRITING_SCORE_POLICY,
      pre_policy_score: raw,
      balanced_score: raw,
      final_score: raw,
      applied_cap: null as number | null,
      scaling_mode: 'NONE' as const,
      reason_code: gate ? assessment.outcome : partialToeic ? 'PARTIAL_TASK' : 'RUBRIC',
      cap_reasons: [] as WritingCapReason[],
      partial_caps_enabled: partialCapsEnabled,
    };
  }
  const partial = partialCapsEnabled && assessment.outcome === 'PARTIAL';

  // Unified v2 full 0–100 deterministic ceiling ladder + semi-compensatory + smooth scaling
  const balanced = applySemiCompensatoryBlend(raw, {
    task_achievement: signals?.task_achievement,
    grammatical_accuracy: signals?.grammatical_accuracy,
  });
  const capReasons: WritingCapReason[] = [];

  if (gate) {
    capReasons.push({
      cap: 0,
      code: assessment.outcome,
      detail: assessment.outcome === 'OFF_TOPIC' ? 'Bài viết lạc đề hoàn toàn.' : 'Bài viết không đủ nội dung tiếng Anh hợp lệ để chấm.',
    });
  } else {
    const minWords = signals?.min_words ?? 0;
    const wordCount = signals?.word_count ?? 0;
    const lengthRatio = typeof signals?.length_ratio === 'number' ? signals.length_ratio : (minWords > 0 ? wordCount / minWords : 1);
    const overlap = signals?.prompt_overlap_ratio ?? 0;
    const uniqueRatio = signals?.unique_word_ratio ?? 1;
    const wErrPts = signals?.weighted_error_points ?? 0;
    const wErrDens = signals?.weighted_error_density_per_100w ?? 0;
    const substErrs = signals?.substantive_error_count;
    const shortTask = wordCount > 0 && wordCount < 60;
    const visCount = signals?.visual_contradicted_count ?? 0;
    const visRatio = signals?.visual_contradicted_ratio ?? 0;
    const missingKw = signals?.missing_keywords_count ?? 0;
    const tScore = signals?.task_achievement;
    const gScore = signals?.grammatical_accuracy;
    const cohScore = signals?.coherence;
    const regScore = signals?.register;

    // Tier 25: severe underlength (<15%), heavy prompt copying (>=65%), or minimal task (<=20)
    if (minWords > 0 && lengthRatio < 0.15) {
      capReasons.push({ cap: 25, code: 'SEVERE_UNDERLENGTH_15', detail: `Quá ngắn (${wordCount}/${minWords} từ, dưới 15% yêu cầu).` });
    }
    if (wordCount >= 15 && overlap >= 0.65) {
      capReasons.push({ cap: 25, code: 'HEAVY_PROMPT_COPY', detail: `Tỷ lệ sao chép cụm từ từ đề bài rất cao (${Math.round(overlap * 100)}%).` });
    }
    if (typeof tScore === 'number' && tScore <= 20) {
      capReasons.push({ cap: 25, code: 'MINIMAL_TASK', detail: `Điểm đáp ứng yêu cầu quá thấp (${tScore}/100).` });
    }

    // Tier 39: very short (15–29%), moderate prompt copying (45–64%), extreme padding repetition, >=75% visual contradiction, core <30
    if (minWords > 0 && lengthRatio >= 0.15 && lengthRatio < 0.30) {
      capReasons.push({ cap: 39, code: 'SEVERE_UNDERLENGTH_30', detail: `Thiếu độ dài nghiêm trọng (${wordCount}/${minWords} từ, dưới 30% yêu cầu).` });
    }
    if (wordCount >= 15 && overlap >= 0.45 && overlap < 0.65) {
      capReasons.push({ cap: 39, code: 'MODERATE_PROMPT_COPY', detail: `Sao chép nhiều cụm từ từ đề bài (${Math.round(overlap * 100)}%).` });
    }
    if (wordCount >= 80 && uniqueRatio < 0.28) {
      capReasons.push({ cap: 39, code: 'EXTREME_REPETITION', detail: `Lặp từ/nhồi chữ cực nặng (tỷ lệ từ khác nhau chỉ ${Math.round(uniqueRatio * 100)}%).` });
    }
    if (visCount >= 2 && visRatio >= 0.75) {
      capReasons.push({ cap: 39, code: 'VISUAL_MAJOR_CONTRADICTION', detail: `Phần lớn câu mô tả mâu thuẫn với hình ảnh (${Math.round(visRatio * 100)}%).` });
    }
    if ((typeof tScore === 'number' && tScore > 20 && tScore < 30) || (typeof gScore === 'number' && gScore < 30)) {
      capReasons.push({ cap: 39, code: 'CRITICAL_CORE_WEAKNESS', detail: 'Tiêu chí lõi (Đáp ứng đề hoặc Ngữ pháp) dưới 30.' });
    }

    // Tier 49: underlength 30–44%, severe error density/volume, >=50% visual contradiction, core <40
    if (minWords > 0 && lengthRatio >= 0.30 && lengthRatio < 0.45) {
      capReasons.push({ cap: 49, code: 'UNDERLENGTH_45', detail: `Thiếu dung lượng đáng kể (${wordCount}/${minWords} từ, dưới 45% yêu cầu).` });
    }
    const severeErr = (wErrPts >= 6 && wErrDens >= 12) || (shortTask && wErrPts >= 4 && wErrDens >= 12) || wErrPts >= 18;
    if (severeErr) {
      capReasons.push({ cap: 49, code: 'SEVERE_ERROR_DENSITY', detail: `Lỗi ngôn ngữ nghiêm trọng (${wErrPts} điểm lỗi, mật độ ${wErrDens}/100 từ).` });
    }
    if (visCount >= 1 && visRatio >= 0.50 && visRatio < 0.75) {
      capReasons.push({ cap: 49, code: 'VISUAL_HALF_CONTRADICTION', detail: `Từ 50% câu mô tả mâu thuẫn với ảnh (${Math.round(visRatio * 100)}%).` });
    }
    if ((typeof tScore === 'number' && tScore >= 30 && tScore < 40) || (typeof gScore === 'number' && gScore >= 30 && gScore < 40)) {
      capReasons.push({ cap: 49, code: 'WEAK_CORE_40', detail: 'Tiêu chí lõi (Đáp ứng đề hoặc Ngữ pháp) dưới 40.' });
    }

    // Tier 65: underlength 45–69%, high error density/volume, >=2 contradicted visual sentences, essay coherence breakdown, core <55
    if (minWords > 0 && lengthRatio >= 0.45 && lengthRatio < 0.70) {
      capReasons.push({ cap: 65, code: 'UNDERLENGTH_70', detail: `Chưa đủ độ dài tối thiểu (${wordCount}/${minWords} từ, dưới 70% yêu cầu).` });
    }
    const highErr = !severeErr && ((wErrPts >= 5.5 && wErrDens >= 8) || (shortTask && wErrPts >= 3 && wErrDens >= 8) || wErrPts >= 13);
    if (highErr) {
      capReasons.push({ cap: 65, code: 'HIGH_ERROR_DENSITY', detail: `Mật độ/số lượng lỗi ngôn ngữ cao (${wErrPts} điểm lỗi, ${wErrDens}/100 từ).` });
    }
    if (visCount >= 2 && visRatio < 0.50) {
      capReasons.push({ cap: 65, code: 'VISUAL_MULTI_CONTRADICTION', detail: `Có ${visCount} câu mô tả mâu thuẫn với hình ảnh.` });
    }
    if (exerciseType === 'EXPRESS_OPINION' && typeof cohScore === 'number' && cohScore < 60) {
      capReasons.push({ cap: 65, code: 'ESSAY_COHERENCE_BREAKDOWN', detail: `Mạch lạc và tính nhất quán lập trường bài luận yếu (${cohScore}/100).` });
    }
    if ((typeof tScore === 'number' && tScore >= 40 && tScore < 55) || (typeof gScore === 'number' && gScore >= 40 && gScore < 55)) {
      capReasons.push({ cap: 65, code: 'WEAK_CORE_55', detail: 'Tiêu chí lõi (Đáp ứng đề hoặc Ngữ pháp) dưới 55.' });
    }

    // Tier 75: moderate error density/volume, 1 contradicted visual sentence, grammar <68, email register failure
    const modErr = !severeErr && !highErr && ((wErrPts >= 3.5 && wErrDens >= 5) || (shortTask && wErrPts >= 2 && wErrDens >= 5) || wErrPts >= 8);
    if (modErr) {
      capReasons.push({ cap: 75, code: 'MODERATE_ERROR_DENSITY', detail: `Mật độ/số lượng lỗi ngôn ngữ đáng chú ý (${wErrPts} điểm lỗi, ${wErrDens}/100 từ).` });
    }
    if (visCount === 1 && visRatio < 0.50) {
      capReasons.push({ cap: 75, code: 'VISUAL_SINGLE_CONTRADICTION', detail: 'Có 1 câu mô tả chi tiết mâu thuẫn với hình ảnh.' });
    }
    if (typeof gScore === 'number' && gScore >= 55 && gScore < 68) {
      capReasons.push({ cap: 75, code: 'GRAMMAR_BELOW_68', detail: `Điểm ngữ pháp dưới ngưỡng 68 (${gScore}/100).` });
    }
    if (exerciseType === 'WRITE_EMAIL' && typeof regScore === 'number' && regScore < 68) {
      capReasons.push({ cap: 75, code: 'EMAIL_REGISTER_FAILURE', detail: `Giọng điệu/văn phong email không phù hợp bối cảnh giao tiếp (${regScore}/100).` });
    }

    // Tier 79: PARTIAL task, missing required keywords, or underlength 70–89%
    if (partial) {
      capReasons.push({ cap: 79, code: 'PARTIAL_TASK', detail: 'Bài viết mới hoàn thành một phần yêu cầu đề (PARTIAL).' });
    } else if (partialCapsEnabled && missingKw >= 1 && exerciseType === 'DESCRIBE_PICTURE') {
      capReasons.push({ cap: 79, code: 'MISSING_REQUIRED_KEYWORDS', detail: `Thiếu ${missingKw} từ khóa bắt buộc của đề bài.` });
    } else if (partialCapsEnabled && minWords > 0 && lengthRatio >= 0.70 && lengthRatio < 0.90) {
      capReasons.push({ cap: 79, code: 'UNDERLENGTH_90', detail: `Độ dài còn dưới 90% mức tối thiểu (${wordCount}/${minWords} từ).` });
    }

    // Tier 85 & Tier 92: close the 1–3 substantive error inflation gap (never award 95–100 with real errors)
    const noticeableErr = !severeErr && !highErr && !modErr && wErrPts >= 2.0 && (substErrs === undefined || substErrs >= 2);
    if (noticeableErr) {
      capReasons.push({ cap: 85, code: 'NOTICEABLE_ERRORS', detail: `Còn nhiều lỗi ngôn ngữ bắt buộc (${wErrPts} điểm lỗi).` });
    } else if (!severeErr && !highErr && !modErr && typeof substErrs === 'number' && substErrs >= 1) {
      capReasons.push({ cap: 92, code: 'SUBSTANTIVE_ERROR_NO_PERFECT', detail: `Còn ${substErrs} lỗi ngữ pháp/từ vựng thực chất nên không đạt mức xuất sắc tuyệt đối.` });
    }
  }

  capReasons.sort((a, b) => a.cap - b.cap);
  const strongest = capReasons[0] ?? null;
  const appliedCap = strongest ? strongest.cap : null;

  let finalScore = balanced;
  let scalingMode: 'NONE' | 'HARD_ZERO' | 'SMOOTH_BELOW_CAP' = 'NONE';
  let smoothFloor: number | undefined;
  if (appliedCap === 0) {
    finalScore = 0;
    scalingMode = 'HARD_ZERO';
  } else if (appliedCap !== null) {
    const { finalScore: scaled, floor } = smoothScaleBelowCap(balanced, appliedCap);
    finalScore = scaled;
    smoothFloor = floor;
    scalingMode = scaled !== balanced ? 'SMOOTH_BELOW_CAP' : 'NONE';
  }

  return {
    version: WRITING_SCORE_POLICY,
    pre_policy_score: raw,
    balanced_score: balanced,
    final_score: finalScore,
    applied_cap: appliedCap,
    scaling_mode: scalingMode,
    ...(smoothFloor !== undefined ? { smooth_floor: smoothFloor } : {}),
    reason_code: strongest ? strongest.code : 'RUBRIC',
    cap_reasons: capReasons,
    partial_caps_enabled: partialCapsEnabled,
    ...(typeof signals?.weighted_error_density_per_100w === 'number' &&
    signals.weighted_error_density_per_100w > 0
      ? { weighted_error_density_per_100w: signals.weighted_error_density_per_100w }
      : {}),
  };
}
