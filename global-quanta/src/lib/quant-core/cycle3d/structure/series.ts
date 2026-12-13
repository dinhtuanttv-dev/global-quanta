// @gq/quant-core · Chu kỳ 3D — chuỗi nền. Cùng quy ước với mtf3/series (EMA hạt giống SMA, ATR Wilder) nhưng chịu được NaN ở đầu chuỗi
// và tự chứa để module không phụ thuộc mtf/align. Mọi giá trị tại t chỉ dùng dữ liệu ≤ t.
import type { Bar } from "../../math";

/** SMA trượt; NaN khi cửa sổ chưa đủ `period` giá trị hữu hạn liên tiếp. */
export function sma(values: number[], period: number): number[] {
  const n = values.length, out = new Array<number>(n).fill(NaN);
  let s = 0, run = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) { s = 0; run = 0; continue; }
    s += v; run++;
    if (run > period) s -= values[i - period];
    if (run >= period) out[i] = s / period;
  }
  return out;
}

/** EMA hạt giống = SMA `period` giá trị hữu hạn đầu tiên; NaN trước đó. Gặp NaN giữa chuỗi thì khởi động lại. */
export function ema(values: number[], period: number): number[] {
  const n = values.length, out = new Array<number>(n).fill(NaN), k = 2 / (period + 1);
  let e = NaN, run = 0, s = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) { e = NaN; run = 0; s = 0; continue; }
    if (run < period) {
      s += v; run++;
      if (run === period) { e = s / period; out[i] = e; }
      continue;
    }
    e = v * k + e * (1 - k);
    out[i] = e;
  }
  return out;
}

/** ATR Wilder; hạt giống = TB true range `period` nến đầu. */
export function atr(bars: Bar[], period = 14): number[] {
  const n = bars.length, out = new Array<number>(n).fill(NaN);
  if (n < period) return out;
  const tr = bars.map((b, i) => (i === 0 ? b.high - b.low
    : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close))));
  let a = 0;
  for (let i = 0; i < period; i++) a += tr[i];
  a /= period;
  out[period - 1] = a;
  for (let i = period; i < n; i++) { a = (a * (period - 1) + tr[i]) / period; out[i] = a; }
  return out;
}

/** Cực đại / cực tiểu trượt `period` phần tử (gồm t); NaN khi chưa đủ `minPeriods`. */
export function rollingMax(values: number[], period: number, minPeriods = period): number[] {
  return values.map((_, i) => {
    let m = -Infinity, c = 0;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) if (Number.isFinite(values[j])) { c++; if (values[j] > m) m = values[j]; }
    return c >= minPeriods ? m : NaN;
  });
}
export function rollingMin(values: number[], period: number, minPeriods = period): number[] {
  return values.map((_, i) => {
    let m = Infinity, c = 0;
    for (let j = Math.max(0, i - period + 1); j <= i; j++) if (Number.isFinite(values[j])) { c++; if (values[j] < m) m = values[j]; }
    return c >= minPeriods ? m : NaN;
  });
}

/**
 * Hạng phân vị trượt đổi về [−1, 1]: 2 × (tỉ lệ giá trị trong cửa sổ ≤ x_t, GỒM chính x_t) − 1.
 * Cửa sổ `window` phần tử gần nhất; cần ≥ `minPeriods` giá trị hữu hạn (chưa đủ 3 năm thì dùng toàn bộ lịch sử có được).
 */
export function rankPct(values: number[], window: number, minPeriods: number): number[] {
  return values.map((x, i) => {
    if (!Number.isFinite(x)) return NaN;
    let le = 0, c = 0;
    for (let j = Math.max(0, i - window + 1); j <= i; j++) {
      const v = values[j];
      if (!Number.isFinite(v)) continue;
      c++;
      if (v <= x) le++;
    }
    return c >= minPeriods ? (2 * le) / c - 1 : NaN;
  });
}

/** Khoá tuần ISO "YYYY-Www" (tuần chứa thứ Năm). Nhận "YYYY-MM-DD" hoặc ISO datetime. */
export function isoWeekKey(date: string): string {
  const d = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)));
  const day = (d.getUTCDay() + 6) % 7; // thứ Hai = 0
  d.setUTCDate(d.getUTCDate() - day + 3); // thứ Năm của tuần
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Gộp nến ngày thành nến tuần (ngày của nến tuần = phiên cuối). Trả kèm chỉ số phiên cuối và số phiên của mỗi tuần. */
export function weeklyBars(daily: Bar[]): { bars: Bar[]; lastDay: number[]; nDays: number[] } {
  const bars: Bar[] = [], lastDay: number[] = [], nDays: number[] = [];
  let cur = "";
  daily.forEach((b, i) => {
    const k = isoWeekKey(b.date), last = bars[bars.length - 1];
    if (k !== cur || !last) { bars.push({ ...b }); lastDay.push(i); nDays.push(1); cur = k; return; }
    last.high = Math.max(last.high, b.high); last.low = Math.min(last.low, b.low);
    last.close = b.close; last.volume += b.volume; last.date = b.date;
    lastDay[lastDay.length - 1] = i; nDays[nDays.length - 1]++;
  });
  return { bars, lastDay, nDays };
}

/** Số ngày lịch giữa hai chuỗi ngày "YYYY-MM-DD". */
export function daysBetween(a: string, b: string): number {
  const t = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86400000);
}

export const tanh = (x: number) => Math.tanh(x);
export const finite = (...xs: number[]) => xs.every((x) => Number.isFinite(x));
