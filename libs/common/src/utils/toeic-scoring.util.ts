/**
 * @file toeic-scoring.util.ts
 * @description Mã nguồn thành phần toeic-scoring.util.ts
 */

export const TOEIC_SCORING_VERSION = 'APP_TOEIC_TABLE_V1';
export type ToeicSkill = 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING';
export function normalizeObjectiveScore(correct: number, total: number): number | undefined {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0 || correct < 0 || correct > total) return undefined;
  return Math.round(correct / total * 100);
}
export interface ToeicEstimate {
  scoring_version: string;
  listening_scaled_score: number | null;
  reading_scaled_score: number | null;
  speaking_scaled_score: number | null;
  writing_scaled_score: number | null;
  total_scaled_score: number | null;
  sw_total_scaled_score: number | null;
}

/** Application reference estimate, not an ETS-equated or validated prediction. */
export class ToeicScoringUtil {

  private static readonly LISTENING_SCORE_TABLE: number[] = [
    5, 5, 5, 5, 5, 5, 5, 10, 15, 20, // 0 - 9
    25, 30, 35, 40, 45, 50, 55, 60, 65, 70, // 10 - 19
    75, 80, 85, 90, 95, 100, 110, 115, 120, 125, // 20 - 29
    130, 135, 140, 145, 150, 160, 165, 170, 175, 180, // 30 - 39
    185, 190, 195, 200, 210, 215, 220, 230, 240, 245, // 40 - 49
    250, 255, 260, 270, 275, 280, 290, 295, 300, 310, // 50 - 59
    315, 320, 325, 330, 340, 345, 350, 360, 365, 370, // 60 - 69
    380, 385, 390, 395, 400, 405, 410, 420, 425, 430, // 70 - 79
    440, 445, 450, 460, 465, 470, 475, 480, 485, 490, // 80 - 89
    495, 495, 495, 495, 495, 495, 495, 495, 495, 495, 495, // 90 - 100
  ];

  private static readonly READING_SCORE_TABLE: number[] = [
    5, 5, 5, 5, 5, 5, 5, 5, 5, 10, // 0 - 9
    15, 20, 25, 30, 35, 40, 45, 50, 60, 65, // 10 - 19
    70, 75, 80, 85, 90, 95, 100, 110, 115, 120, // 20 - 29
    125, 130, 135, 140, 145, 150, 160, 165, 170, 175, // 30 - 39
    180, 185, 190, 195, 200, 210, 215, 220, 225, 230, // 40 - 49
    235, 240, 250, 255, 260, 265, 270, 280, 285, 290, // 50 - 59
    295, 300, 305, 310, 320, 325, 330, 335, 340, 350, // 60 - 69
    355, 360, 365, 370, 375, 380, 385, 390, 395, 400, // 70 - 79
    405, 410, 415, 420, 425, 430, 435, 440, 450, 455, // 80 - 89
    460, 465, 470, 475, 480, 485, 490, 495, 495, 495, 495, // 90 - 100
  ];

  static calculateListeningScore(rawScore: number): number {
    const clamped = Math.max(0, Math.min(100, Math.round(rawScore)));
    return this.LISTENING_SCORE_TABLE[clamped] ?? 5;
  }

  static calculateReadingScore(rawScore: number): number {
    const clamped = Math.max(0, Math.min(100, Math.round(rawScore)));
    return this.READING_SCORE_TABLE[clamped] ?? 5;
  }

  static calculateTotalScore(listeningRaw: number, readingRaw: number): {
    listening_scaled: number;
    reading_scaled: number;
    total_scaled: number;
  } {
    const listening_scaled = this.calculateListeningScore(listeningRaw);
    const reading_scaled = this.calculateReadingScore(readingRaw);
    return {
      listening_scaled,
      reading_scaled,
      total_scaled: listening_scaled + reading_scaled,
    };
  }

  static calculateSpeakingOrWritingScaled(rawPercentScore: number): number {
    if (!Number.isFinite(rawPercentScore)) return 0;
    const clamped = Math.max(0, Math.min(100, rawPercentScore));
    return Math.min(200, Math.max(0, Math.round((clamped / 100) * 20) * 10));
  }
}

/** Missing, invalid or still ungraded skills never become fabricated zero scores. */
export function estimateToeicScores(scores?: Partial<Record<ToeicSkill, number>> | null): ToeicEstimate | null {
  const valid = (score: unknown): score is number => typeof score === 'number' && Number.isFinite(score) && score >= 0 && score <= 100;
  const listening = valid(scores?.LISTENING) ? ToeicScoringUtil.calculateListeningScore(scores.LISTENING) : null;
  const reading = valid(scores?.READING) ? ToeicScoringUtil.calculateReadingScore(scores.READING) : null;
  const speaking = valid(scores?.SPEAKING) ? ToeicScoringUtil.calculateSpeakingOrWritingScaled(scores.SPEAKING) : null;
  const writing = valid(scores?.WRITING) ? ToeicScoringUtil.calculateSpeakingOrWritingScaled(scores.WRITING) : null;
  if ([listening, reading, speaking, writing].every(score => score === null)) return null;
  return {
    scoring_version: TOEIC_SCORING_VERSION,
    listening_scaled_score: listening,
    reading_scaled_score: reading,
    speaking_scaled_score: speaking,
    writing_scaled_score: writing,
    total_scaled_score: listening !== null && reading !== null ? listening + reading : null,
    sw_total_scaled_score: speaking !== null && writing !== null ? speaking + writing : null,
  };
}
