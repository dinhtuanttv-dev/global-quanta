// T-297 (cờ taTimeSeason) — Mùa vụ trong "Thời điểm và sự kiện": ô theo tháng cho dải dưới chart, thẻ từng năm, và kỳ nghỉ Tết. Hàm thuần.
// Đặc tả: docs/ta-thoi-diem-su-kien/02_MUA_VU.md. Khoảng thời gian CỐ ĐỊNH cho mọi mã, không do máy chọn vì đẹp. Không vẽ vùng của Sổ kiểm mùa: khoá đầu năm rồi chấm chính
// năm đó, vùng đúng 54,0% còn đoạn bất kỳ 50,3%. Không so màu "hơn / kém" mức thường: số ô khác mức thường không nhiều hơn mức ngẫu nhiên. MÔ TẢ, không đổi trạng thái nào.
import { tetDate, type TradingCalendarLike } from "../../cotuc/vn-trading-calendar";
import { toDayNumber } from "../../quant-cotuc";
import { day, shift, type SessionCalendar } from "./model";

/** Quy ước trình bày, đặt trước khi xem kết quả. */
export const SEASON = Object.freeze({ count: 8, dots: 5, hold: 20, before: 40, after: 30 });
type Px = readonly { date: string; close: number }[];
export interface SeasonYear { year: number; pct: number; from: string; to: string }
export interface SeasonRow { key: "month" | "pre" | "post"; title: string; years: SeasonYear[]; n: number; up: number; /** Số năm tăng nếu tỷ lệ bằng mức thường của chính mã. */ usual: number; mid: number; worst: SeasonYear | null }
export interface SeasonCell { /** Phiên đầu của tháng. */ from: string; /** Phiên đầu của tháng kế. */ next: string; /** Dài tới ngắn: chọn câu dài nhất vừa ô. */ texts: string[] }
export interface TetBreak { /** Phiên cuối trước nghỉ. */ before: string; from: string; to: string; label: string; far: string }

const gap = (a: string, b: string) => toDayNumber(b)! - toDayNumber(a)!;
const pad = (n: number) => String(n).padStart(2, "0");
const addMonth = (ym: string, k: number) => { const n = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + k; return `${Math.floor(n / 12)}-${pad((n % 12) + 1)}`; };
const isOpen = (cal: TradingCalendarLike, d: string) => cal.isTradingDay(toDayNumber(d)!);
const firstSession = (cal: TradingCalendarLike, ym: string) => { const d = `${ym}-01`; return isOpen(cal, d) ? d : shift(cal, d, 1); };

/** Kỳ nghỉ Tết gần nhất chưa qua, nếu phiên cuối trước nghỉ còn trong `SEASON.before` ngày trước mùng một. */
export function tetBreak(cal: SessionCalendar, today: string): TetBreak | null {
  const y = Number(today.slice(0, 4)), tet = [tetDate(y), tetDate(y + 1)].find((d) => shift(cal, d, 1) > today); if (!tet || gap(today, tet) > SEASON.before) return null;
  const before = shift(cal, tet, -1), back = shift(cal, tet, 1); let from = "", to = "";
  for (let n = toDayNumber(before)! + 1; n < toDayNumber(back)!; n++) { const d = new Date(n * 864e5), w = d.getUTCDay(); if (w === 0 || w === 6) continue; const s = d.toISOString().slice(0, 10); from ||= s; to = s; }
  if (!from) return null; const sure = cal.guessed(from, to) ? " (dự kiến)" : "";
  return { before, from, to, label: `Nghỉ Tết ${day(from)}–${day(to)}${sure}`, far: `Nghỉ Tết từ ${day(from)}${sure} ›` };
}

/** Lợi suất từng tháng trọn vẹn, cùng luật với thẻ tháng của khối E: hai tháng liền nhau đều có nến từ ngày 20; tháng thiếu phiên cuối (mã ngừng giao dịch) thì bỏ. */
export function monthReturns(bars: Px, today: string, cal: SessionCalendar, knownFrom: string): Map<string, SeasonYear> {
  const ends = new Map<string, { date: string; close: number }>(), out = new Map<string, SeasonYear>(), now = today.slice(0, 7);
  for (const b of bars) if (b.close > 0 && b.date < today) ends.set(b.date.slice(0, 7), b);
  const whole = (ym: string, e: { date: string }) => Number(e.date.slice(8, 10)) >= 20 && (e.date < knownFrom || shift(cal, e.date, 1).slice(0, 7) > ym);
  for (const [ym, e] of ends) { const prev = addMonth(ym, -1), p = ends.get(prev); if (ym < now && p && whole(ym, e) && whole(prev, p)) out.set(ym, { year: Number(ym.slice(0, 4)), pct: (e.close / p.close - 1) * 100, from: p.date, to: e.date }); }
  return out;
}
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : 0; };
const row = (key: SeasonRow["key"], title: string, years: SeasonYear[], rate: number): SeasonRow => ({ key, title, years, n: years.length, up: years.filter((y) => y.pct > 0).length, usual: Math.round(rate * years.length), mid: median(years.map((y) => y.pct)), worst: years.reduce<SeasonYear | null>((a, y) => (!a || y.pct < a.pct ? y : a), null) });

