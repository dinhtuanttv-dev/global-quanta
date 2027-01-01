export function buildKeoghEnvelope(q, w = Math.ceil(0.12 * q.length)) {
  const upper = [],
    lower = [];
  for (let i = 0; i < q.length; i++) {
    const span = q.slice(Math.max(0, i - w), i + w + 1);
    upper.push(Math.max(...span));
    lower.push(Math.min(...span));
  }
  return { upper, lower };
}
export function lbKeogh(c, upper, lower) {
  let sum = 0;
  for (let i = 0; i < c.length; i++) sum += Math.max(0, c[i] - upper[i], lower[i] - c[i]) ** 2;
  return Math.sqrt(sum / c.length);
}
export function scales(n, multiScale) {
  return multiScale
    ? [...new Set([n, Math.max(15, Math.floor(0.75 * n)), Math.min(320, Math.ceil(1.25 * n))])]
    : [n];
}
// Illustrative volume profiles in relative units, not historical observations.
export const profiles = {
  vcp: [100, 64, 78, 48, 55, 29, 19],
  cup: [95, 58, 25, 38, 64, 37, 28],
  breakout: [75, 59, 48, 44, 38, 35, 34, 32, 31, 130],
};
export function volumeCurve(values) {
  if (!values?.length || !values.every((v) => Number.isFinite(v) && v >= 0)) return null;
  const a = values.map(Math.log1p),
    min = Math.min(...a),
    span = Math.max(...a) - min;
  if (span === 0) return null;
  const curve = new Float64Array(128);
  for (let i = 0; i < 128; i++) {
    const t = (i * (a.length - 1)) / 127,
      j = Math.floor(t);
    curve[i] = (a[j] + ((a[j + 1] ?? a[j]) - a[j]) * (t - j) - min) / span;
  }
  return curve;
}
export function volumeSimilarity(qVols, cBars) {
  return volumeWindow(volumeCurve(qVols), logVolumes(cBars), 0, cBars.length);
}
export function logVolumes(bars) {
  return Float64Array.from(bars, (b) =>
    !b.missingVolume && Number.isFinite(b.volume) && b.volume >= 0 ? Math.log1p(b.volume) : NaN,
  );
}
// The caller supplies a normalized reference and the candidate's once-per-ticker log volumes.
export function volumeWindow(x, a, start, n) {
  const missing = { volScore: null, volumeSlope: null };
  if (!x || x.length !== 128 || !n) return missing;
  let min = Infinity,
    max = -Infinity;
  for (let i = start; i < start + n; i++) {
    min = Math.min(min, a[i]);
    max = Math.max(max, a[i]);
  }
  const span = max - min;
  if (!(span > 0)) return missing;
  let sum = 0,
    num = 0,
    den = 0;
  for (let i = 0; i < 128; i++) {
    const t = (i * (n - 1)) / 127,
      j = start + Math.floor(t);
    const y = (a[j] + (a[Math.min(j + 1, start + n - 1)] - a[j]) * (t - Math.floor(t)) - min) / span;
    sum += (x[i] - y) ** 2;
    if (i >= 102) {
      const k = i - 114.5;
      num += k * y;
      den += k * k;
    }
  }
  return { volScore: 100 * (1 - Math.sqrt(sum / 128)), volumeSlope: num / den };
}
