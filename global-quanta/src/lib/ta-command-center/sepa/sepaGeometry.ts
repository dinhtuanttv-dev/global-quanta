// SN5-B (16/12/2026, docs/smartnote-coverage): HÌNH HỌC DUY NHẤT của mô phỏng SEPA — bảng bộ lọc (SepaSketch, SVG) và chart chính
// (sepaSceneItems, Smart Note "Vẽ lên chart") cùng đọc hàm này, nên hai nơi vẽ cùng một hình. Hàm thuần, chỉ đọc dòng SEPA
// đã quét + nến; không đổi bộ lọc, không tạo tín hiệu mới.
// Chỉ số là chỉ số TOÀN CHUỖI `bars` (nến đã đóng, cùng cơ sở giá với Gateway).
import type { OhlcvBar } from "../types";
import type { SepaRow } from "../../../hooks/useSepa";

export const SEPA_COLORS = { UP: "#059669", DOWN: "#e11d48", ACCENT: "#0284c7", AMBER: "#d97706", INK: "#cbd5e1", MUTED: "#94a3b8" } as const;
const fmt = (v: number) => Math.round(v).toLocaleString("vi-VN");

export interface SepaLevel { price: number; label: string; color: string; dash?: string; band?: [number, number] }
/** a = nến đỉnh, b = nến đáy (đoạn vẽ tới max(a, b), như bảng). */
export interface SepaContractionGeo { a: number; b: number; top: number; bottom: number; label: string; last: boolean }
export type SepaShape =
  /** Cốc–tay cầm: Bézier đỉnh trái (base) → đáy cốc (low) → vành phải (rim); hộp tay cầm vành phải → nến cuối, vành phải → stopRef. */
  | { kind: "cup"; base: number; low: number; rim: number; left: number; bottom: number; right: number; handle: { top: number; bottom: number } | null }
  /** 3-C / Low cheat: vùng tạm ngưng `start` → nến cuối, pivot → stopRef. */
  | { kind: "cheat"; start: number; top: number; bottom: number; label: string }
  /** Nền phẳng / cờ cao / nền đầu tiên / khác: hộp đầu nền → nến cuối, pivot → stopRef. */
  | { kind: "box"; start: number; top: number; bottom: number };
export interface SepaGeometry {
  from: number; to: number;
  levels: SepaLevel[];
  ma: Record<50 | 150 | 200, (number | null)[]>;
  v50: (number | null)[];
  contractions: SepaContractionGeo[];
  shape: SepaShape | null;
  /** Chỉ số nến phá vỡ (ngày khớp đúng một nến), hoặc -1. */
  breakout: number;
  /** Chỉ số các nến KL cạn kiệt (< 50% TB50) trong 10 phiên cuối của khung, khi chưa phá vỡ. */
  dry: number[];
}

export function sma(values: number[], n: number): (number | null)[] {
  const out: (number | null)[] = []; let s = 0;
  for (let i = 0; i < values.length; i++) { s += values[i]; if (i >= n) s -= values[i - n]; out.push(i >= n - 1 ? s / n : null); }
  return out;
}

export function sepaWindow(bars: OhlcvBar[], row: SepaRow): { from: number; to: number } {
  const start = row.pattern?.baseStart ?? null;
  const to = bars.length - 1;
  const idx = start ? bars.findIndex((b) => b.date >= start) : -1;
  const from = Math.max(0, Math.min(idx >= 0 ? idx - 25 : to - 120, to - 60), to - 300);
  return { from, to };
}

