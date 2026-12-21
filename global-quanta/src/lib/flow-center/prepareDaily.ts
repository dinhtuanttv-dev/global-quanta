// T-102 — làm sạch chuỗi nến Ngày trước khi tính bề mặt: bỏ nến dở / sau ngày hồi phát / giá xấu / trùng ngày, đánh dấu chỗ đứt đoạn.
// Hàm thuần. Mọi nến bị loại đều được ghi lại kèm lý do (không im lặng bỏ).
import type { DailyBar, PreparedDaily } from "./types";

/** Đứt đoạn khi cách nhau > 14 ngày lịch (đình chỉ giao dịch). Tết (≤ 9 ngày) KHÔNG đứt: lợi suất qua Tết là một bước giao dịch hợp lệ. */
export const GAP_BREAK_DAYS = 14;
const DAY_MS = 86_400_000;
const dayOf = (d: string) => String(d).slice(0, 10);
const ms = (d: string) => Date.parse(`${dayOf(d)}T00:00:00Z`);
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export function prepareClosedDaily(input: { bars: DailyBar[]; lastPartial?: boolean; replayDate?: string | null }): PreparedDaily {
  const excluded: PreparedDaily["excluded"] = [];
  const sorted = input.bars.map((b, k) => ({ b, k })).sort((a, c) => (dayOf(a.b.date) < dayOf(c.b.date) ? -1 : dayOf(a.b.date) > dayOf(c.b.date) ? 1 : a.k - c.k)).map((x) => x.b);
  const lastDate = sorted.length ? dayOf(sorted[sorted.length - 1].date) : null;
  const replay = input.replayDate ? dayOf(input.replayDate) : null;
  const kept: DailyBar[] = [];
  let prevDate: string | null = null;
  for (const b of sorted) {
    const d = dayOf(b.date);
    if (!Number.isFinite(ms(d))) { excluded.push({ date: d, reason: "badPrice" }); continue; }
    if (replay && d > replay) { excluded.push({ date: d, reason: "future" }); continue; }
    if (input.lastPartial && d === lastDate) { excluded.push({ date: d, reason: "partial" }); continue; }
    if (![b.open, b.high, b.low, b.close].every((x) => fin(x) && x > 0) || !fin(b.volume) || b.volume < 0 || b.high < b.low) { excluded.push({ date: d, reason: "badPrice" }); continue; }
    if (d === prevDate) { excluded.push({ date: d, reason: "duplicate" }); continue; }
    kept.push({ date: d, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
    prevDate = d;
  }
  const segmentStart = kept.map((b, i) => i === 0 || (ms(b.date) - ms(kept[i - 1].date)) / DAY_MS > GAP_BREAK_DAYS);
  return { bars: kept, segmentStart, excluded, asOf: kept.length ? kept[kept.length - 1].date : null };
}
