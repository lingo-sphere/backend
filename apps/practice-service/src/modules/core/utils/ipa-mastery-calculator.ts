/**
 * @file ipa-mastery-calculator.ts
 * @description Pure calculation engine for Evidence-Accumulated IPA Mastery scoring.
 * Implements saturation curves (diminishing returns), coverage multipliers,
 * position detection, and anti-farming mechanisms.
 */

export interface PhonemeEvidenceStats {
  total_attempts: number;
  correct_attempts: number;
  perception_attempts: number;
  perception_correct: number;
  recognition_attempts: number;
  recognition_correct: number;
  production_attempts: number;
  production_correct: number;
  speaking_error_count: number;
  speaking_success_count: number;
  practiced_positions: Array<'INITIAL' | 'MEDIAL' | 'FINAL'>;
  exercised_types: string[];
  distinct_words: string[];
  active_dates: string[]; // 'YYYY-MM-DD'
}

export interface PhonemeEventInput {
  exerciseType?: string;
  isCorrect?: boolean;
  score?: number; // 0 - 100
  contextWord?: string;
  targetIpa?: string;
  timestamp?: Date;
  isSpeakingAssessment?: boolean;
  speakingSubstitution?: string;
}

export interface MasteryCalculationResult {
  mastery_score: number;
  perception_score: number;
  recognition_score: number;
  production_score: number;
  speaking_score: number;
  status: 'NOT_STARTED' | 'CRITICAL' | 'WEAK' | 'DEVELOPING' | 'STRONG' | 'MASTERED';
  delta: number;
  evidence_stats: PhonemeEvidenceStats;
}

// Phonemes that typically do not occur in word-final position in standard English
const NON_FINAL_PHONEMES = new Set(['h', 'w', 'j', 'r']);

/**
 * Detects whether a target phoneme is at Initial, Medial, or Final position
 */
export function detectPhonemePosition(
  phoneme: string,
  word?: string,
  ipa?: string,
): 'INITIAL' | 'MEDIAL' | 'FINAL' {
  const cleanPhoneme = (phoneme || '').replace(/^\/+|\/+$/g, '').trim().toLowerCase();
  if (!cleanPhoneme) return 'INITIAL';

  if (ipa) {
    const cleanIpa = ipa
      .replace(/^\/+|\/+$/g, '')
      .replace(/[ˈˌ]/g, '')
      .trim()
      .toLowerCase();

    if (cleanIpa.startsWith(cleanPhoneme)) {
      return 'INITIAL';
    }
    if (cleanIpa.endsWith(cleanPhoneme)) {
      return 'FINAL';
    }
    if (cleanIpa.includes(cleanPhoneme)) {
      return 'MEDIAL';
    }
  }

  if (word) {
    const cleanWord = word.trim().toLowerCase();
    // Rough heuristic fallback based on word spelling
    if (cleanWord.startsWith(cleanPhoneme.slice(0, 1))) {
      return 'INITIAL';
    }
    if (cleanWord.endsWith(cleanPhoneme.slice(-1))) {
      return 'FINAL';
    }
    return 'MEDIAL';
  }

  return 'INITIAL';
}

/**
 * Computes saturation score (0 - 100) using exponential decay curve:
 * Score = 100 * (1 - e^(-k * N_eff)) * (Accuracy ^ 0.5)
 */
export function calculateDiminishingScore(
  effectiveCount: number,
  accuracy: number,
  k: number = 0.12,
): number {
  if (effectiveCount <= 0 || accuracy <= 0) return 0;
  const saturation = 1 - Math.exp(-k * effectiveCount);
  const accuracyDampener = Math.pow(Math.max(0, Math.min(1, accuracy)), 0.5);
  const score = 100 * saturation * accuracyDampener;
  return Math.min(100, Math.max(0, Math.round(score)));
}

/**
 * Empty stats factory
 */
export function createDefaultEvidenceStats(): PhonemeEvidenceStats {
  return {
    total_attempts: 0,
    correct_attempts: 0,
    perception_attempts: 0,
    perception_correct: 0,
    recognition_attempts: 0,
    recognition_correct: 0,
    production_attempts: 0,
    production_correct: 0,
    speaking_error_count: 0,
    speaking_success_count: 0,
    practiced_positions: [],
    exercised_types: [],
    distinct_words: [],
    active_dates: [],
  };
}

