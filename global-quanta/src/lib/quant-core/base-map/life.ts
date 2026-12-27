// @gq/quant-core · Nền giá — hạn sống và sổ đời nền (T-269). Hàm thuần, đọc đúng quy tắc của engine.ts, không thêm quy tắc mới.
// Nền mất khi giai đoạn rời 2/3, tức SMA `stageMa` dốc xuống quá `slopeDownPct` % so với `slopeLen` nến trước (stageByMa: dốc xuống rõ -> GĐ4 dù giá ở đâu).
// "Hạn sống" giả định mọi phiên tới đóng cửa ở MỘT giá: là phép tính, không phải dự báo.
import type { Bar } from "../math";
import type { BaseMapDoc, BmConfig } from "./types";

export const LIFE_CAP = 150;
type Rule = Pick<BmConfig, "stageMa" | "slopeLen" | "slopeDownPct">;

/** Nền mất ở phiên thứ mấy (1 = phiên kế) nếu giá đứng ở `price`; null = quá `cap` phiên. Thiếu nến để tính độ dốc -> undefined. */
export function baseLife(close: readonly number[], price: number, r: Rule, cap = LIFE_CAP): number | null | undefined {
  const n = close.length, { stageMa: m, slopeLen: k } = r, at = (i: number) => (i < n ? close[i] : price);
  if (n < m + k || !(price > 0)) return undefined;
  let now = 0, old = 0;
  for (let i = n - m; i < n; i++) { now += close[i]; old += close[i - k]; }
  for (let j = 0; j < cap; j++) {
    now += price - at(n + j - m); old += at(n + j - k) - at(n + j - k - m);
    if ((now / old - 1) * 100 < -r.slopeDownPct) return j + 1;
  }
  return null;
}

/** Giá đứng yên thấp nhất, không quá `top`, để nền còn sau `bars` phiên; null khi đứng ở `top` vẫn mất. */
export function keepPrice(close: readonly number[], top: number, bars: number, r: Rule): number | null {
  const ok = (p: number) => baseLife(close, p, r, bars) === null;
  if (!ok(top)) return null;
  let a = 0, b = top; // giá càng cao thì MA càng bớt dốc xuống: đơn điệu
  for (let i = 0; i < 40; i++) { const mid = (a + b) / 2; if (ok(mid)) b = mid; else a = mid; }
  return b;
}

/** up = đóng cửa vượt đỉnh nền; lost = về giai đoạn 1 / 4 trước khi vượt; deep = sâu quá `maxDepthPct` nên bộ tính không gọi là nền; open = đang hình thành. */
export type BaseFate = "up" | "lost" | "deep" | "open";
export interface BaseLifeRow {
  start: string; end: string; fate: BaseFate; bars: number; weeks: number; depthPct: number; pivot: number;
  /** Đóng cửa phiên kết thúc (hoặc phiên cuối) so với đỉnh nền, %. */ gapPct: number;
  /** Chỉ khi phá lên: đóng cửa sau `bars` phiên (tối đa 60, có thể mới một phần) so với phiên phá vỡ. */ after: { bars: number; pct: number } | null;
}
export const AFTER_BARS = 60;

/** Mọi nền đủ `minWeeks` tuần, kể cả nền đã mất (engine.ts chỉ giữ nền phá lên và nền đang có). Cùng vòng lặp với engine.ts. `bars` phải trùng ngày với `doc`; lệch thì null. */
export function baseLedger(doc: BaseMapDoc, bars: readonly Bar[]): BaseLifeRow[] | null {
  const n = bars.length, S = doc.stage.series, c = doc.config, min = c.minWeeks * c.weekBars, out: BaseLifeRow[] = [];
  if (n > doc.dates.length || bars.some((b, i) => b.date !== doc.dates[i])) return null;
  const add = (p: number, e: number, how: "up" | "lost" | "open") => {
    if (e - p < min) return;
    let low = Infinity;
    for (let i = p; i < (how === "open" ? e + 1 : e); i++) low = Math.min(low, bars[i].low);
    const top = bars[p].high, depthPct = (1 - low / top) * 100, q = Math.min(n - 1, e + AFTER_BARS), fate: BaseFate = how !== "lost" && depthPct > c.maxDepthPct ? "deep" : how;
    out.push({ start: bars[p].date, end: bars[e].date, fate, bars: e - p, weeks: Math.floor((e - p) / c.weekBars), depthPct, pivot: top, gapPct: (bars[e].close / top - 1) * 100, after: how === "up" ? { bars: q - e, pct: (bars[q].close / bars[e].close - 1) * 100 } : null });
  };
  let p = -1;
  for (let i = 1; i < n; i++) {
    if (S[i] !== "S2" && S[i] !== "S3") { if (p >= 0) add(p, i, "lost"); p = -1; continue; }
    if (p < 0) { p = i; continue; }
    if (bars[i].close > bars[p].high) { add(p, i, "up"); p = i; } else if (bars[i].high > bars[p].high && i - p < min) p = i;
  }
  if (p >= 0) add(p, n - 1, "open");
  return out;
}
