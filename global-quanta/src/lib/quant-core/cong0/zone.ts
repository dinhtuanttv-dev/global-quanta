// @gq/quant-core · Cổng 0 v0.4 — vùng điều chỉnh trong pha P2 / P3 (mục 3.3, Q-16, Q-19).
// Gốc = đỉnh swing W1 đã xác nhận gần nhất của đoạn pha tăng hiện tại; trước khi có đỉnh xác nhận (hoặc khi giá đã lập đỉnh mới chưa
// xác nhận) dùng gốc TẠM là giá cao nhất đang chạy (Q-19, PB-07). Độ sâu = (gốc − đóng cửa D1) / ATR14 D1.
// Nông < ZONE_SHALLOW; Vừa tới ZONE_DEEP; Sâu > ZONE_DEEP hoặc thủng đáy swing W1 gần nhất (rủi ro sang P4/P5).
// Vùng kết thúc khi có sự kiện M2 hoặc M3, hoặc đóng cửa vượt lại gốc. Chỉ mô tả.
import type { Cong0Config } from "./config";
import type { Frames } from "./indicators";
import { lastKnown } from "./swings";
import type { Phase, Signal, SwingPoint, ZoneDepth } from "./types";

export interface ZoneState {
  goc: number; gocNgay: string; tam: boolean;
  doSau: number; muc: ZoneDepth;
  /** Số phiên D1 kể từ phiên đầu tiên của vùng. */
  tuoi: number; batDau: string;
}

export function zoneDepthClass(depth: number, belowSwingLowW: boolean, cfg: Cong0Config): ZoneDepth {
  if (belowSwingLowW || depth > cfg.ZONE_DEEP) return "SAU";
  return depth < cfg.ZONE_SHALLOW ? "NONG" : "VUA";
}

/**
 * Chuỗi vùng điều chỉnh theo phiên D1. `phaseD[t]` = pha chính thức tại t (tuần đã đóng trước t); `events[t]` = sự kiện Granville.
 * Chỉ dùng dữ liệu ≤ t: swing W1 đã biết tại tuần wIdx[t], giá cao D1 tới t.
 */
export function zoneSeries(f: Frames, phaseD: readonly Phase[], events: readonly (Signal | null)[], swingsW: readonly SwingPoint[], cfg: Cong0Config, openMin = 0): (ZoneState | null)[] {
  const d1 = f.d1, n = d1.bars.length, out: (ZoneState | null)[] = new Array(n).fill(null);
  let epStartW = -1, runHi = -Infinity, runHiDate = "", zoneStart = -1, endedFor = NaN;
  for (let t = 0; t < n; t++) {
    const p = phaseD[t];
    if (p !== "P2" && p !== "P3") { epStartW = -1; runHi = -Infinity; zoneStart = -1; endedFor = NaN; continue; }
    if (epStartW < 0) { epStartW = f.wIdx[t]; runHi = -Infinity; zoneStart = -1; endedFor = NaN; }
    const b = d1.bars[t];
    // đỉnh xác nhận của đoạn pha (cực trị nằm trong đoạn, đã biết tại tuần wIdx[t])
    let conf: SwingPoint | null = null;
    for (const s of swingsW) { if (s.confirmedIndex > f.wIdx[t]) break; if (s.kind === "H" && s.index >= epStartW && (!conf || s.index > conf.index)) conf = s; }
    const prevHi = runHi;
    if (b.high > runHi) { runHi = b.high; runHiDate = b.date; }
    const useTam = !conf || runHi > conf.price;
    const goc = useTam ? runHi : conf!.price;
    const gocNgay = useTam ? runHiDate : f.w1.bars[conf!.index].date;
    const atr = d1.atr[t];
    if (b.high > prevHi) { zoneStart = -1; endedFor = NaN; continue; } // phiên lập đỉnh mới: vùng chỉ mở từ phiên sau
    if (b.close > goc || !Number.isFinite(atr) || !(atr > 0)) { zoneStart = -1; continue; }
    if (endedFor === goc) continue; // vùng của gốc này đã kết thúc bằng sự kiện M2/M3
    if (b.close >= goc) continue;
    if (zoneStart < 0 && (goc - b.close) / atr < openMin) continue; // ngưỡng mở vùng (công tắc, mặc định 0 = đúng đặc tả)
    if (zoneStart < 0) zoneStart = t;
    if (events[t] === "M2" || events[t] === "M3") { endedFor = goc; zoneStart = -1; continue; }
    const lo = lastKnown(swingsW as SwingPoint[], f.wIdx[t], "L");
    const depth = (goc - b.close) / atr;
    out[t] = { goc, gocNgay, tam: useTam, doSau: depth, muc: zoneDepthClass(depth, !!lo && b.close < lo.price, cfg), tuoi: t - zoneStart + 1, batDau: d1.bars[zoneStart].date };
  }
  return out;
}
