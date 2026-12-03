// Elliott Pro v4 · EW4 — điểm theo HƯỚNG DẪN Elliott (không phải luật cứng) cho cấu trúc đã xong (ew-v4.2).
//   Mỗi đặc trưng cho giá trị trong [-1, 1] (0 = không đủ dữ liệu / không áp dụng); điểm cộng = λ · Σ trọng số · đặc trưng.
//   Trọng số đặt TRƯỚC (theo mức tin cậy thường gặp trong sách Frost & Prechter), chỉ λ được chọn trên phần trong mẫu + dữ liệu giả.
//   Chưa dùng: quy tắc 3-7-11 — ở cây này không có định nghĩa rõ (zigzag có sóng con 5-3-5 = 13 chặng bậc dưới).
import type { ElliottCandle } from "../elliottGet.js";
import type { StructureScorer, TreePivot, WaveNode } from "../v3/waveTree";

export const GUIDELINES_VERSION = "gl-1";

export interface GuidelineWeights {
  /** Động lượng EWO (SMA5 − SMA35 giá giữa) đạt đỉnh trong sóng 3. */
  momentumPeak3: number;
  /** Phân kỳ: đỉnh động lượng sóng 5 thấp hơn sóng 3. */
  divergence5: number;
  /** Khối lượng trung bình sóng 3 > sóng 1. */
  volume3: number;
  /** Xen kẽ sóng 2 / sóng 4 (độ sâu hoặc thời gian, hoặc khác họ mô hình). */
  alternation: number;
  /** Sóng 5 kết thúc gần đường song song qua đỉnh sóng 3 của kênh 2-4. */
  channel: number;
  /** Sóng 3 kéo dài -> sóng 1 ≈ sóng 5. */
  equality15: number;
  /** Tỉ lệ thời gian Fibonacci (trọng số thấp). */
  fibTime: number;
  /** Sóng 4 về vùng sóng 4 bậc dưới (bên trong sóng 3). */
  fourthOfLesser: number;
  /** Zigzag: C ≈ A (0,618–1,618). */
  zigzagEquality: number;
}

export const GUIDE_WEIGHTS_V1: GuidelineWeights = {
  momentumPeak3: 0.4, divergence5: 0.2, volume3: 0.3, alternation: 0.3, channel: 0.25, equality15: 0.3, fibTime: 0.1, fourthOfLesser: 0.3, zigzagEquality: 0.3,
};

const ewoCache = new WeakMap<ElliottCandle[], Float64Array>();
/** EWO chuẩn hoá theo giá: (SMA5 − SMA35 của giá giữa) / giá đóng cửa; NaN khi chưa đủ 35 nến. */
export function ewoSeries(c: ElliottCandle[]): Float64Array {
  const hit = ewoCache.get(c);
  if (hit) return hit;
  const n = c.length, out = new Float64Array(n).fill(NaN);
  let s5 = 0, s35 = 0;
  const mid = (i: number) => (c[i].high + c[i].low) / 2;
  for (let i = 0; i < n; i++) {
    s5 += mid(i); s35 += mid(i);
    if (i >= 5) s5 -= mid(i - 5);
    if (i >= 35) s35 -= mid(i - 35);
    if (i >= 34 && c[i].close > 0) out[i] = (s5 / 5 - s35 / 35) / c[i].close;
  }
  ewoCache.set(c, out);
  return out;
}

const peak = (e: Float64Array, a: number, b: number, d: number) => {
  let m = -Infinity, seen = false;
  for (let i = Math.max(0, a); i <= b && i < e.length; i++) if (!Number.isNaN(e[i])) { m = Math.max(m, d * e[i]); seen = true; }
  return seen ? m : null;
};
const meanVol = (c: ElliottCandle[], a: number, b: number) => {
  let s = 0, n = 0;
  for (let i = a + 1; i <= b && i < c.length; i++) { s += c[i].volume ?? 0; n++; }
  return n ? s / n : 0;
};
const lg = (p: TreePivot) => Math.log(Math.max(p.price, 1e-9));
const len = (a: TreePivot, b: TreePivot) => Math.abs(lg(b) - lg(a));
const FIB_T = [0.618, 1, 1.618, 2.618];
const fibNear = (r: number) => FIB_T.some((f) => Math.abs(r / f - 1) <= 0.12);
const family = (n: WaveNode) => (n.pattern === "ZZ" || n.pattern === "DZ" ? "sharp" : n.pattern ? "side" : null);

