// SN5-D (16/12/2026): hình học "Mô phỏng mẫu hình Wyckoff" của bảng Hợp lưu (WyckoffSketch) — MỘT hàm cho bảng (SVG) và chart
// (sceneItems): range, vùng hợp lưu, OB / FVG cùng chiều, Creek / ICE, mức giá (cắt lỗ lần mua cuối, mục tiêu), sự kiện, lần mua đã khớp,
// dải Phase A–E. Neo theo NGÀY (mỗi nơi tự đổi ngày -> toạ độ của mình); `from` / `to` = chỉ số trong `bars` (cửa sổ của bảng).
import type { OhlcvBar } from "../types";
import type { WyckoffResult } from "../detectors/wyckoffDetector";
import type { ConvergenceResultV2 } from "../../quant-core/convergence";
import type { FairValueGapZone, OrderBlockZone } from "../../quant-core/zones";

export const WY_COLORS = { UP: "#059669", DOWN: "#e11d48", ACCENT: "#0284c7", AMBER: "#d97706", INK: "#cbd5e1", MUTED: "#94a3b8" } as const;
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");
const LOW_EVENTS = new Set(["PS", "SC", "ST", "Spring", "Test", "LPS", "SOW", "SOW_B", "FAIL"]);

export interface WyLevel { price: number; label: string; color: string; dash?: string; band?: [number, number]; from?: string }
export type WyTranche = NonNullable<WyckoffResult["tranches"]>["tranches"][number];
export interface WyEventGeo { e: WyckoffResult["events"][number]; k: number; low: boolean; name: string; pending: boolean }
export interface WyckoffGeometry {
  from: number; to: number;
  /** Mức trong khung (bảng vẽ) / ngoài khung (bảng chỉ liệt kê "Ngoài khung"). */
  levels: WyLevel[]; hidden: WyLevel[];
  lo: number; hi: number; buy: boolean;
  done: WyTranche[];
  /** Sự kiện từ đầu khung trở đi (k = thứ tự, dùng so le nhãn như bảng). */
  events: WyEventGeo[];
  creek: { date: string; price: number }[]; ice: { date: string; price: number }[];
}

export function wyckoffSketchWindow(bars: OhlcvBar[], w: WyckoffResult): { from: number; to: number } {
  const to = bars.length - 1;
  const start = w.phases?.[0]?.startDate ?? w.rangeStartDate;
  const idx = start ? bars.findIndex((b) => b.date >= start) : -1;
  const from = Math.max(0, Math.min(idx >= 0 ? idx - 15 : to - 120, to - 60), to - 340);
  return { from, to };
}

export function wyckoffGeometry(bars: OhlcvBar[], w: WyckoffResult, conv: ConvergenceResultV2 | null): WyckoffGeometry | null {
  if (bars.length < 30) return null;
  const { ACCENT, AMBER, DOWN, UP } = WY_COLORS;
  const { from, to } = wyckoffSketchWindow(bars, w);
  const view = bars.slice(from, to + 1);
  const buy = conv ? conv.side === "buy" : w.phase === "accumulation" || w.phase === "spring" || w.phase === "test" || w.phase === "markup";
  const levels: WyLevel[] = [];
  if (w.rangeHigh != null) levels.push({ price: w.rangeHigh, label: `Biên trên range ${fmt(w.rangeHigh)}`, color: ACCENT, dash: "5 3" });
  if (w.rangeLow != null) levels.push({ price: w.rangeLow, label: `Biên dưới range ${fmt(w.rangeLow)}`, color: ACCENT, dash: "5 3" });
  if (conv?.zone) levels.push({ price: conv.zone.price, label: `Hợp lưu ${fmt(conv.zone.low)}–${fmt(conv.zone.high)} (${conv.zone.kinds.length} loại)`, color: AMBER, band: [conv.zone.low * 0.997, conv.zone.high * 1.003] });
  const done = (w.tranches?.tranches ?? []).filter((t) => t.status === "done" && t.date);
  const lastDone = done[done.length - 1];
  if (lastDone?.stop != null) levels.push({ price: lastDone.stop, label: `Cắt lỗ lần ${lastDone.n} ${fmt(lastDone.stop)}`, color: DOWN, dash: "2 3", from: lastDone.date! });
  const target = w.tests?.targets?.[0]?.price;
  if (target != null) levels.push({ price: target, label: `Mục tiêu ước lượng 1× ${fmt(target)}`, color: buy ? UP : DOWN, dash: "7 3" });
  // Chỉ vẽ mục tiêu khi không quá xa khung giá (tránh nén biểu đồ).
  const viewHi = Math.max(...view.map((b) => b.high)), viewLo = Math.min(...view.map((b) => b.low));
  const span = viewHi - viewLo;
  const shown = levels.filter((l) => l.price <= viewHi + 0.6 * span && l.price >= viewLo - 0.6 * span);
  const prices = [...view.flatMap((b) => [b.high, b.low]), ...shown.flatMap((l) => (l.band ? l.band : [l.price]))].filter(Number.isFinite);
  let lo = Math.min(...prices), hi = Math.max(...prices);
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const spByIndex = new Map((w.evidence?.springs ?? []).map((s) => [s.index, s.kind]));
  const events = w.events
    .filter((e) => e.date >= view[0].date)
    .map((e, k) => ({ e, k, low: LOW_EVENTS.has(e.event) || (e.event === "AR" && !buy), name: spByIndex.has(e.index) ? `${e.event}#${spByIndex.get(e.index)}` : e.event, pending: e.confirmedIndex == null }));
  return { from, to, levels: shown, hidden: levels.filter((l) => !shown.includes(l)), lo, hi, buy, done, events,
    creek: w.evidence?.creek?.points ?? [], ice: w.evidence?.ice?.points ?? [] };
}
