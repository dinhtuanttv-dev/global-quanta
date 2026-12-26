// T-250 — BÚT NẮN NÉT (hàm thuần): nét vẽ tay -> hình chuẩn. Thẳng nằm ngang -> đường ngang; dựng đứng -> đường dọc; xiên -> đường xu hướng;
// vòng kín -> hình chữ nhật; gãy khúc -> đường nối các đỉnh / đáy. Đầu mút bám giá cao / thấp gần nhất. Không nhận ra -> null (giữ nét tay).
import type { DomainPoint } from "../DrawingManager";
import { distToSegment } from "../chart/drawingHit";
import type { Mapper, Px, SnapBar } from "./snap";

export interface SmartShape { kind: "hline" | "vline" | "trendline" | "rectangle" | "path"; points: DomainPoint[] }
export const SMART_NAME: Record<SmartShape["kind"], string> = { hline: "đường ngang", vline: "đường dọc", trendline: "đường xu hướng", rectangle: "hình chữ nhật", path: "đường gấp khúc" };
const len = (a: Px, b: Px) => Math.hypot(b.x - a.x, b.y - a.y);

/** Rút gọn nét (Ramer–Douglas–Peucker): bỏ điểm lệch dưới `eps` px. */
export function simplify(P: readonly Px[], eps: number): number[] {
  const keep = new Set([0, P.length - 1]), todo: [number, number][] = [[0, P.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    let m = eps, k = -1;
    for (let i = a + 1; i < b; i++) { const d = distToSegment(P[i], P[a], P[b]); if (d > m) { m = d; k = i; } }
    if (k > 0) { keep.add(k); todo.push([a, k], [k, b]); }
  }
  return [...keep].filter((i) => i >= 0 && i < P.length).sort((a, b) => a - b);
}

function indexOfDate(bars: readonly SnapBar[], date: string): number {
  let lo = 0, hi = bars.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].date === date) return m; if (bars[m].date < date) lo = m + 1; else hi = m - 1; }
  return -1;
}
/** Đỉnh cao nhất hoặc đáy thấp nhất trong ±3 nến quanh `at` (cái nào gần hơn, dưới 30px); không có -> chính chỗ đó. */
function swing(m: Mapper, bars: readonly SnapBar[], at: Px): DomainPoint | null {
  const raw = m.toDomain(at.x, at.y), i = raw ? indexOfDate(bars, raw.date) : -1;
  if (!raw || i < 0) return raw;
  const near = bars.slice(Math.max(0, i - 3), i + 4), hi = near.reduce((x, y) => (y.high > x.high ? y : x)), lo = near.reduce((x, y) => (y.low < x.low ? y : x));
  let best: DomainPoint = raw, d = 30;
  for (const p of [{ date: hi.date, price: hi.high }, { date: lo.date, price: lo.low }]) { const q = m.toPx(p); if (q && len(q, at) < d) { d = len(q, at); best = p; } }
  return best;
}

export function straighten(P: readonly Px[], m: Mapper, bars: readonly SnapBar[]): SmartShape | null {
  if (P.length < 2) return null;
  const a = P[0], b = P[P.length - 1], xs = P.map((p) => p.x), ys = P.map((p) => p.y);
  let L = 0;
  for (let i = 1; i < P.length; i++) L += len(P[i - 1], P[i]);
  if (L < 30) return null;
  const chord = len(a, b), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), diag = Math.hypot(x1 - x0, y1 - y0);
  const bend = Math.max(...P.map((p) => distToSegment(p, a, b)));
  if (chord > L * 0.85 && bend < Math.min(16, Math.max(8, chord * 0.08))) { // cong quá 16px thì người vẽ muốn đường cong / gãy, không phải đường thẳng
    const slope = Math.abs(Math.atan2(b.y - a.y, b.x - a.x)) * 180 / Math.PI, tilt = Math.min(slope, 180 - slope);
    if (tilt < 4) {
      // Đường ngang: bám giá cao / thấp gần nhất nằm trong đoạn vừa kẻ.
      const y = (a.y + b.y) / 2, from = m.toDomain(x0, y), to = m.toDomain(x1, y), raw = m.toDomain((a.x + b.x) / 2, y);
      if (!from || !to || !raw) return null;
      let best: DomainPoint = raw, d = 14;
      for (const bar of bars) if (bar.date >= from.date && bar.date <= to.date) for (const price of [bar.high, bar.low]) { const q = m.toPx({ date: bar.date, price }); if (q && Math.abs(q.y - y) < d) { d = Math.abs(q.y - y); best = { date: bar.date, price }; } }
      return { kind: "hline", points: [best] };
    }
    if (tilt > 86) { const p = m.toDomain((a.x + b.x) / 2, a.y); return p ? { kind: "vline", points: [p] } : null; }
    const [l, r] = a.x <= b.x ? [a, b] : [b, a], up = Math.sign(l.y - r.y);
    let p = swing(m, bars, l), q = swing(m, bars, r);
    // Bám đỉnh / đáy mà đổi chiều dốc (đang lên thành xuống) thì giữ hai đầu đúng chỗ tay kẻ.
    const P0 = p && m.toPx(p), Q0 = q && m.toPx(q);
    if (P0 && Q0 && Math.sign(P0.y - Q0.y) !== up) { p = m.toDomain(l.x, l.y); q = m.toDomain(r.x, r.y); }
    return p && q && p.date !== q.date ? { kind: "trendline", points: [p, q] } : null;
  }
  // Vòng kín: phải thật sự bao một vùng (nét gạch tới lui khép về chỗ cũ không phải hộp).
  const area = Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
  if (chord < diag * 0.35 && L > diag * 1.7 && area > (x1 - x0) * (y1 - y0) * 0.4) {
    const p = m.toDomain(x0, y0), q = m.toDomain(x1, y1);
    return p && q && p.date !== q.date ? { kind: "rectangle", points: [p, q] } : null;
  }
  const nodes = simplify(P, Math.max(9, diag * 0.07));
  if (nodes.length < 3 || nodes.length > 12) return null;
  const pts = nodes.map((i) => swing(m, bars, P[i])).filter((p): p is DomainPoint => !!p).filter((p, i, all) => i === 0 || p.date !== all[i - 1].date || p.price !== all[i - 1].price); // góc dựng đứng vẫn giữ
  return pts.length >= 3 ? { kind: "path", points: pts } : null;
}