/** Các đặc trưng của một cấu trúc (để kiểm thử / báo cáo); rỗng nếu không áp dụng. */
export function guidelineFeatures(c: ElliottCandle[], n: WaveNode): Partial<Record<keyof GuidelineWeights, number>> {
  const P = [n.children[0].start, ...n.children.map((ch) => ch.end)];
  const f: Partial<Record<keyof GuidelineWeights, number>> = {};
  if (n.kind === "motive" && n.children.length === 5) {
    const d = P[1].price >= P[0].price ? 1 : -1;
    const e = ewoSeries(c);
    const p1 = peak(e, P[0].i, P[1].i, d), p3 = peak(e, P[2].i, P[3].i, d), p5 = peak(e, P[4].i, P[5].i, d);
    if (p1 != null && p3 != null && p5 != null) {
      f.momentumPeak3 = p3 >= Math.max(p1, p5) ? 1 : -1;
      f.divergence5 = p5 < p3 ? 1 : -1;
    }
    const v1 = meanVol(c, P[0].i, P[1].i), v3 = meanVol(c, P[2].i, P[3].i);
    if (v1 > 0 && v3 > 0 && Math.abs(v3 / v1 - 1) > 1e-6) f.volume3 = v3 > v1 ? 1 : -1;
    const [L1, L2, L3, L4, L5] = [1, 2, 3, 4, 5].map((k) => len(P[k - 1], P[k]));
    const [t1, t2, t3, t4, t5] = [1, 2, 3, 4, 5].map((k) => Math.max(1, P[k].i - P[k - 1].i));
    const fam2 = family(n.children[1]), fam4 = family(n.children[3]);
    const r2 = L2 / L1, r4 = L4 / L3;
    f.alternation = (fam2 && fam4 && fam2 !== fam4) || Math.abs(r2 - r4) >= 0.2 || Math.max(t2, t4) / Math.min(t2, t4) >= 1.6 ? 1 : -1;
    // Kênh: đường 2-4 (log giá theo chỉ số nến), song song qua đỉnh / đáy sóng 3; sóng 5 kết thúc gần đường song song.
    if (P[4].i > P[2].i) {
      const slope = (lg(P[4]) - lg(P[2])) / (P[4].i - P[2].i);
      const target = lg(P[3]) + slope * (P[5].i - P[3].i);
      const dev = Math.abs(lg(P[5]) - target) / Math.max(1e-9, Math.abs(lg(P[5]) - lg(P[0])));
      f.channel = dev <= 0.1 ? 1 : dev <= 0.25 ? 0 : -1;
    }
    if (L3 > 1.618 * Math.max(L1, L5)) { const r = L5 / L1; f.equality15 = r >= 0.618 && r <= 1.618 ? 1 : -1; }
    f.fibTime = fibNear(t3 / t1) || fibNear(t5 / t1) ? 1 : 0;
    const w3 = n.children[2];
    if (w3.kind === "motive" && w3.children.length === 5) {
      const s4 = w3.children[3];
      const lo = Math.min(s4.start.price, s4.end.price), hi = Math.max(s4.start.price, s4.end.price);
      const pad = (hi - lo) * 0.25;
      f.fourthOfLesser = P[4].price >= lo - pad && P[4].price <= hi + pad ? 1 : -1;
    }
  } else if (n.kind === "corrective" && n.children.length === 3 && (n.pattern === "ZZ" || n.pattern === "DZ")) {
    const r = len(P[2], P[3]) / Math.max(1e-9, len(P[0], P[1]));
    f.zigzagEquality = r >= 0.618 && r <= 1.618 ? 1 : -1;
  }
  return f;
}

/** Bộ chấm cộng vào điểm cấu trúc của bộ phân tích (λ · Σ trọng số · đặc trưng). */
export function guidelineScorer(weights: GuidelineWeights = GUIDE_WEIGHTS_V1, lambda = 1): StructureScorer {
  return (c, n) => {
    const f = guidelineFeatures(c, n);
    let s = 0;
    for (const k of Object.keys(f) as (keyof GuidelineWeights)[]) s += weights[k] * (f[k] ?? 0);
    return lambda * s;
  };
}

