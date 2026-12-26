// T-253 (cờ taSeason) — MÙA VỤ trên chart: đường đi TRUNG VỊ của giá từ đầu năm, theo 5 năm và 10 năm trước đó. Hàm thuần, không I/O.
//   - Mỗi năm một đường: % thay đổi so với giá đóng cửa phiên cuối của năm trước, tại từng ngày dương lịch (ngày không giao dịch giữ giá phiên trước).
//   - Lịch 366 ô: 29/02 có ô riêng; năm thường lấy giá phiên gần nhất trước đó, nên các ngày sau tháng 2 của mọi năm thẳng hàng.
//   - KHÔNG NHÌN TRƯỚC: đường vẽ cho năm Y chỉ dùng N năm trọn vẹn gần nhất TRƯỚC năm Y. Kéo chart về quá khứ, đường là thứ người xem LÚC ĐÓ có được.
//   - Chỉ tính năm trọn vẹn: có giá cuối năm trước (từ 20/12), có giá tới cuối năm (từ 20/12) và ít nhất 200 phiên. Năm niêm yết dở bị bỏ.
//   - MÔ TẢ: kiểm định mùa vụ theo tháng của dự án (SEAS-prereg-v2) không đạt. 5 hay 10 mẫu là rất ít: luôn kèm số năm và khoảng 25–75%.
import type { Timeframe } from "../TimeframeController";

export interface SeasonBar { date: string; close: number }
export const SEASON_SPANS = [5, 10] as const;
export type SeasonSpan = (typeof SEASON_SPANS)[number];
export const SLOTS = 366;
/** Dưới mức này không vẽ đường (trung vị của 1–2 năm không phải mùa vụ). */
export const MIN_YEARS = 3;
const MIN_SESSIONS = 200, YEAR_END_FROM = "12-20";
const CUM = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

/** Ô trong lịch 366 ngày của "YYYY-MM-DD…" (0 = 01/01, 59 = 29/02, 365 = 31/12). */
export const slotOf = (date: string): number => CUM[Number(date.slice(5, 7)) - 1] + Number(date.slice(8, 10)) - 1;
export const yearOf = (date: string): number => Number(date.slice(0, 4));

export interface YearCurve { year: number; /** ln(giá / giá cuối năm trước) theo ô; ô trước phiên đầu năm = 0. */ log: Float64Array; sessions: number }

/** Các năm TRỌN VẸN của chuỗi giá (tăng dần theo ngày). `asOf`: năm của ngày này trở đi coi là chưa kết thúc. */
export function yearCurves(bars: readonly SeasonBar[], asOf: string): Map<number, YearCurve> {
  const byYear = new Map<number, SeasonBar[]>();
  for (const b of bars) {
    if (!(b.close > 0) || !/^\d{4}-\d{2}-\d{2}/.test(b.date) || b.date > asOf) continue;
    const y = yearOf(b.date);
    if (!byYear.has(y)) byYear.set(y, []);
    byYear.get(y)!.push(b);
  }
  const out = new Map<number, YearCurve>(), current = yearOf(asOf);
  for (const [y, list] of byYear) {
    const prev = byYear.get(y - 1), base = prev?.[prev.length - 1], last = list[list.length - 1];
    if (y >= current || !base || base.date.slice(5, 10) < YEAR_END_FROM || last.date.slice(5, 10) < YEAR_END_FROM || list.length < MIN_SESSIONS) continue;
    const log = new Float64Array(SLOTS);
    let v = 0, i = 0;
    for (let s = 0; s < SLOTS; s++) {
      while (i < list.length && slotOf(list[i].date) <= s) { v = Math.log(list[i].close / base.close); i++; }
      log[s] = v;
    }
    out.set(y, { year: y, log, sessions: list.length });
  }
  return out;
}

export interface SeasonCurve {
  span: SeasonSpan;
  /** Các năm thật sự dùng (tăng dần). */ years: number[];
  /** % từ đầu năm theo ô: trung vị, phần tư 25 và 75. */ mid: Float64Array; lo: Float64Array; hi: Float64Array;
  /** Số năm đang TĂNG so với đầu năm tại ô đó. */ up: Uint8Array;
}
const quantileSorted = (xs: Float64Array | number[], p: number) => { const k = (xs.length - 1) * p, i = Math.floor(k); return xs[i] + (xs[Math.min(xs.length - 1, i + 1)] - xs[i]) * (k - i); };

/**
 * `span` năm trọn vẹn gần nhất trước `target`, lùi quá đúng một năm nếu thiếu: cuối tháng 12, đường của năm sau dùng N năm đã xong vì năm nay
 * chưa đóng. Không lùi xa hơn, để "5 năm" không lặng lẽ thành dữ liệu của mười năm trước.
 */
export function pickYears(curves: ReadonlyMap<number, YearCurve>, target: number, span: number): YearCurve[] {
  const out: YearCurve[] = [];
  for (let y = target - 1; y >= target - span - 1 && out.length < span; y--) { const c = curves.get(y); if (c) out.unshift(c); }
  return out;
}

