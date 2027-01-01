// EW-53 — đối chiếu cách đếm với Fibonacci và kênh giá (docs/elliott-pro-v53). Hàm thuần.
//   CHỈ ĐỂ ĐỌC: không đổi thứ hạng, không loại cách đếm. Đo trên giá VN trước 2020, giá xáo trộn khớp gần như giá thật,
//   và cách đếm khớp nhiều không bền hơn. Vì vậy không gọi đây là "độ tin cậy".
//   Mỗi điểm chốt một dòng: khi đã biết tỷ lệ các sóng, kênh chỉ còn thêm thông tin về thời gian, tách làm hai "phiếu" là đếm trùng.
//   Một thang duy nhất: log giá. Kênh: x là chỉ số phiên.
import { isStructNode, pointsOf, type StructNode } from "../v5";
import type { Bar } from "../v51/series";

/** Quy ước dự án, chốt trước khi đo; các tác giả không công bố dung sai. */
export const EVIDENCE_53 = Object.freeze({ fib: 0.1, channel: 0.15, maxReach: 2.618 });
export type Fit = boolean | null;
export interface Check53 {
  degree: string; token: string; time: string;
  /** Tỷ lệ so với sóng tham chiếu, mức quy ước gần nhất. */
  ratio: number; level: number; of: string; fib: boolean;
  /** Vị trí trong kênh: 0 = đường nền, 1 = đường song song. null = không dựng được kênh. */
  q: number | null; channel: Fit;
  /** Đạt khi mọi phép đo biết được đều khớp; không đạt khi đều trượt; null khi trái nhau. */
  fit: Fit;
}
export interface Evidence53 { checks: Check53[]; pass: number; fail: number; mixed: number }

type Spec = { end: number; ref: number; levels: readonly number[]; rail?: [number, number, number]; beyond?: true };
const IMPULSE: Spec[] = [
  { end: 2, ref: 1, levels: [0.5, 0.618, 0.786] },
  { end: 3, ref: 1, levels: [1, 1.618, 2.618], rail: [0, 2, 1], beyond: true },
  { end: 4, ref: 3, levels: [0.236, 0.382, 0.5] },
  { end: 5, ref: 1, levels: [0.618, 1, 1.618], rail: [2, 4, 3] },
];
const ZIGZAG: Spec[] = [
  { end: 2, ref: 1, levels: [0.382, 0.5, 0.618, 0.786] },
  { end: 3, ref: 1, levels: [0.618, 1, 1.618], rail: [0, 2, 1] },
];
/** Nêm và tam giác không có kênh song song; flat có kênh gần trùng với C = A nên không thêm gì. */
const specs = (n: StructNode) => (n.pattern === "IM" ? IMPULSE : n.pattern === "ZZ" || n.pattern === "D3" ? ZIGZAG : []);

export function evidence53(path: readonly StructNode[], daily: readonly Bar[]): Evidence53 {
  const at = new Map(daily.map((d, i) => [d.date, i])), checks: Check53[] = [];
  for (const node of path) {
    if (!isStructNode(node)) continue;
    const p = pointsOf(node), y = p.map((v) => Math.log(v.price)), x = p.map((v) => at.get(v.time));
    const len = (m: number) => Math.abs(y[m] - y[m - 1]);
    for (const s of specs(node)) {
      const kid = node.children[s.end - 1];
      // Chỉ xét sóng đã xong và đã xác nhận: sóng đang chạy chưa có điểm cuối để đo.
      if (!kid?.complete || kid.provisional || !p[s.end] || !(len(s.ref) > 0)) continue;
      const ratio = len(s.end) / len(s.ref), gap = (k: number) => Math.abs(Math.log(ratio / k));
      const level = [...s.levels].sort((a, b) => gap(a) - gap(b))[0], fib = gap(level) <= Math.log(1 + EVIDENCE_53.fib) + 1e-12;
      const q = s.rail ? position(x, y, s.rail, s.end) : null;
      const channel: Fit = q == null ? null : s.beyond && q > 1 + EVIDENCE_53.channel ? true : Math.abs(q - 1) <= EVIDENCE_53.channel;
      checks.push({ degree: node.degree, token: kid.token ?? "?", time: p[s.end].time, ratio, level, of: node.children[s.ref - 1].token ?? "?", fib, q, channel, fit: channel == null || channel === fib ? fib : null });
    }
  }
  return { checks, pass: checks.filter((c) => c.fit === true).length, fail: checks.filter((c) => c.fit === false).length, mixed: checks.filter((c) => c.fit == null).length };
}
function position(x: (number | undefined)[], y: number[], [a, b, c]: [number, number, number], e: number): number | null {
  const [xa, xb, xc, xe] = [x[a], x[b], x[c], x[e]];
  if (xa == null || xb == null || xc == null || xe == null || xb <= xa) return null;
  // Kéo đường quá xa hai điểm neo thì sai số nhỏ của neo thành sai số lớn.
  if ((xe - xb) / (xb - xa) > EVIDENCE_53.maxReach) return null;
  const base = (t: number) => y[a] + ((y[b] - y[a]) * (t - xa)) / (xb - xa), width = y[c] - base(xc);
  const q = (y[e] - base(xe)) / width;
  // Bề rộng phải cùng chiều với sóng: điểm giữa nằm sai phía đường nền thì không có kênh.
  return Number.isFinite(q) && width * (y[c] - y[a]) > 0 ? q : null;
}