/** 20 phiên trước và sau kỳ nghỉ Tết của từng năm. Mã ngừng giao dịch quanh đó (đoạn kéo quá 50 ngày lịch) thì bỏ năm ấy. */
function tetRows(bars: Px, today: string): [SeasonRow, SeasonRow] {
  const b = bars.filter((x) => x.close > 0 && x.date < today), H = SEASON.hold, pre: SeasonYear[] = [], post: SeasonYear[] = [];
  const put = (out: SeasonYear[], year: number, i: number, j: number) => { if (i >= 0 && j < b.length && gap(b[i].date, b[j].date) <= 50) out.push({ year, pct: (b[j].close / b[i].close - 1) * 100, from: b[i].date, to: b[j].date }); };
  if (b.length) for (let y = Number(b[0].date.slice(0, 4)); y <= Number(today.slice(0, 4)); y++) {
    const tet = tetDate(y); if (tet >= today) break; let e = -1; for (let lo = 0, hi = b.length - 1; lo <= hi; ) { const m = (lo + hi) >> 1; if (b[m].date < tet) { e = m; lo = m + 1; } else hi = m - 1; }
    if (e < 0 || gap(b[e].date, tet) > 7) continue; put(pre, y, e - H, e); put(post, y, e, e + H);
  }
  let up = 0, n = 0; for (let i = 0; i + H < b.length; i++) { n++; if (b[i + H].close > b[i].close) up++; }
  const rate = n ? up / n : 0; return [row("pre", `${H} phiên trước Tết`, pre, rate), row("post", `${H} phiên sau Tết`, post, rate)];
}

export interface Season { month: number; cells: SeasonCell[]; rows: SeasonRow[]; /** Biên của dải chấm, %. */ limit: number }
/** `from` = nến cũ nhất trên chart. Tháng đã qua chỉ đếm các năm TRƯỚC nó: kết quả tháng đó đã nằm trên chart rồi. */
export function buildSeason(bars: Px, today: string, from: string, cal: SessionCalendar, knownFrom: string): Season {
  const list = bars.map((b) => ({ date: b.date.slice(0, 10), close: b.close })), ret = monthReturns(list, today, cal, knownFrom), all = [...ret.values()], rate = all.length ? all.filter((r) => r.pct > 0).length / all.length : 0;
  const now = today.slice(0, 7), next = addMonth(now, 1), past = (ym: string) => { const out: SeasonYear[] = []; for (let k = 12; k <= 12 * 40; k += 12) { const r = ret.get(addMonth(ym, -k)); if (r) out.unshift(r); } return out; };
  const cells: SeasonCell[] = [], start = addMonth(now, -60) > from.slice(0, 7) ? addMonth(now, -60) : from.slice(0, 7);
  if (past(next).length >= SEASON.dots) for (let ym = start; ym <= addMonth(now, 3); ym = addMonth(ym, 1)) {
    const p = past(ym), T = `T${Number(ym.slice(5, 7))}`, k = `${p.filter((r) => r.pct > 0).length}/${p.length}`;
    cells.push({ from: firstSession(cal, ym), next: firstSession(cal, addMonth(ym, 1)), texts: p.length >= SEASON.count ? [`${T}: ${k} năm tăng`, `${T} ${k}`, T] : [T] });
  }
  const month = Number(next.slice(5, 7)), rows = [row("month", `Cả tháng ${month}`, past(next), rate)], y = Number(today.slice(0, 4));
  if ([y, y + 1].some((k) => { const g = gap(today, tetDate(k)); return g <= SEASON.before && g >= -SEASON.after; })) rows.push(...tetRows(list, today));
  return { month, cells, rows, limit: Math.max(10, Math.ceil(Math.max(0, ...rows.flatMap((r) => r.years.map((v) => Math.abs(v.pct)))) / 10) * 10) };
}
/** Câu dưới chart. Số đếm luôn đi cùng mức thường. */
export function seasonLine(s: Season): string {
  const r = s.rows[0]; if (r.n < SEASON.dots) return `Mùa vụ: mã có ${r.n} tháng ${s.month} trọn vẹn, chưa đủ để xem.`;
  return r.n < SEASON.count ? `Tháng ${s.month} các năm trước: có ${r.n} năm, ít mẫu nên không đếm.` : `Tháng ${s.month} các năm trước: ${r.up}/${r.n} năm tăng, mức thường khoảng ${r.usual}/${r.n}.`;
}
