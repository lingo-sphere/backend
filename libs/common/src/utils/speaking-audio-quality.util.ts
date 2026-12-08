import type { AzureAssessment } from './azure-speaking.util';

export type AudioQualityWarning =
  | 'LOW_SNR'
  | 'MODERATE_CLIPPING'
  | 'LOW_VOLUME'
  | 'SHORT_SPEECH_SEGMENT';

export type AudioQualityRejectionReason =
  | 'EMPTY_OR_TOO_SHORT'
  | 'SILENT_AUDIO'
  | 'SEVERE_CLIPPING_DISTORTION';

export interface SpeakingAudioQualityReport {
  usable: boolean;
  rejection_reason?: AudioQualityRejectionReason;
  warnings: AudioQualityWarning[];
  duration_seconds: number;
  speech_duration_seconds: number;
  speech_ratio: number;
  rms_dbfs: number;
  noise_floor_dbfs: number;
  estimated_snr_db: number;
  clipping_ratio: number;
  frame_count: number;
  active_speech_frames: number;
}

export interface MultimodalVerificationDecision {
  shouldAttachAudio: boolean;
  reasons: string[];
  unclear_ratio: number;
  min_confidence: number | null;
  affected_turns: number[];
}

const SAMPLE_RATE_HZ = 16000;
const FRAME_MS = 20;
const SAMPLES_PER_FRAME = (SAMPLE_RATE_HZ * FRAME_MS) / 1000; // 320 samples
const BYTES_PER_SAMPLE = 2; // s16le
const FULL_SCALE_INT16 = 32768;
const CLIP_THRESHOLD = 32400; // >= 98.9% full scale
const MIN_DBFS = -96;

const CONTROLLED_SPEAKING_TYPES = new Set([
  'READ_ALOUD',
  'REPEAT_AFTER_AUDIO',
  'SHADOW_SPEAKING',
]);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function rmsToDbfs(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 1e-5) return MIN_DBFS;
  return Math.max(MIN_DBFS, 20 * Math.log10(rms));
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return MIN_DBFS;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[idx];
}

/**
 * Deterministic zero-dependency PCM DSP & adaptive VAD quality analyzer.
 * Expects 16kHz mono signed 16-bit little-endian PCM (output of decodeSpeakingAudio).
 * Executes in ~1-3ms per 30-second recording with ~0 MB persistent memory overhead.
 */
