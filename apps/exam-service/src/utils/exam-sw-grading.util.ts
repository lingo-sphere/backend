import { ToeicScoringUtil } from './toeic-scoring.util';
import { isStoredExamAudio } from './exam-recording.util';

export type ExamAiAnswerKind =
  | 'SPEAKING_AUDIO'
  | 'SPEAKING_NO_AUDIO'
  | 'WRITING_TEXT'
  | 'NONE';

export function isAudioAnswerData(value?: string | null): boolean {
  const raw = (value || '').trim();
  if (!raw) return false;
  return (
    /^data:audio\//i.test(raw) || isStoredExamAudio(raw) ||
    raw.includes('audio/webm') ||
    raw.includes('audio/mp3') ||
    raw.includes('audio/mpeg') ||
    raw.includes('audio/wav') ||
    raw.includes('audio/mp4') ||
    raw.includes('audio/ogg') ||
    raw.startsWith('blob:')
  );
}

export function extractAudioMimeType(audioData?: string | null): string {
  const raw = (audioData || '').trim();
  const match = raw.match(/^data:(audio\/[a-z0-9.+-]+)/i);
  if (match && match[1]) {
    return match[1].toLowerCase();
  }
  return 'audio/webm';
}

/**
 * Classifies an exam answer strictly by section metadata first so Speaking outline
 * notes are never misrouted to Writing AI grading, and short Writing answers (<= 15 chars)
 * are still evaluated instead of silently skipped.
 */
export function classifyExamAnswerForAi(params: {
  section?: string;
  rawSelected?: string | null;
  partNumber?: number;
  correctOption?: string | null;
}): ExamAiAnswerKind {
  const rawSel = (params.rawSelected || '').trim();
  if (!rawSel) return 'NONE';

  const section = String(params.section || '').trim().toUpperCase();
  const isAudio = isAudioAnswerData(rawSel);

  if (section === 'SPEAKING') {
    return isAudio ? 'SPEAKING_AUDIO' : 'SPEAKING_NO_AUDIO';
  }
  if (section === 'WRITING') {
    return isAudio ? 'NONE' : 'WRITING_TEXT';
  }

  // Legacy fallback when section was not tagged on the question
  if (isAudio) return 'SPEAKING_AUDIO';
  const upper = rawSel.toUpperCase();
  const expected = (params.correctOption || '').trim().toUpperCase();
  const partNum = Number(params.partNumber || 0);
  if (
    !['A', 'B', 'C', 'D'].includes(upper) &&
    (expected === 'WRITING' || (expected.length === 0 && partNum >= 8))
  ) {
    return 'WRITING_TEXT';
  }
  return 'NONE';
}

export type ExamSpeakingExerciseType =
  | 'READ_ALOUD'
  | 'DESCRIBE_PICTURE'
  | 'RESPOND_USING_INFORMATION'
  | 'OPINION_RESPONSE'
  | 'ANSWER_QUESTION';

