// Dữ liệu dùng chung cho các bài kiểm của module Nền giá (không được import từ mã chạy thật).
import type { Bar } from "../math";
import FPT_RAW from "./__fixtures__/FPT.json";
import MRNA_RAW from "./__fixtures__/MRNA.json";

const load = (raw: { bars: (string | number)[][] }): Bar[] => raw.bars.map(([date, open, high, low, close, volume]) => ({ date: date as string, open: open as number, high: high as number, low: low as number, close: close as number, volume: volume as number }));
export const MRNA = load(MRNA_RAW), FPT = load(FPT_RAW);
/** Ngày trong ảnh mẫu. */
export const PICTURE_DAY = "2026-12-18";
export const upTo = (bars: Bar[], date: string): Bar[] => bars.filter((b) => b.date <= date);

/** Ngày làm việc liên tiếp từ `from`. */
export function weekdays(n: number, from = "2020-01-06"): string[] {
  const out: string[] = [];
  for (let t = Date.parse(from); out.length < n; t += 864e5) { const d = new Date(t).getUTCDay(); if (d !== 0 && d !== 6) out.push(new Date(t).toISOString().slice(0, 10)); }
  return out;
}

/** Nến từ chuỗi giá đóng cửa: cao / thấp cách đóng cửa ±0,5%, mở = đóng hôm trước. */
export function fromCloses(closes: number[], from?: string, volume = 1000): Bar[] {
  const ds = weekdays(closes.length, from);
  return closes.map((c, i) => { const o = closes[i - 1] ?? c; return { date: ds[i], open: o, high: Math.max(o, c) * 1.005, low: Math.min(o, c) * 0.995, close: c, volume }; });
}

export function walk(n: number, seed = 7, drift = 0.0006, vol = 0.018): Bar[] {
  let s = seed, p = 100;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return weekdays(n, "2004-01-05").map((date) => {
    const open = p, close = p * (1 + drift + vol * (rnd() + rnd() + rnd() - 1.5));
    p = close;
    return { date, open, high: Math.max(open, close) * (1 + rnd() * 0.01), low: Math.min(open, close) * (1 - rnd() * 0.01), close, volume: Math.round(1e5 * (0.5 + rnd() * 2)) };
  });
}
