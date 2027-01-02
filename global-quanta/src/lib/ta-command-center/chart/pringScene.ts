// Lớp "Mô hình giá (Pring)" (P5): mô hình của Pattern Scanner v2 (Gateway, pring/P4) vẽ lên biểu đồ TA — hàm thuần, toạ độ miền.
//   - Chỉ mô hình còn "tươi" của khung đang xem (D: khung ngày, W: khung tuần) — Gateway đã lọc mô hình cũ.
//   - Ghim chặt vào nến: mọi điểm / đầu mút phải trùng một nến của khung đang xem, không khớp thì bỏ phần đó (không trôi).
//   - Vẽ: biên / viền cổ / cột cờ, các điểm mô hình (nhãn), phá vỡ, mục tiêu 1× và mức thất bại 50% (kéo tới mép phải).
//   - EXPERIMENTAL (kiểm định P3 chưa đạt) — nhãn ghi rõ.
import type { OhlcvBar } from "../types";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";
import { patternWaves, type PatternWaves } from "../patternWaves";
import { boundaryParts, touchLabels } from "../patterns/boundaryTouch";

export interface PringScenePattern {
  type: string; label: string; dir: "bull" | "bear"; stateLabel: string; startDate: string; endDate: string;
  points: { name: string; date: string; price: number; i?: number; /** T-333: chạm biên (Gateway FEATURE_PATTERN_TOUCH). */ touch?: boolean }[];
  lines: { name: string; p0: number; p1: number; d0: string; d1: string }[];
  breakout: { date: string; price: number } | null; failLevel: number | null; targets: number[];
  /** Có trong dữ liệu Gateway (Pattern Scanner v2 / Pring Insight) — dùng cho đếm sóng Elliott (T-231). */
  family?: string; role?: string | null; timeframe?: "D" | "W";
}

const fmt = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("vi-VN") : v.toLocaleString("vi-VN", { maximumFractionDigits: 2 }));

// ───────────── T-231 (FEATURE_PSV2_EW): nhãn sóng Elliott cho lớp Pring trên chart ─────────────
/** Tuỳ chọn chung của lớp Pring: `waves` = thay Đỉnh/Đáy bằng đếm sóng khi mẫu khớp luật (tắt / không khớp: y như main). */
export interface PringWaveOpts { waves?: boolean; timeframe?: "D" | "W" }
export interface PringShapeWaves { waves: PatternWaves; byDate: Map<string, string> }

const DAY = 86_400_000;
/**
 * Đếm sóng của một mô hình lớp Pring. Điểm thiếu chỉ số nến `i` (Pring Insight) -> dùng số ngày, như Smart Note (noteWaves).
 * `byDate`: ngày điểm (đã đổi sang ngày nến của chart nếu có) -> nhãn sóng; điểm ngoài cách đếm -> "".
 */
export function pringShapeWaves(p: PringScenePattern, tf: "D" | "W"): PringShapeWaves | null {
  const sorted = [...p.points].sort((a, b) => a.date.localeCompare(b.date));
  const points = sorted.map((x) => ({ name: x.name, i: x.i ?? Math.round(Date.parse(`${x.date.slice(0, 10)}T00:00:00Z`) / DAY), date: x.date, price: x.price }));
  const waves = patternWaves({ type: p.type, family: p.family ?? "", dir: p.dir, role: p.role ?? "", timeframe: p.timeframe ?? tf, points });
  if (!waves) return null;
  const byDate = new Map<string, string>();
  sorted.forEach((x, k) => byDate.set(x.date, waves.labels[k] ?? ""));
  return { waves, byDate };
}

/** Đuôi tiêu đề mô hình khi có đếm sóng (cùng chữ với patternFullScene). */
export const wavesTitleTag = (w: PatternWaves) => ` · Elliott: ${w.name}${w.pending ? " (chờ E)" : ""}${w.conflict ? " ⚠" : ""}`;
export const WAVE_VIOLET = "#a78bfa";

