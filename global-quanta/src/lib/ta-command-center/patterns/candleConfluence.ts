// Smart Note Blueprint v2 — Bước 1: HỘI TỤ NẾN TỰ ĐỘNG (Auto Candlestick Confluence) — CÓ CHỌN LỌC.
// SN1 (05/12/2026): chỉ giữ nến ở VỊ TRÍ QUAN TRỌNG của mô hình — (1) nến phá vỡ ±1, (2) kiểm định lại mức phá vỡ sau phá vỡ,
// (3) điểm đỉnh / đáy của mô hình ±1, (4) chạm mức thất bại 50% / mục tiêu 1× sau phá vỡ. Trước đây quét MỌI nến trong ±1,5% của
// bất kỳ mức nào (kể cả biên nội suy từng nến) → tam giác hẹp ra cả chục nhãn.
// Lọc thêm: nến đúng chiều với mức (tăng ở hỗ trợ / giảm ở kháng cự; phá vỡ cùng chiều mô hình), búa / sao băng cần đợt giảm / tăng
// trước đó, KL ≥ 1,2× TB20 (trừ nến tại đỉnh / đáy), "chạm mức" theo 0,5 × ATR14 (sàn 0,5% giá), cách nhau ≥ 5 nến, tối đa 3 / mô hình.
// Hàm thuần; mô tả, chưa kiểm định thống kê.
import type { CompactBar, PatternFull } from "../../../hooks/usePatterns";
import { barIdx } from "./developingFit";