/** Tên hiển thị của từng hướng dẫn (giao diện EW5). */
export const GUIDELINE_LABEL: Record<keyof GuidelineWeights, string> = {
  momentumPeak3: "Động lượng EWO đỉnh ở sóng 3", divergence5: "Phân kỳ động lượng ở sóng 5", volume3: "Khối lượng sóng 3 > sóng 1",
  alternation: "Xen kẽ sóng 2 / sóng 4", channel: "Sóng 5 kết thúc gần kênh 2-4", equality15: "Sóng 3 kéo dài → sóng 1 ≈ sóng 5",
  fibTime: "Tỉ lệ thời gian Fibonacci", fourthOfLesser: "Sóng 4 về vùng sóng 4 bậc dưới", zigzagEquality: "Zigzag: C ≈ A",
};

export interface GuidelineItem { key: keyof GuidelineWeights; label: string; value: number; weight: number; detail: string }

const n1 = (v: number) => v.toFixed(1).replace(".", ",");
const n2 = (v: number) => v.toFixed(2).replace(".", ",");

/** Danh sách kiểm cho giao diện: giá trị lấy NGUYÊN từ guidelineFeatures (không đổi điểm engine), kèm số đo thật để người xem tự kiểm. */
export function guidelineDetails(c: ElliottCandle[], n: WaveNode, weights: GuidelineWeights = GUIDE_WEIGHTS_V1): GuidelineItem[] {
  const f = guidelineFeatures(c, n);
  const keys = Object.keys(f) as (keyof GuidelineWeights)[];
  if (!keys.length) return [];
  const P = [n.children[0].start, ...n.children.map((ch) => ch.end)];
  const d = P[1].price >= P[0].price ? 1 : -1;
  const e = ewoSeries(c);
  const pk = (a: number, b: number) => { const v = peak(e, a, b, d); return v == null ? "—" : n2(v * 100); };
  const L = (k: number) => len(P[k - 1], P[k]);
  const T = (k: number) => Math.max(1, P[k].i - P[k - 1].i);
  const text: Partial<Record<keyof GuidelineWeights, string>> = {};
  if (n.kind === "motive") {
    text.momentumPeak3 = `EWO đỉnh (% giá): sóng 1 ${pk(P[0].i, P[1].i)} · sóng 3 ${pk(P[2].i, P[3].i)} · sóng 5 ${pk(P[4].i, P[5].i)}`;
    text.divergence5 = `EWO sóng 5 ${pk(P[4].i, P[5].i)} so với sóng 3 ${pk(P[2].i, P[3].i)}`;
    const v1 = meanVol(c, P[0].i, P[1].i), v3 = meanVol(c, P[2].i, P[3].i);
    text.volume3 = v1 > 0 ? `KL trung bình sóng 3 / sóng 1 = ${n2(v3 / v1)}` : "Không có khối lượng";
    text.alternation = `Sóng 2 hồi ${n1((L(2) / L(1)) * 100)}% sóng 1 trong ${T(2)} nến · sóng 4 hồi ${n1((L(4) / L(3)) * 100)}% sóng 3 trong ${T(4)} nến`;
    text.channel = "Kênh vẽ qua đáy 2-4 (thang log), song song qua đỉnh 3";
    text.equality15 = `Sóng 5 / sóng 1 = ${n2(L(5) / L(1))} (thang log); sóng 3 / max(1, 5) = ${n2(L(3) / Math.max(L(1), L(5)))}`;
    text.fibTime = `Thời gian sóng 3 / sóng 1 = ${n2(T(3) / T(1))} · sóng 5 / sóng 1 = ${n2(T(5) / T(1))}`;
    text.fourthOfLesser = "Đáy sóng 4 so với vùng sóng 4 bên trong sóng 3";
  } else {
    text.zigzagEquality = `C / A = ${n2(len(P[2], P[3]) / Math.max(1e-9, len(P[0], P[1])))} (thang log)`;
  }
  return keys.map((k) => ({ key: k, label: GUIDELINE_LABEL[k], value: f[k] ?? 0, weight: weights[k], detail: text[k] ?? "" }));
}
