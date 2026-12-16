// SN5-D (16/12/2026): "Vẽ lên chart" của Hợp lưu v2 (Wyckoff) từ Smart Note = ĐÚNG các lớp của "Mô phỏng mẫu hình Wyckoff" ở bảng phụ
// Hợp lưu (WyckoffSketch), dựng từ CÙNG mô hình (convergenceModel) + CÙNG hình học (wyckoffGeometry):
// range, vùng hợp lưu (±0,3%), OB / FVG cùng chiều còn hiệu lực, Creek / ICE, sự kiện (◌? = chờ xác nhận), lần mua đã khớp L1–L3,
// cắt lỗ lần mua cuối, mục tiêu ước lượng, dải Phase A–E (pha hiện tại viền cam). Toạ độ miền, ghim theo nến ngày. Hàm thuần; mô tả.
import type { OhlcvBar } from "../types";
import type { WyckoffGeometry } from "../convergence/wyckoffGeometry";
import { WY_COLORS } from "../convergence/wyckoffGeometry";
import type { ConvergenceModel } from "../convergence/convergenceModel";
import { LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const DASH = (d?: string) => (d ? d.split(" ").map(Number) : undefined);

/** `m.window` = đúng chuỗi đã đưa vào wyckoffGeometry. */
export function wyckoffConvergenceSceneItems(g: WyckoffGeometry, m: ConvergenceModel): SceneItem[] {
  const { UP, DOWN, ACCENT, AMBER, INK } = WY_COLORS;
  const bars: readonly OhlcvBar[] = m.window, w = m.w;
  const out: SceneItem[] = [];
  const pr = LABEL_PRIORITY.user;
  const start = bars[g.from].date, end = bars[g.to].date;
  const side = g.buy ? UP : DOWN;
  // Như bảng: khung bắt đầu trước cửa sổ thì kẹp vào nến đầu cửa sổ.
  const clip = (d: string | null | undefined) => (!d ? null : d < start ? start : d);
  const r0 = clip(w.rangeStartDate);
  // dải Phase A–E (dải dọc toàn chiều cao, nhạt; pha hiện tại viền cam)
  for (const p of w.phases ?? []) {
    const a = clip(p.startDate);
    if (!a) continue;
    out.push({ kind: "band", t1: a, t2: p.endDate ?? end, fill: rgba(ACCENT, p.current ? 0.09 : 0.035), ...(p.current ? { stroke: rgba(AMBER, 0.7) } : {}),
      label: { text: `Phase ${p.phase}${p.current ? " · hiện tại" : ""}`, color: INK, priority: pr - 6 } });
  }
  // range Wyckoff
  if (r0 && w.rangeHigh != null && w.rangeLow != null) out.push({ kind: "zone", t1: r0, t2: w.rangeEndDate ?? end, top: w.rangeHigh, bottom: w.rangeLow,
    fill: rgba(ACCENT, 0.07), stroke: rgba(ACCENT, 0.6), dash: [4, 3] });
  // vùng hợp lưu (dải vàng từ đầu range) + mức giá; nhãn neo nến cuối (bên phải, như cột nhãn của bảng)
  for (const l of g.levels) {
    if (l.band) out.push({ kind: "zone", t1: r0 ?? start, t2: null, top: l.band[1], bottom: l.band[0], fill: rgba(AMBER, 0.22) });
    else out.push({ kind: "hline", t1: l.from ?? start, t2: null, price: l.price, color: l.color, dash: DASH(l.dash), width: 1.3 });
    out.push({ kind: "text", t: end, price: l.band ? l.band[1] : l.price, dy: -3, label: { text: l.label, color: l.band ? AMBER : INK, priority: l.band ? pr - 2 : pr - 1 } });
  }
  // OB / FVG cùng chiều còn hiệu lực (kéo tới nến cuối)
  for (const z of m.obs) out.push({ kind: "zone", t1: clip(z.date) ?? start, t2: end, top: z.top, bottom: z.bottom, fill: rgba(side, 0.12), stroke: rgba(side, 0.5) });
  for (const f of m.fvgs) out.push({ kind: "zone", t1: clip(f.endDate) ?? start, t2: end, top: f.top, bottom: f.bottom, fill: "rgba(0,0,0,0)", stroke: rgba(side, 0.7), dash: [2, 2] });
  // Creek / ICE
  if (g.creek.length >= 2) out.push({ kind: "poly", points: g.creek.map((p) => ({ t: p.date, price: p.price })), color: UP, width: 1.5, dash: [6, 3] });
  if (g.ice.length >= 2) out.push({ kind: "poly", points: g.ice.map((p) => ({ t: p.date, price: p.price })), color: DOWN, width: 1.5, dash: [6, 3] });
  // sự kiện (nhãn so le như bảng: dưới với sự kiện đáy, trên với sự kiện đỉnh)
  for (const v of g.events) {
    out.push({ kind: "ring", t: v.e.date, price: v.e.price, color: v.low ? UP : DOWN, r: 3.5, width: 1.8, ...(v.pending ? { dashed: true } : {}) });
    out.push({ kind: "text", t: v.e.date, price: v.e.price, dy: v.low ? 13 + (v.k % 2) * 9 : -7 - (v.k % 2) * 9, label: { text: `${v.name}${v.pending ? "?" : ""}`, color: INK, priority: pr - 1 } });
  }
  // lần mua đã khớp
  for (const t of g.done) if (t.date && t.price != null) out.push({ kind: "text", t: t.date, price: t.price, dy: 4, label: { text: `◆ L${t.n}`, color: AMBER, priority: pr } });
  return out;
}
