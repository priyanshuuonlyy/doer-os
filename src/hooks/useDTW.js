/**
 * useDTW — Dynamic Time Warping gesture comparison
 * Pure JS, no dependencies. Returns a similarity score 0–1.
 */

/**
 * Euclidean distance between two {x, y} landmark points
 */
function pointDist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Normalise a landmark sequence so it's translation- and scale-invariant.
 * Centers around centroid, scales so bounding box fits in [0,1].
 */
export function normalizeLandmarks(seq) {
  if (!seq || seq.length === 0) return [];

  const cx = seq.reduce((s, p) => s + p.x, 0) / seq.length;
  const cy = seq.reduce((s, p) => s + p.y, 0) / seq.length;
  const centered = seq.map((p) => ({ x: p.x - cx, y: p.y - cy }));

  const maxD = centered.reduce(
    (m, p) => Math.max(m, Math.abs(p.x), Math.abs(p.y)),
    1e-9,
  );

  return centered.map((p) => ({ x: p.x / maxD, y: p.y / maxD }));
}

/**
 * Downsample a sequence to `n` evenly-spaced points via linear interpolation.
 */
export function resample(seq, n = 32) {
  if (seq.length === 0) return seq;
  if (seq.length === 1) return Array.from({ length: n }, () => ({ ...seq[0] }));

  // Build cumulative arc-lengths
  const lengths = [0];
  for (let i = 1; i < seq.length; i++) {
    lengths.push(lengths[i - 1] + pointDist(seq[i - 1], seq[i]));
  }
  const total = lengths[lengths.length - 1];
  if (total < 1e-9) return Array.from({ length: n }, () => ({ ...seq[0] }));

  const out = [];
  let srcIdx = 0;
  for (let i = 0; i < n; i++) {
    const target = (i / (n - 1)) * total;
    while (srcIdx < lengths.length - 2 && lengths[srcIdx + 1] < target) {
      srcIdx++;
    }
    const seg = lengths[srcIdx + 1] - lengths[srcIdx];
    const t = seg < 1e-9 ? 0 : (target - lengths[srcIdx]) / seg;
    out.push({
      x: seq[srcIdx].x + t * (seq[srcIdx + 1].x - seq[srcIdx].x),
      y: seq[srcIdx].y + t * (seq[srcIdx + 1].y - seq[srcIdx].y),
    });
  }
  return out;
}

/**
 * Core DTW cost between two equal-length sequences.
 * Uses Sakoe-Chiba band of width `band` to stay O(n*band).
 */
function dtwCost(a, b, band = 10) {
  const n = a.length;
  const INF = Infinity;
  const dp = Array.from({ length: n }, () => new Float32Array(n).fill(INF));

  dp[0][0] = pointDist(a[0], b[0]);

  for (let i = 1; i < n; i++) {
    dp[i][0] = dp[i - 1][0] + pointDist(a[i], b[0]);
  }
  for (let j = 1; j < n; j++) {
    dp[0][j] = dp[0][j - 1] + pointDist(a[0], b[j]);
  }

  for (let i = 1; i < n; i++) {
    const jMin = Math.max(1, i - band);
    const jMax = Math.min(n - 1, i + band);
    for (let j = jMin; j <= jMax; j++) {
      const cost = pointDist(a[i], b[j]);
      dp[i][j] =
        cost +
        Math.min(
          dp[i - 1][j],
          dp[i][j - 1],
          dp[i - 1][j - 1],
        );
    }
  }

  return dp[n - 1][n - 1];
}

const DTW_SAMPLES = 32;

/**
 * Compare two raw landmark sequences.
 * Returns similarity score 0 (no match) → 1 (perfect match).
 */
export function compareLandmarks(seqA, seqB) {
  const a = normalizeLandmarks(resample(seqA, DTW_SAMPLES));
  const b = normalizeLandmarks(resample(seqB, DTW_SAMPLES));

  if (a.length === 0 || b.length === 0) return 0;

  const cost = dtwCost(a, b);
  // Normalise: cost=0 → score=1, cost≥threshold → score=0
  const threshold = 3.5;
  return Math.max(0, 1 - cost / threshold);
}

/** Minimum similarity score to count as "verified" */
export const GESTURE_THRESHOLD = 0.72;
