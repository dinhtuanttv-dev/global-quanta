// @gq/quant-core · Nền giá — số liệu cho bảng lợi nhuận (thuần hàm; nguồn số do nơi gọi cung cấp). Tăng trưởng chia cho |kỳ trước| để lỗ giảm ra số
// DƯƠNG (−12,33 -> −9,28 = +25%); đổi lại, từ lỗ nhỏ sang lãi cho phần trăm rất lớn, không so được với công ty đang có lãi.
import type { BaseMapDoc } from "./types";

export interface EarningsRow { period: string; kind: "year" | "quarter"; estimate?: boolean; eps: number | null; epsPrev: number | null; sales: number | null; salesPrev: number | null }
export interface EarningsGrowthRow extends EarningsRow { estimate: boolean; epsGrowthPct: number | null; salesGrowthPct: number | null }
/** "up" = mỗi quý tăng trưởng cao hơn quý trước; "down" = mỗi quý thấp hơn; còn lại "mixed"; null = thiếu một trong ba quý. */
export type Acceleration = "up" | "mixed" | "down" | null;
export interface GrowthTrend { periods: string[]; values: (number | null)[]; state: Acceleration }
export interface EarningsTable {
  years: EarningsGrowthRow[]; quarters: EarningsGrowthRow[];
  epsTrend: GrowthTrend; salesTrend: GrowthTrend;
  atr: { atrPct: number | null; midPct: number | null; atrMultiple: number | null };
}

const num = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);

/** Tăng trưởng % so với |kỳ trước|; null khi thiếu số hoặc kỳ trước = 0. */
export const growthPct = (now: number | null, prev: number | null): number | null => (num(now) && num(prev) && prev !== 0 ? ((now - prev) / Math.abs(prev)) * 100 : null);

/** Tăng trưởng quá mức này (%) là do kỳ trước gần 0. */
export const UNREADABLE = 999;
export function accelerationOf(values: readonly (number | null)[]): Acceleration {
  const v = values.slice(-3).map((x) => (num(x) ? Math.round(x) : x)); // so đúng số đang hiện: "7 → 7 → 7%" không thể vừa là giảm tốc
  if (v.length < 3 || !v.every(num)) return null;
  if (v.some((x) => Math.abs(x) > UNREADABLE)) return null; // kỳ trước gần 0: phần trăm quá lớn, so tiếp không có nghĩa
  const steps = [v[1] - v[0], v[2] - v[1]];
  return steps.every((s) => s > 0) ? "up" : steps.every((s) => s < 0) ? "down" : "mixed";
}

/** `rows` xếp cũ -> mới trong từng loại. Xu hướng lấy ba quý ĐÃ CÔNG BỐ gần nhất: bỏ quý ước tính, không nhảy qua quý thiếu số. */
export function buildEarnings(rows: readonly EarningsRow[], doc?: Pick<BaseMapDoc, "metrics"> | null): EarningsTable {
  const all = rows.map((r) => ({ ...r, estimate: r.estimate === true, epsGrowthPct: growthPct(r.eps, r.epsPrev), salesGrowthPct: growthPct(r.sales, r.salesPrev) }));
  const quarters = all.filter((r) => r.kind === "quarter"), last3 = quarters.filter((r) => !r.estimate).slice(-3);
  const trend = (key: "epsGrowthPct" | "salesGrowthPct"): GrowthTrend => { const values = last3.map((r) => r[key]); return { periods: last3.map((r) => r.period), values, state: accelerationOf(values) }; };
  return {
    years: all.filter((r) => r.kind === "year"), quarters, epsTrend: trend("epsGrowthPct"), salesTrend: trend("salesGrowthPct"),
    atr: { atrPct: doc?.metrics.atrPct ?? null, midPct: doc?.metrics.midPct ?? null, atrMultiple: doc?.metrics.atrMultiple ?? null },
  };
}
