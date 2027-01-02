// T-342: số liệu HIỂN THỊ cho cốc tay cầm trên chart.
// Không phải nhận dạng: đường chữ U là minh hoạ hình dạng (không phải giá); "tay cầm tham khảo" chỉ tính khi bộ lọc báo
// "đang hình thành" và không sinh tín hiệu, kế hoạch lệnh hay sổ. Luật nhận dạng của bộ lọc (cupHandleV2.js) không đổi.
import type { OhlcvBar } from "../types";
import type { CupGeometry } from "./cupGeometry";

/** Ngưỡng hiển thị, lấy đúng hằng số đang có của bộ lọc (cupHandleV2.js: CH) — không dò tham số. */
export const REF_HANDLE = Object.freeze({ lipMin: 0.85, minBars: 5, maxBars: 25, maxDepth: 0.15 });

export interface ReferenceHandle {
  r: number; low: number; bars: number; depth: number;
  peak: number; trough: number; buy: number;
  /** Hai biên kênh tay cầm: hồi quy giá đóng cửa, dịch lên / xuống chạm giá cao nhất / thấp nhất. */
  top: [number, number]; bottom: [number, number];
  /** Dài hơn trần của bộ lọc. */
  tooLong: boolean;
}

/** Đỉnh cao nhất sau đáy cốc, đủ điều kiện làm môi phải, kèm nhịp lùi giống tay cầm. null = không có. */
export function referenceHandle(cup: CupGeometry, bars: readonly OhlcvBar[]): ReferenceHandle | null {
  if (cup.status !== "FORMING" || cup.handleLow) return null;
  const b = bars.findIndex((x) => x.date === cup.cupLow.date), t = bars.length - 1;
  if (b < 0) return null;
  let r = -1;
  for (let i = b + 1; i <= t; i++) if (r < 0 || bars[i].high >= bars[r].high) r = i;
  if (r < 0 || t - r < REF_HANDLE.minBars) return null;
  const peak = bars[r].high, L = cup.leftLip.price, B = cup.cupLow.price;
  let low = r + 1;
  for (let i = r + 2; i <= t; i++) if (bars[i].low < bars[low].low) low = i;
  const trough = bars[low].low, depth = (peak - trough) / peak;
  if (peak < L * REF_HANDLE.lipMin || depth > REF_HANDLE.maxDepth || trough < B + 0.5 * (L - B)) return null;
  const n = t - r + 1, mx = (n - 1) / 2, closes = bars.slice(r, t + 1).map((x) => x.close), my = closes.reduce((a, v) => a + v, 0) / n;
  let num = 0, den = 0;
  closes.forEach((v, k) => { num += (k - mx) * (v - my); den += (k - mx) ** 2; });
  const slope = den ? num / den : 0, fit = (k: number) => my + slope * (k - mx);
  let up = -Infinity, down = Infinity;
  for (let k = 0; k < n; k++) { up = Math.max(up, bars[r + k].high - fit(k)); down = Math.min(down, bars[r + k].low - fit(k)); }
  return {
    r, low, bars: t - r, depth: depth * 100, peak, trough, buy: peak + cup.tick,
    top: [fit(0) + up, fit(n - 1) + up], bottom: [fit(0) + down, fit(n - 1) + down], tooLong: t - r > REF_HANDLE.maxBars,
  };
}

/**
 * Đường chữ U: hai nửa parabol gặp nhau ở đáy (tiếp tuyến ngang), đi đúng qua môi trái, đáy và môi phải.
 * Một điểm cho mỗi nến trong [l, r]. Rỗng khi thứ tự chỉ số sai.
 */
export function uCurve(bars: readonly OhlcvBar[], l: number, b: number, r: number, left: number, bottom: number, right: number): { t: string; price: number }[] {
  if (!(l >= 0 && l < b && b < r && r < bars.length)) return [];
  const out: { t: string; price: number }[] = [];
  for (let k = l; k <= r; k++) {
    const u = k <= b ? (b - k) / (b - l) : (k - b) / (r - b);
    out.push({ t: bars[k].date, price: bottom + ((k <= b ? left : right) - bottom) * u * u });
  }
  return out;
}

/** Khối lượng trung bình một đoạn [from, to] (chỉ số nến, gồm hai đầu). */
export function avgVolume(bars: readonly OhlcvBar[], from: number, to: number): number | null {
  if (from < 0 || to < from || to >= bars.length) return null;
  let s = 0;
  for (let i = from; i <= to; i++) s += bars[i].volume;
  return s / (to - from + 1);
}
