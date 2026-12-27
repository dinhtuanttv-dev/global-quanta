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

/** Chuỗi giả (đồng) đi đủ 4 bước rồi hỏng; trả kèm chỉ số từng mốc. Giá trị giao dịch nền 20 tỷ mỗi phiên. */
export function fourSteps(): { bars: Bar[]; at: [number, number, number, number]; fail: number } {
  const rows: { c: number; hi: number; lo: number; vol: number }[] = [], add = (c: number, vol = 1, hi = c * 1.004, lo = c * 0.996) => { rows.push({ c, hi, lo, vol }); return rows.length - 1; };
  for (let i = 0; i < 270; i++) add(40_000 + (i % 2) * 100);
  for (let i = 1; i <= 60; i++) add(40_000 - i * 270); // về 23.800
  for (let i = 0; i < 25; i++) add(23_900 + (i % 2) * 50);
  const b1 = add(26_000, 3); // vượt TB50, giá trị gấp 3
  for (let i = 0; i < 12; i++) add(26_100 + (i % 3) * 100);
  const b2 = add(27_400, 2); // ra khỏi vùng hẹp
  for (let i = 1; i <= 60; i++) add(27_400 + i * 60);
  for (let i = 0; i < 25; i++) add(28_900 + (i % 2) * 50);
  const b3 = add(31_400, 2); // trên đỉnh 120 phiên
  const top = rows[b3].c;
  for (let i = 1; i <= 8; i++) add(top * (1 - i * 0.009));
  const b4 = add(top * 1.01, 2);
  for (let i = 0; i < 6; i++) add(top * (1.015 + i * 0.004));
  const fail = add(top * 0.9);
  for (let i = 0; i < 5; i++) add(top * 0.89);
  const ds = weekdays(rows.length, "2024-01-01");
  return { bars: rows.map((r, i) => { const c = Math.round(r.c); return { date: ds[i], open: Math.round(rows[i - 1]?.c ?? c), high: Math.round(Math.max(r.hi, rows[i - 1]?.c ?? c)), low: Math.round(Math.min(r.lo, rows[i - 1]?.c ?? c)), close: c, volume: Math.round((r.vol * 2e10) / c) }; }), at: [b1, b2, b3, b4], fail };
}
