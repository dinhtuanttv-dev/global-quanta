// T-253 (cờ taSeason) — MÙA VỤ: đường giá từng năm, đưa về cùng gốc và chồng theo lịch, rồi tìm VÙNG TƯƠNG ĐỒNG (khoảng thời gian trong năm mà các
// năm đi cùng chiều). Hàm thuần, không I/O.
//   - Gốc chung: % thay đổi so với giá đóng cửa phiên cuối của NĂM TRƯỚC đó, tại từng ngày dương lịch (ngày nghỉ giữ giá phiên trước).
//   - Lịch 366 ô: 29/02 có ô riêng; năm thường lấy giá phiên gần nhất trước đó, nên các ngày sau tháng 2 của mọi năm thẳng hàng.
//   - Chế độ 5 / 10 năm = đúng 5 / 10 năm dương lịch ngay trước năm hiện tại. Năm thiếu dữ liệu thì bỏ và nói rõ, không lấy năm xa hơn bù vào.
//   - MÔ TẢ quá khứ: 5 hay 10 mẫu là rất ít nên vùng tương đồng cũng xuất hiện trên chuỗi ngẫu nhiên. `zoneNull` đo mức đó cho chính mã đang xem.
export interface SeasonBar { date: string; close: number }
export type SeasonMode = 5 | 10;
export const SLOTS = 366;
const MIN_SESSIONS = 200, YEAR_END_FROM = "12-20";
const CUM = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

