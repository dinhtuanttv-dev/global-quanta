/** Historical reconstruction, not proof of what was available on the trading day. */
export type Frame = "D" | "W" | "M";
export interface Bar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}
export interface Period extends Bar {
  first: string;
  slot: number;
  /** Số kỳ liền trước KHÔNG có phiên nào theo lịch (tuần nghỉ Tết trọn vẹn): không phải kỳ thiếu. */
  quiet: number;
  missing: number;
  closeOnly: boolean;
  provisional: boolean;
}
const DAY = 86400000;
const day = (s: string) => Date.parse(s + "T00:00:00Z") / DAY;
export function slot(date: string, frame: Frame) {
  if (frame === "M") return Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;
  return frame === "W" ? Math.floor((day(date) + 3) / 7) : day(date);
}
export function normalize(input: Bar[]) {
  const unique = new Map<string, Bar>();
  let duplicates = 0;
  for (const b of input) {
    const { date, open, high, low, close, volume } = b;
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(day(date)) ||
      new Date(day(date) * DAY).toISOString().slice(0, 10) !== date ||
      ![open, high, low, close].every((p) => Number.isFinite(p) && p > 0) ||
      low > Math.min(open, close) ||
      high < Math.max(open, close) ||
      (volume != null && (!Number.isFinite(volume) || volume < 0))
    )
      throw Error("Nến không hợp lệ · " + date);
    const prior = unique.get(date);
    if (prior) {
      if (
        prior.open !== open ||
        prior.high !== high ||
        prior.low !== low ||
        prior.close !== close ||
        prior.volume !== volume
      )
        throw Error("Hai nến mâu thuẫn · " + date);
      duplicates++;
    }
    unique.set(date, b);
  }
  return { bars: Array.from(unique.values()).sort((a, b) => a.date.localeCompare(b.date)), duplicates };
}
// End-of-day data has no per-bar finalization timestamp. Never treat today's bar as final before 16:00 VN.
export function vnClock(now = Date.now()) {
  const iso = new Date(now + 7 * 3600000).toISOString();
  return { today: iso.slice(0, 10), closed: iso.slice(11, 16) >= "16:00" };
}
export function aggregate(
  daily: Bar[],
  frame: Frame,
  closeOnlyUntil: string | null,
  calendar: string[] = [],
  clock = vnClock(),
): Period[] {
  const out: Period[] = [];
  const dates = new Set(daily.map((b) => b.date));
  const market = frame === "D" ? null : new Set(calendar.map((d) => slot(d, frame)));
  const missing = new Map<number, number>();
  for (const date of calendar) {
    if (date >= daily[0]?.date && date <= daily[daily.length - 1]?.date && !dates.has(date)) {
      const key = slot(date, frame);
      missing.set(key, (missing.get(key) ?? 0) + 1);
    }
  }
  let last: Period | undefined;
  for (const b of daily) {
    if (b.date > clock.today) break;
    const key = slot(b.date, frame);
    if (!last || last.slot !== key) {
      let gaps = missing.get(key) ?? 0;
      if (last && frame === "D") for (let k = last.slot + 1; k < key; k++) gaps += missing.get(k) ?? 0;
      last = {
        ...b,
        first: b.date,
        slot: key,
        quiet: last && market && calendar[0] <= last.date ? emptySlots(market, last.slot, key) : 0,
        missing: gaps,
        closeOnly: !!closeOnlyUntil && b.date <= closeOnlyUntil,
        provisional: key === slot(clock.today, frame) && (frame !== "D" || !clock.closed),
      };
      out.push(last);
    } else {
      last.date = b.date;
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
      last.volume = last.volume == null || b.volume == null ? undefined : last.volume + b.volume;
    }
  }
  return out;
}
function emptySlots(market: Set<number>, from: number, to: number) {
  let n = 0;
  for (let k = from + 1; k < to; k++) if (!market.has(k)) n++;
  return n;
}
/** Số phiên của lịch sàn nằm SAU nến cuối của mã: mã ngừng giao dịch hoặc nguồn chậm. */
export const missingTail = (daily: readonly Bar[], calendar: readonly string[]) =>
  calendar.filter((d) => d > (daily[daily.length - 1]?.date ?? "")).length;
