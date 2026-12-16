// SN5-C (16/12/2026): hình học "Mẫu hình mô phỏng" của Bộ lọc (PatternSketch) — CAN SLIM cũ (dòng chưa có pattern.cup) + Base Breakout.
// MỘT hàm cho cả bảng bộ lọc (SVG) lẫn chart (sceneItems) -> hai nơi vẽ cùng một hình. Chỉ số = chỉ số toàn cục trong `bars`.
import type { OhlcvBar } from "../types";
import type { TechnicalFilterResult, TechnicalFilterStrategy } from "../../../hooks/useTechnicalFilter";
import type { Cubic } from "../sepa/sepaGeometry";

export const SKETCH_COLORS = { UP: "#059669", DOWN: "#e11d48", ACCENT: "#0284c7", AMBER: "#d97706", INK: "#cbd5e1", MUTED: "#94a3b8" } as const;
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

export interface SketchLevel { price: number; label: string; color: string; dash?: string; band?: [number, number] }
export interface SketchPoint { i: number; price: number }
export interface PatternSketchGeometry {
  from: number; to: number;
  /** Mức giá theo đúng thứ tự bảng: pivot, cắt lỗ, mục tiêu, vùng mua (CAN SLIM), hợp lưu (dải vàng), POC / VAH (Base). */
  levels: SketchLevel[];
  lo: number; hi: number;
  /** Ba điểm neo đường cốc U (môi trái → đáy → môi phải); null nếu thiếu điểm trong khung. */
  cup: { L: SketchPoint; B: SketchPoint; R: SketchPoint } | null;
  /** Chỉ số môi phải (neo dải hợp lưu + tay cầm). */
  rIdx: number | null;
  handleBox: { a: number; b: number; top: number; bottom: number } | null;
  baseBox: { a: number; b: number; top: number; bottom: number } | null;
  /** Đếm 0-1-2-3 cạnh phải (k = số sóng); điểm ngoài khung bị bỏ nhưng giữ k. */
  wave: (SketchPoint & { k: number })[];
  abc: (SketchPoint & { name: "A" | "B" })[];
  /** ◆ mua sớm trong tay cầm — đặt ở nến cuối như bảng. */
  early: SketchPoint | null;
}

export function sketchWindow(bars: OhlcvBar[], result: TechnicalFilterResult): { from: number; to: number } {
  const start = result.pattern?.leftLipDate ?? result.base?.fromDate ?? null;
  const idx = start ? bars.findIndex((b) => b.date >= start) : -1;
  const to = bars.length - 1;
  const from = Math.max(0, Math.min(idx >= 0 ? idx - 15 : to - 90, to - 40), to - 340);
  return { from, to };
}

export function patternSketchGeometry(bars: OhlcvBar[], result: TechnicalFilterResult, strategy: TechnicalFilterStrategy): PatternSketchGeometry | null {
  if (bars.length < 30) return null;
  const { AMBER, ACCENT, INK, DOWN, UP } = SKETCH_COLORS;
  const { from, to } = sketchWindow(bars, result);
  const view = bars.slice(from, to + 1);
  const p = result.pattern, h = result.handle, plan = result.plan ?? result.metrics.plan;
  const levels: SketchLevel[] = [];
  const pivot = result.metrics.pivot ?? result.metrics.basePivot;
  if (pivot) levels.push({ price: pivot, label: `Pivot ${fmt(pivot)}`, color: INK, dash: "5 3" });
  if (plan?.stop) levels.push({ price: plan.stop, label: `Cắt lỗ ${fmt(plan.stop)}`, color: DOWN, dash: "2 3" });
  if (plan?.target) levels.push({ price: plan.target, label: `Mục tiêu ${fmt(plan.target)}`, color: UP, dash: "7 3" });
  if (strategy === "camslim" && pivot) {
    const top = result.plan?.buyZoneTop ?? pivot * 1.05;
    levels.push({ price: top, label: "Vùng mua (pivot → +5%)", color: UP, band: [pivot, top] });
  }
  if (h?.best) levels.push({ price: h.best.price, label: `Hợp lưu ${fmt(h.best.low)}–${fmt(h.best.high)}`, color: AMBER, band: [h.best.low, h.best.high] });
  if (strategy === "base-breakout" && result.metrics.vp) {
    levels.push({ price: result.metrics.vp.poc, label: `POC ${fmt(result.metrics.vp.poc)}`, color: ACCENT, dash: "1 3" });
    levels.push({ price: result.metrics.vp.vah, label: `VAH ${fmt(result.metrics.vp.vah)}`, color: ACCENT, dash: "1 3" });
  }
  const prices = [...view.flatMap((b) => [b.high, b.low]), ...levels.flatMap((l) => (l.band ? l.band : [l.price]))].filter(Number.isFinite);
  let lo = Math.min(...prices), hi = Math.max(...prices);
  const padP = (hi - lo) * 0.06; lo -= padP; hi += padP;

  // Như xOfDate của bảng: nến đầu tiên trong khung có ngày ≥ d.
  const idxOf = (d: string | null | undefined): number | null => {
    if (!d) return null;
    const i = view.findIndex((b) => b.date >= d);
    return i >= 0 ? from + i : null;
  };
  let cup: PatternSketchGeometry["cup"] = null;
  if (p) {
    const iL = idxOf(p.leftLipDate), iB = idxOf(p.cupLowDate), iR = idxOf(p.rightLipDate);
    if (iL != null && iB != null && iR != null) cup = { L: { i: iL, price: p.leftLip }, B: { i: iB, price: p.cupLow }, R: { i: iR, price: p.rightLip } };
  }
  const rIdx = p ? idxOf(p.rightLipDate) : null;
  const handleBox = p && rIdx != null && p.handleLow != null ? { a: rIdx, b: to, top: p.rightLip, bottom: p.handleLow } : null;
  const b0 = result.base ? idxOf(result.base.fromDate) : null, b1 = result.base ? idxOf(result.base.toDate) : null;
  const baseBox = result.base && b0 != null && b1 != null ? { a: b0, b: b1, top: result.base.high, bottom: result.base.low } : null;
  const wave = (h?.wave?.points ?? []).map((pt, k) => ({ i: idxOf(pt.date), price: pt.price, k })).filter((w): w is SketchPoint & { k: number } => w.i != null);
  const abc = h?.abc ? ([["A", h.abc.A], ["B", h.abc.B]] as const).map(([name, q]) => ({ name, i: idxOf(q.date), price: q.price }))
    .filter((w): w is SketchPoint & { name: "A" | "B" } => w.i != null) : [];
  const early = h?.earlyEntry ? { i: to, price: h.earlyEntry.price } : null;
  return { from, to, levels, lo, hi, cup, rIdx, handleBox, baseBox, wave, abc, early };
}

/** Hai nửa đường cốc U — CÙNG điểm điều khiển với PatternSketch (trục x của SVG là phép affine của chỉ số nên đường trùng nhau). */
export function sketchCupControls(c: NonNullable<PatternSketchGeometry["cup"]>): [Cubic, Cubic] {
  const { L, B, R } = c;
  return [
    [L.i, L.price, L.i + (B.i - L.i) * 0.18, B.price, B.i - (B.i - L.i) * 0.4, B.price, B.i, B.price],
    [B.i, B.price, B.i + (R.i - B.i) * 0.4, B.price, R.i - (R.i - B.i) * 0.18, B.price, R.i, R.price],
  ];
}
