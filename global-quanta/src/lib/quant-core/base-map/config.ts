// Ngưỡng mặc định theo khung. Cột Ngày khớp mọi số đọc được từ ảnh mẫu (phần lớn chỉ xác định trong một khoảng, xem docs/mtf-nen-gia); cột Tuần là QUY ĐỔI (không có ảnh nào để đối chiếu).
import type { BmConfig, BmConfigPatch, BmTf } from "./types";

export const BASE_MAP_VERSION = "0.2.0-draft";

const D: BmConfig = {
  stageMa: 150, slopeLen: 20, slopeUpPct: 0.5, slopeDownPct: 2, stage2HoldRatio: 0.97,
  weekBars: 5, minWeeks: 4, nameMinWeeks: 5, maxDepthPct: 50,
  volAvg: 50, hvRatio: 1.4, atrLen: 14, stopAtrK: 0.5, targetPcts: [20, 30],
  lcp: { periods: [10, 21, 50], maxSpreadPct: 5, minGapBars: 10 },
  pivotSide: 20, zigzagAtrK: 2, vcpRatio: 0.8, vcpMinLegs: 2,
  wBottom: { tolPct: 6, minGapBars: 7, reboundPct: 10 }, rtBars: 5, hl52Bars: 252,
  ipo: { maxAgeBars: 504, minBars: 15, maxDepthPct: 35, shortBars: 20, maxDepthShortPct: 25, minRunUpPct: 15 },
  ma: { fast: 21, mid: 50, long: 200 }, gapSuspectPct: 40,
};
const W: BmConfig = {
  ...D,
  stageMa: 30, slopeLen: 4, weekBars: 1,           // 30 tuần của Weinstein ≈ MA150 ngày; 4 tuần ≈ 20 phiên
  volAvg: 10, lcp: null,                           // TB 10 tuần ≈ 50 phiên; SMA10/EMA21/SMA50 ngày không có bản tuần tương đương
  pivotSide: 4, wBottom: { tolPct: 6, minGapBars: 2, reboundPct: 10 }, rtBars: 3, hl52Bars: 52,
  ipo: { maxAgeBars: 104, minBars: 3, maxDepthPct: 35, shortBars: 4, maxDepthShortPct: 25, minRunUpPct: 15 },
  ma: { fast: 10, mid: 10, long: 40 },
};
export const BM_DEFAULTS: Readonly<Record<BmTf, Readonly<BmConfig>>> = Object.freeze({ D: Object.freeze(D), W: Object.freeze(W) });
/** Số hỏng (NaN, âm) về mặc định; số nến phải nguyên, nếu không chỉ số nến thành số lẻ và nền biến mất không lời báo. */
export function configFor(tf: BmTf, patch: BmConfigPatch = {}): BmConfig {
  const base = BM_DEFAULTS[tf], out = { ...base, ...patch } as BmConfig;
  for (const k of Object.keys(base) as (keyof BmConfig)[]) {
    const v = out[k];
    if (typeof base[k] !== "number") continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) (out as unknown as Record<string, unknown>)[k] = base[k];
    else if (COUNTS.has(k)) (out as unknown as Record<string, unknown>)[k] = Math.max(1, Math.round(v));
  }
  return out;
}
const COUNTS: ReadonlySet<keyof BmConfig> = new Set<keyof BmConfig>(["stageMa", "slopeLen", "weekBars", "minWeeks", "nameMinWeeks", "volAvg", "atrLen", "pivotSide", "vcpMinLegs", "rtBars", "hl52Bars"]);