/** Đường mùa vụ cho năm `target` từ tối đa `span` năm trước nó. null khi có dưới MIN_YEARS năm trọn vẹn. */
export function seasonCurve(curves: ReadonlyMap<number, YearCurve>, target: number, span: SeasonSpan, detrend = false): SeasonCurve | null {
  const picked = pickYears(curves, target, span);
  const n = picked.length;
  if (n < MIN_YEARS) return null;
  const mid = new Float64Array(SLOTS), lo = new Float64Array(SLOTS), hi = new Float64Array(SLOTS), up = new Uint8Array(SLOTS), xs = new Float64Array(n);
  for (let s = 0; s < SLOTS; s++) {
    let u = 0;
    for (let j = 0; j < n; j++) {
      // Bỏ xu hướng năm: trừ đường thẳng từ 0 tới mức cả năm của CHÍNH năm đó -> chỉ còn đoạn nào nhanh / chậm hơn nhịp chung.
      const v = picked[j].log[s] - (detrend ? (picked[j].log[SLOTS - 1] * (s + 1)) / SLOTS : 0);
      if (v > 0) u++;
      xs[j] = v;
    }
    xs.sort();
    mid[s] = Math.expm1(quantileSorted(xs, 0.5)) * 100; lo[s] = Math.expm1(quantileSorted(xs, 0.25)) * 100; hi[s] = Math.expm1(quantileSorted(xs, 0.75)) * 100;
    up[s] = u;
  }
  return { span, years: picked.map((c) => c.year), mid, lo, hi, up };
}

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Ngày mà một nến ĐẠI DIỆN: nến tuần (gắn Thứ Hai) -> Thứ Sáu; nến tháng -> ngày cuối tháng; còn lại chính ngày đó. */
export function seasonDate(tf: Timeframe, date: string): string {
  const d = date.slice(0, 10);
  if (tf === "W") return iso(Date.parse(`${d}T00:00:00Z`) + 4 * DAY);
  if (tf === "M") { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return iso(Date.UTC(y, m, 0)); }
  return d;
}

export interface SeasonPoint { /** Vị trí nến trên trục (nến tương lai nối tiếp sau nến cuối). */ i: number; date: string; year: number; mid: number; lo: number; hi: number }
export interface SeasonLine { span: SeasonSpan; /** Giá trị theo từng nến của chart. */ values: (number | null)[]; points: SeasonPoint[]; /** Đường của năm hiện tại (năm của nến cuối). */ current: SeasonCurve | null }
export interface SeasonSeries { lines: SeasonLine[]; /** Các năm trọn vẹn có trong lịch sử. */ years: number[] }

/** Đường mùa vụ trên trục nến của chart + các ngày tương lai (`future`) để vẽ tiếp sang phải nến cuối. */
export function seasonSeries(bars: readonly SeasonBar[], dates: readonly string[], future: readonly string[], tf: Timeframe, asOf: string, opts: { spans: readonly SeasonSpan[]; detrend?: boolean }): SeasonSeries {
  const curves = yearCurves(bars, asOf), years = [...curves.keys()].sort((a, b) => a - b);
  const lines = opts.spans.map((span): SeasonLine => {
    const memo = new Map<number, SeasonCurve | null>();
    const of = (y: number) => { if (!memo.has(y)) memo.set(y, seasonCurve(curves, y, span, opts.detrend)); return memo.get(y)!; };
    const points: SeasonPoint[] = [], values: (number | null)[] = [];
    const add = (date: string, i: number, keep: boolean) => {
      const d = seasonDate(tf, date), y = yearOf(d), c = of(y), s = slotOf(d);
      if (keep) values.push(c ? c.mid[s] : null);
      if (c) points.push({ i, date, year: y, mid: c.mid[s], lo: c.lo[s], hi: c.hi[s] });
    };
    dates.forEach((d, i) => add(d, i, true));
    // Chỉ vẽ tới hết năm sau: xa hơn thì năm nền lặp lại, không thêm thông tin.
    const limit = `${yearOf(asOf) + 1}-12-31`;
    future.forEach((d, k) => { if (d <= limit) add(d, dates.length + k, false); });
    return { span, values, points, current: dates.length ? of(yearOf(seasonDate(tf, dates[dates.length - 1]))) : null };
  });
  return { lines, years };
}

export interface MonthStat { month: number; /** Số năm có số liệu tháng này. */ n: number; up: number; /** Trung vị % của tháng. */ mid: number; min: number; max: number }
/**
 * Lợi suất trong THÁNG `month` của tối đa `span` năm trọn vẹn trước `target` (cuối tháng trước -> cuối tháng này), cùng các năm với đường vẽ.
 * null khi có dưới MIN_YEARS năm.
 */
export function monthStat(curves: ReadonlyMap<number, YearCurve>, target: number, span: SeasonSpan, month: number): MonthStat | null {
  const a = month === 1 ? -1 : CUM[month - 1] - 1, b = month === 12 ? SLOTS - 1 : CUM[month] - 1;
  const xs = pickYears(curves, target, span).map((c) => Math.expm1(c.log[b] - (a < 0 ? 0 : c.log[a])) * 100);
  if (xs.length < MIN_YEARS) return null;
  xs.sort((p, q) => p - q);
  return { month, n: xs.length, up: xs.filter((x) => x > 0).length, mid: quantileSorted(xs, 0.5), min: xs[0], max: xs[xs.length - 1] };
}