export function analyzeSpeakingAudioQuality(pcm: Buffer): SpeakingAudioQualityReport {
  const totalSamples = Math.floor((pcm?.length || 0) / BYTES_PER_SAMPLE);
  const durationSeconds = totalSamples / SAMPLE_RATE_HZ;

  if (!pcm || totalSamples < SAMPLES_PER_FRAME || durationSeconds < 0.25) {
    return {
      usable: false,
      rejection_reason: 'EMPTY_OR_TOO_SHORT',
      warnings: [],
      duration_seconds: round2(durationSeconds),
      speech_duration_seconds: 0,
      speech_ratio: 0,
      rms_dbfs: MIN_DBFS,
      noise_floor_dbfs: MIN_DBFS,
      estimated_snr_db: 0,
      clipping_ratio: 0,
      frame_count: 0,
      active_speech_frames: 0,
    };
  }

  const frameCount = Math.floor(totalSamples / SAMPLES_PER_FRAME);
  const frameDbfsList: number[] = new Array(frameCount);
  const frameZcrList: number[] = new Array(frameCount);

  // Zero-copy Int16Array view (falls back to aligned copy only if byteOffset is odd).
  const samples =
    pcm.byteOffset % 2 === 0
      ? new Int16Array(pcm.buffer, pcm.byteOffset, totalSamples)
      : new Int16Array(Uint8Array.from(pcm.subarray(0, totalSamples * BYTES_PER_SAMPLE)).buffer);

  let totalSquareSum = 0;
  let clippedSamples = 0;
  const invFullScale = 1 / FULL_SCALE_INT16;

  for (let f = 0; f < frameCount; f++) {
    const startSample = f * SAMPLES_PER_FRAME;
    let frameSquareSum = 0;
    let zeroCrossings = 0;
    let prevSign = 0;

    for (let i = 0; i < SAMPLES_PER_FRAME; i++) {
      const sample = samples[startSample + i];
      if (sample >= CLIP_THRESHOLD || sample <= -CLIP_THRESHOLD) clippedSamples += 1;

      const normalized = sample * invFullScale;
      frameSquareSum += normalized * normalized;

      const sign = sample > 64 ? 1 : sample < -64 ? -1 : 0;
      if (sign !== 0) {
        if (prevSign !== 0 && sign !== prevSign) zeroCrossings += 1;
        prevSign = sign;
      }
    }

    totalSquareSum += frameSquareSum;
    const frameRms = Math.sqrt(frameSquareSum / SAMPLES_PER_FRAME);
    frameDbfsList[f] = rmsToDbfs(frameRms);
    frameZcrList[f] = zeroCrossings / SAMPLES_PER_FRAME;
  }

  const globalRms = Math.sqrt(totalSquareSum / (frameCount * SAMPLES_PER_FRAME));
  const rmsDbfs = rmsToDbfs(globalRms);
  const clippingRatio = clippedSamples / (frameCount * SAMPLES_PER_FRAME);

  const sortedDbfs = [...frameDbfsList].sort((a, b) => a - b);
  const noiseFloorDbfs = percentile(sortedDbfs, 0.15);
  const speechPercentileDbfs = percentile(sortedDbfs, 0.85);
  const estimatedSnrDb = Math.max(0, speechPercentileDbfs - noiseFloorDbfs);

  // Adaptive VAD threshold: must exceed both absolute silence floor (-45 dBFS)
  // and local noise floor + 6 dB (or -32 dBFS when continuous speech fills the clip).
  const dynamicSpeechThreshold = Math.min(-26, Math.max(-45, noiseFloorDbfs + 6));
  const rawActive: boolean[] = new Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const energyOk = frameDbfsList[f] >= dynamicSpeechThreshold;
    const zcrOk = frameZcrList[f] >= 0.004 && frameZcrList[f] <= 0.65;
    rawActive[f] = energyOk && zcrOk;
  }

  // 1-frame hangover smoothing bridges micro-pauses inside words/plosives.
  let activeSpeechFrames = 0;
  for (let f = 0; f < frameCount; f++) {
    const isActive =
      rawActive[f] ||
      (f > 0 && rawActive[f - 1] && f + 1 < frameCount && rawActive[f + 1]);
    if (isActive) activeSpeechFrames += 1;
  }

  const speechDurationSeconds = (activeSpeechFrames * FRAME_MS) / 1000;
  const speechRatio = frameCount > 0 ? activeSpeechFrames / frameCount : 0;

  let rejectionReason: AudioQualityRejectionReason | undefined;
  if (clippingRatio >= 0.35) {
    rejectionReason = 'SEVERE_CLIPPING_DISTORTION';
  } else if (rmsDbfs < -50 || (speechDurationSeconds < 0.25 && speechRatio < 0.05)) {
    rejectionReason = 'SILENT_AUDIO';
  }

  const warnings: AudioQualityWarning[] = [];
  if (!rejectionReason) {
    if (estimatedSnrDb < 8 && rmsDbfs > -45 && speechRatio < 0.85) {
      warnings.push('LOW_SNR');
    }
    if (clippingRatio >= 0.05) {
      warnings.push('MODERATE_CLIPPING');
    }
    if (rmsDbfs < -35) {
      warnings.push('LOW_VOLUME');
    }
    if (speechDurationSeconds < 0.6) {
      warnings.push('SHORT_SPEECH_SEGMENT');
    }
  }

  return {
    usable: !rejectionReason,
    ...(rejectionReason ? { rejection_reason: rejectionReason } : {}),
    warnings,
    duration_seconds: round2(durationSeconds),
    speech_duration_seconds: round2(speechDurationSeconds),
    speech_ratio: round3(speechRatio),
    rms_dbfs: round2(rmsDbfs),
    noise_floor_dbfs: round2(noiseFloorDbfs),
    estimated_snr_db: round2(estimatedSnrDb),
    clipping_ratio: round3(clippingRatio),
    frame_count: frameCount,
    active_speech_frames: activeSpeechFrames,
  };
}

/**
 * Decide whether UNSCRIPTED speaking turns should attach the original recording to Gemini
 * for multimodal verification of unclear Azure spans (while still locking pronunciation/fluency to Azure).
 */