export function duration(rows: Period[], frame: Frame, a: number, b: number) {
  if (!rows[a] || !rows[b] || a >= b) return null;
  const quiet = rows.slice(a + 1, b + 1).reduce((n, r) => n + (r.quiet ?? 0), 0);
  const missing = frame === "D" ? 0 : rows[b].slot - rows[a].slot - (b - a) - quiet;
  return {
    bars: b - a,
    days: day(rows[b].date) - day(rows[a].date),
    missing,
    // Khung ngày đếm (A, B]; tuần và tháng tính cả kỳ chứa A vì điểm A nằm trong kỳ đó.
    sessions: rows.slice(frame === "D" ? a + 1 : a, b + 1).reduce((n, r) => n + r.missing, 0),
  };
}
const skipped = (rows: Period[], i: number, frame: Frame) =>
  frame !== "D" && i > 0 && rows[i].slot !== rows[i - 1].slot + 1 + (rows[i].quiet ?? 0);
export function discontinuous(rows: Period[], i: number, frame: Frame) {
  return rows[i].missing > 0 || rows[i].provisional || skipped(rows, i, frame);
}
/** RSI chỉ dùng giá đóng cửa kỳ: thiếu một phiên giữa tuần/tháng không xoá chuỗi, thiếu cả kỳ hoặc thiếu nến ngày thì có. */
const breaksMomentum = (rows: Period[], i: number, frame: Frame) =>
  rows[i].provisional || skipped(rows, i, frame) || (frame === "D" && rows[i].missing > 0);
export function momentum(rows: Period[], frame: Frame, n = 14) {
  let gain = 0,
    loss = 0,
    seen = 0;
  const rsi = rows.map((bar, i) => {
    if (!i || breaksMomentum(rows, i, frame)) {
      gain = loss = seen = 0;
      return null;
    }
    const diff = bar.close - rows[i - 1].close;
    seen++;
    gain = (seen <= n ? gain : (gain * (n - 1)) / n) + Math.max(0, diff) / n;
    loss = (seen <= n ? loss : (loss * (n - 1)) / n) + Math.max(0, -diff) / n;
    return seen >= n && gain + loss > 0 ? (100 * gain) / (gain + loss) : null;
  });
  const divergences: { a: number; b: number; known: string; side: "high" | "low" }[] = [];
  for (const side of ["high", "low"] as const) {
    const sign = side === "high" ? 1 : -1;
    let a = -1;
    for (let i = 2; i + 2 < rows.length; i++) {
      if (rows[i].closeOnly || discontinuous(rows, i, frame)) {
        a = -1;
        continue;
      }
      if (
        [-2, -1, 1, 2].some(
          (j) =>
            rows[i + j].closeOnly ||
            discontinuous(rows, i + j, frame) ||
            sign * (rows[i][side] - rows[i + j][side]) <= 0,
        )
      )
        continue;
      const x = rsi[a],
        y = rsi[i];
      if (a >= 0 && x != null && y != null && sign * (rows[i][side] - rows[a][side]) > 0 && sign * (y - x) < 0)
        divergences.push({ a, b: i, known: rows[i + 2].date, side });
      a = i;
    }
  }
  return { rsi, divergence: divergences.sort((a, b) => b.b - a.b)[0] };
}
export type ZoneState = "waiting" | "broken" | "testing" | "held" | "failed" | "gap" | "expired" | "missing";
export interface Region {
  low: number;
  high: number;
  side: 1 | -1;
  lock: string;
  limit: number;
}
export function retest(rows: Period[], frame: Frame, r: Region) {
  const { side: s, low, high, lock, limit } = r;
  const a = s > 0 ? low : -high,
    b = s > 0 ? high : -low;
  let start = -1,
    touch = -1,
    wick = false;
  const result = (state: ZoneState, i = -1) => ({ state, start, touch, wick, end: i });
  const at = rows.findIndex((x) => x.date === lock);
  if (
    at < 0 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    !(low > 0 && high >= low && Number.isFinite(high)) ||
    rows[at].provisional ||
    rows[at].missing
  )
    return result("missing");
  for (let i = at + 1; i < rows.length; i++) {
    const bar = rows[i],
      prev = rows[i - 1].close * s,
      c = s * bar.close;
    if (discontinuous(rows, i, frame) || bar.closeOnly) return result("missing", i);
    if (start === -1) {
      if (prev <= b && c > b) start = i;
      continue;
    }
    const l = s > 0 ? bar.low : -bar.high,
      h = s > 0 ? bar.high : -bar.low;
    if (h < a && prev > b) return result("gap", i);
    if (l <= b && h >= a && touch < 0) touch = i;
    if (c < a) return result("failed", i);
    if (l < a && c > b) wick = true;
    if (touch >= 0 && c > b) return result("held", i);
    if (i - start >= limit) return result("expired", i);
  }
  return result(start < 0 ? "waiting" : touch < 0 ? "broken" : "testing");
}