export type CandleKind = "engulfing" | "hammer" | "shootingStar" | "marubozu" | "morningStar" | "eveningStar";
export interface ConfluenceSignal {
  date: string; price: number; kind: CandleKind; direction: "bull" | "bear"; label: string;
  /** T-148: đỉnh / đáy râu nến (đặt vòng + nhãn ra ngoài thân nến). Tuỳ chọn — nguồn cũ không có vẫn vẽ như trước. */
  high?: number; low?: number;
  /** Mức của mô hình mà nến chạm (tên + giá). */
  level: string; levelPrice: number;
  /** Vị trí quan trọng: phá vỡ / kiểm định lại / đỉnh-đáy mô hình / mức thất bại / mục tiêu. */
  where: ConfluenceWhere;
}
export type ConfluenceWhere = "breakout" | "retest" | "pivot" | "fail" | "target";
export const CANDLE_LABEL: Record<CandleKind, [bull: string, bear: string]> = {
  engulfing: ["Nhấn chìm tăng", "Nhấn chìm giảm"], hammer: ["Búa / Pinbar tăng", "Người treo cổ"], shootingStar: ["Búa ngược", "Sao băng / Pinbar giảm"],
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

/** ATR 14 đơn giản (trung bình TR) tại nến k. */
function atrAt(bars: readonly B[], k: number, n = 14): number {
  let s = 0, m = 0;
  for (let j = Math.max(1, k - n + 1); j <= k; j++) { const pc = c(bars[j - 1]); s += Math.max(h(bars[j]) - l(bars[j]), Math.abs(h(bars[j]) - pc), Math.abs(l(bars[j]) - pc)); m++; }
  return m ? s / m : range(bars[k]);
}
const volAvg = (bars: readonly B[], k: number, n = 20) => { const w = bars.slice(Math.max(0, k - n), k); return w.length ? w.reduce((a, x) => a + v(x), 0) / w.length : 0; };
/** Búa cần đợt giảm trước đó, sao băng cần đợt tăng (đóng cửa nến trước thấp / cao hơn 3 nến trước nữa). */
function contextOk(bars: readonly B[], k: number, kind: CandleKind): boolean {
  if (kind !== "hammer" && kind !== "shootingStar") return true;
  const a = bars[k - 4], b = bars[k - 1];
  if (!a || !b) return false;
  return kind === "hammer" ? c(b) < c(a) : c(b) > c(a);
}

interface Spot { k: number; where: ConfluenceWhere; name: string; price: number; dir: "bull" | "bear" | "auto"; needVol: boolean; rank: number }
const RANK: Record<ConfluenceWhere, number> = { breakout: 0, retest: 1, pivot: 2, fail: 3, target: 3 };

/** Nến hội tụ tại các vị trí quan trọng của mô hình (xem đầu tệp); mới nhất trước, tối đa `max`, cách nhau ≥ `gap` nến. */
export function candleConfluence(p: PatternFull, bars: readonly B[], { max = 3, gap = 5, volMin = 1.2 } = {}): ConfluenceSignal[] {
  if (bars.length < 3) return [];
  const last = bars.length - 1, start = Math.max(2, barIdx(bars, p.startDate));
  const spots: Spot[] = [];
  const bo = p.breakout ? barIdx(bars, p.breakout.date) : -1;
  const boLevel = p.levelAtBreakout ?? p.breakout?.price ?? null;
  // (1) nến phá vỡ ±1 — cùng chiều mô hình.
  if (bo >= 0 && boLevel != null) for (let k = bo - 1; k <= bo + 1; k++) spots.push({ k, where: "breakout", name: "Phá vỡ", price: boLevel, dir: p.dir, needVol: true, rank: RANK.breakout });
  // (2) kiểm định lại mức phá vỡ sau phá vỡ — nến chạm mức, chiều tự xác định theo phía của giá.
  if (bo >= 0 && boLevel != null) for (let k = bo + 2; k <= last; k++) spots.push({ k, where: "retest", name: "Kiểm định lại", price: boLevel, dir: "auto", needVol: true, rank: RANK.retest });
  // (3) điểm đỉnh / đáy của mô hình ±1 — đáy: nến tăng, đỉnh: nến giảm (theo vị trí điểm so với giá nến).
  for (const pt of p.points ?? []) {
    const i = barIdx(bars, pt.date);
    if (i < 0 || bars[i][0] !== pt.date) continue;
    const low = Math.abs(l(bars[i]) - pt.price) <= Math.abs(h(bars[i]) - pt.price);
    for (let k = i - 1; k <= i + 1; k++) spots.push({ k, where: "pivot", name: pt.name, price: pt.price, dir: low ? "bull" : "bear", needVol: false, rank: RANK.pivot });
  }
  // (4) chạm mức thất bại 50% / mục tiêu 1× — chỉ sau phá vỡ.
  if (bo >= 0) for (let k = bo + 2; k <= last; k++) {
    if (p.failLevel != null) spots.push({ k, where: "fail", name: "Thất bại 50%", price: p.failLevel, dir: "auto", needVol: true, rank: RANK.fail });
    if (p.targets?.[0] != null) spots.push({ k, where: "target", name: "Mục tiêu 1×", price: p.targets[0], dir: "auto", needVol: true, rank: RANK.target });
  }
  const cands: (ConfluenceSignal & { k: number; rank: number })[] = [];
  const seen = new Set<number>();
  for (const s of spots.sort((a, b) => a.rank - b.rank || b.k - a.k)) {
    const k = s.k;
    if (k < start || k > last || seen.has(k) || !(s.price > 0)) continue;
    const b = bars[k], tol = Math.max(0.5 * atrAt(bars, k), 0.005 * s.price);
    if (![c(b), l(b), h(b)].some((px) => Math.abs(px - s.price) <= tol) && s.where !== "breakout") continue;
    const cd = candleAt(bars, k);
    if (!cd || !contextOk(bars, k, cd.kind)) continue;
    const want = s.dir === "auto" ? (c(b) >= s.price ? "bull" : "bear") : s.dir;
    if (cd.direction !== want) continue;
    if (s.needVol) { const avg = volAvg(bars, k); if (!(avg > 0 && v(b) >= volMin * avg)) continue; }
    seen.add(k);
    cands.push({ k, rank: s.rank, date: b[0], price: c(b), high: h(b), low: l(b), kind: cd.kind, direction: cd.direction, label: CANDLE_LABEL[cd.kind][cd.direction === "bull" ? 0 : 1],
      level: s.name, levelPrice: Math.round(s.price * 100) / 100, where: s.where });
  }
  // Ưu tiên vị trí (phá vỡ > kiểm định lại > đỉnh/đáy > thất bại/mục tiêu), rồi mới nhất; giữ khoảng cách ≥ gap nến.
  const picked: typeof cands = [];
  for (const x of cands.sort((a, b) => a.rank - b.rank || b.k - a.k)) {
    if (picked.length >= max) break;
    if (picked.some((y) => Math.abs(y.k - x.k) < gap)) continue;
    picked.push(x);
  }
  return picked.sort((a, b) => b.k - a.k).map(({ k: _k, rank: _r, ...rest }) => rest);
}