export function sepaGeometry(bars: OhlcvBar[], row: SepaRow): SepaGeometry | null {
  if (bars.length < 30) return null;
  const { from, to } = sepaWindow(bars, row);
  const closes = bars.map((b) => b.close);
  const ma = { 50: sma(closes, 50), 150: sma(closes, 150), 200: sma(closes, 200) };
  const v50 = sma(bars.map((b) => b.volume), 50);
  const p = row.pattern, plan = row.plan;
  const { UP, DOWN, INK } = SEPA_COLORS;
  const levels: SepaLevel[] = [];
  if (p?.pivot) {
    levels.push({ price: p.pivot, label: `Pivot ${fmt(p.pivot)}`, color: INK, dash: "5 3" });
    levels.push({ price: p.pivot * 1.05, label: "Vùng mua (pivot → +5%)", color: UP, band: [p.pivot, p.pivot * 1.05] });
  }
  if (plan?.stop) levels.push({ price: plan.stop, label: `Dừng lỗ ${fmt(plan.stop)} (−${(plan.stopPct * 100).toFixed(1).replace(".", ",")}%)`, color: DOWN, dash: "2 3" });
  if (plan?.target2r) levels.push({ price: plan.target2r, label: `2R ${fmt(plan.target2r)}`, color: UP, dash: "7 3" });

  const inView = (i: number) => (i >= from && i <= to ? i : -1);
  const exact = (d?: string | null) => (d ? inView(bars.findIndex((b) => b.date === d)) : -1); // ghim: chỉ ngày có nến
  const geq = (d?: string | null) => { if (!d) return -1; for (let i = from; i <= to; i++) if (bars[i].date >= d) return i; return -1; };

  const det = p?.details ?? {};
  const pcts = det.cac_lan_thu_hep_pct ?? [];
  const cons = p?.name === "VCP" ? det.thu_hep_chi_tiet ?? [] : [];
  const contractions: SepaContractionGeo[] = [];
  cons.forEach((c, k) => {
    const a = exact(c.ngay_dinh), b = exact(c.ngay_day);
    if (a < 0 || b < 0) return;
    contractions.push({ a, b, top: c.dinh, bottom: c.day, last: k === cons.length - 1,
      label: `T${k + 1} −${String(pcts[k] ?? Math.round((1 - c.day / c.dinh) * 1000) / 10).replace(".", ",")}%` });
  });
  const breakout = exact(p?.breakout?.ngay_pha_vo as string | undefined);
  const dry: number[] = [];
  for (let i = Math.max(from, to - 9); i <= to; i++) { const a = v50[i]; if (breakout < 0 && a != null && bars[i].volume < 0.5 * a) dry.push(i); }

  let shape: SepaShape | null = null;
  const base = geq(p?.baseStart);
  if (p && p.name !== "VCP" && base >= 0) {
    if (p.name === "Cốc–tay cầm") {
      const low = base + Number(det.so_phien_giam ?? 0), rim = low + Number(det.so_phien_hoi ?? 0);
      if (rim <= to) shape = { kind: "cup", base, low, rim, left: Number(det.dinh_trai), bottom: Number(det.day_coc), right: Number(det.vanh_phai),
        handle: p.stopRef != null ? { top: Number(det.vanh_phai), bottom: p.stopRef } : null };
    } else if (p.name === "3-C" || p.name === "Low cheat") {
      const k = Number(det.so_phien_tam_ngung ?? 0);
      shape = { kind: "cheat", start: Math.max(from, to + 1 - k), top: p.pivot ?? NaN, bottom: p.stopRef ?? NaN, label: p.name === "3-C" ? "Vùng cheat 3-C" : "Low cheat" };
    } else if (p.pivot != null && p.stopRef != null) {
      shape = { kind: "box", start: base, top: p.pivot, bottom: p.stopRef };
    }
  }
  return { from, to, levels, ma, v50, contractions, shape, breakout, dry };
}

/** Bézier bậc 3 trong toạ độ (chỉ số nến, giá): [x0, p0, x1, p1, x2, p2, x3, p3]. */
export type Cubic = [number, number, number, number, number, number, number, number];
/** Hai nửa đường cốc SEPA — CÙNG điểm điều khiển với SepaSketch (trục x, y của SVG là phép affine của chỉ số, giá nên đường trùng nhau). */
export function sepaCupControls(s: Extract<SepaShape, { kind: "cup" }>): [Cubic, Cubic] {
  return [
    [s.base, s.left, s.base + (s.low - s.base) * 0.2, s.bottom, s.low - (s.low - s.base) * 0.4, s.bottom, s.low, s.bottom],
    [s.low, s.bottom, s.low + (s.rim - s.low) * 0.4, s.bottom, s.rim - (s.rim - s.low) * 0.2, s.right, s.rim, s.right],
  ];
}
/** Lấy mẫu Bézier (n đoạn). */
export function sampleCubic(c: Cubic, n = 32): { x: number; price: number }[] {
  const [x0, p0, x1, p1, x2, p2, x3, p3] = c, out: { x: number; price: number }[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
    out.push({ x: a * x0 + b * x1 + d * x2 + e * x3, price: a * p0 + b * p1 + d * p2 + e * p3 });
  }
  return out;
}
