const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
export function coilingRadar(bars, patternLength = bars.length) {
  const a = bars.slice(-21);
  if (a.length < 21 || a.some((b) => b.partial || b.missingVolume || !Number.isFinite(b.volume) || b.volume <= 0))
    return null;
  const tr = a.slice(1).map((b, i) => Math.max(b.high, a[i].close) - Math.min(b.low, a[i].close));
  const atrRatio = mean(tr) > 0 ? mean(tr.slice(-5)) / mean(tr) : 1;
  const closes = a.slice(-5).map((b) => b.close),
    avg = mean(closes);
  const dispersion = Math.sqrt(mean(closes.map((c) => (c - avg) ** 2))) / avg;
  const volumes = a.slice(1).map((b) => b.volume);
  // Discard a lone spike above three median volumes from both windows.
  const median = [...volumes].sort((a, b) => a - b)[10];
  const keep = volumes.filter((v) => v > 3 * median).length === 1 ? (v) => v <= 3 * median : () => true;
  const volumeRatio = mean(volumes.slice(-5).filter(keep)) / mean(volumes.filter(keep));
  const pivot = Math.max(...bars.slice(-patternLength, -1).map((b) => b.high)),
    ratio = closes.at(-1) / pivot;
  const points = {
    atrContraction: 30 * Math.max(0, Math.min(1, (0.95 - atrRatio) / 0.4)),
    tightCloses: dispersion <= 0.012 ? 25 : 0,
    volumeDryUp: volumeRatio <= 0.65 ? 25 : 0,
    pivotProximity: ratio >= 0.975 && ratio <= 1.005 ? 20 : 0,
  };
  const coilingScore = Object.values(points).reduce((s, v) => s + v, 0);
  return {
    coilingScore,
    state: coilingScore >= 70 ? "COILING_READY" : "NORMAL",
    metrics: { ...points, atrRatio, dispersion, volumeRatio, pivot, ratio },
  };
}
