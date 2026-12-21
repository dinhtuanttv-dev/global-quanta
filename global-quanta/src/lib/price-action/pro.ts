import type { Bar, PASetup, PASwing } from "./types";
import { computeVolumeFeatures } from "./volume";
import { eventStudy } from "./backtest";
import { PA_STUDY_FEE_BPS_PER_SIDE, setupLevelsConsistent } from "./view";
import { venueLimitPct, type Venue } from "./market";

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Biên độ giá trần/sàn chỉ áp dụng cho nến NGÀY; nến tuần gộp nhiều phiên nên không được coi là "khoá biên" (cùng quy ước với engine chính). */
export const limitFor = (timeframe: string, venue: Venue | null): number | null =>
  timeframe === "D" && venue ? venueLimitPct(venue) : null;
/** Trượt giá nhập tay (bps mỗi chiều): giá trị không hợp lệ về 0, giới hạn 0–500. */
export const clampBps = (x: number): number => (Number.isFinite(x) ? Math.min(500, Math.max(0, x)) : 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : null);
function median(xs: number[]) {
  const a = [...xs].sort((a, b) => a - b);
  return (a[Math.floor(a.length / 2)] + a[Math.floor((a.length - 1) / 2)]) / 2;
}
export function efficiency(bars: readonly Bar[], n = 20) {
  if (bars.length <= n) return null;
  const a = bars.slice(-n - 1);
  const path = sum(a.slice(1).map((b, i) => Math.abs(b.close - a[i].close)));
  return path ? Math.abs(a[n].close - a[0].close) / path : null;
}
export function anatomy(b: Bar) {
  const range = b.high - b.low;
  const ratio = (n: number) => (range > 0 ? n / range : null);
  return {
    range,
    body: ratio(Math.abs(b.close - b.open)),
    upper: ratio(b.high - Math.max(b.close, b.open)),
    lower: ratio(Math.min(b.close, b.open) - b.low),
    location: ratio(b.close - b.low),
  };
}

// Descriptive lab rules v1. Deliberately independent of the shared trading engine.
export function japanese(bars: readonly Bar[], i: number) {
  const b = bars[i],
    p = bars[i - 1],
    a = bars[i - 2],
    names: string[] = [];
  const { body, upper, lower } = anatomy(b);
  if (body == null || upper == null || lower == null) return names;
  const up = b.close > b.open,
    down = b.close < b.open;
  const prior = i >= 4 ? p.close - bars[i - 4].close : 0;
  if (body <= 0.1) names.push("Doji");
  if (body >= 0.95) names.push("Marubozu");
  if (body > 0.1 && lower >= 2 * body && upper <= 0.1)
    names.push(prior < 0 ? "Hammer" : prior > 0 ? "Hanging Man" : "Bóng dưới dài");
  if (body > 0.1 && upper >= 2 * body && lower <= 0.1)
    names.push(prior < 0 ? "Inverted Hammer" : prior > 0 ? "Shooting Star" : "Bóng trên dài");
  if (!p) return names;
  const bull = p.close > p.open,
    bear = p.close < p.open,
    mid = (p.open + p.close) / 2;
  if ((up && bear) || (down && bull)) {
    const inside =
      Math.min(b.close, b.open) > Math.min(p.close, p.open) &&
      Math.max(b.close, b.open) < Math.max(p.close, p.open);
    if (inside) names.push("Harami");
    if (up ? b.open <= p.close && b.close > p.open : b.open >= p.close && b.close < p.open) names.push("Engulfing");
    if (up && b.open < p.low && b.close > mid && b.close < p.open) names.push("Piercing Line");
    if (down && b.open > p.high && b.close < mid && b.close > p.open) names.push("Dark Cloud Cover");
    if (up ? b.low === p.low : b.high === p.high) names.push(up ? "Tweezer Bottom" : "Tweezer Top");
  }
  if (!a) return names;
  if ((anatomy(p).body ?? 1) <= 0.3 && (anatomy(a).body ?? 0) >= 0.5) {
    if (a.close < a.open && Math.max(p.open, p.close) < a.close && up && b.close > (a.open + a.close) / 2)
      names.push("Morning Star");
    if (a.close > a.open && Math.min(p.open, p.close) > a.close && down && b.close < (a.open + a.close) / 2)
      names.push("Evening Star");
  }
  if ([a, p, b].every((x) => (anatomy(x).body ?? 0) >= 0.5)) {
    if (
      up &&
      bull &&
      a.close > a.open &&
      a.close < p.close &&
      p.close < b.close &&
      p.open >= a.open &&
      p.open <= a.close &&
      b.open >= p.open &&
      b.open <= p.close
    )
      names.push("Three White Soldiers · San Pei");
    if (
      down &&
      bear &&
      a.close < a.open &&
      a.close > p.close &&
      p.close > b.close &&
      p.open <= a.open &&
      p.open >= a.close &&
      b.open <= p.open &&
      b.open >= p.close
    )
      names.push("Three Black Crows · San Pei");
  }
  if (
    p.high < a.high &&
    p.low > a.low &&
    ((b.high > a.high && b.close < a.high && b.close > a.low) ||
      (b.low < a.low && b.close > a.low && b.close < a.high))
  )
    names.push("Fakey · phá giả nến mẹ");
  if (
    i >= 3 &&
    (bars.slice(i - 2, i + 1).every((x, k) => x.low > bars[i - 3 + k].high) ||
      bars.slice(i - 2, i + 1).every((x, k) => x.high < bars[i - 3 + k].low))
  )
    names.push("San Ku · ba gap");
  const first = bars[i - 4];
  if (
    first &&
    bars.slice(i - 3, i).every((x) => x.high < first.high && x.low > first.low) &&
    ((first.close > first.open && up && b.close > first.high) ||
      (first.close < first.open && down && b.close < first.low))
  )
    names.push("San Poh · ba nến trong biên");
  return names;
}

