import { ToeicScoringUtil } from './toeic-scoring.util';

export type ExamAiAnswerKind =
  | 'SPEAKING_AUDIO'
  | 'SPEAKING_NO_AUDIO'
  | 'WRITING_TEXT'
  | 'NONE';

export function isAudioAnswerData(value?: string | null): boolean {
  const raw = (value || '').trim();
  if (!raw) return false;
  return (
    /^data:audio\//i.test(raw) ||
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

export function inferExamSpeakingExerciseType(
  prompt?: string | null,
): 'OPINION_RESPONSE' | 'ANSWER_QUESTION' {
  const text = (prompt || '').trim();
  if (
    /\b(opinion|agree|disagree|prefer|discuss|do you think|advantages|disadvantages)\b/i.test(
      text,
    )
  ) {
    return 'OPINION_RESPONSE';
  }
  return 'ANSWER_QUESTION';
}

export function inferExamWritingExerciseType(
  prompt?: string | null,
): 'WRITE_EMAIL' | 'EXPRESS_OPINION' {
  const text = (prompt || '').trim();
  if (
    /\b(write\s+an?\s+(email|e-mail|letter|reply|response)|respond\s+to\s+(the\s+|this\s+)?(email|written\s+request|message)|dear\s+)/i.test(
      text,
    )
  ) {
    return 'WRITE_EMAIL';
  }
  return 'EXPRESS_OPINION';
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
