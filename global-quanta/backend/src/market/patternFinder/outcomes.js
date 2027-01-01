// Selection happens before this module sees future bars. Missing observations never count as losses.
export function excessReturns(bench, end, after, ret) {
  const first = bench.get(end),
    last = bench.get(after);
  return first > 0 && last > 0 && Number.isFinite(first) && Number.isFinite(last) ? ret - (last / first - 1) : null;
}
export function analogStats(cards) {
  const beatVniRate = {},
    sampleSize = {};
  for (const h of [5, 10, 20, 60]) {
    const usable = cards.map((x) => x["excess" + h]).filter(Number.isFinite);
    beatVniRate[h] = usable.length ? usable.filter((x) => x > 0).length / usable.length : null;
    sampleSize[h] = usable.length;
  }
  const top = cards.slice(0, 10).filter((x) => x.after.length === 20);
  const analogFan = top.length < 2 ? null : { horizons: [], p25: [], p50: [], p75: [], count: top.length };
  if (analogFan)
    for (let k = 0; k < 20; k++) {
      const a = top.map((x) => x.after[k] / x.price - 1).sort((a, b) => a - b);
      analogFan.horizons.push(k + 1);
      for (const p of [25, 50, 75]) {
        const t = ((a.length - 1) * p) / 100,
          j = Math.floor(t);
        analogFan["p" + p].push(a[j] + (a[Math.ceil(t)] - a[j]) * (t - j));
      }
    }
  return { beatVniRate, sampleSize, analogFan };
}
export function microFlags(a, patternLength = a.length) {
  const b = a.at(-1),
    flags = [],
    span = (x) => x.high - x.low,
    prior = a.slice(0, -1);
  if (
    b.close > Math.max(...a.slice(-patternLength, -1).map((x) => x.high)) &&
    b.high - Math.max(b.open, b.close) > 0.5 * span(b)
  )
    flags.push("UPPER_WICK");
  // Daily OHLCV is a proxy only: no trade timestamp or auction attribution.
  const recent = prior.slice(-3),
    base = prior.slice(-23, -3);
  if (
    base.length === 20 &&
    [...base, ...recent].every((x) => Number.isFinite(x.volume) && x.volume > 0 && !x.missingVolume)
  ) {
    const mean = (rows, fn) => rows.reduce((s, x) => s + fn(x), 0) / rows.length;
    if (
      b.close > b.open &&
      span(b) > 2 * mean(base, span) &&
      mean(recent, (x) => x.volume) < 0.65 * mean(base, (x) => x.volume)
    )
      flags.push("THIN_SPIKE");
  }
  return flags;
}