export function structureLab(bars: readonly Bar[], swings: readonly PASwing[]) {
  const out: string[] = [];
  for (const kind of ["high", "low"] as const) {
    const pts = swings
      .filter((s) => s.kind === kind)
      .slice(-3)
      .map((s) => s.price);
    if (pts.length === 3 && Math.max(...pts) <= Math.min(...pts) * 1.015)
      out.push(kind === "high" ? "San Zan · ba đỉnh gần nhau" : "San Sen · ba đáy gần nhau");
  }
  const end = bars.length - 1,
    last = bars[end];
  if (end >= 21) {
    const base = bars.slice(-22, -2),
      h = Math.max(...base.map((x) => x.high)),
      l = Math.min(...base.map((x) => x.low)),
      p = bars[end - 1];
    if (p.close > h && last.low <= h)
      out.push(last.close > h ? "Kiểm tra lại đỉnh thành công" : "Phá đỉnh thất bại");
    if (p.close < l && last.high >= l)
      out.push(last.close < l ? "Kiểm tra lại đáy thành công" : "Phá đáy thất bại");
  }
  return out;
}

export function volumeLab(bars: readonly Bar[], n: number) {
  const a = bars.slice(-n - 1),
    b = a[a.length - 1];
  if (!b) return { rvol: null, upDownRatio: null, volume: null, z: null, spread: null, rank: null, tag: "Thiếu nền" };
  const v = computeVolumeFeatures(a, n)[a.length - 1];
  const base = a.slice(0, -1).map((x) => x.volume);
  const valid = base.length === n && base.every((x) => Number.isFinite(x) && x >= 0) && v.volume != null;
  const m = valid ? median(base) : 0,
    mad = valid ? median(base.map((x) => Math.abs(x - m))) : 0;
  const avg = mean(a.slice(0, -1).map((x) => x.high - x.low));
  const spread = avg && a.length === n + 1 ? (b.high - b.low) / avg : null;
  return {
    ...v,
    z: mad ? (b.volume - m) / (1.4826 * mad) : null,
    spread,
    rank: valid ? base.filter((x) => x <= b.volume).length / n : null,
    tag:
      spread == null || v.rvol == null
        ? "Thiếu nền"
        : spread < 0.8 && v.rvol >= 1.5
          ? "Biên hẹp, KL lớn · xem xét hấp thụ"
          : spread < 0.8 && v.rvol < 0.7
            ? "Co hẹp cả giá và KL"
            : spread > 1.2 && v.rvol >= 1.5
              ? "Mở rộng cả giá và KL"
              : "Chưa có cực trị",
  };
}

