#!/usr/bin/env node
/**
 * Offline AI Grading Quality Benchmark & Evaluation CLI (Phase 3).
 *
 * Computes QWK (Quadratic Weighted Kappa), MAE, RMSE, Pearson r, Repeatability SD,
 * Within-5/10pt agreement rate, GEC coverage, and p50/p95 latency comparing Baseline vs Upgraded.
 *
 * Usage:
 *   node scripts/eval-grading-quality.cjs --self-test
 *   node scripts/eval-grading-quality.cjs --baseline=path/to/baseline.json --candidate=path/to/upgraded.json [--bin=5] [--max=100]
 *   node scripts/eval-grading-quality.cjs --dataset=path/to/samples.jsonl
 *
 * Each sample object format:
 *   { "id": "w-01", "human_score": 78, "ai_score": 76, "repeated_ai_scores": [76, 77, 75], "latency_ms": 2150, "gec_hint_count": 3 }
 */
const fs = require('fs');

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

function quadraticWeightedKappa(yTrue, yPred, { minRating = 0, maxRating = 100, binSize = 5 } = {}) {
  const n = Math.min(yTrue.length, yPred.length);
  if (!n) return 0;
  const toBin = (v) => Math.round(v / binSize);
  const tBins = yTrue.slice(0, n).map(toBin);
  const pBins = yPred.slice(0, n).map(toBin);
  const minR = Math.round(minRating / binSize);
  const maxR = Math.round(maxRating / binSize);
  const k = maxR - minR + 1;
  if (k <= 1) return 1;
  const clamp = (v) => Math.max(0, Math.min(k - 1, v - minR));
  const obs = Array.from({ length: k }, () => new Array(k).fill(0));
  const hT = new Array(k).fill(0);
  const hP = new Array(k).fill(0);
  for (let i = 0; i < n; i++) {
    const a = clamp(tBins[i]);
    const b = clamp(pBins[i]);
    obs[a][b] += 1;
    hT[a] += 1;
    hP[b] += 1;
  }
  const denom = (k - 1) * (k - 1);
  let wObs = 0;
  let wExp = 0;
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const w = ((i - j) * (i - j)) / denom;
      wObs += w * obs[i][j];
      wExp += w * ((hT[i] * hP[j]) / n);
    }
  }
  if (wExp === 0) return wObs === 0 ? 1 : 0;
  return round4(1 - wObs / wExp);
}

function pearson(yTrue, yPred) {
  const n = Math.min(yTrue.length, yPred.length);
  if (n < 2) return null;
  const meanX = yTrue.reduce((a, b) => a + b, 0) / n;
  const meanY = yPred.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = yTrue[i] - meanX;
    const dy = yPred[i] - meanY;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const d = Math.sqrt(dx2 * dy2);
  return d === 0 ? null : round4(num / d);
}

function percentile(values, p) {
  const clean = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!clean.length) return null;
  const idx = Math.min(clean.length - 1, Math.max(0, Math.ceil(p * clean.length) - 1));
  return round4(clean[idx]);
}

function summarize(samples, opts = {}) {
  const yTrue = samples.map((s) => Number(s.human_score));
  const yPred = samples.map((s) => Number(s.ai_score));
  const n = samples.length;
  const mae = n ? round4(yTrue.reduce((s, v, i) => s + Math.abs(v - yPred[i]), 0) / n) : 0;
  const rmse = n ? round4(Math.sqrt(yTrue.reduce((s, v, i) => s + (v - yPred[i]) ** 2, 0) / n)) : 0;
  const within5 = n ? round4(samples.filter((s) => Math.abs(s.human_score - s.ai_score) <= 5).length / n) : 0;
  const within10 = n ? round4(samples.filter((s) => Math.abs(s.human_score - s.ai_score) <= 10).length / n) : 0;

  const repGroups = samples.map((s) => s.repeated_ai_scores).filter((g) => Array.isArray(g) && g.length >= 2);
  const repeatSd = repGroups.length
    ? round4(
        repGroups.reduce((acc, g) => {
          const m = g.reduce((a, b) => a + b, 0) / g.length;
          return acc + Math.sqrt(g.reduce((v, x) => v + (x - m) ** 2, 0) / g.length);
        }, 0) / repGroups.length,
      )
    : null;

  const latencies = samples.map((s) => s.latency_ms).filter((v) => typeof v === 'number');
  const gecRows = samples.filter((s) => typeof s.gec_hint_count === 'number');
  return {
    sample_count: n,
    qwk: quadraticWeightedKappa(yTrue, yPred, opts),
    mae,
    rmse,
    pearson_r: pearson(yTrue, yPred),
    repeatability_sd: repeatSd,
    within_5_points_rate: within5,
    within_10_points_rate: within10,
    gec_usage_rate: gecRows.length ? round4(gecRows.filter((s) => s.gec_hint_count > 0).length / gecRows.length) : null,
    latency_p50_ms: percentile(latencies, 0.5),
    latency_p95_ms: percentile(latencies, 0.95),
  };
}

