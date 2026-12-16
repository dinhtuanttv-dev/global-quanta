// SN5-B (16/12/2026): "Vẽ lên chart" của mô hình SEPA từ Smart Note = ĐÚNG các lớp của mô phỏng ở Bộ lọc (SepaSketch), dựng từ
// CÙNG hình học (sepaGeometry): vùng mua, pivot, dừng lỗ, 2R; VCP (các nhịp T1…Tn); cốc–tay cầm (Bézier + hộp tay cầm);
// 3-C / Low cheat (vùng tạm ngưng); nền phẳng / cờ cao / nền đầu tiên (hộp nền); MA50/150/200; ▲ phá vỡ; phiên KL cạn kiệt.
// Toạ độ miền, ghim theo nến ngày. Hàm thuần; mô tả, giữ nhãn kiểm định của SEPA.
import type { OhlcvBar } from "../types";
import type { SepaGeometry } from "../sepa/sepaGeometry";
import { SEPA_COLORS, sampleCubic, sepaCupControls } from "../sepa/sepaGeometry";
import { LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const DASH = (d?: string) => (d ? d.split(" ").map(Number) : undefined);

/** `bars` = đúng chuỗi đã đưa vào sepaGeometry (nến đã đóng). */
export function sepaSceneItems(g: SepaGeometry, bars: readonly OhlcvBar[]): SceneItem[] {
  const { UP, ACCENT, AMBER, INK, MUTED } = SEPA_COLORS;
  const out: SceneItem[] = [];
  const pr = LABEL_PRIORITY.user;
  const d = (i: number) => bars[i].date;
  const start = d(g.from), lastI = g.to;
  // vùng mua + mức (như bảng: kẻ hết khung mô phỏng, nhãn bên phải)
  // Nhãn neo ở nến cuối (bên phải, như bảng) — neo ở nến đầu khung thì nhãn ẩn khi nến đó trôi khỏi khung nhìn.
  const end = d(lastI);
  for (const l of g.levels) {
    if (l.band) out.push({ kind: "zone", t1: start, t2: null, top: l.band[1], bottom: l.band[0], fill: rgba(l.color, 0.1) });
    else out.push({ kind: "hline", t1: start, t2: null, price: l.price, color: l.color, dash: DASH(l.dash), width: 1.4 });
    out.push({ kind: "text", t: end, price: l.band ? l.band[1] : l.price, dy: -3, label: { text: l.label, color: l.band ? l.color : INK, priority: l.band ? pr - 4 : pr - 1 } });
  }
  // hình riêng của mô hình
  const sh = g.shape;
  if (sh?.kind === "cup") {
    for (const c of sepaCupControls(sh)) {
      const pts = sampleCubic(c).map((p) => ({ k: p.x - sh.base, price: p.price }));
      out.push({ kind: "future", from: d(sh.base), points: pts, color: ACCENT, width: 2, dash: [6, 4] });
    }
    if (sh.handle) out.push({ kind: "zone", t1: d(sh.rim), t2: d(lastI), top: sh.handle.top, bottom: sh.handle.bottom, fill: "rgba(0,0,0,0)", stroke: ACCENT, dash: [3, 2],
      label: { text: "Tay cầm", color: INK, priority: pr - 6 } });
  } else if (sh?.kind === "cheat") {
    if (Number.isFinite(sh.top) && Number.isFinite(sh.bottom)) out.push({ kind: "zone", t1: d(sh.start), t2: d(lastI), top: sh.top, bottom: sh.bottom, fill: rgba(AMBER, 0.18), stroke: AMBER });
    out.push({ kind: "text", t: d(sh.start), price: Number.isFinite(sh.top) ? sh.top : bars[sh.start].high, dy: -6, label: { text: sh.label, color: INK, priority: pr - 2 } });
  } else if (sh?.kind === "box") {
    out.push({ kind: "zone", t1: d(sh.start), t2: d(lastI), top: sh.top, bottom: sh.bottom, fill: rgba(ACCENT, 0.12), stroke: ACCENT });
  }
  // MA của Trend Template (trong khung mô phỏng)
  for (const [n, dash, w] of [[50, undefined, 1], [150, [4, 2], 1], [200, [1, 2], 1.2]] as const) {
    const pts = [];
    for (let i = g.from; i <= g.to; i++) { const v = g.ma[n][i]; if (v != null) pts.push({ t: d(i), price: v }); }
    if (pts.length >= 2) out.push({ kind: "poly", points: pts, color: rgba(MUTED, 0.85), width: w, ...(dash ? { dash: [...dash] } : {}) });
  }
  // các nhịp thu hẹp VCP
  for (const c of g.contractions) {
    out.push({ kind: "segment", a: { t: d(c.a), price: c.top }, b: { t: d(Math.max(c.b, c.a)), price: c.bottom }, color: AMBER, width: c.last ? 2.2 : 1.6, ...(c.last ? {} : { dash: [5, 3] }) });
    out.push({ kind: "ring", t: d(c.a), price: c.top, color: AMBER, r: 2.5 });
    out.push({ kind: "ring", t: d(c.b), price: c.bottom, color: AMBER, r: 2.5 });
    out.push({ kind: "text", t: d(c.b), price: c.bottom, dy: 14, label: { text: c.label, color: INK, priority: pr - 2 } });
  }
  // ▲ phá vỡ
  if (g.breakout >= 0) {
    const b = bars[g.breakout];
    out.push({ kind: "text", t: b.date, price: b.low, dy: 14, label: { text: "▲", color: UP, priority: pr } });
    out.push({ kind: "text", t: b.date, price: b.high, dy: -6, label: { text: "phá vỡ", color: INK, priority: pr - 1 } });
  }
  // phiên KL cạn kiệt (< 50% TB50) — bảng khoanh ở khung KL; chart khoanh dưới nến
  g.dry.forEach((i, k) => out.push({ kind: "ring", t: d(i), price: bars[i].low, color: AMBER, r: 3, width: 1.4,
    ...(k === g.dry.length - 1 ? { label: { text: "KL cạn kiệt < 50% TB50", color: AMBER, priority: pr - 5 } } : {}) }));
  return out;
}