// Approximation using one typical price per bar, not a trade-by-trade volume profile.
export function valueArea(bars: readonly Bar[]) {
  if (bars.length < 20 || bars.some((x) => !Number.isFinite(x.volume) || x.volume < 0)) return null;
  const prices = bars.map((x) => (x.high + x.low + x.close) / 3);
  const lo = Math.min(...prices),
    step = (Math.max(...prices) - lo) / 12;
  const bins: number[] = Array(12).fill(0);
  bars.forEach((x, i) => (bins[step ? Math.min(11, Math.floor((prices[i] - lo) / step)) : 0] += x.volume));
  const total = sum(bins);
  if (!total) return null;
  const peak = bins.indexOf(Math.max(...bins));
  let left = peak,
    right = peak,
    acc = bins[peak];
  while (acc < total * 0.7 && (left > 0 || right < 11)) {
    acc += (bins[left - 1] ?? -1) > (bins[right + 1] ?? -1) ? bins[--left] : bins[++right];
  }
  return { low: lo + left * step, high: lo + (right + 1) * step, poc: lo + (peak + 0.5) * step, bins };
}

export function outcome(
  bars: readonly Bar[],
  s: PASetup,
  target = s.targetReferences[0]?.price,
  stop = s.invalidationLevel,
) {
  if (s.state !== "triggered" || stop == null) return s.stateReason;
  const buy = s.direction === "bullish";
  for (const x of bars.slice(s.stateIndex + 1, s.stateIndex + 21)) {
    const loss = buy ? x.low <= stop : x.high >= stop;
    const gain = target != null && (buy ? x.high >= target : x.low <= target);
    if (loss || gain)
      return (
        x.date +
        " · " +
        (loss && gain ? "Chạm cả hai, chưa rõ thứ tự" : loss ? "Chạm mức vô hiệu" : "Chạm mục tiêu")
      );
  }
  return bars.length > s.stateIndex + 20 ? "Hết 20 nến quan sát" : "Đang theo dõi";
}

export function study(
  bars: readonly Bar[],
  setups: readonly PASetup[],
  horizon: number,
  slip: number,
  limitPct: number | null,
) {
  const eligible = setups.filter(
    (s) => s.direction === "bullish" && s.state === "triggered" && setupLevelsConsistent(s),
  );
  const obs = eventStudy(bars, eligible, {
    horizons: [horizon],
    feeBpsPerSide: PA_STUDY_FEE_BPS_PER_SIDE,
    slippageBpsPerSide: slip,
    limitPct,
  }).observations;
  const ordered = obs.filter((o) => o.status === "observed").sort((a, b) => a.triggerIndex - b.triggerIndex);
  function independent(rows: typeof ordered) {
    let end = -1;
    return rows.filter((o) => {
      if (o.entryIndex! <= end) return false;
      end = o.exitIndex!;
      return true;
    });
  }
  const unique = independent(ordered);
  function stats(rows: typeof unique) {
    const returns = rows.map((x) => x.netReturn!),
      n = returns.length,
      wins = returns.filter((x) => x > 0);
    const losses = -sum(returns.filter((x) => x < 0));
    const p = n ? wins.length / n : 0,
      z = 1.96;
    const center = (wins.length + (z * z) / 2) / (n + z * z),
      margin = (z * Math.sqrt(n * p * (1 - p) + (z * z) / 4)) / (n + z * z);
    return {
      n,
      avg: mean(returns),
      pf: losses ? sum(wins) / losses : null,
      mae: mean(rows.map((x) => x.mae!)),
      mfe: mean(rows.map((x) => x.mfe!)),
      lower: n ? Math.max(0, center - margin) : null,
      upper: n ? Math.min(1, center + margin) : null,
    };
  }
  // Purge events crossing each boundary. No fitting or parameter selection on test windows.
  const folds = [0.4, 0.6, 0.8].map((t, i) => {
    const start = Math.floor(t * bars.length),
      stop = Math.floor([0.6, 0.8, 1][i] * bars.length);
    return {
      date: bars[start]?.date,
      train: stats(independent(ordered.filter((x) => x.exitIndex! < start))),
      test: stats(independent(ordered.filter((x) => x.triggerIndex >= start && x.exitIndex! < stop))),
    };
  });
  return {
    ...stats(unique),
    folds,
    overlap: ordered.length - unique.length,
    censored: obs.length - ordered.length,
  };
}