export function pringSceneItems(bars: OhlcvBar[], patterns: PringScenePattern[], { max = 2, waves = false, timeframe = "D" }: { max?: number } & PringWaveOpts = {}): SceneItem[] {
  const items: SceneItem[] = [];
  if (!bars.length) return items;
  const dates = new Set(bars.map((b) => b.date));
  for (const p of patterns.slice(0, max)) {
    if (!dates.has(p.startDate) || !dates.has(p.endDate)) continue;
    const c = p.dir === "bull" ? GQ_COLORS.bull : GQ_COLORS.bear;
    for (const l of p.lines) {
      if (!dates.has(l.d0) || !dates.has(l.d1)) continue;
      for (const s of boundaryParts(l.name, { t: l.d0, price: l.p0 }, { t: l.d1, price: l.p1 }, p.points, (t) => bars.findIndex((b) => b.date === t), (d) => d))
        items.push({ kind: "segment", a: s.a, b: s.b, color: rgba(c, s.extended ? 0.45 : 0.75), width: s.extended ? 1 : 1.5, ...(s.extended ? { dash: [3, 3] } : {}) });
    }
    const shown = touchLabels(p.points);
    const pts = p.points.map((x, k) => ({ ...x, shown: shown[k] })).filter((x) => dates.has(x.date)).sort((a, b) => a.date.localeCompare(b.date));
    const ew = waves ? pringShapeWaves(p, timeframe) : null;
    if (pts.length >= 2) items.push({ kind: "poly", points: pts.map((x) => ({ t: x.date, price: x.price })), color: rgba(c, 0.35), width: 1, dash: [2, 3],
      nodeLabels: pts.map((x) => (ew ? ew.byDate.get(x.date) ?? "" : x.shown)),
      label: { text: `${p.label} · ${p.stateLabel}${ew ? wavesTitleTag(ew.waves) : ""}`, color: c, priority: LABEL_PRIORITY.user } });
    // Elliott (mô tả): chỉ mức vô hiệu đếm sóng (nét liền tím) — tín hiệu / thất bại / mục tiêu vẫn theo Pring.
    if (ew?.waves.invalidation && pts.length) items.push({ kind: "hline", t1: pts[pts.length - 1].date, t2: null, price: ew.waves.invalidation.price, color: rgba(WAVE_VIOLET, 0.8), width: 1,
      label: { text: ew.waves.invalidation.label, color: "#c4b5fd", priority: LABEL_PRIORITY.other } });
    const from = p.breakout && dates.has(p.breakout.date) ? p.breakout.date : p.endDate;
    if (p.breakout && dates.has(p.breakout.date)) items.push({ kind: "vline", t: p.breakout.date, color: rgba(GQ_COLORS.amber, 0.45), dash: [2, 3], labelPrice: p.breakout.price,
      label: { text: "Phá vỡ", color: GQ_COLORS.amber, priority: LABEL_PRIORITY.other } });
    if (p.targets[0] != null) items.push({ kind: "hline", t1: from, t2: null, price: p.targets[0], color: rgba(c, 0.6), dash: [4, 3],
      label: { text: `Mục tiêu 1× ${fmt(p.targets[0])}`, color: c, priority: LABEL_PRIORITY.other } });
    if (p.failLevel != null) items.push({ kind: "hline", t1: from, t2: null, price: p.failLevel, color: rgba(GQ_COLORS.bear, 0.5), dash: [2, 2],
      label: { text: `Thất bại 50% ${fmt(p.failLevel)}`, color: GQ_COLORS.bear, priority: LABEL_PRIORITY.other } });
  }
  return items;
}

