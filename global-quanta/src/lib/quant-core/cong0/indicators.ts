// @gq/quant-core · Cổng 0 v0.4 — chỉ báo mục 5 trên một khung bất kỳ (D1 / W1 / MN).
// Dùng lại SMA, ATR Wilder (hạt giống = TB true range ATR_N nến đầu), gộp tuần / tháng và ghép kỳ đã đóng của mtf3/series —
// cùng quy ước với bảng công bố (DoiChieu dòng 5–16). Không dùng math.atrSeries của mtf/core vì hạt giống khác (TB lũy kế từ nến 0).
import { aggregate, atr as atrWilder, closedIndex, sma } from "../mtf3/series";
import type { Cong0Config } from "./config";
import type { Bar, FrameSeries, Trend } from "./types";

export type FrameTf = "D" | "W" | "M";

export function slopeK(cfg: Cong0Config, tf: FrameTf): number {
  return tf === "D" ? cfg.SLOPE_K_D1 : tf === "W" ? cfg.SLOPE_K_W1 : cfg.SLOPE_K_MN;
}

const fin = (x: number) => Number.isFinite(x);

/** MA, ATR, độ dốc (MAₜ − MAₜ₋ₖ)/K/ATRₜ, xu hướng (±SLOPE_EPS), độ lệch (C − MA)/ATR và hướng khung (mục 7A.2). */
export function frameSeries(bars: Bar[], cfg: Cong0Config, tf: FrameTf): FrameSeries {
  const n = bars.length, k = slopeK(cfg, tf);
  const close = bars.map((b) => b.close);
  const ma = sma(close, cfg.MA_N), atr = atrWilder(bars, cfg.ATR_N);
  const slope = new Array<number>(n).fill(NaN), dev = new Array<number>(n).fill(NaN);
  const trend = new Array<Trend | null>(n).fill(null), dir = new Array<Trend | null>(n).fill(null);
  for (let i = 0; i < n; i++) {
    if (fin(ma[i]) && fin(atr[i]) && atr[i] > 0) dev[i] = (close[i] - ma[i]) / atr[i];
    if (i < k || !fin(ma[i]) || !fin(ma[i - k]) || !fin(atr[i]) || !(atr[i] > 0)) continue;
    const s = (ma[i] - ma[i - k]) / k / atr[i];
    slope[i] = s;
    const tr: Trend = s > cfg.SLOPE_EPS ? "TANG" : s < -cfg.SLOPE_EPS ? "GIAM" : "NGANG";
    trend[i] = tr;
    dir[i] = tr === "TANG" && close[i] > ma[i] ? "TANG" : tr === "GIAM" && close[i] < ma[i] ? "GIAM" : "NGANG";
  }
  return { bars, ma, atr, slope, dev, trend, dir };
}

export interface Frames {
  d1: FrameSeries; w1: FrameSeries; mn: FrameSeries;
  /** Với mỗi phiên D1: chỉ số nến W1 / MN ĐÃ ĐÓNG gần nhất trước kỳ chứa phiên đó (−1 nếu chưa có). */
  wIdx: number[]; mIdx: number[];
  /** Với mỗi nến W1: chỉ số phiên D1 cuối cùng thuộc tuần đó. */
  wLastD: number[];
  /** Với mỗi phiên D1: chỉ số nến W1 CHỨA phiên đó (kể cả tuần đang chạy). */
  wOfD: number[];
}

/** Gộp W1 (tuần ISO, như weeklyBars) và MN (tháng dương lịch), tính chỉ báo ba khung và bảng ghép không nhìn trước. */
export function buildFrames(daily: Bar[], cfg: Cong0Config): Frames {
  const wBars = aggregate(daily, "W"), mBars = aggregate(daily, "M");
  const wIdx = closedIndex(daily, wBars, "W"), mIdx = closedIndex(daily, mBars, "M");
  // tuần chứa phiên t = tuần đã đóng gần nhất + 1 (vì aggregate theo thứ tự thời gian)
  const wOfD = wIdx.map((j) => j + 1);
  const wLastD = new Array<number>(wBars.length).fill(-1);
  wOfD.forEach((w, t) => { if (w >= 0 && w < wBars.length) wLastD[w] = t; });
  return { d1: frameSeries(daily, cfg, "D"), w1: frameSeries(wBars, cfg, "W"), mn: frameSeries(mBars, cfg, "M"), wIdx, mIdx, wLastD, wOfD };
}
