import { marketConfig } from "../config.js";
import { PUBLISHED_HOLIDAYS, ruleHolidaySet } from "../tradingCalendar/vnHolidays.js";
// Published HNX notices for exceptional closures. See docs/PF-01-market-acceptance.md.
export const exchangeClosures = Object.freeze([
  "2024-04-29",
  "2025-05-02",
  "2026-01-02",
  "2026-08-31",
  "2026-11-24",
]);
export function scheduledOpen(day) {
  const year = Number(day.slice(0, 4)),
    rules = ruleHolidaySet(year - 5, year),
    official = marketConfig().holidays;
  return (d) => {
    const weekday = new Date(d).getUTCDay();
    return (
      weekday !== 0 && weekday !== 6 && !rules.has(d) && !official.has(d) && !PUBLISHED_HOLIDAYS.includes(d) && !exchangeClosures.includes(d)
    );
  };
}
/**
 * Lịch phiên và ngày chốt suy từ CẢ chỉ số lẫn cổ phiếu.
 *  - Ngày theo lịch là mở cửa nhưng chỉ số không có nến VÀ ≤ 2% số mã có nến (tối thiểu 20 mã đang sống qua ngày đó): nghỉ đột xuất.
 *    Một mình VNINDEX thiếu nến thì không đủ kết luận: đó là lỗi nguồn, phiên vẫn tính.
 *  - Ngày theo lịch là nghỉ nhưng chỉ số và quá nửa số mã có nến: phiên bù, vẫn tính.
 *  - Ngày chốt: lùi về phiên gần nhất đã có dữ liệu khi phiên đích chưa về kho.
 */
export function marketCalendar({ benchBars, seriesOf }, day) {
  const bench = new Set(benchBars.filter((b) => !b.partial && b.date <= day).map((b) => b.date)),
    traded = new Map(),
    firsts = [];
  for (const bars of seriesOf.values()) {
    let first = null;
    for (const b of bars)
      if (!b.partial && b.date <= day) {
        first ??= b.date;
        traded.set(b.date, (traded.get(b.date) ?? 0) + 1);
      }
    if (first) firsts.push(first);
  }
  const alive = (d) => firsts.filter((f) => f <= d).length,
    most = (d) => (traded.get(d) ?? 0) * 2 > alive(d);
  const last = [...bench].sort().at(-1);
  const end = bench.has(day) || (alive(day) >= 20 && most(day)) ? day : last;
  if (!end) throw Error("Kho chưa đóng phiên đích");
  const planned = scheduledOpen(end);
  const open = (d) => {
    const n = alive(d);
    if (planned(d)) return bench.has(d) || n < 20 || (traded.get(d) ?? 0) > n * 0.02;
    return n >= 20 && bench.has(d) && most(d);
  };
  return { day: end, dates: sessions([...new Set([...bench, end])].sort(), end, open) };
}
// Never infer an exchange holiday from the same VNINDEX feed we are auditing.
export function sessions(observed, day, open) {
  open ??= scheduledOpen(day);
  const first = observed[0];
  if (!first || observed.at(-1) !== day || !open(day)) throw Error("Kho chưa đóng phiên đích");
  const dates = [];
  for (let t = Date.parse(day), k = 0; k < 1600 && dates.length < 760; k++, t -= 86400000) {
    const d = new Date(t).toISOString().slice(0, 10);
    if (d < first) break;
    if (open(d)) dates.push(d);
  }
  return dates.reverse();
}
