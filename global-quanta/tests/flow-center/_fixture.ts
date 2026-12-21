// Chuỗi giả xác định (không dùng Date.now / Math.random) cho các test Trung tâm Dòng tiền v3.
import type { DailyBar } from "../../src/lib/flow-center/types";
export const dayStr = (i: number, start = Date.UTC(2024, 0, 2)) => new Date(start + i * 86_400_000).toISOString().slice(0, 10);
export function series(n: number, seed = 7, opts: { startPrice?: number; vol?: number; gapAt?: number; gapDays?: number } = {}): DailyBar[] {
  let x = opts.startPrice ?? 100, s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let off = 0;
  const out: DailyBar[] = [];
  for (let i = 0; i < n; i++) {
    if (opts.gapAt === i) off += opts.gapDays ?? 20;
    const o = x; x *= 1 + (rnd() - 0.5) * (opts.vol ?? 0.04);
    out.push({ date: dayStr(i + off), open: o, high: Math.max(o, x) * (1 + 0.004 * rnd()), low: Math.min(o, x) * (1 - 0.004 * rnd()), close: x, volume: 1_000_000 * (0.5 + rnd()) });
  }
  return out;
}
/** Bản sao CÔNG THỨC volatilityDaily (backend/src/market/tradingMatrix/features.js) cho realizedVol20 — chép nguyên văn để đối chiếu, không import backend. */
export function volatilityDailyRv20(bars: { close: number }[]): number | null {
  if (bars.length < 30) return null;
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const rets = bars.slice(-21).map((b, i, arr) => (i ? Math.log(b.close / arr[i - 1].close) : null)).filter((x): x is number => x != null);
  const sd = Math.sqrt(mean(rets.map((x) => x * x)) - mean(rets) ** 2);
  return Math.round(sd * Math.sqrt(252) * 100 * 10) / 10;
}
