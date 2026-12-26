// T-249 — ĐIỂM KÉO của từng hình (hàm thuần): hình chữ nhật và hộp đo có 8 điểm (4 góc, 4 cạnh), kênh song song có 6, vị thế có 4;
// hình khác kéo đúng những điểm đã bấm. Điểm kéo KHÔNG lưu: tính từ điểm đã lưu, nên hình cũ mở ra là có đủ điểm kéo mới.
import type { DomainPoint, DrawnPrimitive, PrimitivePatch } from "../DrawingManager";
import { barPosition, dateAtPosition } from "../chart/futureDates";
import { movePoint, SHAPE_SPEC } from "../drawing/shapes";

export type BarsLike = readonly { date: string }[];
/** `at` = chỗ vẽ điểm kéo; `set` = kéo tới `pt` thì hình đổi thế nào; `cursor` = hình con trỏ khi rê lên. */
export interface Handle { at: DomainPoint; cursor: "move" | "ns-resize" | "ew-resize" | "nwse-resize" | "nesw-resize"; set: (pt: DomainPoint) => PrimitivePatch }

/** Đúng giữa hai mốc (kể cả giữa hai nến), để điểm kéo nằm trên đường xiên. */
const mid = (bars: BarsLike, a: string, b: string): Omit<DomainPoint, "price"> => {
  const m = (Math.max(0, barPosition(bars, a)) + Math.max(0, barPosition(bars, b))) / 2, date = dateAtPosition(bars, Math.floor(m)) ?? b;
  return m % 1 ? { date, f: 0.5 } : { date };
};
const pt = (date: string, price: number): DomainPoint => ({ date, price });

/** Hai điểm bao -> 8 điểm kéo; góc đổi cả hai chiều, cạnh chỉ đổi một chiều. */
function boxHandles(a: DomainPoint, b: DomainPoint, bars: BarsLike, make: (a: DomainPoint, b: DomainPoint) => PrimitivePatch): Handle[] {
  const mt = mid(bars, a.date, b.date), mp = (a.price + b.price) / 2;
  const down = (a.date <= b.date) === (a.price >= b.price); // a ở trên-trái (hoặc dưới-phải): đường chéo a–b chạy xuống
  const main = down ? "nwse-resize" : "nesw-resize", other = down ? "nesw-resize" : "nwse-resize";
  return [
    { at: a, cursor: main, set: (n) => make(n, b) },
    { at: { ...mt, price: a.price }, cursor: "ns-resize", set: (n) => make(pt(a.date, n.price), b) },
    { at: pt(b.date, a.price), cursor: other, set: (n) => make(pt(a.date, n.price), pt(n.date, b.price)) },
    { at: pt(b.date, mp), cursor: "ew-resize", set: (n) => make(a, pt(n.date, b.price)) },
    { at: b, cursor: main, set: (n) => make(a, n) },
    { at: { ...mt, price: b.price }, cursor: "ns-resize", set: (n) => make(a, pt(b.date, n.price)) },
    { at: pt(a.date, b.price), cursor: other, set: (n) => make(pt(n.date, a.price), pt(b.date, n.price)) },
    { at: pt(a.date, mp), cursor: "ew-resize", set: (n) => make(pt(n.date, a.price), b) },
  ];
}

/** Kênh: hai điểm gốc a, b và khoảng lệch giá của đường song song. */
export function channelOffset(points: readonly DomainPoint[], bars: BarsLike): number {
  const [a, b, c] = points;
  if (!a || !b || !c) return 0;
  const i0 = barPosition(bars, a.date), i1 = barPosition(bars, b.date), k = i1 !== i0 ? (b.price - a.price) / (i1 - i0) : 0;
  return c.price - (a.price + k * (barPosition(bars, c.date) - i0));
}
function channelHandles(P: DomainPoint[], bars: BarsLike): Handle[] {
  const [a, b] = P, off = channelOffset(P, bars), mt = mid(bars, a.date, b.date), mp = (a.price + b.price) / 2;
  // Điểm 3 lưu tại ngày của điểm 1: bề rộng kênh = giá lệch, không phụ thuộc độ dốc khi kéo tiếp.
  const make = (p: DomainPoint, q: DomainPoint, o: number): PrimitivePatch => ({ points: [p, q, pt(p.date, p.price + o)] });
  return [
    { at: a, cursor: "move", set: (n) => make(n, b, off) },
    { at: b, cursor: "move", set: (n) => make(a, n, off) },
    { at: pt(a.date, a.price + off), cursor: "move", set: (n) => make(pt(n.date, n.price - off), b, off) },
    { at: pt(b.date, b.price + off), cursor: "move", set: (n) => make(a, pt(n.date, n.price - off), off) },
    // Điểm giữa mỗi đường: đổi bề rộng, đường kia đứng yên.
    { at: { ...mt, price: mp }, cursor: "ns-resize", set: (n) => { const d = n.price - mp; return make(pt(a.date, a.price + d), pt(b.date, b.price + d), off - d); } },
    { at: { ...mt, price: mp + off }, cursor: "ns-resize", set: (n) => make(a, b, n.price - mp) },
  ];
}

export function handlesOf(p: DrawnPrimitive, bars: BarsLike): Handle[] {
  if (p.toolType === "fibTimeZone") return [{ at: p.anchor, cursor: "ew-resize", set: (n) => ({ anchor: n }) }];
  if (p.toolType === "elliott") return p.points.map((q, k) => ({ at: q, cursor: "move", set: (n) => ({ points: p.points.map((x, i) => (i === k ? n : x)) }) }));
  if (p.toolType === "rectangle") return boxHandles(p.p1, p.p2, bars, (p1, p2) => ({ p1, p2 }));
  if (p.toolType !== "shape") return [{ at: p.p1, cursor: "move", set: (n) => ({ p1: n }) }, { at: p.p2, cursor: "move", set: (n) => ({ p2: n }) }];
  const P = p.points, set = (k: number) => (n: DomainPoint): PrimitivePatch => ({ points: movePoint(p.kind, P, k, n) });
  switch (p.kind) {
    case "hline": return [{ at: P[0], cursor: "ns-resize", set: (n) => ({ points: [pt(P[0].date, n.price)] }) }];
    case "vline": return [{ at: P[0], cursor: "ew-resize", set: (n) => ({ points: [pt(n.date, P[0].price)] }) }];
    case "measure": case "priceRange": case "dateRange":
      return P[1] ? boxHandles(P[0], P[1], bars, (a, b) => ({ points: [a, b] })) : [];
    case "channel": return P.length >= 3 ? channelHandles(P, bars) : P.map((q, k) => ({ at: q, cursor: "move", set: set(k) }));
    case "long": case "short": {
      if (P.length < 3) break;
      const [e, t, s] = P;
      return [
        { at: e, cursor: "move", set: (n) => ({ points: movePoint(p.kind, P, 0, n.date < t.date ? n : pt(e.date, n.price)) }) },
        { at: pt(e.date, t.price), cursor: "ns-resize", set: (n) => ({ points: movePoint(p.kind, P, 1, pt(t.date, n.price)) }) },
        { at: pt(e.date, s.price), cursor: "ns-resize", set: (n) => ({ points: movePoint(p.kind, P, 2, pt(s.date, n.price)) }) },
        { at: pt(t.date, e.price), cursor: "ew-resize", set: (n) => (n.date > e.date ? { points: [e, pt(n.date, t.price), pt(n.date, s.price)] } : { points: P }) },
      ];
    }
  }
  return SHAPE_SPEC[p.kind].mode === "drag" ? [] : P.map((q, k) => ({ at: q, cursor: "move", set: set(k) }));
}