export function isImageMediaRef(value?: string | null): boolean {
  const raw = (value || '').trim();
  if (!raw) return false;
  if (/^[a-f\d]{24}$/i.test(raw)) return true;
  if (/\.(mp3|wav|webm|ogg|m4a|aac|opus)(\?|$)/i.test(raw)) return false;
  if (/^data:image\//i.test(raw)) return true;
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(raw) || /image|photo|picture/i.test(raw);
}

export function inferExamSpeakingExerciseType(
  prompt?: string | null,
  hasImage = false,
): ExamSpeakingExerciseType {
  const text = (prompt || '').trim();
  if (/^\[?\s*read a text aloud\b|\bread the following\b[^.\n]{0,80}\baloud\b/i.test(text)) {
    return 'READ_ALOUD';
  }
  if (
    /^\[?\s*describe a picture\b|\bdescribe everything you see\b|\blook at the (?:image|picture|photo) provided\b/i.test(
      text,
    ) ||
    (hasImage && /\b(picture|image|photo)\b/i.test(text))
  ) {
    return 'DESCRIBE_PICTURE';
  }
  if (
    /^\[?\s*respond to questions? using information\b|\busing information provided\b|\blook at the (?:schedule|table|itinerary|agenda|chart)\b/i.test(
      text,
    )
  ) {
    return 'RESPOND_USING_INFORMATION';
  }
  if (
    /^\[?\s*(?:express an opinion|propose a solution)\b|\b(opinion|agree|disagree|prefer|discuss|do you think|advantages|disadvantages|propose a\b[^.\n]{0,40}\bsolution)\b/i.test(
      text,
    )
  ) {
    return 'OPINION_RESPONSE';
  }
  return 'ANSWER_QUESTION';
}

export function extractExamReadAloudReference(
  prompt?: string | null,
  sourceText?: string | null,
): string {
  const cleanSource = (sourceText || '').trim();
  if (cleanSource.length >= 15) return cleanSource;
  const text = (prompt || '').trim();
  if (!text) return '';
  const quoted = [...text.matchAll(/["“]([^"”]{15,})["”]/g)]
    .map((m) => m[1].trim())
    .sort((a, b) => b.length - a.length)[0];
  if (quoted && quoted.length >= 15) return quoted;
  const parts = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const body = parts.slice(1).join('\n').replace(/^["“]+|["”]+$/g, '').trim();
    if (body.length >= 15) return body;
  }
  return '';
}

export function inferExamWritingExerciseType(
  prompt?: string | null,
  hasImage = false,
): 'DESCRIBE_PICTURE' | 'WRITE_EMAIL' | 'EXPRESS_OPINION' {
  const text = (prompt || '').trim();
  if (
    /^\[?\s*write a sentence based on a picture\b|\bbased on the (?:picture|image|photo)\b/i.test(
      text,
    ) ||
    (hasImage && /\b(picture|image|photo)\b/i.test(text))
  ) {
    return 'DESCRIBE_PICTURE';
  }
  if (
    /\b(write\s+an?\s+(email|e-mail|letter|reply|response)|respond\s+to\s+(the\s+|this\s+|a\s+)?(email|written\s+request|internal\s+request|message)|dear\s+)/i.test(
      text,
    )
  ) {
    return 'WRITE_EMAIL';
  }
  return 'EXPRESS_OPINION';
}

export function extractExamPictureKeywords(prompt?: string | null): string[] {
  const text = (prompt || '').trim();
  const match = text.match(/keywords?\s*:\s*["“]?([^"”\n.]{2,80})["”]?/i);
  if (!match || !match[1]) return [];
  return match[1]
    .split(/[\/,;]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 0 && k.length <= 40);
}

/**
 * Computes TOEIC Speaking or Writing section score (0-200 in steps of 10)
 * over graded and intentionally skipped questions in that section (so skipped
 * questions count as 0, while transient AI failures are excluded from the
 * denominator rather than silently penalizing the learner with 0).
 *
 * If the learner answered at least one question in the section and ALL AI evaluations
 * failed, returns undefined so the caller never fabricates a score.
 */
export function calculateExamSkillSectionScore(params: {
  aiScores: number[];
  totalQuestionsInSection: number;
  answeredQuestionsInSection: number;
  failedAiCount: number;
}): { raw_score?: number; scaled_score?: number } {
  const total = Math.max(0, Number(params.totalQuestionsInSection || 0));
  if (total <= 0) return {};

  const validScores = (params.aiScores || []).filter(
    (score) => typeof score === 'number' && Number.isFinite(score),
  );

  // All answered questions failed AI grading -> do not fabricate a 0 or fake score
  if (
    params.answeredQuestionsInSection > 0 &&
    validScores.length === 0 &&
    params.failedAiCount > 0
  ) {
    return {};
  }

  // Learner skipped every question in this section
  if (params.answeredQuestionsInSection === 0) {
    return {
      raw_score: 0,
      scaled_score: 0,
    };
  }

  const failedAiCount = Math.max(0, Number(params.failedAiCount || 0));
  const effectiveTotal = Math.max(validScores.length, total - failedAiCount);
  if (effectiveTotal <= 0) return {};
  const sum = validScores.reduce((acc, value) => acc + Math.max(0, Math.min(100, value)), 0);
  const avgRaw = Math.round((sum / effectiveTotal) * 100) / 100;
  return {
    raw_score: avgRaw,
    scaled_score: ToeicScoringUtil.calculateSpeakingOrWritingScaled(avgRaw),
  };
}