/** Thứ Hai của tuần chứa `date` (khóa nến tuần của TimeframeController). */
export function mondayOf(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`), day = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return d.toISOString().slice(0, 10);
}

/** Mô hình khung tuần của Gateway (ngày = phiên cuối tuần) -> ngày khóa nến tuần của biểu đồ (thứ Hai). */
export function toChartWeekly<T extends PringScenePattern>(patterns: T[]): T[] {
  return patterns.map((p) => ({
    ...p, startDate: mondayOf(p.startDate), endDate: mondayOf(p.endDate),
    points: p.points.map((x) => ({ ...x, date: mondayOf(x.date) })),
    lines: p.lines.map((l) => ({ ...l, d0: mondayOf(l.d0), d1: mondayOf(l.d1) })),
    breakout: p.breakout ? { ...p.breakout, date: mondayOf(p.breakout.date) } : null,
  }));
}

// ───────────── T-060 PI-3b: hình của Pring Insight v2 ("Hiện trên chart") ─────────────
// Khác lớp P5 ở trên: (1) vẽ cả mô hình ĐANG HÌNH THÀNH (nét đứt) lẫn ĐÃ XÁC NHẬN (nét liền), ghi rõ tiếp diễn / đảo chiều;
// (2) không bỏ cả mô hình khi đầu mút lệch nến: ngày được kẹp vào nến gần nhất ≥ ngày đó, đoạn nằm trước vùng nến đã tải
// được cắt (nội suy tuyến tính theo thời gian) và báo `clipped`; (3) mức ngang (phá vỡ / mục tiêu / vô hiệu) chỉ vẽ cho mô hình đang chọn
// (mặc định mô hình chính) để chart không rối. Kịch bản giá là quy tắc của Pring, KHÔNG phải dự báo.

export interface PringInsightShape extends PringScenePattern {
  key: string; kind: "forming" | "confirmed"; role: string | null;
  levelNow: number | null; distancePct: number | null; invalidation: number | null; apexBarsAhead: number | null;
  /** null: thiếu mức hoặc thứ tự mức sai chiều (Gateway không dựng kịch bản). */
  scenario?: { trigger: number | null; target: number | null; invalidation: number | null } | null;
  confirmDate?: string; outcome?: { kind: string; date: string } | null;
  // T-066 PR4 (chỉ có khi Gateway bật FEATURE_INSIGHT_MAP và frontend gắn từ `map`): mô hình hai chiều chưa phá vỡ -> chưa rõ hướng; nhãn bằng chứng.
  unclear?: boolean; evidence?: "unverified" | "engine-match";
  // T-063 PR2 (tuỳ chọn — Gateway cũ không gửi): vẽ đầy đủ như Bộ lọc.
  breakout: { date: string; price: number; confirmDate?: string | null } | null;
  apexDate?: string | null;
  curve?: { startDate: string; N: number; c0: number; b1: number; q: number } | null;
  /** Mục tiêu k đạt sau phá vỡ, tính point-in-time tới dataAsOf (chỉ mô hình đã xác nhận). */
  targetsHitAfter?: { k: number; date: string }[];
}
export interface PringInsightSceneResult { items: SceneItem[]; drawn: number; dropped: number; clipped: number }

export const ROLE_VI: Record<string, string> = { continuation: "tiếp diễn", reversal: "đảo chiều" };
export const OUTCOME_VI: Record<string, string> = { TARGET1: "đạt mục tiêu 1×", BULL_TRAP: "thất bại (bẫy tăng)", BEAR_FAILED: "thất bại (bán hỏng)" };

const ms = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);

export function pringInsightSceneItems(bars: OhlcvBar[], shapes: PringInsightShape[], { focusKey = null as string | null } = {}): PringInsightSceneResult {
  const out: PringInsightSceneResult = { items: [], drawn: 0, dropped: 0, clipped: 0 };
  if (!bars.length || !shapes.length) return out;
  const dates = bars.map((b) => b.date), first = dates[0], last = dates[dates.length - 1];
  /** Nến đầu tiên có ngày ≥ d (d sau nến cuối -> nến cuối). */
  const snap = (d: string): string => {
    let lo = 0, hi = dates.length - 1;
    if (d >= last) return last;
    while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] < d) lo = m + 1; else hi = m; }
    return dates[lo];
  };
  const levelKey = focusKey && shapes.some((s) => s.key === focusKey) ? focusKey : shapes[0].key;
  for (const p of shapes) {
    if (p.endDate < first || p.startDate > last) { out.dropped++; continue; }
    let clipped = p.startDate < first;
    const forming = p.kind === "forming";
    const c = p.dir === "bull" ? GQ_COLORS.bull : GQ_COLORS.bear;
    const role = p.role ? ROLE_VI[p.role] ?? p.role : null;
    for (const l of p.lines) {
      if (l.d1 < first) { clipped = true; continue; }
      let d0 = l.d0, p0 = l.p0;
      if (d0 < first) { // cắt đoạn ở nến đầu tiên, giữ đúng độ dốc
        const f = (ms(first) - ms(l.d0)) / Math.max(1, ms(l.d1) - ms(l.d0));
        p0 = l.p0 + f * (l.p1 - l.p0); d0 = first; clipped = true;
      }
      const ends = { a: { t: snap(d0), price: p0 }, b: { t: snap(l.d1), price: l.p1 } };
      for (const s of forming ? [{ ...ends, extended: false }] : boundaryParts(l.name, ends.a, ends.b, p.points, (t) => dates.indexOf(t), snap))
        out.items.push({ kind: "segment", a: s.a, b: s.b, color: rgba(c, forming ? 0.85 : s.extended ? 0.45 : 0.75), width: s.extended ? 1 : 1.5, ...(forming ? { dash: [5, 4] } : s.extended ? { dash: [3, 3] } : {}) });
    }
    const shown = touchLabels(p.points);
    const pts = p.points.map((x, k) => ({ ...x, shown: shown[k] })).filter((x) => x.date >= first).map((x) => ({ ...x, date: snap(x.date) })).sort((a, b) => a.date.localeCompare(b.date));
    if (pts.length < p.points.length) clipped = true;
    const tag = forming
      ? `đang hình thành${p.distancePct != null ? ` · cách phá vỡ ${p.distancePct > 0 ? "+" : ""}${p.distancePct.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%` : ""}`
      : `xác nhận ${p.confirmDate ?? ""}${p.outcome ? ` · ${OUTCOME_VI[p.outcome.kind] ?? p.outcome.kind}` : ""}`;
    const text = `Pring · ${p.label}${role ? ` (${role})` : ""} · ${tag}`;
    if (pts.length >= 2) out.items.push({ kind: "poly", points: pts.map((x) => ({ t: x.date, price: x.price })), color: rgba(c, 0.35), width: 1, dash: [2, 3], nodeLabels: pts.map((x) => x.shown), label: { text, color: c, priority: LABEL_PRIORITY.user } });
    else { const end = snap(p.endDate); out.items.push({ kind: "text", t: end, price: p.levelNow ?? p.lines[0]?.p1 ?? bars[bars.length - 1].close, label: { text, color: c, priority: LABEL_PRIORITY.user } }); }
    if (clipped) out.clipped++;
    out.drawn++;
    if (p.key !== levelKey) continue;
    // Mức ngang của mô hình đang chọn.
    if (forming) {
      const from = snap(p.endDate), sc = p.scenario;
      if (sc?.trigger != null) out.items.push({ kind: "hline", t1: from, t2: null, price: sc.trigger, color: rgba(GQ_COLORS.amber, 0.7), dash: [4, 3], label: { text: `Phá vỡ ${fmt(sc.trigger)}`, color: GQ_COLORS.amber, priority: LABEL_PRIORITY.other } });
      if (sc?.target != null) out.items.push({ kind: "hline", t1: from, t2: null, price: sc.target, color: rgba(c, 0.55), dash: [4, 3], label: { text: `Kịch bản: mục tiêu 1× ${fmt(sc.target)}`, color: c, priority: LABEL_PRIORITY.other } });
      if (sc?.invalidation != null) out.items.push({ kind: "hline", t1: from, t2: null, price: sc.invalidation, color: rgba(GQ_COLORS.text2, 0.55), dash: [2, 3], label: { text: `Vô hiệu ${fmt(sc.invalidation)}`, color: GQ_COLORS.text2, priority: LABEL_PRIORITY.other } });
    } else {
      const from = p.breakout && p.breakout.date >= first ? snap(p.breakout.date) : snap(p.endDate);
      const to = p.outcome && p.outcome.date >= first ? snap(p.outcome.date) : null; // đã có kết cục -> mức dừng ở ngày đó
      if (p.breakout && p.breakout.date >= first) out.items.push({ kind: "vline", t: snap(p.breakout.date), color: rgba(GQ_COLORS.amber, 0.45), dash: [2, 3], labelPrice: p.breakout.price, label: { text: "Phá vỡ", color: GQ_COLORS.amber, priority: LABEL_PRIORITY.other } });
      if (p.targets[0] != null) out.items.push({ kind: "hline", t1: from, t2: to, price: p.targets[0], color: rgba(c, 0.6), dash: [4, 3], label: { text: `Mục tiêu 1× ${fmt(p.targets[0])}`, color: c, priority: LABEL_PRIORITY.other } });
      if (p.failLevel != null) out.items.push({ kind: "hline", t1: from, t2: to, price: p.failLevel, color: rgba(GQ_COLORS.bear, 0.5), dash: [2, 2], label: { text: `Thất bại 50% ${fmt(p.failLevel)}`, color: GQ_COLORS.bear, priority: LABEL_PRIORITY.other } });
    }
  }
  return out;
}
