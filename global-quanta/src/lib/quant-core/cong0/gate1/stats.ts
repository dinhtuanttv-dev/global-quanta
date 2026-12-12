// Cổng 1 · thống kê: bootstrap theo khối thời gian (cụm theo ngày, khối 20 phiên, 2.000 lần), BH, MDE.
import { mulberry32 } from "../synthetic";

export interface Obs { date: string; value: number }

const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
export const quantile = (sorted: readonly number[], q: number) => {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
};

/**
 * Bootstrap theo khối: gom quan sát theo ngày (sự kiện cùng ngày tương quan), chia lịch ngày có sự kiện thành các khối liên tiếp
 * `blockLen` phiên của lịch chung `calendar`, rút lại khối có hoàn lại. Trả về phân phối của trung bình theo sự kiện.
 */
export function blockBootstrap(obs: readonly Obs[], calendar: readonly string[], opts: { blockLen?: number; reps?: number; seed?: number } = {}): number[] {
  const blockLen = opts.blockLen ?? 20, reps = opts.reps ?? 2000, rnd = mulberry32(opts.seed ?? 20261211);
  const pos = new Map(calendar.map((d, i) => [d.slice(0, 10), i]));
  const blocks = new Map<number, number[]>();
  for (const o of obs) {
    const i = pos.get(o.date.slice(0, 10));
    if (i === undefined) continue;
    const k = Math.floor(i / blockLen);
    if (!blocks.has(k)) blocks.set(k, []);
    blocks.get(k)!.push(o.value);
  }
  const bl = [...blocks.values()];
  if (!bl.length) return [];
  const out: number[] = [];
  for (let r = 0; r < reps; r++) {
    let s = 0, n = 0;
    for (let j = 0; j < bl.length; j++) { const b = bl[Math.floor(rnd() * bl.length)]; for (const v of b) { s += v; n++; } }
    out.push(n ? s / n : NaN);
  }
  return out.sort((a, b) => a - b);
}

export interface Ci { point: number; lo: number; hi: number; se: number; n: number; blocks: number }
export function bootstrapCi(obs: readonly Obs[], calendar: readonly string[], level = 0.9, opts: { blockLen?: number; reps?: number; seed?: number } = {}): Ci {
  const dist = blockBootstrap(obs, calendar, opts);
  const a = (1 - level) / 2;
  const m = mean(dist);
  const se = Math.sqrt(dist.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, dist.length - 1));
  const blocks = new Set(obs.map((o) => Math.floor((calendar.indexOf(o.date.slice(0, 10))) / (opts.blockLen ?? 20)))).size;
  return { point: mean(obs.map((o) => o.value)), lo: quantile(dist, a), hi: quantile(dist, 1 - a), se, n: obs.length, blocks };
}

/** p hai phía cho "trung bình = 0" từ phân phối bootstrap đã dời tâm. */
export function bootstrapP(obs: readonly Obs[], calendar: readonly string[], opts: { blockLen?: number; reps?: number; seed?: number } = {}): number {
  const pt = mean(obs.map((o) => o.value));
  const dist = blockBootstrap(obs.map((o) => ({ date: o.date, value: o.value - pt })), calendar, opts);
  if (!dist.length || !Number.isFinite(pt)) return 1;
  const extreme = dist.filter((x) => Math.abs(x) >= Math.abs(pt)).length;
  return (extreme + 1) / (dist.length + 1);
}

/** Benjamini–Hochberg: trả về cờ bác bỏ và p đã hiệu chỉnh (q-value) theo đúng thứ tự đầu vào. */
export function benjaminiHochberg(ps: readonly number[], q = 0.1): { reject: boolean[]; adjusted: number[] } {
  const m = ps.length, idx = ps.map((p, i) => [p, i] as const).sort((a, b) => a[0] - b[0]);
  const adj = new Array<number>(m).fill(1);
  let minSoFar = 1;
  for (let k = m - 1; k >= 0; k--) { const [p, i] = idx[k]; minSoFar = Math.min(minSoFar, (p * m) / (k + 1)); adj[i] = Math.min(1, minSoFar); }
  return { reject: adj.map((a) => a <= q), adjusted: adj };
}

/** MDE cho kiểm một phía ở mức 5% (cận dưới CI 90%) và lực 80%: (z₀.₉₅ + z₀.₈) × SE. */
export const Z95 = 1.6448536269514722, Z80 = 0.8416212335729143;
export const mde = (se: number) => (Z95 + Z80) * se;