/** Ô trong lịch 366 ngày của "YYYY-MM-DD…" (0 = 01/01, 59 = 29/02, 365 = 31/12). */
export const slotOf = (date: string): number => CUM[Number(date.slice(5, 7)) - 1] + Number(date.slice(8, 10)) - 1;
export const yearOf = (date: string): number => Number(date.slice(0, 4));
/** Ô -> tháng, ngày. */
export function monthDay(slot: number): { m: number; d: number } { let m = 11; while (CUM[m] > slot) m--; return { m: m + 1, d: slot - CUM[m] + 1 }; }
const p2 = (n: number) => String(n).padStart(2, "0");
/** Ô -> ngày thật trong năm `year` (29/02 của năm thường -> 28/02). */
export function slotDate(slot: number, year: number): string {
  const { m, d } = monthDay(slot), leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${year}-${p2(m)}-${p2(m === 2 && d === 29 && !leap ? 28 : d)}`;
}
export const slotText = (slot: number): string => { const { m, d } = monthDay(slot); return `${p2(d)}/${p2(m)}`; };

export interface YearCurve { year: number; /** ln(giá / giá cuối năm trước) theo ô; ô trước phiên đầu năm = 0. */ log: Float64Array; /** Ô cuối có dữ liệu (năm trọn vẹn = 365). */ last: number }

function curveOf(year: number, list: readonly SeasonBar[], base: number, last: number): YearCurve {
  const log = new Float64Array(SLOTS);
  let v = 0, i = 0;
  for (let s = 0; s < SLOTS; s++) {
    while (i < list.length && slotOf(list[i].date) <= s) { v = Math.log(list[i].close / base); i++; }
    log[s] = v;
  }
  return { year, log, last };
}
function groupByYear(bars: readonly SeasonBar[]): Map<number, SeasonBar[]> {
  const out = new Map<number, SeasonBar[]>();
  for (const b of bars) {
    if (!(b.close > 0) || !/^\d{4}-\d{2}-\d{2}/.test(b.date)) continue;
    const y = yearOf(b.date);
    if (!out.has(y)) out.set(y, []);
    out.get(y)!.push(b);
  }
  return out;
}
const baseOf = (prev: SeasonBar[] | undefined): number | null => { const b = prev?.[prev.length - 1]; return b && b.date.slice(5, 10) >= YEAR_END_FROM ? b.close : null; };

/** Các năm TRỌN VẸN trước năm `current`: có giá cuối năm trước, có giá tới cuối năm (từ 20/12), ít nhất 200 phiên. */
export function yearCurves(bars: readonly SeasonBar[], current: number): Map<number, YearCurve> {
  const byYear = groupByYear(bars), out = new Map<number, YearCurve>();
  for (const [y, list] of byYear) {
    const base = baseOf(byYear.get(y - 1));
    if (y >= current || base == null || list[list.length - 1].date.slice(5, 10) < YEAR_END_FROM || list.length < MIN_SESSIONS) continue;
    out.set(y, curveOf(y, list, base, SLOTS - 1));
  }
  return out;
}
/** Năm hiện tại, tới phiên mới nhất. null khi chưa có phiên nào trong năm hoặc thiếu giá cuối năm trước. */
export function currentCurve(bars: readonly SeasonBar[], current: number): YearCurve | null {
  const byYear = groupByYear(bars), list = byYear.get(current), base = baseOf(byYear.get(current - 1));
  return list?.length && base != null ? curveOf(current, list, base, slotOf(list[list.length - 1].date)) : null;
}
/** Đúng `mode` năm dương lịch trước `current`; `missing` = năm không có dữ liệu trọn vẹn (chưa niêm yết, ngừng giao dịch dài). */
export function pickMode(curves: ReadonlyMap<number, YearCurve>, current: number, mode: SeasonMode): { years: YearCurve[]; missing: number[] } {
  const years: YearCurve[] = [], missing: number[] = [];
  for (let y = current - mode; y < current; y++) { const c = curves.get(y); if (c) years.push(c); else missing.push(y); }
  return { years, missing };
}
/** % so với cuối năm trước tại một ô. */
export const pctAt = (c: YearCurve, slot: number): number => Math.expm1(c.log[slot]) * 100;

// ---- Vùng tương đồng ----
/** Một vùng dài ít nhất bốn tuần; phải đúng khi dời điểm đầu ít nhất `run` ngày liền (không phải trùng một ngày); mức đi trung vị ít nhất `move`. */
export const ZONE = { window: 28, run: 5, move: 0.02 } as const;
/** Số năm phải cùng chiều: 4/4, 5/5, 6/6, 7/7, 7/8, 8/9, 8/10. Dưới 4 năm thì không xét. */
export const zoneNeed = (n: number): number => (n < 4 ? Infinity : n < 8 ? n : n < 10 ? n - 1 : n - 2);
export interface Zone {
  /** Từ giá đóng cửa ô `from` tới giá đóng cửa ô `to`. */ from: number; to: number; dir: 1 | -1;
  /** Số năm cùng chiều / số năm xét. */ agree: number; n: number; /** % trong vùng: trung vị, thấp nhất, cao nhất. */ mid: number; min: number; max: number;
}
const median = (xs: Float64Array) => { const n = xs.length, h = n >> 1; return n % 2 ? xs[h] : (xs[h - 1] + xs[h]) / 2; };

function check(logs: readonly Float64Array[], from: number, to: number, buf: Float64Array): 0 | 1 | -1 {
  const n = logs.length;
  let up = 0, dn = 0;
  for (let j = 0; j < n; j++) { const r = logs[j][to] - logs[j][from]; buf[j] = r; if (r > 0) up++; else if (r < 0) dn++; }
  const need = zoneNeed(n), dir = up >= need ? 1 : dn >= need ? -1 : 0;
  if (!dir) return 0;
  buf.sort();
  return dir * median(buf) >= ZONE.move ? dir : 0;
}
/** Các vùng tương đồng, không chồng nhau, theo thứ tự trong năm. Con số của mỗi vùng tính trên ĐÚNG khoảng được vẽ. */
export function findZones(logs: readonly Float64Array[]): Zone[] {
  const n = logs.length, W = ZONE.window, buf = new Float64Array(n), cand: { from: number; to: number; dir: 1 | -1; score: number }[] = [];
  if (n < 4) return [];
  const mid = (from: number, to: number, dir: number) => (check(logs, from, to, buf) === dir ? Math.abs(median(buf)) : 0);
  let s = 0;
  while (s + W < SLOTS) {
    const dir = check(logs, s, s + W, buf);
    if (!dir) { s++; continue; }
    let e = s;
    while (e + 1 + W < SLOTS && check(logs, e + 1, e + 1 + W, buf) === dir) e++;
    if (e - s + 1 >= ZONE.run) {
      // Cả đoạn gộp phải tự đạt điều kiện; không đạt thì chỉ lấy cửa sổ bốn tuần rõ nhất trong đoạn.
      let from = s, to = e + W, score = mid(from, to, dir);
      if (!score) for (let k = s; k <= e; k++) { const m = mid(k, k + W, dir); if (m > score) { score = m; from = k; to = k + W; } }
      cand.push({ from, to, dir, score });
    }
    s = e + 1;
  }
  // Hai vùng ngược chiều liền nhau có thể chồng vài tuần: vùng rõ hơn giữ nguyên, vùng kia cắt bớt rồi xét lại.
  const kept: typeof cand = [];
  for (const c of [...cand].sort((a, b) => b.score - a.score)) {
    let { from, to } = c;
    for (const k of kept) { if (from < k.to && to > k.from) { if (from < k.from) to = Math.min(to, k.from); else from = Math.max(from, k.to); } }
    if (to - from >= W - 7 && check(logs, from, to, buf) === c.dir) kept.push({ ...c, from, to });
  }
  return kept.sort((a, b) => a.from - b.from).map(({ from, to, dir }) => {
    check(logs, from, to, buf);
    const pct = (x: number) => Math.expm1(x) * 100;
    return { from, to, dir, agree: buf.filter((x) => x * dir > 0).length, n, mid: pct(median(buf)), min: pct(buf[0]), max: pct(buf[n - 1]) };
  });
}

/** Bộ sinh ngẫu nhiên có hạt giống (mulberry32): cùng mã, cùng ngày -> cùng con số. */
export function rng(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Tổng số ngày các vùng phủ. Dùng số NGÀY chứ không đếm số vùng: nhịp mùa mạnh gộp thành ít vùng dài nên số vùng không tăng theo. */
export const zoneDays = (zones: readonly Zone[]): number => zones.reduce((a, z) => a + z.to - z.from, 0);
export interface ZoneNull { runs: number; /** Số vùng trung bình khi lịch bị xáo. */ mean: number; /** Tỷ lệ lần xáo mà các vùng phủ ít nhất `days` ngày (0–1). */ atLeast: number }
/**
 * Đối chứng cho chính mã này: xoay vòng nhịp trong năm của TỪNG năm một đoạn ngẫu nhiên khác nhau. Mức tăng cả năm, độ biến động và độ dai giữ nguyên,
 * chỉ mất sự trùng LỊCH giữa các năm. Nếu số ngày vùng thật phủ không hơn hẳn mức này thì vùng tương đồng chưa khác trùng hợp.
 */
export function zoneNull(logs: readonly Float64Array[], days: number, runs = 200, seed = 20260101): ZoneNull {
  const r = rng(seed), work = logs.map(() => new Float64Array(SLOTS));
  let sum = 0, hit = 0;
  for (let k = 0; k < runs; k++) {
    logs.forEach((log, j) => {
      const shift = Math.floor(r() * SLOTS), out = work[j];
      let v = 0;
      for (let s = 0; s < SLOTS; s++) { const q = (s + shift) % SLOTS; v += log[q] - (q ? log[q - 1] : 0); out[s] = v; }
    });
    const z = findZones(work);
    sum += z.length; if (zoneDays(z) >= days) hit++;
  }
  return { runs, mean: sum / runs, atLeast: hit / runs };
}
