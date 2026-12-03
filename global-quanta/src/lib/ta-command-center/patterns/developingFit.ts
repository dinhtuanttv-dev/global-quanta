// Smart Note Blueprint v2 — Bước 1: MÔ HÌNH ĐANG PHÁT TRIỂN ĐÚNG MẪU NHẤT (Form-Fit %, chỉ state FORMING).
// Hàm thuần: PatternFull + nến gọn (CompactBar) của đúng khung (D / W). Toạ độ theo CHỈ SỐ NẾN tìm từ ngày (không dùng i của engine,
// vì chuỗi nến gọn chỉ là phần đuôi). Chỉ số mô tả — chưa kiểm định thống kê; không phải tín hiệu mua / bán.
import type { CompactBar, PatternFull, PatternLine } from "../../../hooks/usePatterns";

export interface FitParts { boundary: number; touches: number; coiling: number; proximity: number }
export interface DevelopingFit {
  /** 0–100 (%). */
  score: number;
  parts: FitParts;
  notes: string[];
  /** Form-Fit ≥ 80 · sao ≥ 4 · cách điểm phá vỡ ≤ 3,5%. */
  isTopFit: boolean;
  /** Điểm dự kiến kích hoạt: giá của đường biên phá vỡ tại nến hiện tại. */
  projected: { date: string; price: number } | null;
  /** Đường biên phá vỡ (để vẽ / đặt cảnh báo đường động). */
  trigger: { d0: string; p0: number; d1: string; p1: number } | null;
}
export const TOP_FIT = { score: 80, stars: 4, distancePct: 3.5 } as const;

/** Chỉ số nến của ngày (nến chính nó hoặc nến gần nhất trước đó); -1 nếu trước nến đầu. */
export function barIdx(bars: readonly CompactBar[], date: string): number {
  let lo = 0, hi = bars.length - 1, ans = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m][0] <= date) { ans = m; lo = m + 1; } else hi = m - 1; }
  return ans;
}
/** Giá của đường tại chỉ số nến k (nội / ngoại suy tuyến tính theo nến). */
export function lineAtIdx(l: PatternLine, bars: readonly CompactBar[], k: number): number | null {
  const a = barIdx(bars, l.d0), b = barIdx(bars, l.d1);
  if (a < 0 || b < 0) return null;
  if (a === b) return l.p1;
  return l.p0 + ((l.p1 - l.p0) * (k - a)) / (b - a);
}
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
/** Số điểm chạm tối thiểu theo họ mô hình. */
function minTouches(type: string): number {
  if (/^HS_/.test(type)) return 5;
  if (/TRIANGLE|RECTANGLE|WEDGE|BROAD|PENNANT/.test(type)) return 4;
  return 3;
}
/** Đường biên phá vỡ: mô hình tăng = đường cao hơn tại nến hiện tại, giảm = thấp hơn. */
export function triggerLine(p: PatternFull, bars: readonly CompactBar[]): PatternLine | null {
  const last = bars.length - 1;
  const vals = (p.lines ?? []).map((l) => ({ l, v: lineAtIdx(l, bars, last) })).filter((x): x is { l: PatternLine; v: number } => x.v != null);
  if (!vals.length) return null;
  vals.sort((x, y) => (p.dir === "bull" ? y.v - x.v : x.v - y.v));
  return vals[0].l;
}

