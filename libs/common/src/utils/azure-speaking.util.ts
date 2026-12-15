import type { SpeakingAudioQualityReport } from './speaking-audio-quality.util';

/** Acoustic measurements remain separate from language-model judgments. */
export const AZURE_SPEAKING_VERSION = 'azure-speaking-v1';
export type AzureWord = { word: string; offset_seconds: number; duration_seconds: number; accuracy: number | null; error_type: string; phonemes: Array<{ phoneme: string; accuracy: number | null }> };
export interface AzureAssessment {
  version: string; provider: 'AZURE_SPEECH'; result_ids: string[]; mode: 'SCRIPTED' | 'UNSCRIPTED'; locale: string;
  transcript: string; speech_status: 'SPEECH' | 'NO_SPEECH'; duration_seconds: number;
  accuracy: number; fluency: number; prosody: number | null; completeness: number | null;
  words: AzureWord[]; omitted_words: string[]; inserted_words: string[]; confidence: number | null;
  audio_quality?: SpeakingAudioQualityReport;
}
const score = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null;
const tokens = (v: string): string[] => v.toLowerCase().replace(/[’]/g, "'").match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];

/** Bounded LCS alignment for continuous SDK mode, which does not return omission tags. */
export function alignSpokenWords(reference: string, spoken: string[]) {
  const expected = tokens(reference), actual = spoken.map(w => tokens(w).join(''));
  if (expected.length > 1500 || actual.length > 2500) throw new Error('AZURE_REFERENCE_TOO_LONG');
  const table = Array.from({ length: expected.length + 1 }, () => new Uint16Array(actual.length + 1));
  for (let i = expected.length - 1; i >= 0; i--) for (let j = actual.length - 1; j >= 0; j--) table[i][j] = expected[i] === actual[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const omitted: string[] = [], inserted: string[] = [];
  let i = 0, j = 0, matched = 0;
  while (i < expected.length && j < actual.length) {
    if (expected[i] === actual[j]) { i++; j++; matched++; }
    else if (table[i + 1][j] >= table[i][j + 1]) omitted.push(expected[i++]);
    else inserted.push(spoken[j++]);
  }
  omitted.push(...expected.slice(i)); inserted.push(...spoken.slice(j));
  return { omitted, inserted, completeness: expected.length ? Math.round(matched / expected.length * 10000) / 100 : 0 };
}

export function normalizeAzureAssessment(segments: any[], duration: number, reference: string, locale: string, resultIds: string[]): AzureAssessment {
  const words: AzureWord[] = [], weighted: Array<{ weight: number; fluency: number; prosody: number | null; confidence: number | null }> = [];
  const texts: string[] = [];
  for (const segment of segments) {
    if (segment.RecognitionStatus !== 'Success') continue;
    const best = segment.NBest?.[0];
    const displayText = String(best?.Display || best?.Lexical || '').trim();
    const rawWords = Array.isArray(best?.Words) ? best.Words : [];
    // Azure Speech can emit RecognitionStatus=Success with empty Display/Words when no speech was recognized in a segment.
    if (!best || (!displayText && !rawWords.length)) continue;
    if (!rawWords.length) continue;
    const segFluency = score(best.PronunciationAssessment?.FluencyScore);
    const hasSpokenNonInsertion = rawWords.some(
      (w: any) =>
        w?.PronunciationAssessment?.ErrorType !== 'Omission' &&
        w?.PronunciationAssessment?.ErrorType !== 'Insertion',
    );
    if (segFluency === null && hasSpokenNonInsertion && !best.PronunciationAssessment) {
      throw new Error('AZURE_RESULT_INVALID');
    }
    texts.push(displayText);
    weighted.push({
      weight: Math.max(1, Number(segment.Duration) || 1),
      fluency: segFluency ?? 0,
      prosody: score(best.PronunciationAssessment?.ProsodyScore),
      confidence:
        typeof best.Confidence === 'number' && best.Confidence >= 0 && best.Confidence <= 1
          ? best.Confidence
          : null,
    });
    for (const word of rawWords) {
      // Scripted recognition may list reference omissions without acoustic timings.
      // They are not spoken words and must not inflate reference coverage or fail timing validation.
      const errorType = word?.PronunciationAssessment?.ErrorType || 'None';
      if (errorType === 'Omission') continue;
      // In scripted mode, Azure marks extra spoken words as Insertion and omits AccuracyScore.
      const rawAccuracy = score(word.PronunciationAssessment?.AccuracyScore);
      const accuracy = rawAccuracy !== null ? rawAccuracy : errorType === 'Insertion' ? 0 : null;
      if (typeof word.Word !== 'string' || accuracy === null || !Number.isFinite(word.Offset) || !Number.isFinite(word.Duration) || word.Offset < 0 || word.Duration < 0) throw new Error('AZURE_RESULT_INVALID');
      words.push({ word: word.Word, accuracy, error_type: errorType === 'None' && accuracy < 60 ? 'Mispronunciation' : errorType, offset_seconds: word.Offset / 1e7, duration_seconds: word.Duration / 1e7,
        phonemes: (word.Phonemes || []).map((p: any) => ({ phoneme: String(p.Phoneme || ''), accuracy: score(p.PronunciationAssessment?.AccuracyScore) })).filter((p: any) => p.phoneme && p.accuracy !== null) });
    }
  }
  const total = weighted.reduce((s, x) => s + x.weight, 0);
  const average = (field: 'fluency' | 'prosody' | 'confidence') => { const rows = weighted.filter(x => x[field] !== null); const weight = rows.reduce((s, x) => s + x.weight, 0); return weight ? Math.round(rows.reduce((s, x) => s + x[field]! * x.weight, 0) / weight * 100) / 100 : null; };
  const alignment = reference ? alignSpokenWords(reference, words.map(w => w.word)) : null;
  const prosody = average('prosody');
  const confidence = average('confidence');
  const rawAccuracy = words.length ? words.reduce((s, w) => s + w.accuracy!, 0) / words.length : 0;
  const rawFluency = total ? average('fluency')! : 0;
  const weakRatio = words.length ? words.filter(w => (w.accuracy ?? 100) < 75 || w.error_type !== 'None').length / words.length : 0;
  let calibratedAccuracy = prosody !== null
    ? 0.82 * rawAccuracy + 0.18 * prosody
    : rawAccuracy > 82
      ? (confidence !== null && confidence >= 0.96 && weakRatio === 0 ? 84 + (rawAccuracy - 84) * 0.8 : 82 + (rawAccuracy - 82) * 0.7)
      : rawAccuracy;
  if (words.length) {
    calibratedAccuracy -= Math.min(16, weakRatio * 26);
    if (confidence !== null && confidence < 0.86) calibratedAccuracy -= (0.86 - confidence) * 32;
  }
  let calibratedFluency = prosody !== null
    ? 0.85 * rawFluency + 0.15 * prosody
    : rawFluency > 84
      ? 84 + (rawFluency - 84) * 0.7
      : rawFluency;
  if (words.length && confidence !== null && confidence < 0.84) calibratedFluency -= (0.84 - confidence) * 20;
  if (!reference && words.length > 0) {
    if (words.length <= 2) calibratedFluency = Math.min(calibratedFluency, 25);
    else if (words.length <= 4) calibratedFluency = Math.min(calibratedFluency, 45);
    else if (words.length <= 7) calibratedFluency = Math.min(calibratedFluency, 68);
  }
  const accuracy = words.length ? Math.round(Math.max(0, Math.min(100, calibratedAccuracy)) * 100) / 100 : 0;
  const fluency = total ? Math.round(Math.max(0, Math.min(100, calibratedFluency)) * 100) / 100 : 0;
  return { version: AZURE_SPEAKING_VERSION, provider: 'AZURE_SPEECH', result_ids: resultIds, mode: reference ? 'SCRIPTED' : 'UNSCRIPTED', locale,
    transcript: texts.join(' ').trim(), speech_status: words.length ? 'SPEECH' : 'NO_SPEECH', duration_seconds: duration,
    accuracy,
    fluency, prosody, completeness: alignment?.completeness ?? null,
    confidence, words, omitted_words: alignment?.omitted || [], inserted_words: alignment?.inserted || [] };
}

export interface SpeakingLearningIssue {
  kind: 'PRONUNCIATION' | 'GRAMMAR' | 'VOCABULARY'; turn_number: number; original: string; corrected: string;
  category: string; explanation: string; practice: string; source: 'AZURE_SPEECH' | 'AI_LANGUAGE';
  offset_seconds?: number; duration_seconds?: number; accuracy?: number; phoneme?: string;
}

/** Hide a severely weak word and its immediate collocation from semantic inference.
 * This is an uncertainty mask, never a guessed replacement transcript. */
export function semanticSpeechEvidence(assessment: AzureAssessment) {
  let transcript = assessment.transcript;
  for (let index = 0; index < assessment.words.length; index++) {
    const word = assessment.words[index];
    if (word.accuracy === null || word.accuracy >= 40) continue;
    const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pair = index ? new RegExp(`\\b${escape(assessment.words[index - 1].word)}\\s+${escape(word.word)}\\b`, 'ig') : null;
    if (pair?.test(transcript)) transcript = transcript.replace(pair, '[unclear]');
    else transcript = transcript.replace(new RegExp(`\\b${escape(word.word)}\\b`, 'ig'), '[unclear]');
  }
  return transcript;
}

/** Never accept a correction unsupported by the fixed transcript of that same turn. */
export function groundedLanguageErrors(value: any, transcripts: Array<{ turn_number: number; transcript: string; reliable: boolean; uncertain_words?: string[] }>, controlled: boolean) {
  const result: SpeakingLearningIssue[] = [];
  for (const [field, kind] of [['grammar_errors', 'GRAMMAR'], ['vocabulary_errors', 'VOCABULARY']] as const) {
    if (!Array.isArray(value[field])) throw new Error(`SPEAKING_${field.toUpperCase()}_MISSING`);
    for (const row of value[field].slice(0, 60)) {
      const turn = transcripts.find(t => t.turn_number === row?.turn_number);
      if (controlled || !turn?.reliable || ['original', 'corrected', 'category', 'explanation', 'practice'].some(key => typeof row[key] !== 'string' || !row[key].trim() || row[key].length > 1500)) continue;
      const original = tokens(row.original).join(' '), corrected = tokens(row.corrected).join(' '), heard = ` ${tokens(turn.transcript).join(' ')} `;
      if (!original || original === corrected || !heard.includes(` ${original} `)) continue;
      if ((turn.uncertain_words || []).some(word => (` ${original} `).includes(` ${tokens(word).join(' ')} `))) continue;
      const category = row.category.toUpperCase().replace(/[\s-]+/g, '_');
      const allowed = kind === 'GRAMMAR' ? ['TENSE', 'SUBJECT_VERB_AGREEMENT', 'ARTICLE', 'PREPOSITION', 'WORD_ORDER', 'PLURAL_SINGULAR', 'PRONOUN', 'VERB_FORM', 'SENTENCE_STRUCTURE'] : ['WORD_CHOICE', 'COLLOCATION', 'WORD_FORM', 'MEANING', 'REGISTER'];
      if (!allowed.includes(category)) continue;
      if (result.some(x => x.kind === kind && x.turn_number === row.turn_number && x.original === row.original)) continue;
      result.push({ kind, turn_number: row.turn_number, original: row.original, corrected: row.corrected, category, explanation: row.explanation, practice: row.practice, source: 'AI_LANGUAGE' });
    }
  }
  return result;
}
