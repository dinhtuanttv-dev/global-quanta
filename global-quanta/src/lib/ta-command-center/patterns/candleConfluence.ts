// Smart Note Blueprint v2 — Bước 1: HỘI TỤ NẾN TỰ ĐỘNG (Auto Candlestick Confluence) — CÓ CHỌN LỌC.
// Chỉ quét mẫu nến 1–3 thanh tại các nến nằm trong ±1,5% quanh mức nhạy cảm của mô hình: đường biên (nội suy theo nến),
// mức phá vỡ, mức thất bại 50%, mục tiêu 1× — không rải nhãn nến khắp chart. Hàm thuần; mô tả, chưa kiểm định thống kê.
import type { CompactBar, PatternFull } from "../../../hooks/usePatterns";
import { barIdx, lineAtIdx } from "./developingFit";

export type CandleKind = "engulfing" | "hammer" | "shootingStar" | "marubozu" | "morningStar" | "eveningStar";
export interface ConfluenceSignal {
  date: string; price: number; kind: CandleKind; direction: "bull" | "bear"; label: string;
  /** Mức của mô hình mà nến chạm (tên + giá). */
  level: string; levelPrice: number;
}
export const CANDLE_LABEL: Record<CandleKind, [bull: string, bear: string]> = {
  engulfing: ["Nhấn chìm tăng", "Nhấn chìm giảm"], hammer: ["Búa / Pinbar tăng", "Búa / Pinbar tăng"], shootingStar: ["Sao băng / Pinbar giảm", "Sao băng / Pinbar giảm"],
  marubozu: ["Marubozu tăng", "Marubozu giảm"], morningStar: ["Sao mai", "Sao mai"], eveningStar: ["Sao hôm", "Sao hôm"],
};

type B = CompactBar;
const o = (b: B) => b[1], h = (b: B) => b[2], l = (b: B) => b[3], c = (b: B) => b[4], v = (b: B) => b[5];
const body = (b: B) => Math.abs(c(b) - o(b)), range = (b: B) => Math.max(1e-9, h(b) - l(b));
const up = (b: B) => c(b) > o(b), down = (b: B) => c(b) < o(b);

/** Mẫu nến tại nến k (ưu tiên 3 thanh → 2 thanh → 1 thanh); null nếu không có. */
export function candleAt(bars: readonly B[], k: number): { kind: CandleKind; direction: "bull" | "bear" } | null {
  const b = bars[k], p = bars[k - 1], pp = bars[k - 2];
  if (!b) return null;
  if (pp && p) {
    const mid = (o(pp) + c(pp)) / 2, small = body(p) <= 0.3 * body(pp);
    if (down(pp) && body(pp) >= 0.5 * range(pp) && small && up(b) && c(b) > mid) return { kind: "morningStar", direction: "bull" };
    if (up(pp) && body(pp) >= 0.5 * range(pp) && small && down(b) && c(b) < mid) return { kind: "eveningStar", direction: "bear" };
  }
  if (p) {
    if (down(p) && up(b) && o(b) <= c(p) && c(b) >= o(p) && body(b) > body(p)) return { kind: "engulfing", direction: "bull" };
    if (up(p) && down(b) && o(b) >= c(p) && c(b) <= o(p) && body(b) > body(p)) return { kind: "engulfing", direction: "bear" };
  }
  const bd = Math.max(body(b), range(b) * 0.02);
  const lower = Math.min(o(b), c(b)) - l(b), upper = h(b) - Math.max(o(b), c(b));
  if (body(b) >= 0.7 * range(b)) {
    const prev = bars.slice(Math.max(0, k - 25), k);
    const avg = prev.length ? prev.reduce((s, x) => s + v(x), 0) / prev.length : 0;
    if (avg > 0 && v(b) >= 1.5 * avg) return { kind: "marubozu", direction: up(b) ? "bull" : "bear" };
  }
  if (lower >= 2 * bd && upper <= bd) return { kind: "hammer", direction: "bull" };
  if (upper >= 2 * bd && lower <= bd) return { kind: "shootingStar", direction: "bear" };
  return null;
}

/** Nến hội tụ với mức của mô hình, từ đầu mô hình tới nến cuối; mới nhất trước, tối đa `max`. */
export function candleConfluence(p: PatternFull, bars: readonly B[], { tol = 0.015, max = 8 } = {}): ConfluenceSignal[] {
  if (bars.length < 3) return [];
  const start = Math.max(2, barIdx(bars, p.startDate));
  const fixed: { name: string; price: number }[] = [];
  if (p.levelAtBreakout != null) fixed.push({ name: "Mức phá vỡ", price: p.levelAtBreakout });
  if (p.failLevel != null) fixed.push({ name: "Thất bại 50%", price: p.failLevel });
  if (p.targets?.[0] != null) fixed.push({ name: "Mục tiêu 1×", price: p.targets[0] });
  const out: ConfluenceSignal[] = [];
  for (let k = bars.length - 1; k >= start && out.length < max; k--) {
    const b = bars[k];
    const levels = [...fixed, ...(p.lines ?? []).map((ln) => ({ name: ln.name, price: lineAtIdx(ln, bars, k) ?? NaN }))].filter((x) => Number.isFinite(x.price) && x.price > 0);
    const near = levels.find((x) => [c(b), l(b), h(b)].some((px) => Math.abs(px - x.price) / x.price <= tol));
    if (!near) continue;
    const cd = candleAt(bars, k);
    if (!cd) continue;
    out.push({ date: b[0], price: c(b), kind: cd.kind, direction: cd.direction, label: CANDLE_LABEL[cd.kind][cd.direction === "bull" ? 0 : 1], level: near.name, levelPrice: Math.round(near.price * 100) / 100 });
  }
  return out;
}
