// @gq/quant-core · Nền giá — sau phá vỡ và lúc thoát lệnh (T-270). Hàm thuần, chỉ dùng nến được đưa vào. Là phép đếm trên giá đã có, không dự báo.
// Quy ước chung: mua phiên T, hàng về chiều T+2; cùng cách với phép đo 465 lần phá vỡ (docs/mtf-nen-gia/ra-soat-T269.md).
import type { Bar } from "../math";
import type { PlanSeries } from "./birth";

export const RACE = Object.freeze({ up: 0.2, down: 0.08, bars: 60 });
/** up / down = mốc chạm trước; none = hết 60 phiên chưa chạm; live = đang chạy; wait = chưa có phiên sau phá vỡ để tính giá mua. */
export type RaceState = "up" | "down" | "none" | "live" | "wait";
export interface Race {
  state: RaceState; /** Phiên phá vỡ. */ from: number; /** Mở cửa phiên sau phá vỡ. */ entry: number | null; /** Phiên kết thúc hoặc phiên cuối. */ end: number; /** Số phiên từ phá vỡ. */ bars: number;
  /** Đóng cửa so với giá mua theo phiên, phần tử 0 = phá vỡ; phần tử cuối ghi ở mốc nếu giá chỉ chạm trong phiên. */ path: number[]; hi: number; lo: number;
}
/** Từ phiên phá vỡ `i`: +20% hay −8% trước, chỉ xét từ phiên bán được (T+2 của phiên mua). Cùng phiên chạm cả hai -> tính −8%. */
export function raceOf(bars: readonly Bar[], i: number): Race {
  if (i + 1 >= bars.length) return { state: "wait", from: i, entry: null, end: i, bars: 0, path: [0], hi: 0, lo: 0 };
  const e = bars[i + 1].open, last = Math.min(bars.length - 1, i + RACE.bars), path = [0];
  let hi = -Infinity, lo = Infinity;
  for (let j = i + 1; j <= last; j++) {
    const c = bars[j].close / e - 1, h = bars[j].high / e - 1, l = bars[j].low / e - 1, can = j >= i + 3, state: RaceState | null = can && bars[j].low <= e * (1 - RACE.down) ? "down" : can && bars[j].high >= e * (1 + RACE.up) ? "up" : null;
    hi = Math.max(hi, h); lo = Math.min(lo, l);
    path.push(state === "up" ? Math.max(RACE.up, c) : state === "down" ? Math.min(-RACE.down, c) : c);
    if (state) return { state, from: i, entry: e, end: j, bars: j - i, path, hi, lo };
  }
  return { state: last === i + RACE.bars ? "none" : "live", from: i, entry: e, end: last, bars: last - i, path, hi, lo };
}

export interface ExitClock {
  /** Phiên mua. */ from: number; /** Phiên đầu tiên bán được (chiều T+2); có thể nằm ngoài dữ liệu. */ free: number;
  /** Mức bán dùng cho từng phiên từ `from` (chỉ nâng); dừng ở phiên thủng. */ stops: number[];
  /** Phiên đóng cửa dưới mức bán. */ hit: number | null; /** Thủng khi hàng chưa về. */ locked: boolean;
  /** Phiên bán được sau khi thủng; có thể nằm ngoài dữ liệu. */ sell: number | null; /** Giá bán được: mở cửa phiên đó, riêng T+2 lấy đóng cửa vì chiều hàng mới về. null = chưa tới. */ out: number | null;
}
/** Cùng quy tắc thủng và nâng mức với trackLot (birth.ts). `plan` null = mức cố định. */
export function exitClock(bars: readonly Bar[], from: number, stop0: number, plan: PlanSeries | null = null): ExitClock {
  const free = from + 2, stops: number[] = [];
  let stop = stop0;
  for (let i = from; i < bars.length; i++) {
    stops.push(stop);
    if (bars[i].close < stop) { const sell = Math.max(i + 1, free), b = bars[sell]; return { from, free, stops, hit: i, locked: i < free, sell, out: b ? (sell === free ? b.close : b.open) : null }; }
    const p = plan?.[i];
    if (p != null && p > stop) stop = p;
  }
  return { from, free, stops, hit: null, locked: false, sell: null, out: null };
}

export interface LockRow { hits: number; n: number }
export interface LockRisk { n: number; pct: (LockRow & { pct: number })[]; /** Mức cắt lỗ tham chiếu của tối hôm trước; bỏ ngày không có mức hoặc mở cửa đã ở dưới mức. */ ref: LockRow; /** Mở cửa phiên mua tới đóng cửa T+2: ngưỡng 5% xấu nhất và lần xấu nhất. */ bad: number; worst: number }
/** Mua thử ở giá mở cửa của `look` phiên gần nhất: đóng cửa dưới mức bán ngay phiên mua hoặc phiên sau, lúc hàng còn khoá. */
export function lockRisk(bars: readonly Bar[], pcts: readonly number[], ref: PlanSeries, round: (p: number) => number, look = 250): LockRisk | null {
  const end = bars.length - 3, start = end - look + 1;
  if (start < 1) return null;
  const low = (t: number) => Math.min(bars[t].close, bars[t + 1].close), pct = pcts.map((p) => ({ pct: p, hits: 0, n: look })), r = { hits: 0, n: 0 }, moves: number[] = [];
  for (let t = start; t <= end; t++) {
    const o = bars[t].open, s = ref[t - 1];
    for (const x of pct) if (low(t) < round(o * (1 - x.pct / 100))) x.hits++;
    if (s != null && s < o) { r.n++; if (low(t) < s) r.hits++; }
    moves.push(bars[t + 2].close / o - 1);
  }
  moves.sort((a, b) => a - b);
  return { n: look, pct, ref: r, bad: moves[Math.floor(look * 0.05)], worst: moves[0] };
}