export function developingFit(p: PatternFull, bars: readonly CompactBar[], stars: number): DevelopingFit | null {
  if (p.state !== "FORMING" || bars.length < 10) return null;
  const notes: string[] = [];
  const last = bars.length - 1;

  // 1. Độ bám biên (30): sai lệch mỗi điểm so với đường biên gần nhất, chuẩn hoá theo chiều cao mô hình.
  let boundary = 15;
  const h = (p.heightPct ?? 0) / 100;
  if (p.lines?.length && p.points?.length && h > 0) {
    const errs = p.points.map((pt) => {
      const k = barIdx(bars, pt.date);
      if (k < 0) return null;
      const d = Math.min(...p.lines.map((l) => { const v = lineAtIdx(l, bars, k); return v == null ? Infinity : Math.abs(pt.price - v); }));
      return Number.isFinite(d) ? d / (h * pt.price) : null;
    }).filter((x): x is number => x != null);
    if (errs.length) { boundary = 30 * Math.max(0, 1 - 2 * mean(errs)); notes.push(`bám biên: sai lệch TB ${(mean(errs) * 100).toFixed(1)}% chiều cao`); }
  } else notes.push("không có đường biên — chấm trung bình");

  // 2. Điểm chạm & nhịp cân đối (25).
  const need = minTouches(p.type), n = p.points?.length ?? 0;
  let touches = 12.5 * Math.min(1, n / need);
  const idx = (p.points ?? []).map((pt) => barIdx(bars, pt.date)).filter((k) => k >= 0).sort((a, b) => a - b);
  const gaps = idx.slice(1).map((k, i) => k - idx[i]).filter((g) => g > 0);
  if (gaps.length >= 2) {
    const ratio = Math.max(...gaps) / Math.min(...gaps);
    touches += ratio <= 2.5 ? 12.5 : 12.5 * (2.5 / ratio);
    notes.push(`${n}/${need} điểm chạm · nhịp lệch ${ratio.toFixed(1)}×`);
  } else notes.push(`${n}/${need} điểm chạm`);

  // 3. Nén biến động & cạn KL (25): 5 nến cuối thân mô hình so với 20 nến đầu.
  let coiling = 0;
  const a = Math.max(0, barIdx(bars, p.startDate)), b = Math.min(last, Math.max(a, barIdx(bars, p.endDate)));
  const body = bars.slice(a, b + 1);
  if (body.length >= 12) {
    const head = body.slice(0, Math.min(20, body.length - 5)), tail = body.slice(-5);
    const rng = (x: CompactBar) => x[2] - x[3];
    const rr = mean(tail.map(rng)) / Math.max(1e-9, mean(head.map(rng)));
    const vv = mean(tail.map((x) => x[5])) / Math.max(1e-9, mean(head.map((x) => x[5])));
    const rPart = rr <= 0.65 ? 12.5 : rr >= 1.3 ? 0 : 12.5 * (1.3 - rr) / 0.65;
    const vPart = vv <= 0.7 ? 12.5 : vv >= 1.2 ? 0 : 12.5 * (1.2 - vv) / 0.5;
    coiling = rPart + vPart;
    notes.push(`biên độ cuối/đầu ${rr.toFixed(2)}× · KL cuối/đầu ${vv.toFixed(2)}×`);
  } else notes.push("thân mô hình quá ngắn để đo nén");

  // 4. Áp sát điểm kích hoạt (20): |distancePct| + vị trí trước đỉnh tam giác.
  const dist = p.distancePct == null ? null : Math.abs(p.distancePct);
  const near = dist == null ? 0 : dist <= 3 ? 12 : dist <= 6 ? 6 : 0;
  let proximity: number;
  if (p.apexBarsAhead != null && p.width > 0) {
    const frac = p.apexBarsAhead / p.width;
    proximity = near + (frac >= 0.15 && frac <= 0.45 ? 8 : frac > 0.45 ? 3 : 0);
    notes.push(`cách đỉnh tam giác ${p.apexBarsAhead} nến (${Math.round(frac * 100)}% độ rộng)`);
  } else proximity = near * (20 / 12);
  if (dist != null) notes.push(`cách điểm phá vỡ ${dist.toFixed(1)}%`);

  const score = Math.round(Math.min(100, boundary + touches + coiling + proximity));
  const tl = triggerLine(p, bars);
  const pv = tl ? lineAtIdx(tl, bars, last) : null;
  return {
    score, notes,
    parts: { boundary: Math.round(boundary * 10) / 10, touches: Math.round(touches * 10) / 10, coiling: Math.round(coiling * 10) / 10, proximity: Math.round(proximity * 10) / 10 },
    isTopFit: score >= TOP_FIT.score && stars >= TOP_FIT.stars && (dist ?? 99) <= TOP_FIT.distancePct,
    projected: pv != null ? { date: bars[last][0], price: Math.round(pv * 100) / 100 } : null,
    trigger: tl ? { d0: tl.d0, p0: tl.p0, d1: tl.d1, p1: tl.p1 } : null,
  };
}
