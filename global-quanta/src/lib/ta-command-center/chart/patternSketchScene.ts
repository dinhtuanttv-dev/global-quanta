// SN5-C (16/12/2026): "Vẽ lên chart" của CAN SLIM cũ (dòng chưa có pattern.cup) và Base Breakout từ Smart Note = ĐÚNG các lớp của
// "Mẫu hình mô phỏng" ở Bộ lọc (PatternSketch), dựng từ CÙNG hình học (patternSketchGeometry):
//   CAN SLIM: đường cốc U, tay cầm, dải hợp lưu Fib/Elliott, đếm 0-1-2-3 cạnh phải + A-B tay cầm, ◆ mua sớm, pivot, vùng mua, cắt lỗ, mục tiêu.
//   Base Breakout: hộp nền 10 phiên, pivot, POC / VAH, cắt lỗ, mục tiêu.
// Toạ độ miền, ghim theo nến ngày. Hàm thuần; mô tả.
import type { OhlcvBar } from "../types";
import type { PatternSketchGeometry } from "../patternSketch/patternSketchGeometry";
import { SKETCH_COLORS, sketchCupControls } from "../patternSketch/patternSketchGeometry";
import { sampleCubic } from "../sepa/sepaGeometry";
import { LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

const DASH = (d?: string) => (d ? d.split(" ").map(Number) : undefined);

/** `bars` = đúng chuỗi đã đưa vào patternSketchGeometry (nến đã đóng). */
export function patternSketchSceneItems(g: PatternSketchGeometry, bars: readonly OhlcvBar[]): SceneItem[] {
  const { ACCENT, AMBER, INK } = SKETCH_COLORS;
  const out: SceneItem[] = [];
  const pr = LABEL_PRIORITY.user;
  const d = (i: number) => bars[i].date;
  const start = d(g.from), end = d(g.to);
  // Như bảng: dải hợp lưu (vàng) và đường của nó bắt đầu ở môi phải; mức khác kẻ hết khung mô phỏng.
  const r = g.rIdx != null ? d(g.rIdx) : start;
  for (const l of g.levels) {
    const amber = l.color === AMBER, t1 = amber ? r : start;
    if (l.band) out.push({ kind: "zone", t1, t2: null, top: l.band[1], bottom: l.band[0], fill: rgba(l.color, amber ? 0.22 : 0.1) });
    if (!l.band || amber) out.push({ kind: "hline", t1, t2: null, price: l.price, color: l.color, dash: DASH(l.dash), width: amber ? 1 : 1.5 });
    // Nhãn neo ở nến cuối (bên phải, như bảng) — neo ở nến đầu khung thì nhãn ẩn khi nến đó trôi khỏi khung nhìn.
    out.push({ kind: "text", t: end, price: l.band && !amber ? l.band[1] : l.price, dy: -3,
      label: { text: l.label, color: l.band && !amber ? l.color : INK, priority: amber ? pr - 2 : l.band ? pr - 4 : pr - 1 } });
  }
  if (g.handleBox) out.push({ kind: "zone", t1: d(g.handleBox.a), t2: d(g.handleBox.b), top: g.handleBox.top, bottom: g.handleBox.bottom, fill: "rgba(0,0,0,0)", stroke: ACCENT, dash: [3, 2],
    label: { text: "Tay cầm", color: INK, priority: pr - 6 } });
  if (g.baseBox) out.push({ kind: "zone", t1: d(g.baseBox.a), t2: d(g.baseBox.b), top: g.baseBox.top, bottom: g.baseBox.bottom, fill: rgba(ACCENT, 0.12), stroke: ACCENT,
    label: { text: "Nền giá 10 phiên", color: INK, priority: pr - 5 } });
  if (g.cup) {
    const base = g.cup.L.i;
    for (const c of sketchCupControls(g.cup)) {
      out.push({ kind: "future", from: d(base), points: sampleCubic(c).map((p) => ({ k: p.x - base, price: p.price })), color: ACCENT, width: 2, dash: [6, 4] });
    }
  }
  // đếm sóng cạnh phải (0-1-2-3: nhãn dưới ở sóng chẵn, trên ở sóng lẻ như bảng) + A-B tay cầm
  for (const w of g.wave) {
    out.push({ kind: "ring", t: d(w.i), price: w.price, color: AMBER, r: 4, width: 2 });
    out.push({ kind: "text", t: d(w.i), price: w.price, dy: w.k % 2 === 0 ? 14 : -8, label: { text: String(w.k), color: INK, priority: pr - 1 } });
  }
  for (const q of g.abc) {
    out.push({ kind: "ring", t: d(q.i), price: q.price, color: ACCENT, r: 3.5, width: 2 });
    out.push({ kind: "text", t: d(q.i), price: q.price, dy: q.name === "A" ? 13 : -7, label: { text: q.name, color: INK, priority: pr - 1 } });
  }
  if (g.early) out.push({ kind: "text", t: d(g.early.i), price: g.early.price, dy: 4, label: { text: "◆ mua sớm", color: AMBER, priority: pr } });
  return out;
}