function loadSamples(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  if (raw.startsWith('[')) return JSON.parse(raw);
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function buildSelfTestData() {
  const baseline = [
    { id: 'w1', human_score: 42, ai_score: 52, repeated_ai_scores: [50, 56, 49], latency_ms: 2100, gec_hint_count: 0 },
    { id: 'w2', human_score: 65, ai_score: 74, repeated_ai_scores: [72, 78, 71], latency_ms: 2300, gec_hint_count: 0 },
    { id: 'w3', human_score: 78, ai_score: 84, repeated_ai_scores: [82, 87, 83], latency_ms: 2050, gec_hint_count: 0 },
    { id: 'w4', human_score: 88, ai_score: 92, repeated_ai_scores: [90, 94, 91], latency_ms: 2400, gec_hint_count: 0 },
    { id: 'w5', human_score: 55, ai_score: 63, repeated_ai_scores: [60, 67, 62], latency_ms: 2600, gec_hint_count: 0 },
  ];
  const candidate = [
    { id: 'w1', human_score: 42, ai_score: 45, repeated_ai_scores: [44, 45, 46], latency_ms: 2140, gec_hint_count: 5 },
    { id: 'w2', human_score: 65, ai_score: 67, repeated_ai_scores: [66, 67, 68], latency_ms: 2330, gec_hint_count: 4 },
    { id: 'w3', human_score: 78, ai_score: 79, repeated_ai_scores: [79, 80, 78], latency_ms: 2075, gec_hint_count: 2 },
    { id: 'w4', human_score: 88, ai_score: 89, repeated_ai_scores: [89, 89, 88], latency_ms: 2430, gec_hint_count: 1 },
    { id: 'w5', human_score: 55, ai_score: 57, repeated_ai_scores: [56, 58, 57], latency_ms: 2640, gec_hint_count: 6 },
  ];
  return { baseline, candidate };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const getArg = (name) => {
    const found = args.find((a) => a.startsWith(`--${name}=`));
    return found ? found.slice(name.length + 3) : undefined;
  };
  const binSize = Number(getArg('bin') || 5);
  const maxRating = Number(getArg('max') || 100);
  const minRating = Number(getArg('min') || 0);
  const opts = { minRating, maxRating, binSize };

  if (args.includes('--self-test')) {
    const { baseline, candidate } = buildSelfTestData();
    const baseMetrics = summarize(baseline, opts);
    const candMetrics = summarize(candidate, opts);
    console.log(
      JSON.stringify(
        {
          mode: 'self-test',
          baseline: baseMetrics,
          candidate: candMetrics,
          delta: {
            qwk: round4(candMetrics.qwk - baseMetrics.qwk),
            mae: round4(candMetrics.mae - baseMetrics.mae),
            repeatability_sd:
              candMetrics.repeatability_sd !== null && baseMetrics.repeatability_sd !== null
                ? round4(candMetrics.repeatability_sd - baseMetrics.repeatability_sd)
                : null,
            latency_p95_ms:
              candMetrics.latency_p95_ms !== null && baseMetrics.latency_p95_ms !== null
                ? round4(candMetrics.latency_p95_ms - baseMetrics.latency_p95_ms)
                : null,
          },
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const datasetPath = getArg('dataset');
  const baselinePath = getArg('baseline');
  const candidatePath = getArg('candidate');

  if (baselinePath && candidatePath) {
    const baseMetrics = summarize(loadSamples(baselinePath), opts);
    const candMetrics = summarize(loadSamples(candidatePath), opts);
    console.log(
      JSON.stringify(
        {
          baseline: baseMetrics,
          candidate: candMetrics,
          delta: {
            qwk: round4(candMetrics.qwk - baseMetrics.qwk),
            mae: round4(candMetrics.mae - baseMetrics.mae),
            rmse: round4(candMetrics.rmse - baseMetrics.rmse),
            repeatability_sd:
              candMetrics.repeatability_sd !== null && baseMetrics.repeatability_sd !== null
                ? round4(candMetrics.repeatability_sd - baseMetrics.repeatability_sd)
                : null,
            latency_p95_ms:
              candMetrics.latency_p95_ms !== null && baseMetrics.latency_p95_ms !== null
                ? round4(candMetrics.latency_p95_ms - baseMetrics.latency_p95_ms)
                : null,
          },
        },
        null,
        2,
      ),
    );
  } else if (datasetPath) {
    console.log(JSON.stringify(summarize(loadSamples(datasetPath), opts), null, 2));
  } else {
    console.error('Usage: node scripts/eval-grading-quality.cjs --self-test | --dataset=<file> | --baseline=<file> --candidate=<file>');
    process.exit(1);
  }
}

module.exports = { summarize, quadraticWeightedKappa, pearson, percentile };
