// Dữ liệu GIẢ LẬP chỉ để kiểm mã (không dùng để kết luận về thị trường).
import type { Bar } from "../../../math";
import { rng } from "../model";

/** Ngày giao dịch liên tiếp (bỏ thứ Bảy, Chủ nhật) bắt đầu từ `start`. */
export function tradingDays(start: string, n: number): string[] {
  const out: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  while (out.length < n) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Chuỗi giá từ các đoạn: mỗi đoạn [số phiên, lợi suất trôi mỗi phiên, biến động, hệ số KL]. */
export function pathBars(segments: [number, number, number, number][], seed = 1, start = "2015-01-05", p0 = 50): Bar[] {
  const r = rng(seed), n = segments.reduce((s, x) => s + x[0], 0), dates = tradingDays(start, n);
  const bars: Bar[] = [];
  let c = p0, i = 0;
  for (const [len, drift, vol, vmul] of segments) {
    for (let k = 0; k < len; k++, i++) {
      const g = (r() + r() + r() - 1.5) * 2 * vol;
      const o = c, close = Math.max(0.5, c * (1 + drift + g));
      const hi = Math.max(o, close) * (1 + r() * vol), lo = Math.min(o, close) * (1 - r() * vol);
      bars.push({ date: dates[i], open: o, high: hi, low: lo, close, volume: Math.round(1e6 * vmul * (0.7 + 0.6 * r())) });
      c = close;
    }
  }
  return bars;
}

/** Một chu kỳ trọn vẹn: giảm (4) → nền (1) → bứt nền có khối lượng → tăng (2) → đỉnh (3) → giảm (4). */
export function cycleBars(seed = 1): Bar[] {
  return pathBars([
    [260, 0.0012, 0.008, 1], // khởi động: tăng nhẹ
    [260, -0.0022, 0.012, 1.2], // giảm
    [200, 0, 0.01, 0.7], // nền đi ngang, KL cạn
    [10, 0.012, 0.01, 3], // bứt nền KL lớn
    [300, 0.0025, 0.01, 1.1], // tăng
    [150, 0, 0.012, 1.3], // đỉnh đi ngang
    [200, -0.0025, 0.012, 1.2], // giảm
  ], seed);
}

export const flatIndex = (bars: Bar[], seed = 99): Bar[] => {
  const r = rng(seed);
  let c = 1000;
  return bars.map((b) => { c *= 1 + (r() - 0.5) * 0.004; return { date: b.date, open: c, high: c * 1.003, low: c * 0.997, close: c, volume: 1e8 }; });
};