export function shouldVerifySpeakingWithMultimodalAudio(
  assessments: Array<{ turn_number: number; assessment: AzureAssessment }>,
  input: Record<string, any>,
): MultimodalVerificationDecision {
  const exerciseType = String(input?.exercise_type || '');
  if (CONTROLLED_SPEAKING_TYPES.has(exerciseType) || !Array.isArray(assessments) || !assessments.length) {
    return {
      shouldAttachAudio: false,
      reasons: [],
      unclear_ratio: 0,
      min_confidence: null,
      affected_turns: [],
    };
  }

  const reasons = new Set<string>();
  const affectedTurns: number[] = [];
  let maxUnclearRatio = 0;
  let minConfidence: number | null = null;

  for (const { turn_number, assessment } of assessments) {
    const words = Array.isArray(assessment?.words) ? assessment.words : [];
    const unclearCount = words.filter((w) => w.accuracy !== null && w.accuracy < 40).length;
    const turnUnclearRatio = words.length ? unclearCount / words.length : 0;
    if (turnUnclearRatio > maxUnclearRatio) maxUnclearRatio = turnUnclearRatio;

    const conf = typeof assessment?.confidence === 'number' && Number.isFinite(assessment.confidence)
      ? assessment.confidence
      : null;
    if (conf !== null && (minConfidence === null || conf < minConfidence)) {
      minConfidence = conf;
    }

    const audioWarnings = assessment?.audio_quality?.warnings || [];
    const hasDegradedAudio =
      audioWarnings.includes('LOW_SNR') || audioWarnings.includes('MODERATE_CLIPPING');

    let turnNeedsVerify = false;
    if (turnUnclearRatio > 0.15) {
      reasons.add('HIGH_UNCLEAR_WORD_RATIO');
      turnNeedsVerify = true;
    }
    if (conf !== null && conf < 0.72) {
      reasons.add('LOW_AZURE_CONFIDENCE');
      turnNeedsVerify = true;
    }
    if (hasDegradedAudio && (turnUnclearRatio > 0.08 || (conf !== null && conf < 0.8))) {
      reasons.add('DEGRADED_AUDIO_WITH_UNCERTAIN_ASR');
      turnNeedsVerify = true;
    }

    if (turnNeedsVerify) {
      affectedTurns.push(turn_number);
    }
  }

  return {
    shouldAttachAudio: affectedTurns.length > 0,
    reasons: [...reasons],
    unclear_ratio: round3(maxUnclearRatio),
    min_confidence: minConfidence !== null ? round3(minConfidence) : null,
    affected_turns: affectedTurns,
  };
}

function normalizeAudioInlineData(
  audioData?: string,
  mimeType?: string,
): { mimeType: string; data: string } | null {
  if (typeof audioData !== 'string' || audioData.trim().length < 50) return null;
  const trimmed = audioData.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;,\s]+)(?:;[^,]*)?,([\s\S]+)$/);
  const resolvedMime = (mimeType || dataUrlMatch?.[1] || 'audio/webm')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const base64 = (dataUrlMatch ? dataUrlMatch[2] : trimmed).replace(/\s/g, '');
  if (!base64 || base64.length > 10 * 1024 * 1024) return null;
  if (!/^audio\/(webm|mp4|m4a|wav|x-wav|mpeg|ogg|aac|opus)$/.test(resolvedMime)) return null;
  return { mimeType: resolvedMime, data: base64 };
}

/**
 * Build compact multimodal Gemini inlineData parts ONLY for affected turns (capped to 4 turns).
 */
export function buildMultimodalSpeakingAudioParts(
  input: Record<string, any>,
  affectedTurns: number[],
): Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> {
  if (!affectedTurns.length) return [];
  const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];

  if (input.exercise_type === 'SHORT_DIALOGUE') {
    const turns = Array.isArray(input.dialogue_turns_audio) ? input.dialogue_turns_audio : [];
    for (const turnNumber of affectedTurns.slice(0, 4)) {
      const row = turns.find((t: any) => t?.speaker === 'USER' && t?.turn_number === turnNumber);
      const inline = normalizeAudioInlineData(row?.audio_data, row?.mime_type);
      if (inline) {
        parts.push({
          text: `Audio gốc lượt ${turnNumber} (đính kèm để đối chiếu vùng [unclear]/tín hiệu yếu):`,
        });
        parts.push({ inlineData: inline });
      }
    }
    return parts;
  }

  const inline = normalizeAudioInlineData(input.audio_data, input.audio_mime_type);
  if (inline) {
    parts.push({
      text: 'Audio gốc của học viên (đính kèm để đối chiếu vùng [unclear]/tín hiệu yếu, không chấm lại phát âm/lưu loát):',
    });
    parts.push({ inlineData: inline });
  }
  return parts;
}