/**
 * Main calculation function for updating phoneme skill evidence and mastery
 */
export function computePhonemeMastery(
  phoneme: string,
  currentStats: PhonemeEvidenceStats | undefined,
  event: PhonemeEventInput,
  currentRecentEvents: Array<{ result: 'CORRECT' | 'INCORRECT' }> = [],
): MasteryCalculationResult {
  const stats: PhonemeEvidenceStats = {
    ...createDefaultEvidenceStats(),
    ...(currentStats || {}),
    practiced_positions: [...(currentStats?.practiced_positions || [])],
    exercised_types: [...(currentStats?.exercised_types || [])],
    distinct_words: [...(currentStats?.distinct_words || [])],
    active_dates: [...(currentStats?.active_dates || [])],
  };

  const now = event.timestamp || new Date();
  const dateStr = now.toISOString().slice(0, 10);
  if (!stats.active_dates.includes(dateStr)) {
    stats.active_dates.push(dateStr);
    if (stats.active_dates.length > 10) stats.active_dates.shift();
  }

  if (event.contextWord) {
    const cleanWord = event.contextWord.trim().toLowerCase();
    if (cleanWord && !stats.distinct_words.includes(cleanWord)) {
      stats.distinct_words.push(cleanWord);
      if (stats.distinct_words.length > 15) stats.distinct_words.shift();
    }
  }

  // Detect and track position
  const pos = detectPhonemePosition(phoneme, event.contextWord, event.targetIpa);
  if (!stats.practiced_positions.includes(pos)) {
    stats.practiced_positions.push(pos);
  }

  const exType = event.exerciseType || '';
  if (exType && !stats.exercised_types.includes(exType)) {
    stats.exercised_types.push(exType);
  }

  // Update counters based on event type
  if (event.isSpeakingAssessment) {
    if (event.isCorrect) {
      stats.speaking_success_count = (stats.speaking_success_count || 0) + 1;
    } else {
      stats.speaking_error_count = (stats.speaking_error_count || 0) + 1;
    }
    stats.total_attempts += 1;
    if (event.isCorrect) stats.correct_attempts += 1;
  } else {
    stats.total_attempts += 1;
    const isCorrect = !!event.isCorrect;
    if (isCorrect) stats.correct_attempts += 1;

    if (['PHONEME_LISTEN', 'MINIMAL_PAIR_LISTEN', 'ODD_SOUND_OUT', 'SOUND_IN_CONTEXT'].includes(exType)) {
      stats.perception_attempts += 1;
      if (isCorrect) stats.perception_correct += 1;
    } else if (
      ['WORD_CHOOSE_IPA', 'CONFUSING_WORDS_LISTEN', 'WORD_STRESS_IDENTIFY', 'WORD_TRANSCRIPTION'].includes(
        exType,
      )
    ) {
      stats.recognition_attempts += 1;
      if (isCorrect) stats.recognition_correct += 1;
    } else if (['WORD_RECORD', 'SENTENCE_RECORD', 'PHONEME_RECORD'].includes(exType)) {
      stats.production_attempts += 1;
      if (isCorrect) stats.production_correct += 1;
    } else {
      // General fallback
      stats.perception_attempts += 1;
      if (isCorrect) stats.perception_correct += 1;
    }
  }

  // Calculate word diversity ratio (anti-spam penalty)
  const wordCount = stats.distinct_words.length;
  const wordDiversityRatio = Math.min(1.0, 0.45 + 0.15 * Math.min(wordCount, 4));

  // 1. Perception score
  const percEff = stats.perception_correct * wordDiversityRatio;
  const percAcc = stats.perception_attempts > 0 ? stats.perception_correct / stats.perception_attempts : 0;
  const perception_score = calculateDiminishingScore(percEff, percAcc, 0.12);

  // 2. Recognition score
  const recogEff = stats.recognition_correct * wordDiversityRatio;
  const recogAcc =
    stats.recognition_attempts > 0 ? stats.recognition_correct / stats.recognition_attempts : 0;
  const recognition_score = calculateDiminishingScore(recogEff, recogAcc, 0.12);

  // 3. Production score
  const prodEff = stats.production_correct * wordDiversityRatio;
  const prodAcc = stats.production_attempts > 0 ? stats.production_correct / stats.production_attempts : 0;
  const production_score = calculateDiminishingScore(prodEff, prodAcc, 0.09);

  // 4. Speaking score
  let speaking_score = 0;
  const totalSpeaking = (stats.speaking_success_count || 0) + (stats.speaking_error_count || 0);
  if (totalSpeaking > 0) {
    const rawSuccess = 100 * (1 - Math.exp(-0.1 * stats.speaking_success_count));
    const errorPenalty = (stats.speaking_error_count || 0) * 12;
    speaking_score = Math.min(100, Math.max(0, Math.round(rawSuccess - errorPenalty)));
  }

  // 5. Multipliers
  // 5.1. Exercise type coverage multiplier (M_type)
  let activeCategories = 0;
  if (stats.perception_correct > 0) activeCategories++;
  if (stats.recognition_correct > 0) activeCategories++;
  if (stats.production_correct > 0) activeCategories++;

  let mType = 0.5;
  if (activeCategories >= 3) {
    mType = 1.0;
  } else if (activeCategories === 2) {
    mType = 0.8;
  } else if (activeCategories === 1) {
    mType = 0.5;
  } else {
    mType = 0.2;
  }

  // 5.2. Position coverage multiplier (M_pos)
  const rawPhoneme = phoneme.replace(/^\/+|\/+$/g, '').trim().toLowerCase();
  const isNonFinal = NON_FINAL_PHONEMES.has(rawPhoneme);
  const posCount = stats.practiced_positions.length;

  let mPos = 0.75;
  if (isNonFinal) {
    mPos = posCount >= 2 ? 1.0 : 0.85;
  } else {
    if (posCount >= 3) mPos = 1.0;
    else if (posCount === 2) mPos = 0.9;
    else if (posCount === 1) mPos = 0.8;
    else mPos = 0.75;
  }

  // 5.3. Consistency multiplier (M_cons)
  const dateCount = stats.active_dates.length;
  const sessionBonus = Math.min(1.0, 0.85 + 0.05 * Math.min(dateCount, 3));

  // Recent error dampening (from recent events)
  const last5 = currentRecentEvents.slice(0, 5);
  let recentErrorRatio = 0;
  if (last5.length > 0) {
    const errorCount = last5.filter((e) => e.result === 'INCORRECT').length;
    recentErrorRatio = errorCount / last5.length;
  }
  const errorPenaltyRatio = 1 - 0.25 * recentErrorRatio;
  const mCons = Math.min(1.0, Math.max(0.6, sessionBonus * errorPenaltyRatio));

  // 6. Base Mastery Calculation
  let baseMastery = 0;
  if (totalSpeaking > 0) {
    baseMastery =
      0.25 * perception_score +
      0.20 * recognition_score +
      0.35 * production_score +
      0.20 * speaking_score;
  } else {
    // Reallocate speaking weight proportionally if user hasn't had speaking assessment
    baseMastery =
      0.32 * perception_score +
      0.28 * recognition_score +
      0.40 * production_score;
  }

  const finalScore = Math.min(100, Math.max(0, Math.round(baseMastery * mType * mPos * mCons)));

  // 7. Status classification
  let status: MasteryCalculationResult['status'] = 'NOT_STARTED';
  if (stats.total_attempts === 0 || finalScore === 0) {
    status = 'NOT_STARTED';
  } else if (finalScore >= 85) {
    // Requires production competency to be truly MASTERED
    if (production_score >= 65 && activeCategories >= 3) {
      status = 'MASTERED';
    } else {
      status = 'STRONG';
    }
  } else if (finalScore >= 70) {
    status = 'STRONG';
  } else if (finalScore >= 30) {
    status = 'DEVELOPING';
  } else {
    status = recentErrorRatio >= 0.5 ? 'CRITICAL' : 'WEAK';
  }

  return {
    mastery_score: finalScore,
    perception_score,
    recognition_score,
    production_score,
    speaking_score,
    status,
    delta: event.isCorrect ? 4 : -2,
    evidence_stats: stats,
  };
}
