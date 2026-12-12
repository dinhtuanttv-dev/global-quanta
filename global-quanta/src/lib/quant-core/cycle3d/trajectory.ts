// @gq/quant-core · cycle3d v1.3 — quỹ đạo 3D trung thực với giá (bản sửa của mô hình 3D, mẫu giao diện v1.3):
//   X = tuần (chỉ nến tuần ĐÃ ĐÓNG), Y = % giá đóng cửa tuần so MA30 tuần, Z = độ dốc MA30 (%/tuần, trung bình 10 tuần).
// Ba con số đều đọc lại được trên biểu đồ giá, không có trục "tiến trình chu kỳ" suy diễn. Nhân quả: điểm của tuần k chỉ dùng nến ≤ tuần k.
import type { Bar } from "../math";
import { aggregate, closedIndex } from "../mtf3/series";

/** o, h, l: mở / cao / thấp của nến tuần (để vẽ nến đồng bộ và đánh dấu đỉnh đáy swing). Bản Gateway cũ không gửi: giao diện tự bỏ phần nến. */
export interface TrajPoint { date: string; open?: number; high?: number; low?: number; close: number; ma30: number; y: number; z: number; q: "TREN_LEN" | "TREN_XUONG" | "DUOI_LEN" | "DUOI_XUONG" }
export interface Trajectory { weeks: number; lastClosed: string | null; points: TrajPoint[] }

const r = (x: number, k: number) => Math.round(x * 10 ** k) / 10 ** k;

/** Quỹ đạo `weeks` tuần đã đóng gần nhất. Tuần chưa đủ 40 nến tuần (MA30 + 10 tuần dốc) bị bỏ. */
export function trajectory3d(daily: readonly Bar[], o: { weeks?: number; maLen?: number; slopeLen?: number } = {}): Trajectory {
  const weeks = o.weeks ?? 104, L = o.maLen ?? 30, S = o.slopeLen ?? 10;
  if (!daily.length) return { weeks, lastClosed: null, points: [] };
  const wk = aggregate(daily as Bar[], "W"), wIdx = closedIndex(daily as Bar[], wk, "W");
  const last = wIdx[daily.length - 1];
  if (last < 0) return { weeks, lastClosed: null, points: [] };
  const ma = new Array<number | null>(last + 1).fill(null);
  let sum = 0;
  for (let i = 0; i <= last; i++) { sum += wk[i].close; if (i >= L) sum -= wk[i - L].close; if (i >= L - 1) ma[i] = sum / L; }
  const pts: TrajPoint[] = [];
  for (let i = Math.max(0, last - weeks + 1); i <= last; i++) {
    const m = ma[i], m0 = i - S >= 0 ? ma[i - S] : null;
    if (m == null || m0 == null || !(m > 0) || !(m0 > 0)) continue;
    const y = (wk[i].close / m - 1) * 100, z = ((m / m0 - 1) / S) * 100;
    pts.push({ date: wk[i].date.slice(0, 10), open: wk[i].open, high: wk[i].high, low: wk[i].low, close: wk[i].close, ma30: r(m, 4), y: r(y, 3), z: r(z, 4), q: y >= 0 ? (z >= 0 ? "TREN_LEN" : "TREN_XUONG") : (z >= 0 ? "DUOI_LEN" : "DUOI_XUONG") });
  }
  return { weeks, lastClosed: wk[last].date.slice(0, 10), points: pts };
}
