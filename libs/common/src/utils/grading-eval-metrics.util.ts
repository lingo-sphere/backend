/**
 * Offline evaluation & benchmark metrics for AI Speaking/Writing grading quality.
 * Pure TypeScript, zero external dependencies, 100% deterministic.
 */

export interface GradingEvalSample {
  id: string;
  human_score: number;
  ai_score: number;
  repeated_ai_scores?: number[];
  latency_ms?: number;
  gec_hint_count?: number;
  human_error_count?: number;
  ai_detected_error_count?: number;
}

export interface GradingBenchmarkSummary {
  sample_count: number;
  qwk: number;
  mae: number;
  rmse: number;
  pearson_r: number | null;
  repeatability_sd: number | null;
  within_5_points_rate: number;
  within_10_points_rate: number;
  gec_usage_rate: number | null;
  latency_p50_ms: number | null;
  latency_p95_ms: number | null;
}

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

/**
 * Cohen's Quadratic Weighted Kappa (QWK) over integer rating bins [minRating..maxRating].
 * For 0..100 continuous scales, callers can bin into discrete steps (e.g. binSize = 5 -> 0..20)
 * or pass exact integer ratings (e.g. TOEIC 0..5).
 */
export function quadraticWeightedKappa(
  yTrue: number[],
  yPred: number[],
  options?: { minRating?: number; maxRating?: number; binSize?: number },
): number {
  const n = Math.min(yTrue.length, yPred.length);
  if (n === 0) return 0;

  const binSize = options?.binSize && options.binSize > 0 ? options.binSize : 1;
  const toBin = (v: number) => Math.round(v / binSize);

  const trueBins = yTrue.slice(0, n).map(toBin);
  const predBins = yPred.slice(0, n).map(toBin);

  const minR =
    options?.minRating !== undefined
      ? Math.round(options.minRating / binSize)
      : Math.min(...trueBins, ...predBins);
  const maxR =
    options?.maxRating !== undefined
      ? Math.round(options.maxRating / binSize)
      : Math.max(...trueBins, ...predBins);

  const numRatings = maxR - minR + 1;
  if (numRatings <= 1) {
    return trueBins.every((v, idx) => v === predBins[idx]) ? 1 : 0;
  }

  const clampBin = (v: number) => Math.max(0, Math.min(numRatings - 1, v - minR));
  const obs: number[][] = Array.from({ length: numRatings }, () => new Array(numRatings).fill(0));
  const histTrue = new Array(numRatings).fill(0);
  const histPred = new Array(numRatings).fill(0);

  for (let i = 0; i < n; i++) {
    const a = clampBin(trueBins[i]);
    const b = clampBin(predBins[i]);
    obs[a][b] += 1;
    histTrue[a] += 1;
    histPred[b] += 1;
  }

  const denomScale = (numRatings - 1) * (numRatings - 1);
  let weightedObs = 0;
  let weightedExp = 0;

  for (let i = 0; i < numRatings; i++) {
    for (let j = 0; j < numRatings; j++) {
      const weight = ((i - j) * (i - j)) / denomScale;
      const expected = (histTrue[i] * histPred[j]) / n;
      weightedObs += weight * obs[i][j];
      weightedExp += weight * expected;
    }
  }

  if (weightedExp === 0) {
    return weightedObs === 0 ? 1 : 0;
  }
  return round4(1 - weightedObs / weightedExp);
}

export function meanAbsoluteError(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.abs(yTrue[i] - yPred[i]);
  return round4(sum / n);
}

export function rootMeanSquaredError(yTrue: number[], yPred: number[]): number {
  const n = Math.min(yTrue.length, yPred.length);
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const d = yTrue[i] - yPred[i];
    sum += d * d;
  }
  return round4(Math.sqrt(sum / n));
}

export function pearsonCorrelation(yTrue: number[], yPred: number[]): number | null {
  const n = Math.min(yTrue.length, yPred.length);
  if (n < 2) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += yTrue[i];
    sumY += yPred[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = yTrue[i] - meanX;
    const dy = yPred[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return null;
  return round4(num / denom);
}

/**
 * Mean within-submission standard deviation across repeated AI grading runs (measures stability).
 */
export function repeatabilityStdDev(runGroups: number[][]): number | null {
  const validGroups = runGroups.filter((g) => Array.isArray(g) && g.length >= 2);
  if (!validGroups.length) return null;

  let sdSum = 0;
  for (const runs of validGroups) {
    const mean = runs.reduce((a, b) => a + b, 0) / runs.length;
    const variance = runs.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / runs.length;
    sdSum += Math.sqrt(variance);
  }
  return round4(sdSum / validGroups.length);
}

export function percentileValue(values: number[], p: number): number | null {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!clean.length) return null;
  const clampedP = Math.max(0, Math.min(1, p));
  const idx = Math.min(clean.length - 1, Math.ceil(clampedP * clean.length) - 1);
  return round4(clean[Math.max(0, idx)]);
}

export function evaluateGradingBenchmark(
  samples: GradingEvalSample[],
  options?: { minRating?: number; maxRating?: number; binSize?: number },
): GradingBenchmarkSummary {
  const yTrue = samples.map((s) => s.human_score);
  const yPred = samples.map((s) => s.ai_score);
  const n = samples.length;

  const within5 = n ? samples.filter((s) => Math.abs(s.human_score - s.ai_score) <= 5).length / n : 0;
  const within10 = n ? samples.filter((s) => Math.abs(s.human_score - s.ai_score) <= 10).length / n : 0;

  const repeatGroups = samples
    .map((s) => s.repeated_ai_scores)
    .filter((g): g is number[] => Array.isArray(g) && g.length >= 2);

  const latencies = samples
    .map((s) => s.latency_ms)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const gecSamples = samples.filter((s) => typeof s.gec_hint_count === 'number');
  const gecUsageRate = gecSamples.length
    ? round4(gecSamples.filter((s) => (s.gec_hint_count || 0) > 0).length / gecSamples.length)
    : null;

  return {
    sample_count: n,
    qwk: quadraticWeightedKappa(yTrue, yPred, {
      minRating: options?.minRating ?? 0,
      maxRating: options?.maxRating ?? 100,
      binSize: options?.binSize ?? 5,
    }),
    mae: meanAbsoluteError(yTrue, yPred),
    rmse: rootMeanSquaredError(yTrue, yPred),
    pearson_r: pearsonCorrelation(yTrue, yPred),
    repeatability_sd: repeatabilityStdDev(repeatGroups),
    within_5_points_rate: round4(within5),
    within_10_points_rate: round4(within10),
    gec_usage_rate: gecUsageRate,
    latency_p50_ms: percentileValue(latencies, 0.5),
    latency_p95_ms: percentileValue(latencies, 0.95),
  };
}
